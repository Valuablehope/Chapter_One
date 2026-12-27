/** The time zone this computer is set to, for example "Australia/Sydney". */
export const computerTimeZone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** The shop's time zone, or this computer's when the shop has none. */
export const shopTimeZone = (timezone?: string | null): string => timezone?.trim() || computerTimeZone();

/** Today as YYYY-MM-DD on this computer. toISOString() would give the UTC day. */
export const localToday = (): string => new Date().toLocaleDateString('en-CA');

export function isTimeZone(name: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: name });
    return true;
  } catch {
    return false;
  }
}
