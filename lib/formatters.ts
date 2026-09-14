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

const followUpInputFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: displayTimeZone,
  year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

export function followUpInputValue(value: Date): string {
  const parts = Object.fromEntries(
    followUpInputFormatter.formatToParts(value).map(({ type, value }) => [type, value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

// Resolve an IST wall-clock input using IANA timezone data, never the host timezone.
export function parseFollowUpInput(value: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return new Date(NaN);
  const wallClock = new Date(`${value}:00Z`);
  if (Number.isNaN(wallClock.getTime())) return new Date(NaN);
  const rendered = new Date(`${followUpInputValue(wallClock)}:00Z`);
  const instant = new Date(wallClock.getTime() - (rendered.getTime() - wallClock.getTime()));
  return followUpInputValue(instant) === value ? instant : new Date(NaN);
}

export function quickFollowUpInput(now: Date, months: number, days = 0): string {
  // UTC here is a calendar-arithmetic container, not the scheduled instant.
  const calendar = new Date(`${followUpInputValue(now)}:00Z`);
  if (months) calendar.setUTCMonth(calendar.getUTCMonth() + months);
  if (days) calendar.setUTCDate(calendar.getUTCDate() + days);
  calendar.setUTCHours(10, 0, 0, 0);
  return calendar.toISOString().slice(0, 16);
}
