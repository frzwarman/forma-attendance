// Officials whose room (and flight, once known) the page shows after they check in.
// ponytail: hard-coded list, move to the database if the admin needs to edit it without a deploy.
export type Official = { name: string; room: string; smoking: boolean; flight?: string };

const SR = "Suite Room";
const S = "Single";
// [name, room, smoking, flight]. The flights are MOCK data until the real schedule arrives.
export const OFFICIALS: Official[] = (
  [
    ["Dr. Ferdinand Eskol Tiar Sirait", SR, true, "GA 180 · Sen 14 Des 2026 · 07.00 CGK → KNO"],
    ["Dr. La Bayoni", SR, true, "GA 180 · Sen 14 Des 2026 · 07.00 CGK → KNO"],
    ["Yusti Erlina", SR, false, "GA 182 · Sen 14 Des 2026 · 09.30 CGK → KNO"],
    ["Dr. Rini Wartini", SR, false, "GA 182 · Sen 14 Des 2026 · 09.30 CGK → KNO"],
    ["Yuda Setiawan", S, true, "ID 6884 · Sen 14 Des 2026 · 06.15 CGK → KNO"],
    ["Eliazar Barus", S, false, "ID 6884 · Sen 14 Des 2026 · 06.15 CGK → KNO"],
    ["Ibrahim Malik Tanjung", S, true, "ID 6884 · Sen 14 Des 2026 · 06.15 CGK → KNO"],
    ["Maria Amelia Sinaga", S, false, "QG 820 · Sen 14 Des 2026 · 08.05 CGK → KNO"],
    ["Henry Dwi Prastowo", S, true, "QG 820 · Sen 14 Des 2026 · 08.05 CGK → KNO"],
    ["Ahmad Thohir", S, true, "QG 820 · Sen 14 Des 2026 · 08.05 CGK → KNO"],
    ["Iji Jaelani", S, false, "GA 184 · Sen 14 Des 2026 · 11.40 CGK → KNO"],
    ["Apriyanti Marwah", S, false, "GA 184 · Sen 14 Des 2026 · 11.40 CGK → KNO"],
    ["Dr. Bachtiar Baetal", S, true, "GA 184 · Sen 14 Des 2026 · 11.40 CGK → KNO"],
    ["Moh. Sitoh Anang", S, true, "JT 300 · Sen 14 Des 2026 · 05.30 CGK → KNO"],
    ["Asep Mufti", S, true, "JT 300 · Sen 14 Des 2026 · 05.30 CGK → KNO"],
    ["Kurniawan", S, true, "JT 300 · Sen 14 Des 2026 · 05.30 CGK → KNO"],
    ["Arief Rachman Hakim", S, false, "ID 6886 · Sen 14 Des 2026 · 13.20 CGK → KNO"],
    ["Fathul Andi Rizky Harahap", S, true, "ID 6886 · Sen 14 Des 2026 · 13.20 CGK → KNO"],
    ["Falcao Silaban", S, true, "ID 6886 · Sen 14 Des 2026 · 13.20 CGK → KNO"],
  ] as const
).map(([name, room, smoking, flight]) => ({ name, room, smoking, flight }));

// Lowercase, degrees after a comma and leading titles dropped, punctuation and extra spaces gone:
// "DR. La  Bayoni, S.H., M.H." and "la bayoni" both become "la bayoni".
const TITLES = new Set(["dr", "drs", "prof", "ir", "h", "hj"]);
export function normalizeName(name: string) {
  const words = name.split(",")[0].toLowerCase().replace(/[^a-z\s]/g, " ").split(/\s+/).filter(Boolean);
  while (words.length > 1 && TITLES.has(words[0])) words.shift();
  return words.join(" ");
}

export const findOfficial = (name: string) => OFFICIALS.find((official) => normalizeName(official.name) === normalizeName(name));
