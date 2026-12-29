import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_MESSAGE, DEFAULT_SUBJECT, emptyColumns, fill, mailFor, unknownPlaceholders, type Recipient } from "./mailBlast";
import { SAMPLE_ROWS } from "./officials";

const wahyu: Recipient = { ...SAMPLE_ROWS[0], id: "1", name: "Wahyu", email: "danu@example.com", email_from: "checkin", room: "105", check_out_day: "19 Des 2026", check_out_time: "22.00" };

test("placeholders are the file's columns, written any case, filled with the person's row", () => {
  assert.equal(fill("{nama} · {CHECK-OUT JAM} · {Check out hari} · {Merokok}", wahyu), "Wahyu · 22.00 · 19 Des 2026 · Ya");
  const mail = mailFor(wahyu, DEFAULT_SUBJECT, DEFAULT_MESSAGE);
  assert.deepEqual([mail.to, mail.name, mail.subject], ["danu@example.com", "Wahyu", "Pengingat check-out kamar 105"]);
  assert.match(mail.body, /^Yth\. Wahyu,\n\nCheck-out kamar 105 di Hotel Contoh\nTanggal: 19 Des 2026\nJam: 22\.00\n/);
});

test("a placeholder naming no column is reported, once, and left as it is", () => {
  assert.deepEqual(unknownPlaceholders("Halo {Nama} {Tanggal}", "{Tanggal} {jam}"), ["{Tanggal}", "{jam}"]);
  assert.equal(fill("{Tanggal}", wahyu), "{Tanggal}");
  assert.deepEqual(unknownPlaceholders(DEFAULT_SUBJECT, DEFAULT_MESSAGE), []);
});

test("the columns the message uses that a person leaves empty are named, so the page can warn or skip them", () => {
  assert.deepEqual(emptyColumns(wahyu, DEFAULT_SUBJECT, DEFAULT_MESSAGE), []);
  assert.deepEqual(emptyColumns({ ...wahyu, room: "", check_out_time: " " }, DEFAULT_SUBJECT, DEFAULT_MESSAGE), ["Kamar", "Check-out Jam"]);
  // The subject is one line, however the filled-in values fall.
  assert.equal(mailFor({ ...wahyu, room: "" }, DEFAULT_SUBJECT, "").subject, "Pengingat check-out kamar");
});

test("{Kode Akses} is the person's code, and counts as empty for someone without a listed e-mail", () => {
  assert.equal(fill("Kode: {kode akses}", { ...wahyu, access_code: "ABCDEF0123" }), "Kode: ABCDEF0123");
  assert.deepEqual(unknownPlaceholders("{Kode Akses}"), []);
  assert.deepEqual(emptyColumns({ ...wahyu, access_code: "" }, "{Kode Akses}"), ["Kode Akses"]);
});
