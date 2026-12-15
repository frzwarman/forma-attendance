// When each session of the rundown ends (WIB, from the revised rundown PDF): the moments to remind
// attendees to check out. Not tied to the admin's Mulai Sesi buttons; nothing is checked out by itself.
export const SESSION_ENDS = [
  "2026-12-18T20:30", // Day 1: Penutupan
  "2026-12-19T12:00", // Day 2: Registrasi & Pelatihan SAPKH
  "2026-12-19T16:00", // Day 2: Registrasi & Pelatihan SKPP
  "2026-12-20T11:30", // Day 3: SEBB
  "2026-12-20T15:00", // Day 3: SKEKH
  "2026-12-20T18:00", // Day 3: Closing ceremony
  "2026-12-21T13:00", // Day 4: Pelepasan rombongan
].map((wib) => `${wib}:00+07:00`);

const MINUTE = 60_000;
export const REMIND_BEFORE = 5 * MINUTE;
// Still reminded a little after the end: the phone may be picked up late.
export const REMIND_AFTER = 10 * MINUTE;

// The session end to remind about at `now`: from 5 minutes before it until 10 minutes after; else null.
export const endDue = (now: number) => SESSION_ENDS.find((end) => now >= Date.parse(end) - REMIND_BEFORE && now < Date.parse(end) + REMIND_AFTER) ?? null;
