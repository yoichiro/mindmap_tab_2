const pad = (value: number): string => String(value).padStart(2, '0');

/** Formats a time as 'YYYY/MM/DD HH:MM' in local time. */
export function formatDateTime(millis: number): string {
  const date = new Date(millis);
  const day = `${date.getFullYear()}/${pad(date.getMonth() + 1)}/${pad(date.getDate())}`;
  return `${day} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
