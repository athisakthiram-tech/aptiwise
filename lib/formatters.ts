export const fullDateFormatter = new Intl.DateTimeFormat('en-IN', {
  dateStyle: 'full',
});
export const dateTimeFormatter = new Intl.DateTimeFormat('en-IN', {
  dateStyle: 'medium',
  timeStyle: 'short',
});
export const timeFormatter = new Intl.DateTimeFormat('en-IN', {
  hour: 'numeric',
  minute: '2-digit',
});
