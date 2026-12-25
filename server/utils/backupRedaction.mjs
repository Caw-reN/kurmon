const excludedTables = new Set([
  'api_keys', 'app_sessions', 'user_two_factor_auth', 'push_subscriptions',
]);

const sensitiveKey = /password|passwd|secret|token|apikey|accesskeyid|privatekey|sessionid|ivvector/;
const sensitiveFields = new Set(['pin', 'auth', 'p256dh', 'passwordresetrequests']);

export function includeBackupTable(table) {
  return /^[a-z_][a-z0-9_]*$/.test(table) && !excludedTables.has(table);
}

function redact(value) {
  if (Array.isArray(value)) return value.map(redact);
  if (!value || Object.getPrototypeOf(value) !== Object.prototype) return value;
  return Object.fromEntries(Object.entries(value).flatMap(([key, entry]) => {
    const normalized = key.replace(/[^a-z0-9]/gi, '').toLowerCase();
    return sensitiveKey.test(normalized) || sensitiveFields.has(normalized)
      ? []
      : [[key, redact(entry)]];
  }));
}

export function redactBackupRow(table, row) {
  // These stores serialize their JSON payload in a PostgreSQL text column.
  if ((table === 'app_data' || table.startsWith('mst_')) && typeof row.data === 'string') {
    try {
      return { ...redact(row), data: JSON.stringify(redact(JSON.parse(row.data))) };
    } catch {
      throw new Error(`Invalid backup JSON in ${table}`);
    }
  }
  return redact(row);
}
