const accountFields = [
  'role', 'subrole', 'division', 'username', 'nip', 'password', 'hasChangedPassword',
  'passwordChangedAt', 'mustChangePassword', 'isAdmin', 'isSuperAdmin',
  'isKurikulum', 'isKesiswaan', 'isHubin', 'isSarpras', 'isBK', 'isBPBK',
];

export function preserveMasterAccountAccess(incoming, existing) {
  for (const field of accountFields) {
    if (Object.hasOwn(existing ?? {}, field)) incoming[field] = existing[field];
    else delete incoming[field];
  }
  return incoming;
}
