export const displayTimeZone = 'Asia/Kolkata';

export const fullDateFormatter = new Intl.DateTimeFormat('en-IN', {
  dateStyle: 'full',
  timeZone: displayTimeZone,
});
export const dateTimeFormatter = new Intl.DateTimeFormat('en-IN', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: displayTimeZone,
});
export const timeFormatter = new Intl.DateTimeFormat('en-IN', {
  hour: 'numeric',
  minute: '2-digit',
  timeZone: displayTimeZone,
});
