import { generateStudentCardToken } from '../utils/studentCardSecurity.mjs';

export async function handleStudentRoutes(req, res, url, ctx) {
  const { dbPool, send, requireAuthenticated, readJsonBody, normalizeServerRole, sendDatabaseError } = ctx;

  if (url.pathname === '/api/students' && req.method === 'GET') {
    const session = requireAuthenticated(req, res);
    if (!session) return true;
    if (String(session.role || '').trim().toLowerCase() === 'siswa') {
      send(req, res, 403, { ok: false, error: 'Daftar siswa hanya tersedia untuk petugas.' });
      return true;
    }
    try {
      const page = Number(url.searchParams.get('page') || 1);
      const limit = Number(url.searchParams.get('limit') || 50);
      if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(limit) ||
          limit < 1 || limit > 500 || !Number.isSafeInteger((page - 1) * limit)) {
        send(req, res, 400, { ok: false, error: 'Page harus positif dan limit antara 1–500.' });
        return true;
      }
      const search = url.searchParams.get('search') || '';
      const offset = (page - 1) * limit;

      let query = 'SELECT payload FROM mst_students';
      let countQuery = 'SELECT COUNT(*) as total FROM mst_students';
      const params = [];
      
      const filterClass = url.searchParams.get('class_name');
      
      if (search) {
        query += ' WHERE (payload->>\'name\' ILIKE $1 OR payload->>\'nis\' ILIKE $1 OR payload->>\'nik\' ILIKE $1)';
        countQuery += ' WHERE (payload->>\'name\' ILIKE $1 OR payload->>\'nis\' ILIKE $1 OR payload->>\'nik\' ILIKE $1)';
        params.push(`%${search}%`);
      }

      if (filterClass && filterClass !== 'Semua') {
        const classFilterStr = `payload->>'class_name' = $${params.length + 1}`;
        if (params.length === 0) {
          query += ` WHERE ${classFilterStr}`;
          countQuery += ` WHERE ${classFilterStr}`;
        } else {
          query += ` AND ${classFilterStr}`;
          countQuery += ` AND ${classFilterStr}`;
        }
        params.push(filterClass);
      }

      query += ` ORDER BY id ASC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
      
      const [countResult, rowsResult] = await Promise.all([
        dbPool.query(countQuery, params),
        dbPool.query(query, [...params, limit, offset])
      ]);

      const total = parseInt(countResult.rows[0].total, 10);
      const students = rowsResult.rows.map(r => {
         const p = r.payload;
         if (p && p.password) delete p.password;
         if (p) delete p.card_token;
         return p;
      });

      send(req, res, 200, {
        ok: true,
        data: students,
        meta: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit)
        }
      });
    } catch (e) {
      console.error('Failed to fetch students:', e);
      sendDatabaseError(req, res, e);
    }
    return true;
  }

  // Handle saving multiple students (e.g., from DataSiswa page)
  if (url.pathname === '/api/students/save' && req.method === 'POST') {
    const session = requireAuthenticated(req, res);
    if (!session) return true;
    const sRole = normalizeServerRole(session.role);
    const isWaka = sRole === 'waka' || String(session.role || '').toLowerCase().startsWith('waka');
    const isCustom = sRole.startsWith('custom_') || String(session.role || '').toLowerCase().startsWith('custom_');
    const subrole = String(session?.subrole || "").toLowerCase();
    const division = String(session?.division || "").toLowerCase();
    const isKesiswaan = Boolean(session?.isKesiswaan) ||
      ['kesiswaan', 'waka_kesiswaan', 'sekretaris_kesiswaan', 'anggota_kesiswaan', 'pembina_osis', 'sekretaris_osis', 'bpbk'].includes(subrole) ||
      subrole.includes('kesiswaan') || division === 'kesiswaan';
    const isSuperOrAdmin = Boolean(session?.isSuperAdmin) || Boolean(session?.isAdmin);
    if (!['admin', 'superadmin', 'tu', 'kepsek'].includes(sRole) && !isWaka && !isCustom && !isKesiswaan && !isSuperOrAdmin) {
      send(req, res, 403, { ok: false, error: 'Hanya admin, waka, atau TU yang dapat menyimpan data siswa' });
      return true;
    }

    try {
      let body;
      try {
        body = await readJsonBody(req);
      } catch (err) {
        send(req, res, 400, { ok: false, error: 'Invalid JSON body' });
        return true;
      }

      const students = body.students || [];
      if (!Array.isArray(students)) {
        send(req, res, 400, { ok: false, error: 'students must be an array' });
        return true;
      }

      const client = await dbPool.connect();
      try {
        await client.query('BEGIN');
        
        // Fetch existing credentials & photos BEFORE any write (preserve them)
        const oldDataResult = await client.query(
          "SELECT payload->>'nis' as nis, payload->>'password' as password, payload->'hasChangedPassword' as has_changed, payload->>'passwordChangedAt' as changed_at, payload->'mustChangePassword' as must_change, payload->>'photo' as photo, payload->'isActive' as is_active, payload->>'status' as status FROM mst_students WHERE payload IS NOT NULL"
        );
        const dbStudentMap = new Map();
        for (const row of oldDataResult.rows) {
          if (row.nis) {
            dbStudentMap.set(row.nis.toLowerCase().trim(), {
              password: row.password,
              hasChangedPassword: row.has_changed,
              passwordChangedAt: row.changed_at,
              mustChangePassword: row.must_change,
              photo: row.photo,
              isActive: row.is_active,
              status: row.status,
            });
          }
        }
        const isStrictAdmin = ['admin', 'superadmin'].includes(sRole) || isSuperOrAdmin;
        const deactivatedNisList = [];

        // Deduplicate dan bangun daftar ID yang akan disimpan
        const uniqueItems = [];
        const seenIds = new Set();
        const incomingIds = [];

        for (const item of students) {
          if (!item) continue;
          const nis = String(item.nis || '').trim();
          const normalizedId = nis.toLowerCase();
          if (!normalizedId || seenIds.has(normalizedId)) continue;
          
          const oldData = dbStudentMap.get(normalizedId);
          // Non-admin dilarang mengubah kredensial sandi siswa lewat /api/students/save
          if (!isStrictAdmin) {
            if (oldData) {
              item.password = oldData.password;
              if (oldData.hasChangedPassword !== null && oldData.hasChangedPassword !== undefined) item.hasChangedPassword = oldData.hasChangedPassword;
              if (oldData.passwordChangedAt) item.passwordChangedAt = oldData.passwordChangedAt;
              if (oldData.mustChangePassword !== null && oldData.mustChangePassword !== undefined) item.mustChangePassword = oldData.mustChangePassword;
            } else {
              delete item.password;
              delete item.hasChangedPassword;
              delete item.passwordChangedAt;
              delete item.mustChangePassword;
            }
          } else if (!item.password && oldData?.password) {
            item.password = oldData.password;
          }
          if (item.isActive === false || String(item.status || '').trim().toLowerCase() === 'nonaktif') {
            deactivatedNisList.push(nis);
          }
          // Restore photo lama jika tidak dikirim dari client
          if (!item.photo && oldData?.photo) {
            item.photo = oldData.photo;
          }

          seenIds.add(normalizedId);
          incomingIds.push(normalizedId);
          uniqueItems.push({ rowId: normalizedId, val: item });
        }

        // UPSERT: INSERT jika baru, UPDATE jika sudah ada (tabel tidak pernah kosong sesaat)
        const chunkSize = 500;
        for (let i = 0; i < uniqueItems.length; i += chunkSize) {
          const chunk = uniqueItems.slice(i, i + chunkSize);
          const values = [];
          const params = [];
          let paramIdx = 1;
          chunk.forEach(({ rowId, val }) => {
            values.push(`($${paramIdx}, $${paramIdx + 1})`);
            params.push(rowId, JSON.stringify(val));
            paramIdx += 2;
          });
          if (values.length > 0) {
            await client.query(
              `INSERT INTO mst_students (id, payload) VALUES ${values.join(', ')}
               ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload`,
              params
            );
          }
        }

        // Hapus secara selektif: hanya siswa yang sudah tidak ada di daftar baru
        // BUG-10 FIX: Gunakan LOWER() di sisi database agar penghapusan case-insensitive
        // (misal: id 'NIS001' di DB tidak salah-dihapus karena incomingIds berisi 'nis001')
        if (incomingIds.length > 0) {
          const placeholders = incomingIds.map((_, i) => `$${i + 1}`).join(', ');
          await client.query(`DELETE FROM mst_students WHERE LOWER(id) NOT IN (${placeholders})`, incomingIds);
        } else {
          // Jika daftar kosong (misal: reset total), baru hapus semua
          await client.query('DELETE FROM mst_students');
        }

        await client.query('COMMIT');
        // Cabut sesi aktif untuk siswa yang dinonaktifkan atau dihapus
        if (typeof ctx.revokeSessionsByTarget === 'function') {
          const incomingSet = new Set(incomingIds);
          for (const oldNis of dbStudentMap.keys()) {
            if (!incomingSet.has(oldNis)) deactivatedNisList.push(oldNis);
          }
          for (const targetNis of new Set(deactivatedNisList)) {
            await ctx.revokeSessionsByTarget({ username: String(targetNis) }).catch(() => {});
          }
        }
        send(req, res, 200, { ok: true, message: 'Data siswa berhasil disimpan' });
      } catch (e) {
        await client.query('ROLLBACK');
        console.error('Failed to save students:', e);
        send(req, res, 500, { ok: false, error: 'Database error while saving students' });
      } finally {
        client.release();
      }
    } catch (e) {
      console.error(e);
      sendDatabaseError(req, res, e);
    }
    return true;
  }

  // Handle saving single student photo (from KartuPelajar or DataSiswa)
  if (url.pathname === '/api/students/photo' && req.method === 'POST') {
    const session = requireAuthenticated(req, res);
    if (!session) return true;

    try {
      const body = await readJsonBody(req);
      const { nis, photo } = body;
      if (!nis) {
        send(req, res, 400, { ok: false, error: 'NIS wajib disertakan' });
        return true;
      }

      const cleanNis = String(nis).trim();
      const sessionRole = typeof normalizeServerRole === 'function'
        ? normalizeServerRole(session.role)
        : String(session?.role || '').trim().toLowerCase();
      if (sessionRole === 'siswa') {
        const myNis = String(session?.id || session?.username || '').trim();
        if (!myNis || myNis.toLowerCase() !== cleanNis.toLowerCase()) {
          send(req, res, 403, { ok: false, error: 'Siswa hanya dapat memperbarui foto profil milik sendiri.' });
          return true;
        }
      } else if (!['admin', 'superadmin', 'tu'].includes(sessionRole) && !Boolean(session?.isSuperAdmin) && !Boolean(session?.isAdmin)) {
        send(req, res, 403, { ok: false, error: 'Hanya Admin dan Tata Usaha yang dapat memperbarui foto siswa lain.' });
        return true;
      }
      if (photo !== undefined && photo !== null && photo !== '') {
        if (typeof photo !== 'string' || photo.length > 2_000_000) {
          send(req, res, 400, { ok: false, error: 'Format atau ukuran foto tidak valid (maksimal 2MB).' });
          return true;
        }
        const trimmedPhoto = photo.trim();
        const isSafeRaster = /^data:image\/(?:jpeg|jpg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/i.test(trimmedPhoto);
        const isLocalStatic = /^\/[a-zA-Z0-9._/-]+$/.test(trimmedPhoto) && !trimmedPhoto.includes('..');
        if (!isSafeRaster && !isLocalStatic) {
          send(req, res, 400, { ok: false, error: 'Foto harus berupa gambar JPG/PNG/WebP yang valid.' });
          return true;
        }
      }

      const normalizedId = cleanNis.toLowerCase();

      // Update in mst_students
      // BUG-03 FIX: Tambahkan RETURNING payload agar updateRes.rows.length bisa dievaluasi
      // dengan benar dan query fallback tidak selalu dieksekusi dua kali.
      const updateRes = await dbPool.query(
        `UPDATE mst_students 
         SET payload = jsonb_set(payload, '{photo}', to_jsonb($1::text), true)
         WHERE id = $2 OR payload->>'nis' = $2
         RETURNING payload`,
        [photo || '', cleanNis]
      );

      // Hanya jalankan fallback jika query pertama tidak menemukan record apapun
      if (updateRes.rows.length === 0) {
        await dbPool.query(
          `UPDATE mst_students 
           SET payload = jsonb_set(payload, '{photo}', to_jsonb($1::text), true)
           WHERE id = $2`,
          [photo || '', normalizedId]
        );
      }

      send(req, res, 200, { ok: true, message: 'Foto siswa berhasil disimpan ke database', nis: cleanNis });
    } catch (err) {
      console.error('Failed to save student photo:', err);
      sendDatabaseError(req, res, err);
    }
    return true;
  }

  // Handle bulk student photos upload
  if (url.pathname === '/api/students/photos/bulk' && req.method === 'POST') {
    const session = requireAuthenticated(req, res);
    if (!session) return true;

    // BUG-D FIX: Cek role — hanya admin/tu yang boleh upload foto massal
    const sessionRole = normalizeServerRole(session.role);
    if (!['admin', 'superadmin', 'tu'].includes(sessionRole) && !Boolean(session?.isSuperAdmin) && !Boolean(session?.isAdmin)) {
      send(req, res, 403, { ok: false, error: 'Hanya Admin dan Tata Usaha yang dapat mengupload foto siswa secara massal.' });
      return true;
    }

    try {
      const body = await readJsonBody(req);
      const photosMap = body.photos || {}; // { [nis]: base64Data }
      const entries = Object.entries(photosMap);

      if (entries.length === 0) {
        send(req, res, 400, { ok: false, error: 'Tidak ada foto yang dikirim' });
        return true;
      }

      const client = await dbPool.connect();
      try {
        await client.query('BEGIN');
        let updatedCount = 0;
        // SEC-13 FIX: Validasi ukuran foto per item — max 2MB per foto (base64 ~2.7MB)
        const MAX_PHOTO_BASE64_LEN = 2 * 1024 * 1024 * 4 / 3; // ~2.7MB base64 untuk 2MB binary

        for (const [nis, photoBase64] of entries) {
          if (!nis || !photoBase64) continue;
          const cleanNis = String(nis).trim();
          // Validasi format raster & panjang base64 (mencegah upload foto raksasa / SVG / URL eksternal)
          if (typeof photoBase64 !== 'string' || photoBase64.length > MAX_PHOTO_BASE64_LEN) {
            console.warn(`[BulkPhotos] Foto untuk NIS ${cleanNis} terlalu besar (${Math.round(String(photoBase64 || '').length / 1024)}KB base64), dilewati.`);
            continue;
          }
          const trimmedBulkPhoto = photoBase64.trim();
          if (!/^data:image\/(?:jpeg|jpg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/i.test(trimmedBulkPhoto)) {
            console.warn(`[BulkPhotos] Format foto untuk NIS ${cleanNis} bukan JPG/PNG/WebP, dilewati.`);
            continue;
          }
          const r = await client.query(
            `UPDATE mst_students 
             SET payload = jsonb_set(payload, '{photo}', to_jsonb($1::text), true)
             WHERE id = $2 OR id = $3 OR payload->>'nis' = $2`,
            [photoBase64, cleanNis, cleanNis.toLowerCase()]
          );
          if (r.rowCount > 0) updatedCount++;
        }

        await client.query('COMMIT');
        send(req, res, 200, { ok: true, message: `${updatedCount} foto siswa berhasil disimpan ke server`, updatedCount });
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    } catch (err) {
      console.error('Failed to bulk save student photos:', err);
      sendDatabaseError(req, res, err);
    }
    return true;
  }

  // Handle getting single student profile (for logged-in student or admin lookup)
  if (url.pathname === '/api/student/profile/ttl' && req.method === 'POST') {
    const session = requireAuthenticated(req, res);
    if (!session) return true;
    if (normalizeServerRole(session.role) !== 'siswa') {
      send(req, res, 403, { ok: false, error: 'Hanya siswa yang dapat mengisi data dirinya.' });
      return true;
    }

    try {
      const body = await readJsonBody(req);
      const tempatLahir = String(body.tempat_lahir || '').trim().replace(/\s+/g, ' ');
      const tanggalLahir = String(body.tanggal_lahir || '').trim();
      const targetNis = String(session.username || session.id || '').trim();
      const parsedDate = /^\d{4}-\d{2}-\d{2}$/.test(tanggalLahir) ? new Date(`${tanggalLahir}T00:00:00Z`) : null;

      if (!targetNis || tempatLahir.length < 2 || tempatLahir.length > 100 || !parsedDate || Number.isNaN(parsedDate.getTime()) || parsedDate > new Date()) {
        send(req, res, 400, { ok: false, error: 'Tempat dan tanggal lahir tidak valid.' });
        return true;
      }

      const tanggalTeks = parsedDate.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
      const ttl = `${tempatLahir}, ${tanggalTeks}`;
      const firstFill = await dbPool.query(
        `UPDATE mst_students
         SET payload = jsonb_set(payload, '{ttl}', to_jsonb($2::text), true)
         WHERE (id = $1 OR payload->>'nis' = $1 OR payload->>'code' = $1)
           AND COALESCE(NULLIF(TRIM(payload->>'ttl'), ''), '-') IN ('-', 'Belum diisi')
         RETURNING payload`,
        [targetNis, ttl]
      );

      if (firstFill.rowCount > 0) {
        send(req, res, 200, { ok: true, mode: 'saved', message: 'Tempat dan tanggal lahir berhasil disimpan.', data: { ttl } });
        return true;
      }

      const studentResult = await dbPool.query(
        "SELECT payload FROM mst_students WHERE id = $1 OR payload->>'nis' = $1 OR payload->>'code' = $1 LIMIT 1",
        [targetNis]
      );
      if (studentResult.rowCount === 0) {
        send(req, res, 404, { ok: false, error: 'Data siswa tidak ditemukan.' });
        return true;
      }
      const student = studentResult.rows[0].payload || {};
      const pendingResult = await dbPool.query(
        `SELECT id FROM student_card_requests
         WHERE nis = $1 AND request_type = 'update_ttl' AND status = 'pending'
         LIMIT 1`,
        [targetNis]
      );
      if (pendingResult.rowCount > 0) {
        send(req, res, 409, { ok: false, error: 'Perubahan tempat/tanggal lahir sebelumnya masih menunggu persetujuan Admin/TU.' });
        return true;
      }

      await dbPool.query(
        `INSERT INTO student_card_requests
          (nis, nama, kelas, alasan, status, requested_by, request_type, proposed_data)
         VALUES ($1, $2, $3, $4, 'pending', $1, 'update_ttl', $5)`,
        [
          targetNis,
          student.name || student.nama || session.name || 'Siswa',
          student.class_name || student.kelas || session.class_name || '-',
          'Permohonan perubahan Tempat/Tanggal Lahir dari Profil Siswa',
          JSON.stringify({ ttl, tempat_lahir: tempatLahir, tanggal_lahir: tanggalLahir })
        ]
      );
      send(req, res, 200, { ok: true, mode: 'requested', message: 'Permohonan perubahan dikirim dan menunggu persetujuan Admin/TU.' });
    } catch (err) {
      sendDatabaseError(req, res, err);
    }
    return true;
  }

  if ((url.pathname === '/api/student/profile' || url.pathname === '/api/students/me') && req.method === 'GET') {
    const session = requireAuthenticated(req, res);
    if (!session) return true;

    try {
      const paramNis = url.searchParams.get('nis');
      // Siswa hanya boleh akses profilnya sendiri, admin/guru/tu boleh akses student manapun lewat ?nis=
      const sessionRole = normalizeServerRole(session.role);
      let targetNis = '';
      if (paramNis && (['admin', 'superadmin', 'guru', 'tu', 'bk'].includes(sessionRole) || Boolean(session?.isSuperAdmin) || Boolean(session?.isAdmin))) {
        targetNis = String(paramNis).trim();
      } else {
        targetNis = String(session.username || session.id || '').trim();
      }

      if (!targetNis) {
        send(req, res, 400, { ok: false, error: 'NIS tidak valid dalam sesi login' });
        return true;
      }

      // Query dari mst_students
      const studentRes = await dbPool.query(
        "SELECT payload FROM mst_students WHERE id = $1 OR id = $2 OR payload->>'nis' = $1 OR payload->>'code' = $1",
        [targetNis, targetNis.toLowerCase()]
      );

      let studentData = null;
      if (studentRes.rows.length > 0) {
        const raw = studentRes.rows[0].payload;
        studentData = typeof raw === 'string' ? JSON.parse(raw) : raw;
      } else {
        // Fallback: cari di app_data main_store
        try {
          const { rows: storeRows } = await dbPool.query(
            "SELECT (data::json)->'students' as students FROM app_data WHERE store_key = 'main_store'"
          );
          const storeStudents = (storeRows.length > 0 && Array.isArray(storeRows[0].students)) ? storeRows[0].students : [];
          studentData = storeStudents.find(s => String(s.nis).trim().toLowerCase() === targetNis.toLowerCase());
        } catch {}
      }

      if (!studentData) {
        send(req, res, 404, { ok: false, error: 'Data siswa tidak ditemukan di master data' });
        return true;
      }

      // Hapus password
      if (studentData.password) delete studentData.password;

      // Token digital hanya untuk siswa pemilik; token cetak diminta terpisah lewat /api/student/card-tokens
      delete studentData.card_token;
      if (sessionRole === 'siswa' && studentData.nis) {
        studentData.card_token = generateStudentCardToken(studentData.nis, 'digital');
      }

      // Sertakan data PKL jika ada
      try {
        const pklRes = await dbPool.query(
          `SELECT p.*, loc.nama_perusahaan as company_name, loc.alamat as company_address,
                  loc.bidang as company_field, loc.telepon as company_phone, loc.lat, loc.lng,
                  COALESCE(t.payload->>'name', t.payload->>'nama', '') as teacher_name
           FROM pkl_students p
           LEFT JOIN pkl_locations loc ON p.location_id = loc.id
           LEFT JOIN mst_teachers t ON (p.teacher_code = t.id OR p.teacher_code = t.payload->>'code')
           WHERE p.nis = $1`,
          [targetNis]
        );
        if (pklRes.rows.length > 0) {
          studentData.pkl = pklRes.rows[0];
        }
      } catch {}

      send(req, res, 200, { ok: true, data: studentData });
    } catch (err) {
      console.error('Failed to get student profile:', err);
      sendDatabaseError(req, res, err);
    }
    return true;
  }

  return false;
}
