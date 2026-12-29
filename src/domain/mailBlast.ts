import { officialField, officialsHeaderLabel, type OfficialRow } from "./officials";

// Kirim E-mail: one message to everyone on Kamar & Penerbangan, each filled in with their own row. A
// placeholder is a column of the file in braces, {Nama} or {Check-out Jam}, written any case.

// An official as guestbook_mail_recipients gives them: email is the list's own, else the one typed at
// check-in under the same phone (email_from says which; empty: none).
// access_code: only with email_from "list". The e-mail typed at check-in may not be the official's own.
export type Recipient = OfficialRow & { id: string; access_code?: string; email_from: "list" | "checkin" | "" };
export type Mail = { name: string; to: string; subject: string; body: string };

// Per request to the Google Sheet script: about 20 seconds of sending, well under its 6 minutes.
export const MAIL_BATCH = 20;
export const DEFAULT_SUBJECT = "Pengingat check-out kamar {Kamar}";
export const DEFAULT_MESSAGE = `Yth. {Nama},

Check-out kamar {Kamar} di {Hotel}
Tanggal: {Check-out Hari}
Jam: {Check-out Jam}

Segera check-out. Harap periksa barang bawaan, jangan sampai ada yang tertinggal.`;
// Shown under the message as what can be used.
export const PLACEHOLDERS = (["name", "hotel", "room", "room_type", "check_in_day", "check_in_time", "check_out_day", "check_out_time", "flight_code", "flight_date", "flight_time", "return_flight_code", "return_flight_date", "return_flight_time"] as const).map(
  (field) => `{${officialsHeaderLabel(field)}}`,
).concat("{Kode Akses}");

// Every column of the file, and the access code, which is not in the file.
type Person = OfficialRow & { access_code?: string };
const mailField = (name: string): keyof Person | undefined => (/^\s*kode[\s-]*akses\s*$/i.test(name) ? "access_code" : officialField(name));
const fieldLabel = (field: keyof Person) => (field === "access_code" ? "Kode Akses" : officialsHeaderLabel(field));

const PLACEHOLDER = /\{([^{}\n]{1,40})\}/g;
const placeholders = (text: string) => Array.from(text.matchAll(PLACEHOLDER), (match) => match[1]);
const value = (person: Person, field: keyof Person) => (field === "smoking" ? (person.smoking ? "Ya" : "Tidak") : String(person[field] ?? "").trim());

// Placeholders that name no column: sent as they are, so the page refuses them.
export const unknownPlaceholders = (...texts: string[]) => [...new Set(texts.flatMap(placeholders).filter((name) => !mailField(name)).map((name) => `{${name}}`))];

// The columns a person leaves empty that the message uses: their e-mail would have a gap there.
export const emptyColumns = (person: Person, ...texts: string[]) => [
  ...new Set(texts.flatMap(placeholders).flatMap((name) => {
    const field = mailField(name);
    return field && !value(person, field) ? [fieldLabel(field)] : [];
  })),
];

export const fill = (text: string, person: Person) =>
  text.replace(PLACEHOLDER, (whole, name: string) => {
    const field = mailField(name);
    return field ? value(person, field) : whole;
  });

export const mailFor = (person: Recipient, subject: string, body: string): Mail => ({
  name: person.name,
  to: person.email,
  subject: fill(subject, person).replace(/\s+/g, " ").trim(),
  body: fill(body, person),
});
