export const getRoleTimeConfig = (conf, role, dateStr, campusHint) => {
  // 1. Resolve dayKey ('jumat', 'sabtu', 'regular')
  let dayKey = 'regular';
  if (dateStr) {
    const datePart = String(dateStr).substring(0, 10);
    const d = new Date(datePart + "T12:00:00Z");
    const dayOfWeek = d.getUTCDay(); // 0: Sun, 1: Mon, ..., 5: Fri, 6: Sat
    if (dayOfWeek === 5) dayKey = 'jumat';
    else if (dayOfWeek === 6) dayKey = 'sabtu';
    else if (dayOfWeek === 0) dayKey = 'minggu';
  }

  // 2. Resolve campusKey ('kampus_a', 'kampus_b')
  let campusKey = null;
  if (campusHint) {
    const ch = String(campusHint).toLowerCase();
    if (ch.includes('kampus a') || ch.includes('kampus_a')) campusKey = 'kampus_a';
    else if (ch.includes('kampus b') || ch.includes('kampus_b')) campusKey = 'kampus_b';
  }

  const defaults = {
    siswa: { masuk_open: "05:30", masuk_late: "07:01", masuk_close: "11:00", pulang_open: "14:00", pulang_close: "16:30" },
    guru: { masuk_open: "05:30", masuk_late: "07:01", masuk_close: "11:00", pulang_open: "14:00", pulang_close: "17:00" },
    karyawan: { masuk_open: "05:30", masuk_late: "07:01", masuk_close: "11:00", pulang_open: "15:00", pulang_close: "17:30" }
  };
  const roleDefault = defaults[role] || defaults.siswa;

  // Check schedules hierarchy
  let matchedConf = null;
  const schedules = conf?.schedules || {};
  if (campusKey && schedules[campusKey]?.[role]) {
    matchedConf = schedules[campusKey][role][dayKey] || schedules[campusKey][role]['regular'];
  }
  if (!matchedConf && schedules['all']?.[role]) {
    matchedConf = schedules['all'][role][dayKey] || schedules['all'][role]['regular'];
  }

  // Built-in intelligent defaults if schedules hasn't been configured for this campus/day
  if (!matchedConf && dayKey === 'jumat' && role === 'siswa') {
    if (campusKey === 'kampus_a' || !campusKey) {
      matchedConf = { masuk_open: "05:30", masuk_late: "07:01", masuk_close: "11:00", pulang_open: "11:20", pulang_close: "16:30" };
    } else if (campusKey === 'kampus_b') {
      matchedConf = { masuk_open: "05:30", masuk_late: "07:01", masuk_close: "11:00", pulang_open: "15:30", pulang_close: "17:30" };
    }
  }

  const roleConf = matchedConf || conf[role] || {};

  const formatTime = (timeStr) => {
    if (!timeStr) return "";
    const parts = String(timeStr).split(":");
    const hh = parts[0].trim().padStart(2, '0');
    const mm = (parts[1] || "00").trim().padStart(2, '0');
    return `${hh}:${mm}`;
  };

  const masuk_open = formatTime(roleConf.masuk_start || roleConf.masuk_open || conf.masuk_open || roleDefault.masuk_open);
  const masuk_late = formatTime(roleConf.masuk_late || conf.masuk_late || roleDefault.masuk_late);
  const masuk_close = formatTime(roleConf.masuk_end || roleConf.masuk_close || conf.masuk_close || roleDefault.masuk_close);
  const pulang_open = formatTime(roleConf.pulang_start || roleConf.pulang_open || conf.pulang_open || roleDefault.pulang_open);
  const pulang_close = formatTime(roleConf.pulang_end || roleConf.pulang_close || conf.pulang_close || roleDefault.pulang_close);

  return { masuk_open, masuk_late, masuk_close, pulang_open, pulang_close, dayKey, campusKey };
};

export function isSecurityStaff(staff) {
  if (!staff || typeof staff !== 'object') return false;
  const division = String(staff.division || '').trim().toLowerCase().replace(/[_-]+/g, ' ');
  return /\b(satpam|security|keamanan)\b/.test(division);
}

export function groupStudentBiometricLogs(logs, config, studentClass) {
  const days = {};
  for (const log of logs) {
    const date = String(log.time_str || '').slice(0, 10);
    const time = String(log.time_str || '').slice(11);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}:\d{2}$/.test(time)) continue;
    const schedule = getRoleTimeConfig(config, 'siswa', date, log.device_location || studentClass);
    const cutoff = `${schedule.pulang_open && schedule.pulang_open < '12:00' ? schedule.pulang_open : '12:00'}:00`;
    const day = days[date] || { time_in: null, time_out: null, masuk_late: schedule.masuk_late };
    if (time < cutoff) {
      if (!day.time_in || time < day.time_in) {
        day.time_in = time;
        day.masuk_late = schedule.masuk_late;
      }
    } else if (!day.time_out || time > day.time_out) {
      day.time_out = time;
    }
    days[date] = day;
  }
  return days;
}
