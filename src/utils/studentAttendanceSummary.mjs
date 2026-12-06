export function isStudentPresentAtSchool(dayData) {
  if (!dayData) return false;
  const status = String(dayData.status || '').trim();
  if (dayData.isPkl || ["Sakit", "Izin", "Alpa", "Mutasi", "Libur", "Dispensasi", "Dinas Luar", "Cuti", "PraPKL", "Pra-PKL"].includes(status) || status.startsWith("PKL")) return false;
  const hasTime = value => /^\d{1,2}:\d{2}/.test(String(value || '').trim());
  return status === "Hadir" || status === "Terlambat" || hasTime(dayData.in) || hasTime(dayData.out);
}
