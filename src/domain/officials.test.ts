import assert from "node:assert/strict";
import { it } from "node:test";
import { normalizeName, officialsSheet, parseOfficialsFile, SAMPLE_ROWS, toOfficial } from "./officials";

it("normalises names however they are typed, so the key matches", () => {
  for (const typed of ["La Bayoni", "DR. la  bayoni, S.H., M.H.", "LA BAYONI", " Dr La Bayoni "]) assert.equal(normalizeName(typed), "la bayoni", typed);
  assert.equal(normalizeName("fAlCaO sIlAbAn"), "falcao silaban");
  assert.notEqual(normalizeName("Kurniawan Saputra"), normalizeName("Kurniawan"));
});

it("reads the file: columns by header in any order, times as 14.00, Merokok as a flag, blank rows skipped", () => {
  const rows = [
    ["kamar", "NAMA", "Merokok", "Check in Jam", "Penerbangan", "Dari", "Ke", "Jam Terbang"],
    ["105", " Ipung ", "Ya", "14:00 WIB", "GA 186", "CGK", "KNO", "08:10"],
    [],
    ["", "Sahril", "tidak", "", "", "", "", ""],
  ];
  const [ipung, sahril] = parseOfficialsFile(rows);
  assert.deepEqual(ipung, {
    name: "Ipung", hotel: "", room: "105", room_type: "", smoking: true, check_in_day: "", check_in_time: "14.00", check_out_day: "",
    check_out_time: "", flight_code: "GA 186", flight_date: "", flight_time: "08.10", from_code: "CGK", to_code: "KNO",
  });
  assert.equal(sahril.smoking, false);
  assert.equal(sahril.room, "");
});

it("refuses a bad header, a repeated name, a flight without a route or a Merokok it cannot read, naming the row", () => {
  assert.throws(() => parseOfficialsFile([["Kamar"], ["1"]]), /"Nama" tidak ditemukan/);
  assert.throws(() => parseOfficialsFile([["Nama", "Warna"], ["Budi", "x"]]), /"Warna" tidak dikenal/);
  assert.throws(() => parseOfficialsFile([["Nama", "nama"]]), /dua kali/);
  assert.throws(() => parseOfficialsFile([["Nama"], ["Budi"], ["DR. budi"]]), /Nama di baris 3 sama dengan baris 2/);
  assert.throws(() => parseOfficialsFile([["Nama", "Kamar"], ["", "1"]]), /Nama di baris 2 kosong/);
  assert.throws(() => parseOfficialsFile([["Nama", "Penerbangan"], ["Budi", "GA 1"]]), /Baris 2 punya penerbangan/);
  assert.throws(() => parseOfficialsFile([["Nama", "Merokok"], ["Budi", "mungkin"]]), /Merokok di baris 2/);
  assert.throws(() => parseOfficialsFile([["Nama"]]), /Tidak ada nama/);
});

it("builds the cards' data: room only, flight only, airline and city from the codes", () => {
  const [labayoni] = SAMPLE_ROWS;
  const official = toOfficial(labayoni);
  assert.equal(official.stay?.roomType, "Suite Room");
  assert.deepEqual(official.stay?.checkOut, { day: "Senin", time: "12.00" });
  assert.deepEqual(official.flight?.to, { code: "KNO", city: "Medan" });
  assert.equal(official.flight?.airline, "Garuda Indonesia");
  assert.equal(toOfficial({ ...labayoni, room: "", flight_code: "" }).stay, undefined);
  assert.equal(toOfficial({ ...labayoni, room: "", flight_code: "" }).flight, undefined);
  assert.equal(toOfficial({ ...labayoni, room_type: "" }).stay?.roomType, undefined);
  assert.deepEqual(official.tickets, { departure: undefined, arrival: undefined });
  assert.deepEqual(toOfficial({ ...labayoni, ticket_arrival: "tickets/a.pdf" }).tickets, { departure: undefined, arrival: "tickets/a.pdf" });
});

it("the sample sheet reads back to the same rows", () => {
  assert.deepEqual(parseOfficialsFile(officialsSheet(SAMPLE_ROWS)), SAMPLE_ROWS);
});
