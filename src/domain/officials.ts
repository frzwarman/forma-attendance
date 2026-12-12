// Officials whose room (and flight, once known) the page shows after they check in.
// ponytail: hard-coded list, move to the database if the admin needs to edit it without a deploy.
export type Airport = { code: string; city: string };
export type Flight = { code: string; airline: string; date: string; time: string; from: Airport; to: Airport };
export type Official = { name: string; room: string; smoking: boolean; flight?: Flight };

const AIRLINES: Record<string, string> = { GA: "Garuda Indonesia", ID: "Batik Air", QG: "Citilink", JT: "Lion Air" };
const CGK = { code: "CGK", city: "Jakarta" };
const KNO = { code: "KNO", city: "Medan" };
// Every mock flight leaves Jakarta for Medan on the same day; only the flight and time differ.
const mock = (code: string, time: string): Flight => ({
  code,
  airline: AIRLINES[code.split(" ")[0]] ?? "",
  date: "Senin, 14 Des 2026",
  time,
  from: CGK,
  to: KNO,
});

const SR = "Suite Room";
const S = "Single";
// [name, room, smoking, flight]. The flights are MOCK data until the real schedule arrives.
export const OFFICIALS: Official[] = (
  [
    ["Dr. Ferdinand Eskol Tiar Sirait", SR, true, mock("GA 180", "07.00")],
    ["Dr. La Bayoni", SR, true, mock("GA 180", "07.00")],
    ["Yusti Erlina", SR, false, mock("GA 182", "09.30")],
    ["Dr. Rini Wartini", SR, false, mock("GA 182", "09.30")],
    ["Yuda Setiawan", S, true, mock("ID 6884", "06.15")],
    ["Eliazar Barus", S, false, mock("ID 6884", "06.15")],
    ["Ibrahim Malik Tanjung", S, true, mock("ID 6884", "06.15")],
    ["Maria Amelia Sinaga", S, false, mock("QG 820", "08.05")],
    ["Henry Dwi Prastowo", S, true, mock("QG 820", "08.05")],
    ["Ahmad Thohir", S, true, mock("QG 820", "08.05")],
    ["Iji Jaelani", S, false, mock("GA 184", "11.40")],
    ["Apriyanti Marwah", S, false, mock("GA 184", "11.40")],
    ["Dr. Bachtiar Baetal", S, true, mock("GA 184", "11.40")],
    ["Moh. Sitoh Anang", S, true, mock("JT 300", "05.30")],
    ["Asep Mufti", S, true, mock("JT 300", "05.30")],
    ["Kurniawan", S, true, mock("JT 300", "05.30")],
    ["Arief Rachman Hakim", S, false, mock("ID 6886", "13.20")],
    ["Fathul Andi Rizky Harahap", S, true, mock("ID 6886", "13.20")],
    ["Falcao Silaban", S, true, mock("ID 6886", "13.20")],
    // Added for testing; room and flight are mock data too.
    ["Ipung", S, false, mock("GA 186", "15.10")],
    ["Sahril", S, true, mock("QG 822", "16.45")],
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
