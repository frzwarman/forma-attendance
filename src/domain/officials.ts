// Officials whose room (and flight, once known) the page shows after they check in.
// ponytail: hard-coded list, move to the database if the admin needs to edit it without a deploy.
export type Airport = { code: string; city: string };
export type Flight = { code: string; airline: string; date: string; time: string; from: Airport; to: Airport };
// A day and a time (WIB) as shown, e.g. Jumat, 14.00. roomType is left out when unknown.
export type When = { day: string; time: string };
export type Stay = { hotel: string; room: string; roomType?: string; smoking: boolean; checkIn: When; checkOut: When };
export type Official = { name: string; stay: Stay; flight?: Flight };

const AIRLINES: Record<string, string> = { GA: "Garuda Indonesia", ID: "Batik Air", QG: "Citilink", JT: "Lion Air" };
const CGK = { code: "CGK", city: "Jakarta" };
const KNO = { code: "KNO", city: "Medan" };
// Every mock flight leaves Jakarta for Medan on the morning of hotel check-in; only the flight and time differ.
const mock = (code: string, time: string): Flight => ({
  code,
  airline: AIRLINES[code.split(" ")[0]] ?? "",
  date: "Jumat, 18 Des 2026",
  time,
  from: CGK,
  to: KNO,
});

const SR = "Suite Room";
const S = "Single";
// [name, room number, room type, smoking, flight] at Hotel Santika, check-in Friday 14.00, check-out Monday
// 12.00. Room numbers, check times and flights are MOCK data until the real ones arrive.
const HOTEL = "Hotel Santika";
const CHECK_IN = { day: "Jumat", time: "14.00" };
const CHECK_OUT = { day: "Senin", time: "12.00" };
const listed: [string, string, string | undefined, boolean, Flight][] = [
  ["Dr. Ferdinand Eskol Tiar Sirait", "501", SR, true, mock("GA 180", "07.00")],
  ["Dr. La Bayoni", "502", SR, true, mock("GA 180", "07.00")],
  ["Yusti Erlina", "503", SR, false, mock("GA 182", "09.30")],
  ["Dr. Rini Wartini", "504", SR, false, mock("GA 182", "09.30")],
  ["Yuda Setiawan", "201", S, true, mock("ID 6884", "06.15")],
  ["Eliazar Barus", "202", S, false, mock("ID 6884", "06.15")],
  ["Ibrahim Malik Tanjung", "203", S, true, mock("ID 6884", "06.15")],
  ["Maria Amelia Sinaga", "204", S, false, mock("QG 820", "08.05")],
  ["Henry Dwi Prastowo", "205", S, true, mock("QG 820", "08.05")],
  ["Ahmad Thohir", "206", S, true, mock("QG 820", "08.05")],
  ["Iji Jaelani", "207", S, false, mock("GA 184", "11.40")],
  ["Apriyanti Marwah", "208", S, false, mock("GA 184", "11.40")],
  ["Dr. Bachtiar Baetal", "209", S, true, mock("GA 184", "11.40")],
  ["Moh. Sitoh Anang", "210", S, true, mock("JT 300", "05.30")],
  ["Asep Mufti", "211", S, true, mock("JT 300", "05.30")],
  ["Kurniawan", "212", S, true, mock("JT 300", "05.30")],
  ["Arief Rachman Hakim", "213", S, false, mock("ID 6886", "13.20")],
  ["Fathul Andi Rizky Harahap", "214", S, true, mock("ID 6886", "13.20")],
  ["Falcao Silaban", "215", S, true, mock("ID 6886", "13.20")],
  // Added for testing, as given: room 105, smoking, room type not known.
  ["Ipung", "105", undefined, true, mock("GA 186", "08.10")],
  ["Sahril", "105", undefined, true, mock("QG 822", "08.45")],
];
export const OFFICIALS: Official[] = listed.map(([name, room, roomType, smoking, flight]) => ({
  name,
  stay: { hotel: HOTEL, room, roomType, smoking, checkIn: CHECK_IN, checkOut: CHECK_OUT },
  flight,
}));

// Lowercase, degrees after a comma and leading titles dropped, punctuation and extra spaces gone:
// "DR. La  Bayoni, S.H., M.H." and "la bayoni" both become "la bayoni".
const TITLES = new Set(["dr", "drs", "prof", "ir", "h", "hj"]);
export function normalizeName(name: string) {
  const words = name.split(",")[0].toLowerCase().replace(/[^a-z\s]/g, " ").split(/\s+/).filter(Boolean);
  while (words.length > 1 && TITLES.has(words[0])) words.shift();
  return words.join(" ");
}

export const findOfficial = (name: string) => OFFICIALS.find((official) => normalizeName(official.name) === normalizeName(name));
