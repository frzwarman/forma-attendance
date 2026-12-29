import assert from "node:assert/strict";
import { it } from "node:test";
import { normalizeName, officialsSheet, parseOfficialsFile, SAMPLE_ROWS, toOfficial } from "./officials";

it("normalises names however they are typed, so the key matches", () => {
  for (const typed of ["La Baruna", "DR. la  baruna, S.H., M.H.", "LA BARUNA", " Dr La Baruna "]) assert.equal(normalizeName(typed), "la baruna", typed);
  assert.equal(normalizeName("fAlCaO sIlAbAn"), "falcao silaban");
  assert.notEqual(normalizeName("Kurniawan Saputra"), normalizeName("Kurniawan"));
});

it("reads the file: columns by header in any order, times as 14.00, Merokok as a flag, blank rows skipped", () => {
  const rows = [
    ["kamar", "NAMA", "Merokok", "Check in Jam", "Penerbangan", "Dari", "Ke", "Jam Terbang", "Email"],
    ["105", " Danu ", "Ya", "14:00 WIB", "GA 186", "CGK", "KNO", "08:10", " danu@example.com "],
    [],
    ["", "Galih", "tidak", "", "", "", "", "", ""],
  ];
  const [danu, galih] = parseOfficialsFile(rows);
  assert.deepEqual(danu, {
    name: "Danu", phone: "", email: "danu@example.com", hotel: "", room: "105", room_type: "", smoking: true, check_in_day: "", check_in_time: "14.00", check_out_day: "",
    check_out_time: "", flight_code: "GA 186", flight_date: "", flight_time: "08.10", from_code: "CGK", to_code: "KNO",
    return_flight_code: "", return_flight_date: "", return_flight_time: "", return_from_code: "", return_to_code: "", departure_flights: [], return_flights: [],
  });
  assert.equal(galih.smoking, false);
  assert.equal(galih.room, "");
});

it("refuses a bad header, a repeated name, a flight without a route or a Merokok it cannot read, naming the row", () => {
  assert.throws(() => parseOfficialsFile([["Kamar"], ["1"]]), /"Nama" tidak ditemukan/);
  assert.throws(() => parseOfficialsFile([["Nama", "Warna"], ["Budi", "x"]]), /"Warna" tidak dikenal/);
  assert.throws(() => parseOfficialsFile([["Nama", "nama"]]), /dua kali/);
  assert.throws(() => parseOfficialsFile([["Nama"], ["Budi"], ["DR. budi"]]), /Nama di baris 3 sama dengan baris 2/);
  assert.throws(() => parseOfficialsFile([["Nama", "E-mail"], ["Budi", "budi@"]]), /E-mail di baris 2 tidak valid/);
  assert.throws(() => parseOfficialsFile([["Nama", "Kamar"], ["", "1"]]), /Nama di baris 2 kosong/);
  assert.throws(() => parseOfficialsFile([["Nama", "Penerbangan"], ["Budi", "GA 1"]]), /Baris 2 punya penerbangan/);
  assert.throws(() => parseOfficialsFile([["Nama", "Merokok"], ["Budi", "mungkin"]]), /Merokok di baris 2/);
  assert.throws(() => parseOfficialsFile([["Nama"]]), /Tidak ada nama/);
});

it("builds the cards' data: room only, flight only, airline and city from the codes", () => {
  const [labaruna] = SAMPLE_ROWS;
  const official = toOfficial(labaruna);
  assert.equal(official.stay?.roomType, "Suite Room");
  assert.deepEqual(official.stay?.checkOut, { day: "Senin", time: "12.00" });
  assert.deepEqual(official.flight?.legs[0].to, { code: "KNO", city: "Medan" });
  assert.equal(official.flight?.legs[0].airline, "Garuda Indonesia");
  assert.equal(toOfficial({ ...labaruna, room: "", flight_code: "" }).stay, undefined);
  assert.equal(toOfficial({ ...labaruna, room: "", flight_code: "" }).flight, undefined);
  assert.equal(toOfficial({ ...labaruna, room_type: "" }).stay?.roomType, undefined);
  assert.deepEqual(official.tickets, { departure: undefined, return: undefined });
  assert.deepEqual([official.returnFlight?.legs[0].code, official.returnFlight?.legs[0].from.city, official.returnFlight?.legs[0].to.city], ["GA 181", "Medan", "Jakarta"]);
  assert.equal(toOfficial({ ...labaruna, return_flight_code: "" }).returnFlight, undefined);
  assert.deepEqual(toOfficial({ ...labaruna, ticket_return: "tickets/a.pdf" }).tickets, { departure: undefined, return: "tickets/a.pdf" });
});

it("a return flight needs its own Dari Pulang and Ke Pulang", () => {
  const head = ["Nama", "Penerbangan Pulang", "Tanggal Pulang", "Jam Pulang", "Dari Pulang", "Ke Pulang"];
  assert.deepEqual(parseOfficialsFile([head, ["Danu", "GA 181", "Senin, 21 Des 2026", "15:30", "KNO", "CGK"]])[0].return_flight_time, "15.30");
  assert.throws(() => parseOfficialsFile([head, ["Danu", "GA 181", "", "", "KNO", ""]]), /Baris 2 punya penerbangan pulang/);
});

it("the sample sheet reads back to the same rows", () => {
  assert.deepEqual(parseOfficialsFile(officialsSheet(SAMPLE_ROWS)), SAMPLE_ROWS);
});
