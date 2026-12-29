// Officials whose room and flight the page shows after they check in. The list is uploaded and edited by
// an admin (Kamar & Penerbangan); rows live in guestbook_officials (see src/services/officialsAdmin.ts).

// One row as stored and as the file's columns map to it. Texts are as shown ("Jumat", "14.00"); a row
// without a room shows no room card, one without a flight code no flight card.
export type OfficialRow = {
  name: string;
  phone: string;
  // For Kirim E-mail; empty: the e-mail typed at check-in under the same phone is used.
  email: string;
  hotel: string;
  room: string;
  room_type: string;
  smoking: boolean;
  check_in_day: string;
  check_in_time: string;
  check_out_day: string;
  check_out_time: string;
  flight_code: string;
  flight_date: string;
  flight_time: string;
  from_code: string;
  to_code: string;
  // The return flight (Kepulangan); the columns above are the departure (Keberangkatan).
  return_flight_code: string;
  return_flight_date: string;
  return_flight_time: string;
  return_from_code: string;
  return_to_code: string;
  // Trips with connections, set in the edit popup; the file's single flight columns cover the rest.
  departure_flights: FlightSegment[];
  return_flights: FlightSegment[];
};
// Uploaded flight tickets: bucket paths ("tickets/…"), empty for none. Not in the file; kept when a list is uploaded.
export type OfficialTickets = { ticket_departure: string; ticket_return: string };
export type OfficialEntry = OfficialRow & OfficialTickets & { id: string; position: number; access_code: string };

export type Airport = { code: string; city: string };
export type Flight = {
  code: string;
  airline: string;
  date: string;
  time: string;
  arrivalTime: string;
  from: Airport;
  to: Airport;
};

export type Official = {
  name: string;
  stay?: Stay;
  flight?: FlightItinerary;
  returnFlight?: FlightItinerary;
  tickets: {
    departure?: string;
    return?: string;
  };
};

export type FlightSegment = {
  code: string;
  date: string;
  from_code: string;
  to_code: string;
  departure_time: string;
  arrival_time: string;
};

// One trip as the phone shows it: its legs in order (a connection has more than one).
export type FlightItinerary = {
  legs: Flight[];
};

// A day and a time (WIB) as shown, e.g. Jumat, 14.00.
export type When = { day: string; time: string };
export type Stay = { hotel: string; room: string; roomType?: string; smoking: boolean; checkIn: When; checkOut: When };

export const OFFICIALS_MAX = 500;
export const OFFICIAL_TEXT_MAX = 120;

// The airline from the flight code's prefix and the city from the airport code; unknown ones show as typed.
const AIRLINES: Record<string, string> = { GA: "Garuda Indonesia", ID: "Batik Air", QG: "Citilink", JT: "Lion Air", IU: "Super Air Jet", SJ: "Sriwijaya Air", IW: "Wings Air" };
const CITIES: Record<string, string> = {
  CGK: "Jakarta", HLP: "Jakarta", KNO: "Medan", DPS: "Denpasar", SUB: "Surabaya", UPG: "Makassar", BDO: "Bandung", YIA: "Yogyakarta",
  JOG: "Yogyakarta", SRG: "Semarang", SOC: "Solo", BTH: "Batam", PLM: "Palembang", PKU: "Pekanbaru", PDG: "Padang", BPN: "Balikpapan",
  BDJ: "Banjarmasin", PNK: "Pontianak", MDC: "Manado", LOP: "Lombok", AMQ: "Ambon", DJJ: "Jayapura", BTJ: "Banda Aceh", TKG: "Lampung",
};

export function toOfficial(row: OfficialRow & Partial<OfficialTickets>): Official {
  const airport = (code: string): Airport => ({
    code,
    city: CITIES[code.toUpperCase()] ?? "",
  });

  const makeFlight = (segment: FlightSegment): Flight => {
    const airlineCode = segment.code.split(/[\s-]/)[0].toUpperCase();

    return {
      code: segment.code,
      airline: AIRLINES[airlineCode] ?? "",
      date: segment.date,
      time: segment.departure_time,
      arrivalTime: segment.arrival_time,
      from: airport(segment.from_code),
      to: airport(segment.to_code),
    };
  };

  const legacyFlight: FlightSegment[] = row.flight_code
    ? [{
        code: row.flight_code,
        date: row.flight_date,
        from_code: row.from_code,
        to_code: row.to_code,
        departure_time: row.flight_time,
        arrival_time: "",
      }]
    : [];

  const departureLegs =
    row.departure_flights?.length
      ? row.departure_flights
      : legacyFlight;

  const legacyReturn: FlightSegment[] = row.return_flight_code
    ? [{
        code: row.return_flight_code,
        date: row.return_flight_date,
        from_code: row.return_from_code,
        to_code: row.return_to_code,
        departure_time: row.return_flight_time,
        arrival_time: "",
      }]
    : [];

  const returnLegs =
    row.return_flights?.length
      ? row.return_flights
      : legacyReturn;

  return {
    name: row.name,

    tickets: {
      departure: row.ticket_departure || undefined,
      return: row.ticket_return || undefined,
    },

    stay: row.room
      ? {
          hotel: row.hotel,
          room: row.room,
          roomType: row.room_type || undefined,
          smoking: row.smoking,
          checkIn: {
            day: row.check_in_day,
            time: row.check_in_time,
          },
          checkOut: {
            day: row.check_out_day,
            time: row.check_out_time,
          },
        }
      : undefined,

    flight: departureLegs.length
      ? { legs: departureLegs.map(makeFlight) }
      : undefined,

    returnFlight: returnLegs.length
      ? { legs: returnLegs.map(makeFlight) }
      : undefined,
  };
}

// Lowercase, degrees after a comma and leading titles dropped, punctuation and extra spaces gone:
// "DR. La  Baruna, S.H., M.H." and "la baruna" both become "la baruna". This is the key the list is
// matched on; the client sets it on every save (ponytail: a trigger would also cover edits outside the app).
const TITLES = new Set(["dr", "drs", "prof", "ir", "h", "hj"]);
export function normalizeName(name: string) {
  const words = name.split(",")[0].toLowerCase().replace(/[^a-z\s]/g, " ").split(/\s+/).filter(Boolean);
  while (words.length > 1 && TITLES.has(words[0])) words.shift();
  return words.join(" ");
}

// The file: row 1 names the columns (any case, spaces and dashes ignored); these are all there is.
const COLUMNS: [keyof OfficialRow, string, string][] = [
  ["name", "Nama", "nama"],
  ["phone", "Nomor Telepon", "nomortelepon"],
  ["email", "E-mail", "email"],
  ["hotel", "Hotel", "hotel"],
  ["room", "Kamar", "kamar"],
  ["room_type", "Tipe Kamar", "tipekamar"],
  ["smoking", "Merokok", "merokok"],
  ["check_in_day", "Check-in Hari", "checkinhari"],
  ["check_in_time", "Check-in Jam", "checkinjam"],
  ["check_out_day", "Check-out Hari", "checkouthari"],
  ["check_out_time", "Check-out Jam", "checkoutjam"],
  ["flight_code", "Penerbangan", "penerbangan"],
  ["flight_date", "Tanggal Terbang", "tanggalterbang"],
  ["flight_time", "Jam Terbang", "jamterbang"],
  ["from_code", "Dari", "dari"],
  ["to_code", "Ke", "ke"],
  ["return_flight_code", "Penerbangan Pulang", "penerbanganpulang"],
  ["return_flight_date", "Tanggal Pulang", "tanggalpulang"],
  ["return_flight_time", "Jam Pulang", "jampulang"],
  ["return_from_code", "Dari Pulang", "daripulang"],
  ["return_to_code", "Ke Pulang", "kepulang"],
];
export const OFFICIAL_HEADERS = COLUMNS.map(([, header]) => header);
// A column by its header written any way (any case, spaces and dashes ignored), as in the file's first row
// or a Kirim E-mail placeholder such as {Check-out Jam}.
export const officialField = (header: string) => COLUMNS.find(([, , id]) => id === header.toLowerCase().replace(/[^a-z]/g, ""))?.[0];
export const officialsHeaderLabel = (field: keyof OfficialRow) => COLUMNS.find(([key]) => key === field)![1];

const cell = (value: unknown) => String(value ?? "").trim();
// As the check-in form checks it.
export const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const YES = new Set(["ya", "y", "yes", "1", "true", "sm", "smoking", "merokok"]);
const NO = new Set(["", "tidak", "t", "n", "no", "0", "false", "ns", "no smoking", "non smoking", "bebas rokok"]);
// 14:00 and 14:00 WIB are written 14.00, as the cards show them.
const clock = (value: string) => value.replace(/\s*wib$/i, "").replace(":", ".");

// The sheet's rows as XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "", raw: false }) gives them.
// Errors name 1-based file rows.
export function parseOfficialsFile(rows: unknown[][]): OfficialRow[] {
  const at = new Map<keyof OfficialRow, number>();
  Array.from(rows[0] ?? [], cell).forEach((header, i) => {
    if (!header) return;
    const column = COLUMNS.find(([, , id]) => id === header.toLowerCase().replace(/[^a-z]/g, ""));
    if (!column) throw new Error(`Kolom "${header}" tidak dikenal. Kolom yang bisa dipakai: ${OFFICIAL_HEADERS.join(", ")}.`);
    if (at.has(column[0])) throw new Error(`Kolom "${header}" muncul dua kali.`);
    at.set(column[0], i);
  });
  if (!at.has("name")) throw new Error('Kolom "Nama" tidak ditemukan di baris pertama file.');

  const out: OfficialRow[] = [];
  const seen = new Map<string, number>();
  rows.slice(1).forEach((row, i) => {
    const line = i + 2;
    const cells = Array.from(row, cell);
    if (cells.every((value) => !value)) return;
    const get = (field: keyof OfficialRow) => cells[at.get(field) ?? -1] ?? "";
    const text = (field: keyof OfficialRow) => {
      const value = get(field);
      if (value.length > OFFICIAL_TEXT_MAX) throw new Error(`${officialsHeaderLabel(field)} di baris ${line} terlalu panjang (maksimal ${OFFICIAL_TEXT_MAX} karakter).`);
      return value;
    };
    const name = text("name");
    if (!name) throw new Error(`Nama di baris ${line} kosong.`);
    const key = normalizeName(name);
    if (!key) throw new Error(`Nama di baris ${line} harus berisi huruf.`);
    if (seen.has(key)) throw new Error(`Nama di baris ${line} sama dengan baris ${seen.get(key)}.`);
    seen.set(key, line);
    const phone = text("phone");

const validPhone =
  phone && /^\+?[\d\s().-]{8,32}$/.test(phone)
    ? phone
    : "";
    
    const email = text("email");
    if (email && !EMAIL.test(email)) throw new Error(`E-mail di baris ${line} tidak valid.`);
    const smoking = get("smoking").toLowerCase();
    if (!YES.has(smoking) && !NO.has(smoking)) throw new Error(`Merokok di baris ${line} harus Ya atau Tidak.`);
    const parsed: OfficialRow = {
      name,
        phone: validPhone,
      email,
      hotel: text("hotel"),
      room: text("room"),
      room_type: text("room_type"),
      smoking: YES.has(smoking),
      check_in_day: text("check_in_day"),
      check_in_time: clock(text("check_in_time")),
      check_out_day: text("check_out_day"),
      check_out_time: clock(text("check_out_time")),
      flight_code: text("flight_code"),
      flight_date: text("flight_date"),
      flight_time: clock(text("flight_time")),
      from_code: text("from_code"),
      to_code: text("to_code"),
      return_flight_code: text("return_flight_code"),
      return_flight_date: text("return_flight_date"),
      return_flight_time: clock(text("return_flight_time")),
      return_from_code: text("return_from_code"),
      return_to_code: text("return_to_code"),
      departure_flights: [],
      return_flights: [],
    };
    if (parsed.flight_code && (!parsed.from_code || !parsed.to_code)) throw new Error(`Baris ${line} punya penerbangan tanpa kolom Dari dan Ke.`);
    if (parsed.return_flight_code && (!parsed.return_from_code || !parsed.return_to_code))
      throw new Error(`Baris ${line} punya penerbangan pulang tanpa kolom Dari Pulang dan Ke Pulang.`);
    out.push(parsed);
  });
  if (out.length === 0) throw new Error("Tidak ada nama di file.");
  if (out.length > OFFICIALS_MAX) throw new Error(`Maksimal ${OFFICIALS_MAX.toLocaleString("id-ID")} nama.`);
  return out;
}

// What "Unduh contoh" gives: the header and a few rows to overwrite. MOCK data until the real list arrives.
const sample = (name: string, phone: string, email: string, room: string, room_type: string, smoking: boolean, flight_code: string, flight_time: string): OfficialRow => ({
  name,
  phone,
  email,
  hotel: "Hotel Contoh", room, room_type, smoking, check_in_day: "Jumat", check_in_time: "14.00", check_out_day: "Senin",
  check_out_time: "12.00", flight_code, flight_date: "Jumat, 18 Des 2026", flight_time, from_code: "CGK", to_code: "KNO",
  return_flight_code: flight_code.replace(/\d+$/, (n) => String(Number(n) + 1)), return_flight_date: "Senin, 21 Des 2026", return_flight_time: "15.30",
  return_from_code: "KNO", return_to_code: "CGK", departure_flights: [],
  return_flights: [],
});
export const SAMPLE_ROWS: OfficialRow[] = [
  sample("Dr. La Baruna", "081234567890", "labaruna@example.com", "502", "Suite Room", true, "GA 180", "07.00"),
  sample("Ratih Melati", "081234567891", "", "503", "Suite Room", false, "GA 182", "09.30"),
  sample("Elias Tarigan", "081234567892", "elias@example.com", "202", "Single", false, "ID 6884", "06.15"),
  sample("Danu", "081234567893", "", "105", "", true, "GA 186", "08.10"),
];
export const officialsSheet = (rows: OfficialRow[]): string[][] => [
  OFFICIAL_HEADERS,
  ...rows.map((row) => COLUMNS.map(([field]) => (field === "smoking" ? (row.smoking ? "Ya" : "Tidak") : String(row[field])))),
];

export function normalizePhone(phone: unknown): string {
  if (typeof phone !== "string" && typeof phone !== "number") {
    return "";
  }

  const digits = String(phone).replace(/\D/g, "");

  if (digits.startsWith("62") && digits.length > 8) {
    return `0${digits.slice(2)}`;
  }

  return digits;
}
