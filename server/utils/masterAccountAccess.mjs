const accountFields = [
  'role', 'subrole', 'division', 'username', 'nip', 'password', 'hasChangedPassword',
  'passwordChangedAt', 'mustChangePassword', 'isAdmin', 'isSuperAdmin',
  'isKurikulum', 'isKesiswaan', 'isHubin', 'isSarpras', 'isBK', 'isBPBK',
];

const privilegeRevocationFields = [
  'role', 'subrole', 'division', 'username', 'nip',
  'isAdmin', 'isSuperAdmin', 'isKurikulum', 'isKesiswaan',
  'isHubin', 'isSarpras', 'isBK', 'isBPBK', 'isWalas', 'walasClass',
];

const INACTIVE_STATUSES = new Set(['nonaktif', 'inactive', 'keluar', 'resign', 'deleted', 'lulus', 'mutasi']);

export function preserveMasterAccountAccess(incoming, existing) {
  for (const field of accountFields) {
    if (Object.hasOwn(existing ?? {}, field)) incoming[field] = existing[field];
    else delete incoming[field];
  }
  return incoming;
}

const normalizePrivilegeValue = (field, value) => {
  if (field.startsWith('is')) return Boolean(value);
  return String(value ?? '').trim().toLowerCase();
};

const isAccountInactive = (record) => {
  if (!record || typeof record !== 'object') return false;
  if (record.isActive === false) return true;
  const status = String(record.status || '').trim().toLowerCase();
  return INACTIVE_STATUSES.has(status);
};

const addRecordAliases = (targetSet, record, normalizedId = '') => {
  const candidates = [
    normalizedId,
    record?.id,
    record?.code,
    record?.staff_code,
    record?.nis,
    record?.nip,
    record?.username,
  ];
  for (const candidate of candidates) {
    const clean = String(candidate || '').trim().toLowerCase();
    if (clean) targetSet.add(clean);
  }
};

export function collectAccountsRequiringRevocation(
  existingMap,
  incomingItems,
  getNormalizedId,
  { revokeMissing = true } = {}
) {
  const targets = new Set();
  if (!(existingMap instanceof Map) || !Array.isArray(incomingItems)) return [];

  const incomingMap = new Map();
  for (const item of incomingItems) {
    if (!item || typeof item !== 'object') continue;
    const id = String(getNormalizedId(item) || '').trim().toLowerCase();
    if (!id || incomingMap.has(id)) continue;
    incomingMap.set(id, item);
  }

  for (const [existingId, existing] of existingMap.entries()) {
    const incoming = incomingMap.get(existingId);
    if (!incoming) {
      if (revokeMissing) addRecordAliases(targets, existing, existingId);
      continue;
    }

    // Hanya cabut saat transisi aktif -> nonaktif, agar simpan ulang data yang sudah nonaktif tidak memicu revoke berulang.
    const becameInactive = isAccountInactive(incoming) && !isAccountInactive(existing);
    const privilegeChanged = privilegeRevocationFields.some(
      (field) => normalizePrivilegeValue(field, existing?.[field]) !== normalizePrivilegeValue(field, incoming?.[field])
    );

    if (becameInactive || privilegeChanged) {
      addRecordAliases(targets, existing, existingId);
      addRecordAliases(targets, incoming, existingId);
    }
  }

  return Array.from(targets);
}
