/*
 * Which kind of reference a Chainlink round is. Chainlink tags the stock feeds on Robinhood Chain "us_equities_24/5": they publish
 * from Sunday 20:00 to Friday 20:00 New York time and pause at weekends, so a round read on Saturday is the last close of the week.
 * The "(24/7)" feeds publish every day. Torrva does not know exchange holidays: on a holiday the age of the round says it.
 */

export type SessionState = "live" | "stale" | "closed" | "always";
export type Session = { state: SessionState; label: string; detail: string; usRegular: boolean };

/** Fresh enough to call "live" (seconds). Older rounds inside the session are shown as "older round". */
export const LIVE_MAX_AGE = 3_600;

const NY = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false });

/** Day (0 = Sunday) and minutes since midnight in New York for a unix time. */
export function nyClock(unix: number): { day: number; minutes: number } {
  const parts = NY.formatToParts(new Date(unix * 1000));
  const wd = parts.find((p) => p.type === "weekday")?.value ?? "Sun";
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0) % 24;
  const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return { day: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(wd), minutes: h * 60 + m };
}

/** True inside the 24/5 publishing window (Sunday 20:00 to Friday 20:00 New York time). */
export function in245Window(unix: number): boolean {
  const { day, minutes } = nyClock(unix);
  if (day === 6) return false;
  if (day === 0) return minutes >= 20 * 60;
  if (day === 5) return minutes < 20 * 60;
  return true;
}

/** US regular trading hours (Monday to Friday 9:30 to 16:00 New York time), holidays not known. */
export function inUsRegular(unix: number): boolean {
  const { day, minutes } = nyClock(unix);
  return day >= 1 && day <= 5 && minutes >= 9 * 60 + 30 && minutes < 16 * 60;
}

const age = (s: number) => (s < 60 ? `${s}s` : s < 3600 ? `${Math.floor(s / 60)} min` : s < 86400 ? `${(s / 3600).toFixed(1)} h` : `${(s / 86400).toFixed(1)} days`);

export function sessionOf(mode: "24/5" | "24/7" | "crypto", updatedAt: number, now: number): Session {
  const a = Math.max(0, now - updatedAt);
  const usRegular = inUsRegular(now);
  if (mode !== "24/5") {
    return { state: "always", label: a <= LIVE_MAX_AGE ? "Live round (24/7 feed)" : "Older round (24/7 feed)", detail: `Published ${age(a)} ago. This feed publishes every day.`, usRegular };
  }
  if (!in245Window(now)) {
    return { state: "closed", label: "Last close", detail: `The 24/5 feed pauses from Friday 20:00 to Sunday 20:00 New York time. This round is ${age(a)} old: it is the last price of the session, not a live one.`, usRegular };
  }
  if (a <= LIVE_MAX_AGE) return { state: "live", label: "Live round", detail: `Published ${age(a)} ago, inside the feed's 24/5 session${usRegular ? " (US regular hours)" : " (outside US regular hours)"}.`, usRegular };
  return { state: "stale", label: "Older round", detail: `Inside the 24/5 session but ${age(a)} old: the feed publishes on a price move or a heartbeat, so the market may have moved since.`, usRegular };
}
