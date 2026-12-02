export async function handlePklRoutes(req, res, url, ctx) {
  const { dbPool, send, sendDatabaseError, requireAuthenticated, getSession, readJsonBody, readMainPayload, isMonitoringAdmin, isAdminRole } = ctx;

  const isPklAdmin = (session) => {
    if (!session) return false;
    const role = String(session.role || '').toLowerCase();
    const subrole = String(session.subrole || '').toLowerCase();
    const division = String(session.division || '').toLowerCase();
    return isAdminRole(session.role) ||
      isMonitoringAdmin(session.role) ||
      ['admin', 'superadmin', 'super_admin', 'waka', 'waka_hubin', 'hubin', 'kaprog', 'kepsek'].includes(role) ||
      role.includes('admin') ||
      role.includes('hubin') ||
      subrole.includes('hubin') ||
      division.includes('hubin') ||
      Boolean(session.isSuperAdmin) ||
      Boolean(session.isAdmin);
  };

  // B5-SEC-C FIX: Inisialisasi tabel kunjungan guru sekali saat modul pertama kali aktif,
  // bukan di setiap request. CREATE TABLE per-request menyebabkan DDL overhead dan potensi
  // database lock pada high-traffic endpoint.
  // Tabel hanya dibuat jika belum ada (idempotent).
  try {
    await dbPool.query(`
      CREATE TABLE IF NOT EXISTS pkl_kunjungan_guru (
        id SERIAL PRIMARY KEY,
        teacher_code VARCHAR(100),
        location_id INTEGER,
        nama_perusahaan VARCHAR(255),
        lat NUMERIC,
        lng NUMERIC,
        distance_meters NUMERIC,
        is_valid_radius BOOLEAN,
        photo TEXT,
        notes TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
  } catch (e) {
    console.warn('[PKL] Gagal memastikan tabel pkl_kunjungan_guru:', e.message);
  }

    if (req.method === "GET" && url.pathname === "/api/pkl/dashboard-stats") {
      const session = requireAuthenticated(req, res);
      if (!session) return;
      try {
        const stats = {
          totalSiswa: 0,
          totalPerusahaan: 0,
          totalGuru: 0,
          totalKuota: 0,
          kuotaTerisi: 0,
          jurnalPending: [],
          byMajor: {},
          byLocation: []
        };
        const settingsRes = await dbPool.query("SELECT data FROM app_data WHERE store_key = 'pkl_settings' LIMIT 1").catch(() => ({ rows: [] }));
        const savedSettings = settingsRes.rows?.[0]?.data
          ? (typeof settingsRes.rows[0].data === 'string' ? JSON.parse(settingsRes.rows[0].data) : settingsRes.rows[0].data)
          : {};
        const globalStartDate = savedSettings.startDate || null;
        const globalEndDate = savedSettings.endDate || null;
        
        const locRes = await dbPool.query("SELECT COUNT(*), COALESCE(SUM(kuota), 0) as total_kuota FROM pkl_locations WHERE status = 'aktif' OR verified = true");
        stats.totalPerusahaan = parseInt(locRes?.rows?.[0]?.count || 0, 10);
        stats.totalKuota = parseInt(locRes?.rows?.[0]?.total_kuota || 0, 10);
        
        const stuRes = await dbPool.query(`
          SELECT COUNT(*) FROM pkl_students 
          WHERE status = 'aktif' 
            AND location_id IS NOT NULL
            AND (COALESCE(start_date, $1::date) IS NULL OR COALESCE(start_date, $1::date) <= CURRENT_DATE)
            AND (COALESCE(end_date, $2::date) IS NULL OR COALESCE(end_date, $2::date) >= CURRENT_DATE)
        `, [globalStartDate, globalEndDate]);
        stats.totalSiswa = parseInt(stuRes?.rows?.[0]?.count || 0, 10);
        stats.kuotaTerisi = stats.totalSiswa;
        
        const guruRes = await dbPool.query("SELECT COUNT(DISTINCT teacher_code) FROM pkl_students WHERE teacher_code IS NOT NULL AND teacher_code != ''");
        stats.totalGuru = parseInt(guruRes?.rows?.[0]?.count || 0, 10);
        
        const logRes = await dbPool.query(`
          SELECT l.id, l.student_nis, l.kegiatan, l.catatan as kendala, l.status, l.created_at, 
                 s.payload->>'name' as student_name, s.payload->>'class_name' as class_name
          FROM pkl_logbooks l
          LEFT JOIN mst_students s ON l.student_nis = s.id
          WHERE l.status = 'pending' 
          ORDER BY l.created_at DESC LIMIT 10
        `);
        stats.jurnalPending = logRes.rows;

        // Distribusi siswa per jurusan
        const majorRes = await dbPool.query(`
          SELECT s.payload->>'class_name' as class_name, count(*) as count
          FROM pkl_students ps
          JOIN mst_students s ON ps.nis = s.id
          WHERE ps.status = 'aktif' AND ps.location_id IS NOT NULL
            AND (COALESCE(ps.start_date, $1::date) IS NULL OR COALESCE(ps.start_date, $1::date) <= CURRENT_DATE)
            AND (COALESCE(ps.end_date, $2::date) IS NULL OR COALESCE(ps.end_date, $2::date) >= CURRENT_DATE)
          GROUP BY s.payload->>'class_name'
        `, [globalStartDate, globalEndDate]);
        
        const majorMap = {};
        for (const row of majorRes.rows) {
          const cls = (row.class_name || "").toUpperCase();
          let m = "Lainnya";
          if (cls.includes("TKJ") || cls.includes("TJKT")) m = "TKJ";
          else if (cls.includes("RPL") || cls.includes("PPLG")) m = "RPL";
          else if (cls.includes("TKR") || cls.includes("OTOMOTIF")) m = "TKR";
          else if (cls.includes("AK") || cls.includes("AKL")) m = "AKL";
          else if (cls.includes("MP") || cls.includes("MPLB") || cls.includes("OTKP")) m = "MP";
          
          majorMap[m] = (majorMap[m] || 0) + parseInt(row.count, 10);
        }
        stats.byMajor = majorMap;

        // Rincian penempatan per DUDI
        const locStudentRes = await dbPool.query(`
          SELECT l.id, l.nama_perusahaan, l.kota, l.jurusan, l.kuota, l.lat, l.lng, COUNT(ps.nis) as placed_count
          FROM pkl_locations l
          LEFT JOIN pkl_students ps ON l.id = ps.location_id
            AND ps.status = 'aktif'
            AND (COALESCE(ps.start_date, $1::date) IS NULL OR COALESCE(ps.start_date, $1::date) <= CURRENT_DATE)
            AND (COALESCE(ps.end_date, $2::date) IS NULL OR COALESCE(ps.end_date, $2::date) >= CURRENT_DATE)
          WHERE l.status = 'aktif' OR l.verified = true
          GROUP BY l.id, l.nama_perusahaan, l.kota, l.jurusan, l.kuota, l.lat, l.lng
          ORDER BY placed_count DESC, l.nama_perusahaan ASC
        `, [globalStartDate, globalEndDate]);
        stats.byLocation = locStudentRes.rows;

        return send(req, res, 200, { ok: true, data: stats });
      } catch (err) {
        return sendDatabaseError(req, res, err);
      }
    }
    if (req.method === "GET" && url.pathname === "/api/pkl/locations") {
      // SEC-A FIX: Data DUDI/perusahaan PKL bersifat internal — wajib login untuk akses
      if (!requireAuthenticated(req, res)) return;
      try {
        const result = await dbPool.query("SELECT * FROM pkl_locations ORDER BY id DESC LIMIT 1000");
        return send(req, res, 200, { ok: true, data: result.rows });
      } catch (err) {
        return sendDatabaseError(req, res, err);
      }
    }
    if (req.method === "POST" && url.pathname === "/api/pkl/locations") {
      const session = requireAuthenticated(req, res);
      if (!session || !isPklAdmin(session)) return send(req, res, 403, { ok: false, error: "Akses ditolak" });
      try {
        const body = await readJsonBody(req);
        const { nama_perusahaan, alamat, jurusan, lat, lng, kuota, status, bidang, kota, telepon, kompetensi } = body;
        
        const result = await dbPool.query(`
          INSERT INTO pkl_locations (nama_perusahaan, alamat, jurusan, lat, lng, kuota, status, bidang, kota, telepon, kompetensi, verified, submitted_by)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, true, 'admin')
          RETURNING *
        `, [nama_perusahaan, alamat, jurusan, lat, lng, kuota || 0, status || 'aktif', bidang, kota, telepon, JSON.stringify(kompetensi || [])]);
        
        return send(req, res, 201, { ok: true, data: result?.rows?.[0] || null });
      } catch (err) {
        return sendDatabaseError(req, res, err);
      }
    }
    const verifyMatch = url.pathname.match(/^\/api\/pkl\/locations\/(\d+)\/verify$/);
    if (req.method === "PUT" && verifyMatch) {
      const session = requireAuthenticated(req, res);
      if (!session || !isPklAdmin(session)) return send(req, res, 403, { ok: false, error: "Akses ditolak" });
      const id = parseInt(verifyMatch[1], 10);
      try {
        await dbPool.query(`
          WITH verified_location AS (
            UPDATE pkl_locations
            SET verified = true, status = 'aktif'
            WHERE id = $1
            RETURNING id
          )
          UPDATE pkl_students
          SET status = 'aktif'
          WHERE location_id IN (SELECT id FROM verified_location)
        `, [id]);
        return send(req, res, 200, { ok: true, message: "Lokasi berhasil diverifikasi" });
      } catch (err) {
        return sendDatabaseError(req, res, err);
      }
    }
    const locationIdMatch = url.pathname.match(/^\/api\/pkl\/locations\/(\d+)$/);
    if (req.method === "PUT" && locationIdMatch) {
      const session = requireAuthenticated(req, res);
      if (!session || !isPklAdmin(session)) return send(req, res, 403, { ok: false, error: "Akses ditolak" });
      const id = parseInt(locationIdMatch[1], 10);
      try {
        const body = await readJsonBody(req);
        const { nama_perusahaan, alamat, jurusan, lat, lng, kuota, status, bidang, kota, telepon, kompetensi } = body;
        
        const result = await dbPool.query(`
          UPDATE pkl_locations 
          SET nama_perusahaan = $1, alamat = $2, jurusan = $3, lat = $4, lng = $5, 
              kuota = $6, status = $7, bidang = $8, kota = $9, telepon = $10, kompetensi = $11
          WHERE id = $12
          RETURNING *
        `, [nama_perusahaan, alamat, jurusan, lat, lng, kuota, status, bidang, kota, telepon, JSON.stringify(kompetensi || []), id]);
        
        return send(req, res, 200, { ok: true, data: result?.rows?.[0] || null });
      } catch (err) {
        return sendDatabaseError(req, res, err);
      }
    }
    if (req.method === "DELETE" && locationIdMatch) {
      const session = requireAuthenticated(req, res);
      if (!session || !isPklAdmin(session)) return send(req, res, 403, { ok: false, error: "Akses ditolak" });
      const id = parseInt(locationIdMatch[1], 10);
      try {
        await dbPool.query("UPDATE pkl_students SET location_id = NULL WHERE location_id = $1", [id]);
        await dbPool.query("UPDATE pkl_mutasi SET old_location_id = NULL WHERE old_location_id = $1", [id]);
        await dbPool.query("UPDATE pkl_mutasi SET new_location_id = NULL WHERE new_location_id = $1", [id]);
        await dbPool.query("DELETE FROM pkl_surat_pengantar WHERE location_id = $1", [id]);
        await dbPool.query("DELETE FROM pkl_locations WHERE id = $1", [id]);
        return send(req, res, 200, { ok: true, message: "Lokasi perusahaan berhasil dihapus" });
      } catch (err) {
        return sendDatabaseError(req, res, err);
      }
    }
    if (req.method === "POST" && url.pathname === "/api/pkl/student/location") {
      const session = requireAuthenticated(req, res);
      if (!session || String(session.role || '').toLowerCase() !== "siswa") return send(req, res, 403, { ok: false, error: "Hanya siswa" });
      try {
        const body = await readJsonBody(req);
        const nis = session.id || session.username;
        const stuRes = await dbPool.query("SELECT location_update_count FROM pkl_students WHERE nis = $1", [nis]);
        if (stuRes.rows.length > 0 && stuRes.rows[0].location_update_count >= 2) {
          return send(req, res, 400, { ok: false, error: "Batas maksimal update lokasi (2x) telah tercapai. Silakan minta Admin untuk mereset." });
        }
        let locId = body.location_id;
        let placementStatus = "menunggu_verifikasi";
        let proposedLocation = null;
        if (!locId && body.namaLokasi) {
          const lat = Number(body.lat);
          const lng = Number(body.lng);
          const locationName = String(body.namaLokasi).trim();
          const address = String(body.alamat || '').trim();
          if (locationName.length < 2 || locationName.length > 200 || address.length < 5 || address.length > 500
            || !Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
            return send(req, res, 400, { ok: false, error: "Nama, alamat, atau koordinat lokasi tidak valid." });
          }
          proposedLocation = { locationName, address, lat, lng };
        } else if (locId) {
          const locRes = await dbPool.query(
            "SELECT id, verified, status FROM pkl_locations WHERE id = $1",
            [locId]
          );
          if (locRes.rows.length === 0) {
            return send(req, res, 404, { ok: false, error: "Lokasi PKL tidak ditemukan." });
          }
          const selectedLocation = locRes.rows[0];
          if (!selectedLocation.verified || selectedLocation.status !== "aktif") {
            return send(req, res, 400, { ok: false, error: "Lokasi PKL belum diverifikasi oleh Hubin." });
          }
          placementStatus = "aktif";
        } else {
          return send(req, res, 400, { ok: false, error: "Lokasi PKL wajib diisi." });
        }
        
        const client = await dbPool.connect();
        try {
          await client.query('BEGIN');
          if (proposedLocation) {
            const locRes = await client.query(
              "INSERT INTO pkl_locations (nama_perusahaan, alamat, lat, lng, status, verified, submitted_by) VALUES ($1, $2, $3, $4, 'pending', false, 'siswa') RETURNING id",
              [proposedLocation.locationName, proposedLocation.address, proposedLocation.lat, proposedLocation.lng]
            );
            locId = locRes.rows[0].id;
          }
          await client.query(`
            INSERT INTO pkl_students (nis, location_id, status, location_update_count)
            VALUES ($1, $2, $3, 1)
            ON CONFLICT (nis) DO UPDATE SET
              location_id = EXCLUDED.location_id,
              status = EXCLUDED.status,
              location_update_count = COALESCE(pkl_students.location_update_count, 0) + 1
          `, [nis, locId, placementStatus]);
          await client.query('COMMIT');
        } catch (error) {
          await client.query('ROLLBACK');
          throw error;
        } finally {
          client.release();
        }
        return send(req, res, 200, {
          ok: true,
          status: placementStatus,
          message: placementStatus === "aktif"
            ? "Lokasi PKL berhasil dipilih."
            : "Lokasi PKL berhasil diajukan dan menunggu verifikasi Hubin."
        });
      } catch (err) {
        return sendDatabaseError(req, res, err);
      }
    }
    if (req.method === "PUT" && url.pathname.startsWith("/api/pkl/student/location/reset/")) {
      const session = getSession(req);
      if (!isPklAdmin(session)) return send(req, res, 403, { ok: false, error: "Hanya admin" });
      const targetNis = url.pathname.split("/").pop();
      try {
        await dbPool.query("UPDATE pkl_students SET location_update_count = 0 WHERE nis = $1", [targetNis]);
        return send(req, res, 200, { ok: true, message: "Berhasil reset batas update lokasi" });
      } catch (err) {
        return sendDatabaseError(req, res, err);
      }
    }
    if (req.method === "GET" && url.pathname.startsWith("/api/pkl/students/")) {
      const session = requireAuthenticated(req, res);
      if (!session) return;
      try {
        const nis = url.pathname.replace("/api/pkl/students/", "").trim();
        if (!nis) return send(req, res, 400, { ok: false, error: "NIS tidak boleh kosong" });
        const isStudent = String(session.role || '').toLowerCase() === 'siswa';
        if (isStudent && nis !== String(session.id || session.username || '').trim()) {
          return send(req, res, 403, { ok: false, error: "Siswa hanya dapat mengakses data PKL miliknya sendiri." });
        }
        if (!isStudent && !isPklAdmin(session)) {
          return send(req, res, 403, { ok: false, error: "Akses detail penempatan PKL ditolak." });
        }
        const result = await dbPool.query(
          "SELECT * FROM pkl_students WHERE nis = $1 LIMIT 1",
          [nis]
        );
        if (result.rows.length === 0) return send(req, res, 404, { ok: false, error: "Data siswa PKL tidak ditemukan" });
        return send(req, res, 200, { ok: true, data: result.rows[0] });
      } catch (err) {
        if (err.code === "42P01") return send(req, res, 404, { ok: false, error: "Tabel PKL belum ada" });
        return sendDatabaseError(req, res, err);
      }
    }
    if (req.method === "POST" && url.pathname === "/api/pkl/logbooks/student") {
      const session = requireAuthenticated(req, res);
      if (!session || String(session.role || '').toLowerCase() !== "siswa") return send(req, res, 403, { ok: false, error: "Hanya siswa" });
      try {
        const body = await readJsonBody(req);
        const nis = session.id || session.username;
        const tanggal = String(body.tanggal || '').trim();
        const kegiatan = String(body.kegiatan || '').trim();
        const jamMasuk = String(body.jamMasuk || '').trim();
        const jamKeluar = String(body.jamKeluar || '').trim();
        const validTime = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
        const todayJkt = new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal) || tanggal > todayJkt
          || !kegiatan || kegiatan.length > 5000
          || !validTime.test(jamMasuk) || !validTime.test(jamKeluar) || jamKeluar <= jamMasuk) {
          return send(req, res, 400, { ok: false, error: "Tanggal, kegiatan, serta jam masuk dan pulang yang valid wajib diisi." });
        }
        const placement = await dbPool.query(
          `WITH cfg AS (
             SELECT
               NULLIF((data::jsonb)->>'startDate', '')::date AS start_date,
               NULLIF((data::jsonb)->>'endDate', '')::date AS end_date
             FROM app_data WHERE store_key = 'pkl_settings' LIMIT 1
           )
           SELECT ps.nis
           FROM pkl_students ps
           JOIN pkl_locations loc ON loc.id = ps.location_id
           LEFT JOIN cfg ON true
           WHERE ps.nis = $1 AND ps.status = 'aktif'
             AND loc.verified = true AND loc.status = 'aktif'
             AND (COALESCE(ps.start_date, cfg.start_date) IS NULL OR COALESCE(ps.start_date, cfg.start_date) <= $2::date)
             AND (COALESCE(ps.end_date, cfg.end_date) IS NULL OR COALESCE(ps.end_date, cfg.end_date) >= $2::date)
           LIMIT 1`,
          [nis, tanggal]
        );
        if (placement.rowCount === 0) {
          return send(req, res, 400, { ok: false, error: "Jurnal hanya dapat dikirim pada periode PKL aktif dan terverifikasi." });
        }
        const duplicate = await dbPool.query(
          "SELECT id FROM pkl_logbooks WHERE student_nis = $1 AND tanggal = $2 LIMIT 1",
          [nis, tanggal]
        );
        if (duplicate.rowCount > 0) {
          return send(req, res, 409, { ok: false, error: "Jurnal untuk tanggal tersebut sudah pernah dikirim." });
        }
        await dbPool.query(`
          INSERT INTO pkl_logbooks (student_nis, tanggal, kegiatan, catatan, solusi, jam_masuk, jam_keluar, status)
          VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending')
        `, [nis, tanggal, kegiatan, String(body.kendala || '').trim().slice(0, 5000), String(body.solusi || '').trim().slice(0, 5000), jamMasuk, jamKeluar]);
        return send(req, res, 200, { ok: true });
      } catch (err) {
        return sendDatabaseError(req, res, err);
      }
    }
    if (req.method === "GET" && url.pathname === "/api/pkl/logbooks/student") {
      const session = requireAuthenticated(req, res);
      if (!session) return;
      if (String(session.role || '').toLowerCase() !== 'siswa') {
        return send(req, res, 403, { ok: false, error: "Endpoint ini hanya untuk jurnal milik siswa." });
      }
      try {
        const nis = session.id || session.username;
        const result = await dbPool.query(`
          SELECT id, student_nis, tanggal, kegiatan, catatan as kendala, solusi, 
                 jam_masuk as "jamMasuk", jam_keluar as "jamKeluar", catatan_guru as "catatanGuru", status, created_at
          FROM pkl_logbooks 
          WHERE student_nis = $1 
          ORDER BY created_at DESC
        `, [nis]);
        return send(req, res, 200, { ok: true, data: result.rows });
      } catch (err) {
        if (err.code === '42P01') return send(req, res, 200, { ok: true, data: [] });
        return sendDatabaseError(req, res, err);
      }
    }
    if (req.method === "GET" && url.pathname === "/api/pkl/logbooks") {
      const session = requireAuthenticated(req, res);
      if (!session) return;
      if (String(session.role || '').toLowerCase() === 'siswa') {
        return send(req, res, 403, { ok: false, error: "Siswa hanya dapat melihat jurnal miliknya sendiri." });
      }
      const role = String(session.role || '').toLowerCase();
      const isTeacher = ['guru', 'teacher', 'pembimbing'].includes(role);
      if (!isPklAdmin(session) && !isTeacher) {
        return send(req, res, 403, { ok: false, error: "Akses daftar jurnal PKL ditolak." });
      }
      try {
        // B5-MINOR-B FIX: Tambahkan LIMIT + offset paginasi untuk mencegah payload besar
        // Sebelumnya query ini mengembalikan SEMUA logbook tanpa limit — berbahaya jika ribuan entri
        const rawLimit  = parseInt(url.searchParams.get('limit')  || '200', 10);
        const rawOffset = parseInt(url.searchParams.get('offset') || '0',   10);
        const limit  = Math.min(isNaN(rawLimit)  || rawLimit  < 1 ? 200 : rawLimit,  1000);
        const offset = isNaN(rawOffset) || rawOffset < 0 ? 0 : rawOffset;

        const teacherCode = String(session.code || session.id || session.username || '').trim();
        const teacherScope = isTeacher ? 'WHERE ps.teacher_code = $3' : '';
        const queryParams = isTeacher ? [limit, offset, teacherCode] : [limit, offset];
        const result = await dbPool.query(`
          SELECT l.id, l.student_nis, 
                 TO_CHAR(l.tanggal, 'YYYY-MM-DD') as tanggal, 
                 l.kegiatan, l.catatan as kendala, l.solusi, 
                 l.jam_masuk as "jamMasuk", l.jam_keluar as "jamKeluar", l.catatan_guru as "catatanGuru", l.status, l.created_at,
                 COALESCE(s.payload->>'name', s.payload->>'nama', 'Siswa') as student_name, 
                 COALESCE(s.payload->>'class_name', s.payload->>'kelas', '') as class_name,
                 COALESCE(s.payload->>'jurusan', s.payload->>'major', '') as jurusan,
                 loc.nama_perusahaan as company_name
          FROM pkl_logbooks l
          LEFT JOIN mst_students s ON (l.student_nis = s.id OR l.student_nis = s.payload->>'nis')
          LEFT JOIN pkl_students ps ON l.student_nis = ps.nis
          LEFT JOIN pkl_locations loc ON ps.location_id = loc.id
          ${teacherScope}
          ORDER BY l.created_at DESC
          LIMIT $1 OFFSET $2
        `, queryParams);
        return send(req, res, 200, { ok: true, data: result.rows, limit, offset });
      } catch (err) {
        if (err.code === '42P01') return send(req, res, 200, { ok: true, data: [] });
        return sendDatabaseError(req, res, err);
      }
    }
    const logbookReviewMatch = url.pathname.match(/^\/api\/pkl\/logbooks\/(\d+)\/(approve|revision)$/);
    if (req.method === "PUT" && logbookReviewMatch) {
      const session = requireAuthenticated(req, res);
      if (!session) return;
      const role = String(session.role || '').toLowerCase();
      if (!isPklAdmin(session) && !['guru', 'teacher', 'pembimbing'].includes(role)) {
        return send(req, res, 403, { ok: false, error: "Anda tidak berwenang memvalidasi jurnal PKL." });
      }
      const status = logbookReviewMatch[2] === 'approve' ? 'approved' : 'revision';
      try {
        if (!isPklAdmin(session)) {
          const teacherCode = String(session.code || session.id || session.username || '').trim();
          const assignment = await dbPool.query(
            `SELECT 1 FROM pkl_logbooks l
             JOIN pkl_students ps ON ps.nis = l.student_nis
             WHERE l.id = $1 AND ps.teacher_code = $2 LIMIT 1`,
            [Number(logbookReviewMatch[1]), teacherCode]
          );
          if (assignment.rowCount === 0) {
            return send(req, res, 403, { ok: false, error: "Guru hanya dapat memvalidasi jurnal siswa bimbingannya." });
          }
        }
        const result = await dbPool.query("UPDATE pkl_logbooks SET status = $1 WHERE id = $2 RETURNING id", [status, Number(logbookReviewMatch[1])]);
        if (result.rowCount === 0) return send(req, res, 404, { ok: false, error: "Jurnal tidak ditemukan." });
        return send(req, res, 200, { ok: true, message: status === 'approved' ? "Jurnal disetujui." : "Jurnal dikembalikan untuk revisi." });
      } catch (err) {
        return sendDatabaseError(req, res, err);
      }
    }
    const logbookUpdateMatch = url.pathname.match(/^\/api\/pkl\/logbooks\/(\d+)$/);
    if (req.method === "PUT" && logbookUpdateMatch) {
      const session = requireAuthenticated(req, res);
      if (!session) return;
      const role = String(session.role || '').toLowerCase();
      if (!isPklAdmin(session) && !['guru', 'teacher', 'pembimbing'].includes(role)) {
        return send(req, res, 403, { ok: false, error: "Anda tidak berwenang memvalidasi jurnal PKL." });
      }
      const id = Number(logbookUpdateMatch[1]);
      try {
        const body = await readJsonBody(req);
        const { status, catatanGuru } = body;
        if (!['approved', 'revision', 'pending'].includes(String(status || '').toLowerCase())) {
          return send(req, res, 400, { ok: false, error: "Status jurnal tidak valid." });
        }
        const teacherCode = String(session.code || session.id || session.username || '').trim();
        const result = await dbPool.query(`
          UPDATE pkl_logbooks 
          SET status = $1, catatan_guru = $2 
          WHERE id = $3
            AND ($4::boolean OR EXISTS (
              SELECT 1 FROM pkl_students ps
              WHERE ps.nis = pkl_logbooks.student_nis AND ps.teacher_code = $5
            ))
          RETURNING id
        `, [String(status).toLowerCase(), String(catatanGuru || '').trim().slice(0, 2000), id, isPklAdmin(session), teacherCode]);
        if (result.rowCount === 0) {
          return send(req, res, 403, { ok: false, error: "Jurnal tidak ditemukan atau bukan milik siswa bimbingan Anda." });
        }
        return send(req, res, 200, { ok: true, message: "Logbook updated successfully" });
      } catch (err) {
        return sendDatabaseError(req, res, err);
      }
    }
    const logbookIdMatch = url.pathname.match(/^\/api\/pkl\/logbooks\/(\d+)$/);
    if (req.method === "DELETE" && logbookIdMatch) {
      const session = requireAuthenticated(req, res);
      if (!session) return;
      const id = parseInt(logbookIdMatch[1], 10);
      try {
        if (String(session.role || '').toLowerCase() === "siswa") {
          const nis = session.id || session.username;
          const checkRes = await dbPool.query("SELECT student_nis, status FROM pkl_logbooks WHERE id = $1", [id]);
          if (checkRes.rows.length === 0) return send(req, res, 404, { ok: false, error: "Logbook tidak ditemukan" });
          if (String(checkRes.rows[0].student_nis) !== String(nis)) {
            return send(req, res, 403, { ok: false, error: "Anda tidak berhak menghapus logbook siswa lain" });
          }
          if (checkRes.rows[0].status === 'approved') {
            return send(req, res, 400, { ok: false, error: "Logbook yang telah disetujui guru tidak dapat dihapus" });
          }
        } else if (!isPklAdmin(session)) {
          return send(req, res, 403, { ok: false, error: "Hanya pengelola PKL yang dapat menghapus jurnal siswa." });
        }
        await dbPool.query("DELETE FROM pkl_logbooks WHERE id = $1", [id]);
        return send(req, res, 200, { ok: true, message: "Logbook berhasil dihapus" });
      } catch (err) {
        return sendDatabaseError(req, res, err);
      }
    }
    if (req.method === "GET" && url.pathname === "/api/pkl/submissions") {
      const session = requireAuthenticated(req, res);
      if (!session) return;
      if (!isPklAdmin(session)) {
        return send(req, res, 403, { ok: false, error: "Akses daftar pengajuan global ditolak." });
      }
      try {
        const result = await dbPool.query("SELECT * FROM pkl_submissions ORDER BY created_at DESC");
        return send(req, res, 200, { ok: true, data: result.rows });
      } catch (err) {
        if (err.code === '42P01') return send(req, res, 200, { ok: true, data: [] });
        return sendDatabaseError(req, res, err);
      }
    }
    if (req.method === "POST" && url.pathname === "/api/pkl/surat-pengantar") {
      const session = requireAuthenticated(req, res);
      if (!session) return;
      const isStudent = String(session.role || '').toLowerCase() === 'siswa';
      if (!isStudent && !isPklAdmin(session)) {
        return send(req, res, 403, { ok: false, error: "Hanya siswa atau pengelola PKL yang dapat membuat surat pengantar." });
      }
      try {
        const body = await readJsonBody(req);
        const { pt_name, pt_address, students } = body;
        const companyName = String(pt_name || '').trim();
        const companyAddress = String(pt_address || '').trim();
        const requestedNis = [...new Set((Array.isArray(students) ? students : [])
          .map(item => String(item?.nis || '').trim())
          .filter(Boolean))];
        if (companyName.length < 2 || companyName.length > 200 || companyAddress.length < 5 || companyAddress.length > 500 || requestedNis.length === 0 || requestedNis.length > 20) {
          return send(req, res, 400, { ok: false, error: "Data tidak lengkap" });
        }

        const masterResult = await dbPool.query(
          `SELECT COALESCE(NULLIF(payload->>'nis', ''), id) AS nis,
                  COALESCE(payload->>'name', payload->>'nama', '') AS nama,
                  COALESCE(payload->>'class_name', payload->>'kelas', '') AS kelas,
                  COALESCE(payload->>'nisn', '') AS nisn
           FROM mst_students
           WHERE id = ANY($1::text[]) OR payload->>'nis' = ANY($1::text[])`,
          [requestedNis]
        );
        const verifiedStudents = masterResult.rows;
        if (verifiedStudents.length !== requestedNis.length) {
          return send(req, res, 400, { ok: false, error: "Salah satu NIS tidak ditemukan di master siswa." });
        }
        const creatorNis = String(session.id || session.username || '').trim();
        if (isStudent) {
          const creator = verifiedStudents.find(item => String(item.nis) === creatorNis);
          if (!creator) {
            return send(req, res, 403, { ok: false, error: "Pengajuan wajib menyertakan siswa yang sedang login." });
          }
          if (verifiedStudents.some(item => String(item.kelas || '').trim() !== String(creator.kelas || '').trim())) {
            return send(req, res, 403, { ok: false, error: "Pengajuan kelompok hanya dapat berisi siswa dari kelas yang sama." });
          }
        }

        const client = await dbPool.connect();
        let surat_id;
        try {
          await client.query('BEGIN');
          const locRes = await client.query(
            "INSERT INTO pkl_locations (nama_perusahaan, alamat, status, verified, submitted_by) VALUES ($1, $2, 'pending', false, $3) RETURNING id",
            [companyName, companyAddress, isStudent ? 'siswa' : 'admin']
          );
          const location_id = locRes.rows[0].id;
          const suratRes = await client.query(
            "INSERT INTO pkl_surat_pengantar (location_id, pt_name_temp, created_by_nis) VALUES ($1, $2, $3) RETURNING id",
            [location_id, companyName, creatorNis]
          );
          surat_id = suratRes.rows[0].id;
          for (const student of verifiedStudents) {
            await client.query(
              "INSERT INTO pkl_surat_pengantar_students (surat_id, nis, nama, kelas, nisn) VALUES ($1, $2, $3, $4, $5)",
              [surat_id, student.nis, student.nama, student.kelas, student.nisn]
            );
          }
          await client.query('COMMIT');
        } catch (error) {
          await client.query('ROLLBACK');
          throw error;
        } finally {
          client.release();
        }
        send(req, res, 200, { ok: true, message: "Pengajuan berhasil", surat_id });
      } catch (err) { sendDatabaseError(req, res, err); }
      return;
    }
    if (req.method === "GET" && url.pathname === "/api/pkl/surat-pengantar") {
      const session = requireAuthenticated(req, res);
      if (!session) return;
      const isStudent = String(session.role || '').toLowerCase() === 'siswa';
      if (!isStudent && !isPklAdmin(session)) {
        return send(req, res, 403, { ok: false, error: "Akses daftar surat pengantar ditolak." });
      }
      try {
        let query = `
          SELECT s.*, l.nama_perusahaan, l.alamat as pt_address 
          FROM pkl_surat_pengantar s
          LEFT JOIN pkl_locations l ON s.location_id = l.id
        `;
        const params = [];
        if (isStudent) {
          query += ` WHERE s.created_by_nis = $1
            OR EXISTS (
              SELECT 1 FROM pkl_surat_pengantar_students member
              WHERE member.surat_id = s.id AND member.nis = $1
            )
            ORDER BY s.created_at DESC`;
          params.push(session.id || session.username);
        } else {
          query += ` ORDER BY s.created_at DESC`;
        }
        const { rows } = await dbPool.query(query, params);
        
        for (const r of rows) {
          const studentsRes = await dbPool.query("SELECT * FROM pkl_surat_pengantar_students WHERE surat_id = $1", [r.id]);
          r.students = studentsRes.rows;
        }
        send(req, res, 200, { ok: true, data: rows });
      } catch (err) { sendDatabaseError(req, res, err); }
      return;
    }
    if (req.method === "PUT" && url.pathname.startsWith("/api/pkl/surat-pengantar/") && url.pathname.endsWith("/acc")) {
      const session = requireAuthenticated(req, res);
      if (!session) return;
      if (!isPklAdmin(session)) {
        return send(req, res, 403, { ok: false, error: "Hanya HUBIN yang bisa ACC" });
      }
      try {
        const id = url.pathname.split("/")[4];
        const body = await readJsonBody(req);
        await dbPool.query(
          "UPDATE pkl_surat_pengantar SET status = 'acc_hubin', nomor_surat = $1 WHERE id = $2",
          [body.nomor_surat || "", id]
        );
        send(req, res, 200, { ok: true, message: "Surat berhasil di-ACC" });
      } catch (err) { sendDatabaseError(req, res, err); }
      return;
    }
    if (req.method === "PUT" && url.pathname.startsWith("/api/pkl/surat-pengantar/") && url.pathname.endsWith("/stempel")) {
      const session = requireAuthenticated(req, res);
      if (!session) return;
      if (!isPklAdmin(session)) {
        return send(req, res, 403, { ok: false, error: "Hanya HUBIN yang bisa Validasi Stempel" });
      }
      try {
        const id = url.pathname.split("/")[4];
        await dbPool.query(
          "UPDATE pkl_surat_pengantar SET status = 'stempel_selesai' WHERE id = $1",
          [id]
        );
        send(req, res, 200, { ok: true, message: "Validasi Stempel berhasil" });
      } catch (err) { sendDatabaseError(req, res, err); }
      return;
    }
    if (req.method === "POST" && url.pathname === "/api/pkl/konfirmasi") {
      const session = requireAuthenticated(req, res);
      if (!session) return;
      if (session.role !== "siswa") return send(req, res, 403, { ok: false, error: "Hanya siswa" });
      try {
        const nis = session.id || session.username;
        const placement = await dbPool.query(
          `SELECT ps.nis
           FROM pkl_students ps
           JOIN pkl_locations loc ON loc.id = ps.location_id
           WHERE ps.nis = $1
             AND loc.verified = true
             AND loc.status = 'aktif'
             AND ps.start_date IS NOT NULL
             AND ps.end_date IS NOT NULL
           LIMIT 1`,
          [nis]
        );
        if (placement.rowCount === 0) {
          return send(req, res, 400, { ok: false, error: "Penempatan, lokasi, dan periode PKL harus ditetapkan serta diverifikasi Hubin." });
        }
        send(req, res, 200, { ok: true, message: "Data penempatan PKL telah terverifikasi." });
      } catch (err) { sendDatabaseError(req, res, err); }
      return;
    }
    if (req.method === "POST" && url.pathname === "/api/pkl/mutasi") {
      const session = requireAuthenticated(req, res);
      if (!session) return;
      if (String(session.role || '').toLowerCase() !== "siswa") return send(req, res, 403, { ok: false, error: "Hanya siswa" });
      try {
        const body = await readJsonBody(req);
        const newPtName = String(body.new_pt_name || '').trim();
        const alasan = String(body.alasan || '').trim();
        const nis = String(session.id || session.username || '').trim();
        if (!nis || newPtName.length < 2 || newPtName.length > 200 || alasan.length < 10 || alasan.length > 1000) {
          return send(req, res, 400, { ok: false, error: "Nama perusahaan dan alasan mutasi tidak valid." });
        }
        
        const [studentRes, pendingRes] = await Promise.all([
          dbPool.query("SELECT location_id FROM pkl_students WHERE nis = $1 AND LOWER(COALESCE(status, '')) IN ('aktif', 'active')", [nis]),
          dbPool.query("SELECT id FROM pkl_mutasi WHERE nis = $1 AND COALESCE(final_status, 'pending') = 'pending' LIMIT 1", [nis])
        ]);
        if (studentRes.rows.length === 0 || !studentRes.rows[0].location_id) {
          return send(req, res, 400, { ok: false, error: "Mutasi hanya dapat diajukan dari penempatan PKL yang aktif." });
        }
        if (pendingRes.rows.length > 0) {
          return send(req, res, 409, { ok: false, error: "Pengajuan mutasi sebelumnya masih menunggu persetujuan." });
        }
        const old_location_id = studentRes.rows[0].location_id;

        const client = await dbPool.connect();
        try {
          await client.query('BEGIN');
          const locRes = await client.query(
            "INSERT INTO pkl_locations (nama_perusahaan, status, verified, submitted_by) VALUES ($1, 'pending', false, 'siswa') RETURNING id",
            [newPtName]
          );
          await client.query(
            "INSERT INTO pkl_mutasi (nis, old_location_id, new_location_id, new_pt_name_temp, alasan) VALUES ($1, $2, $3, $4, $5)",
            [nis, old_location_id, locRes.rows[0].id, newPtName, alasan]
          );
          await client.query('COMMIT');
        } catch (error) {
          await client.query('ROLLBACK');
          throw error;
        } finally {
          client.release();
        }
        send(req, res, 200, { ok: true, message: "Pengajuan pindah berhasil dikirim" });
      } catch (err) { sendDatabaseError(req, res, err); }
      return;
    }
    if (req.method === "GET" && url.pathname === "/api/pkl/mutasi") {
      const session = requireAuthenticated(req, res);
      if (!session) return;
      const role = String(session.role || '').toLowerCase();
      const isStudent = role === 'siswa';
      const canReview = isPklAdmin(session) || ['kaprog', 'walas', 'guru', 'teacher', 'pembimbing'].includes(role);
      if (!isStudent && !canReview) {
        return send(req, res, 403, { ok: false, error: "Akses daftar mutasi PKL ditolak." });
      }
      try {
        let query = `
          SELECT m.*, l_old.nama_perusahaan as old_pt_name, l_new.nama_perusahaan as new_pt_name
          FROM pkl_mutasi m
          LEFT JOIN pkl_locations l_old ON m.old_location_id = l_old.id
          LEFT JOIN pkl_locations l_new ON m.new_location_id = l_new.id
        `;
        const params = [];
        if (isStudent) {
          query += ` WHERE m.nis = $1 ORDER BY m.created_at DESC`;
          params.push(session.id || session.username);
        } else {
          query += ` ORDER BY m.created_at DESC`;
        }
        const { rows } = await dbPool.query(query, params);
        
        let masterStudents = [];
        try {
          const sRes = await dbPool.query('SELECT payload FROM mst_students');
          masterStudents = sRes.rows.map(r => r.payload);
        } catch(e) {}
        
        for (const r of rows) {
           const studentInfo = masterStudents.find(s => s.nis === r.nis);
           if (studentInfo) {
              r.student_name = studentInfo.name;
              r.class_name = studentInfo.class_name;
           } else {
              r.student_name = "Unknown";
              r.class_name = "-";
           }
        }

        send(req, res, 200, { ok: true, data: rows });
      } catch (err) { sendDatabaseError(req, res, err); }
      return;
    }
    if (req.method === "PUT" && url.pathname.startsWith("/api/pkl/mutasi/") && url.pathname.endsWith("/acc")) {
      const session = requireAuthenticated(req, res);
      if (!session) return;
      try {
        const id = url.pathname.split("/")[4];
        const body = await readJsonBody(req);
        const { status } = body;
        const role = String(session.role || '').toLowerCase();
        if (!['acc', 'rejected'].includes(status)) {
          return send(req, res, 400, { ok: false, error: "Status persetujuan tidak valid." });
        }
        
        let updateField = "";
        let isFinal = false;

        if (isPklAdmin(session)) {
          updateField = "acc_hubin";
          isFinal = true; 
        } else if (role === "kaprog") {
          updateField = "acc_kaprog";
        } else if (role === "walas") {
          updateField = "acc_walas";
        } else if (['guru', 'teacher', 'pembimbing'].includes(role)) {
          updateField = "acc_pembimbing";
        } else {
          return send(req, res, 403, { ok: false, error: "Role Anda tidak berwenang memproses mutasi PKL." });
        }

        const currentRes = await dbPool.query("SELECT * FROM pkl_mutasi WHERE id = $1", [id]);
        if (currentRes.rows.length === 0) return send(req, res, 404, { ok: false, error: "Tidak ditemukan" });
        const m = currentRes.rows[0];

        if (['guru', 'teacher', 'pembimbing'].includes(role)) {
          const teacherCode = String(session.code || session.id || session.username || '').trim();
          const assignment = await dbPool.query(
            "SELECT 1 FROM pkl_students WHERE nis = $1 AND teacher_code = $2 LIMIT 1",
            [m.nis, teacherCode]
          );
          if (assignment.rowCount === 0) {
            return send(req, res, 403, { ok: false, error: "Guru hanya dapat memproses mutasi siswa bimbingannya." });
          }
        } else if (role === 'walas') {
          const className = String(session.class_name || session.kelas || '').trim();
          const classScope = className && await dbPool.query(
            "SELECT 1 FROM mst_students WHERE (id = $1 OR payload->>'nis' = $1) AND COALESCE(payload->>'class_name', payload->>'kelas', '') = $2 LIMIT 1",
            [m.nis, className]
          );
          if (!classScope || classScope.rowCount === 0) {
            return send(req, res, 403, { ok: false, error: "Wali kelas hanya dapat memproses mutasi siswa pada kelasnya." });
          }
        } else if (role === 'kaprog') {
          const major = String(session.jurusan || session.major || '').trim();
          const majorScope = major && await dbPool.query(
            "SELECT 1 FROM mst_students WHERE (id = $1 OR payload->>'nis' = $1) AND COALESCE(payload->>'jurusan', payload->>'major', '') = $2 LIMIT 1",
            [m.nis, major]
          );
          if (!majorScope || majorScope.rowCount === 0) {
            return send(req, res, 403, { ok: false, error: "Kaprog hanya dapat memproses mutasi siswa pada jurusannya." });
          }
        }

        let finalStatus = m.final_status;
        if (isFinal) {
           finalStatus = status;
        }

        const client = await dbPool.connect();
        try {
          await client.query('BEGIN');
          await client.query(
            `UPDATE pkl_mutasi SET ${updateField} = $1, final_status = $2 WHERE id = $3`,
            [status, finalStatus, id]
          );

          if (isFinal && status === 'acc' && m.new_location_id) {
            await client.query(
              `WITH approved_location AS (
                 UPDATE pkl_locations
                 SET verified = true, status = 'aktif'
                 WHERE id = $2
                 RETURNING id
               )
               INSERT INTO pkl_students (nis, location_id, status)
               SELECT $1, id, 'aktif' FROM approved_location
               ON CONFLICT (nis) DO UPDATE
               SET location_id = EXCLUDED.location_id, status = 'aktif'`,
              [m.nis, m.new_location_id]
            );
          }
          await client.query('COMMIT');
        } catch (error) {
          await client.query('ROLLBACK');
          throw error;
        } finally {
          client.release();
        }

        send(req, res, 200, { ok: true, message: "Berhasil update status" });
      } catch (err) { sendDatabaseError(req, res, err); }
      return;
    }
    if (req.method === "DELETE" && url.pathname.startsWith("/api/pkl/surat-pengantar/")) {
      const session = requireAuthenticated(req, res);
      if (!session) return;
      if (!isPklAdmin(session)) return send(req, res, 403, { ok: false, error: "Hanya admin/hubin" });
      // BUG-NEW: parseInt tanpa radix bisa menghasilkan octal pada beberapa engine
      const id = parseInt(url.pathname.split("/").pop(), 10);
      if (isNaN(id) || id <= 0) return send(req, res, 400, { ok: false, error: "ID tidak valid." });
      try {
        await dbPool.query("DELETE FROM pkl_surat_pengantar WHERE id = $1", [id]);
        send(req, res, 200, { ok: true, message: "Deleted successfully" });
      } catch (err) {
        sendDatabaseError(req, res, err);
      }
      return;
    }
    if (req.method === "DELETE" && url.pathname.startsWith("/api/pkl/mutasi/")) {
      const session = requireAuthenticated(req, res);
      if (!session) return;
      if (!isPklAdmin(session)) return send(req, res, 403, { ok: false, error: "Hanya admin/hubin" });
      // BUG-NEW: parseInt tanpa radix bisa menghasilkan octal pada beberapa engine
      const id = parseInt(url.pathname.split("/").pop(), 10);
      if (isNaN(id) || id <= 0) return send(req, res, 400, { ok: false, error: "ID tidak valid." });
      try {
        await dbPool.query("DELETE FROM pkl_mutasi WHERE id = $1", [id]);
        send(req, res, 200, { ok: true, message: "Deleted successfully" });
      } catch (err) {
        sendDatabaseError(req, res, err);
      }
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/pkl/kunjungan-guru") {
      const session = requireAuthenticated(req, res);
      if (!session) return;
      const role = String(session.role || '').toLowerCase();
      if (!['guru', 'teacher', 'pembimbing'].includes(role)) {
        return send(req, res, 403, { ok: false, error: "Hanya guru pembimbing yang dapat mencatat kunjungan PKL." });
      }
      try {
        const body = await readJsonBody(req);
        // B5-SEC-B: teacher_code WAJIB diambil dari session (server-side), BUKAN dari body.
        // Frontend mengirim body.teacher_code tapi server mengabaikannya untuk mencegah
        // pemalsuan identitas (guru A mengklaim kunjungan sebagai guru B).
        const teacherCode = String(session.code || session.id || session.username || '').trim();
        const locationId = Number(body.location_id);
        const latitude = Number(body.lat);
        const longitude = Number(body.lng);
        const notes = String(body.notes || '').trim();
        const photo = String(body.photo || '');
        if (!teacherCode || !Number.isInteger(locationId) || locationId <= 0
          || !Number.isFinite(latitude) || latitude < -90 || latitude > 90
          || !Number.isFinite(longitude) || longitude < -180 || longitude > 180
          || notes.length > 2000
          || (photo && (!/^data:image\/(?:jpeg|jpg|png|webp);base64,/i.test(photo) || photo.length > 7_000_000))) {
          return send(req, res, 400, { ok: false, error: "Data kunjungan, koordinat, atau foto tidak valid." });
        }

        const assignment = await dbPool.query(
          `SELECT loc.nama_perusahaan, loc.lat, loc.lng
           FROM pkl_students ps
           JOIN pkl_locations loc ON loc.id = ps.location_id
           WHERE ps.teacher_code = $1 AND ps.location_id = $2
             AND LOWER(COALESCE(ps.status, '')) IN ('aktif', 'active')
           LIMIT 1`,
          [teacherCode, locationId]
        );
        if (assignment.rowCount === 0) {
          return send(req, res, 403, { ok: false, error: "Lokasi bukan bagian dari penugasan PKL guru ini." });
        }
        const company = assignment.rows[0];
        const companyLat = Number(company.lat);
        const companyLng = Number(company.lng);
        if (!Number.isFinite(companyLat) || !Number.isFinite(companyLng)) {
          return send(req, res, 400, { ok: false, error: "Koordinat perusahaan belum dikonfigurasi." });
        }
        const toRad = value => (value * Math.PI) / 180;
        const deltaLat = toRad(companyLat - latitude);
        const deltaLng = toRad(companyLng - longitude);
        const haversine = Math.sin(deltaLat / 2) ** 2
          + Math.cos(toRad(latitude)) * Math.cos(toRad(companyLat)) * Math.sin(deltaLng / 2) ** 2;
        const distanceMeters = Math.round(6371e3 * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine)));
        const settingsResult = await dbPool.query("SELECT data FROM app_data WHERE store_key = 'pkl_settings' LIMIT 1").catch(() => ({ rows: [] }));
        const settings = settingsResult.rows?.[0]?.data
          ? (typeof settingsResult.rows[0].data === 'string' ? JSON.parse(settingsResult.rows[0].data) : settingsResult.rows[0].data)
          : {};
        const allowedRadius = Math.max(10, Number(settings.visitRadiusMeters || settings.radiusMeters) || 150);
        const isValidRadius = distanceMeters <= allowedRadius;

        await dbPool.query(`
          INSERT INTO pkl_kunjungan_guru (teacher_code, location_id, nama_perusahaan, lat, lng, distance_meters, is_valid_radius, photo, notes)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        `, [
          teacherCode,
          locationId,
          company.nama_perusahaan,
          latitude,
          longitude,
          distanceMeters,
          isValidRadius,
          photo,
          notes
        ]);

        return send(req, res, 200, {
          ok: true,
          data: { distance_meters: distanceMeters, is_valid_radius: isValidRadius, allowed_radius: allowedRadius },
          message: "Kunjungan guru pembimbing berhasil dicatat ke sistem!"
        });
      } catch (err) {
        return sendDatabaseError(req, res, err);
      }
    }

    if (req.method === "GET" && url.pathname === "/api/pkl/kunjungan-guru") {
      const session = requireAuthenticated(req, res);
      if (!session) return;
      const role = String(session.role || '').toLowerCase();
      const isTeacher = ['guru', 'teacher', 'pembimbing'].includes(role);
      if (!isTeacher && !isPklAdmin(session)) {
        return send(req, res, 403, { ok: false, error: "Akses riwayat kunjungan PKL ditolak." });
      }
      try {
        const teacherCode = String(session.code || session.id || session.username || '').trim();
        const { rows } = isTeacher
          ? await dbPool.query(
            "SELECT * FROM pkl_kunjungan_guru WHERE teacher_code = $1 ORDER BY created_at DESC LIMIT 50",
            [teacherCode]
          )
          : await dbPool.query("SELECT * FROM pkl_kunjungan_guru ORDER BY created_at DESC LIMIT 50");
        return send(req, res, 200, { ok: true, data: rows });
      } catch (err) {
        return sendDatabaseError(req, res, err);
      }
    }

  return false;
}
