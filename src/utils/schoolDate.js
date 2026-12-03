const schoolDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit',
});

/** Calendar date at school, independent of the browser/server timezone. */
export function getSchoolDate(date = new Date()) {
  const parts = Object.fromEntries(schoolDateFormatter.formatToParts(date)
    .map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}
