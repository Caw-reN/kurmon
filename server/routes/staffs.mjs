import { collectAccountsRequiringRevocation, preserveMasterAccountAccess } from '../utils/masterAccountAccess.mjs';
export async function handleStaffRoutes(req, res, url, ctx) {
  const { dbPool, send, requireAuthenticated, readJsonBody, normalizeServerRole, sendDatabaseError } = ctx;

  if (url.pathname === '/api/staffs' && req.method === 'GET') {
    const session = requireAuthenticated(req, res);
    if (!session) return true;
    if (normalizeServerRole(session.role) === 'siswa') {
      send(req, res, 403, { ok: false, error: 'Akses daftar staf ditolak untuk akun siswa.' });
      return true;
    }
    try {
      const page  = Math.max(1, parseInt(url.searchParams.get('page')  || '1',  10));
      // B3-SEC-D FIX: Cap limit dan offset agar tidak bisa menyebabkan DoS
      const limit  = Math.min(Math.max(1, parseInt(url.searchParams.get('limit') || '50', 10)), 500);
      const search = url.searchParams.get('search') || '';
      const offset = Math.min((page - 1) * limit, 50000);

      let query = 'SELECT payload FROM mst_staffs';
      let countQuery = 'SELECT COUNT(*) as total FROM mst_staffs';
      const params = [];
      
      const filterDivision = url.searchParams.get('division');

      if (search) {
        query += ' WHERE (payload->>\'name\' ILIKE $1 OR payload->>\'code\' ILIKE $1 OR payload->>\'staff_code\' ILIKE $1)';
        countQuery += ' WHERE (payload->>\'name\' ILIKE $1 OR payload->>\'code\' ILIKE $1 OR payload->>\'staff_code\' ILIKE $1)';
        params.push(`%${search}%`);
      }

      if (filterDivision && filterDivision !== 'Semua') {
        const divisionFilterStr = `payload->>'division' = $${params.length + 1}`;
        if (params.length === 0) {
          query += ` WHERE ${divisionFilterStr}`;
          countQuery += ` WHERE ${divisionFilterStr}`;
        } else {
          query += ` AND ${divisionFilterStr}`;
          countQuery += ` AND ${divisionFilterStr}`;
        }
        params.push(filterDivision);
      }

      query += ` ORDER BY id ASC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
      
      const [countResult, rowsResult] = await Promise.all([
        dbPool.query(countQuery, params),
        dbPool.query(query, [...params, limit, offset])
      ]);

      const total = parseInt(countResult.rows[0].total, 10);
      const staffs = rowsResult.rows.map(r => {
         const p = r.payload;
         if (p && p.password) delete p.password;
         return p;
      });

      send(req, res, 200, {
        ok: true,
        data: staffs,
        meta: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit)
        }
      });
    } catch (e) {
      console.error('Failed to fetch staffs:', e);
      sendDatabaseError(req, res, e);
    }
    return true;
  }

  // Handle saving multiple staffs
  if (url.pathname === '/api/staffs/save' && req.method === 'POST') {
    const session = requireAuthenticated(req, res);
    if (!session) return true;
    const sRole = normalizeServerRole(session.role);
    const isWaka = sRole === 'waka' || String(session.role || '').toLowerCase().startsWith('waka');
    const isCustom = sRole.startsWith('custom_') || String(session.role || '').toLowerCase().startsWith('custom_');
    const isSuperOrAdmin = Boolean(session?.isSuperAdmin) || Boolean(session?.isAdmin);
    if (!['admin', 'superadmin', 'tu', 'kepsek'].includes(sRole) && !isWaka && !isCustom && !isSuperOrAdmin) {
      send(req, res, 403, { ok: false, error: 'Hanya admin, waka, atau TU yang dapat menyimpan data staf' });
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

      const staffs = body.staffs || [];
      if (!Array.isArray(staffs)) {
        send(req, res, 400, { ok: false, error: 'staffs must be an array' });
        return true;
      }

      const client = await dbPool.connect();
      try {
        await client.query('BEGIN');
        
        // Fetch existing passwords BEFORE any write (preserve hashed passwords)
        const { rows } = await client.query('SELECT id, payload FROM mst_staffs');
        const existingAccounts = new Map(rows.map(row => [
          String(row.id).toLowerCase(), typeof row.payload === 'string' ? JSON.parse(row.payload) : row.payload,
        ]));

        // Deduplicate dan bangun daftar ID yang akan disimpan
        const uniqueItems = [];
        const seenIds = new Set();
        const incomingIds = [];

        for (const item of staffs) {
          if (!item) continue;
          const code = String(item.code || item.staff_code || '').trim();
          const normalizedId = code.toLowerCase();
          if (!normalizedId || seenIds.has(normalizedId)) continue;
          
          // Restore password lama jika tidak dikirim dari client
          const existing = existingAccounts.get(normalizedId);
          if (!['admin', 'superadmin'].includes(sRole) && !Boolean(session.isAdmin || session.isSuperAdmin)) {
            preserveMasterAccountAccess(item, existing);
          } else if (!item.password && existing?.password) {
            item.password = existing.password;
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
              `INSERT INTO mst_staffs (id, payload) VALUES ${values.join(', ')}
               ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload`,
              params
            );
          }
        }

        // Hapus secara selektif: hanya staf yang sudah tidak ada di daftar baru
        if (incomingIds.length > 0) {
          const placeholders = incomingIds.map((_, i) => `$${i + 1}`).join(', ');
          await client.query(`DELETE FROM mst_staffs WHERE id NOT IN (${placeholders})`, incomingIds);
        } else {
          // Jika daftar kosong (misal: reset total), baru hapus semua
          await client.query('DELETE FROM mst_staffs');
        }

        await client.query('COMMIT');
        if (typeof ctx.revokeSessionsByTarget === 'function') {
          const targetsToRevoke = collectAccountsRequiringRevocation(
            existingAccounts,
            uniqueItems.map((entry) => entry.val),
            (item) => String(item.code || item.staff_code || '').trim().toLowerCase()
          );
          for (const target of targetsToRevoke) {
            await ctx.revokeSessionsByTarget({ username: target }).catch(() => {});
          }
        }
        send(req, res, 200, { ok: true, message: 'Data staff berhasil disimpan' });
      } catch (e) {
        await client.query('ROLLBACK');
        console.error('Failed to save staffs:', e);
        send(req, res, 500, { ok: false, error: 'Database error while saving staffs' });
      } finally {
        client.release();
      }
    } catch (e) {
      console.error(e);
      sendDatabaseError(req, res, e);
    }
    return true;
  }

  return false;
}
