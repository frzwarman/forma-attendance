import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { guestbookDatabase } from "./guestbook-db.mjs";

let db;
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const ADMIN = id(1);
const OTHER = id(2);
// Each official is found by the phone number: 12-digit local numbers, typed with or without +62 below.
const PHONES = { ipung: "081100000001", "la bayoni": "081100000002", sahril: "081100000003", budi: "081100000004" };

before(async () => {
  db = await guestbookDatabase();
  await db.exec(`
    insert into auth.users values ('${ADMIN}'), ('${OTHER}');
    insert into public.guestbook_admins (auth_user_id) values ('${ADMIN}');
  `);
});
after(async () => db?.close());
beforeEach(async () => db.exec("delete from public.guestbook_officials"));

async function as(role, userId, run) {
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [userId || ""]);
  await db.exec(`set role ${role}`);
  try {
    return await run();
  } finally {
    await db.exec("reset role");
    await db.query("select set_config('request.jwt.claim.sub', '', false)");
  }
}
const one = async (sql, params) => (await db.query(sql, params)).rows[0]?.result;
const row = (name, key, extra = {}) => ({ name, key, phone: PHONES[key] ?? "", room: "105", hotel: "Hotel Santika", smoking: true, flight_code: "GA 180", from_code: "CGK", to_code: "KNO", ...extra });
const importList = (rows, userId = ADMIN, role = "authenticated") =>
  as(role, userId, () => one("select public.guestbook_officials_import($1::jsonb) as result", [JSON.stringify(rows) ?? null]));
const stays = (phone, role = "anon") => as(role, null, () => one("select public.guestbook_official_stays($1::text) as result", [phone]));

test("the list is for admins only; anon reaches nothing but guestbook_official_stays", async () => {
  await importList([row("Ipung", "ipung")]);
  await assert.rejects(importList([row("X", "x")], OTHER), /Hanya admin/);
  await assert.rejects(importList([row("X", "x")], null, "anon"), /permission denied/);
  await assert.rejects(as("anon", null, () => db.query("select * from public.guestbook_officials")), /permission denied/);
  await as("authenticated", OTHER, async () => assert.equal((await db.query("select * from public.guestbook_officials")).rows.length, 0));
  await as("authenticated", OTHER, async () => assert.equal((await db.query("delete from public.guestbook_officials where true returning id")).rows.length, 0));
  await as("authenticated", ADMIN, async () => assert.equal((await db.query("select * from public.guestbook_officials")).rows.length, 1));
});

test("an import replaces the list in file order, trims, and refuses an empty name or a repeated key", async () => {
  assert.equal(await importList([row(" Ipung ", "ipung"), row("Sahril", "sahril", { smoking: undefined, flight_code: undefined })]), 2);
  assert.equal(await importList([row("Budi", "budi")]), 1);
  const rows = await as("authenticated", ADMIN, async () => (await db.query("select position, name, smoking from public.guestbook_officials order by position")).rows);
  assert.deepEqual(rows, [{ position: 1, name: "Budi", smoking: true }]);
  await assert.rejects(importList([row("A", "a"), row(" ", "b")]), /Nama di baris 2 kosong/);
  await assert.rejects(importList([row("A", "a"), row("B", "a")]), /duplicate key/);
  await assert.rejects(importList([]), /Isi 1 sampai 500 nama/);
  await assert.rejects(importList(null), /Daftar tidak valid/);
  // A refused upload keeps the list.
  assert.equal((await as("authenticated", ADMIN, async () => (await db.query("select * from public.guestbook_officials")).rows)).length, 1);
});

test("official_stays gives the rows of the phone asked for, without id, position, key or phone, however the number is typed", async () => {
  await importList([row("Dr. La Bayoni", "la bayoni"), row("Ipung", "ipung", { room: "" })]);
  for (const typed of ["081100000002", "+62 811-0000-0002", "6281100000002"]) {
    const found = await stays(typed);
    assert.equal(found.length, 1, typed);
    assert.equal(found[0].name, "Dr. La Bayoni");
    assert.equal(found[0].room, "105");
    assert.deepEqual(Object.keys(found[0]).filter((k) => ["id", "position", "key", "phone", "phone_key"].includes(k)), []);
  }
  assert.deepEqual(await stays("081100009999"), []);
  assert.deepEqual(await stays("123"), []);
  assert.deepEqual(await stays(""), []);
});

test("a phone number twice in the file is refused with a readable message; legs of a trip are kept", async () => {
  await assert.rejects(importList([row("A", "ipung"), row("B", "sahril", { phone: "+62 811-0000-0001" })]), /nomor telepon duplikat/);
  const legs = [
    { code: "GA 180", date: "2026-12-18", from_code: "CGK", to_code: "UPG", departure_time: "07.00", arrival_time: "10.00" },
    { code: "GA 650", date: "2026-12-18", from_code: "UPG", to_code: "KNO", departure_time: "11.00", arrival_time: "16.00" },
  ];
  await importList([row("Ipung", "ipung", { departure_flights: legs })]);
  const [ipung] = await stays("081100000001");
  assert.deepEqual(ipung.departure_flights, legs);
  assert.deepEqual(ipung.return_flights, []);
});

test("an admin adds, edits and removes a row directly; a key already used is refused", async () => {
  await as("authenticated", ADMIN, async () => {
    await db.query("insert into public.guestbook_officials (position, key, name, room) values (1, 'a', 'A', '1'), (2, 'b', 'B', '2')");
    await db.query("update public.guestbook_officials set room = '9' where key = 'a'");
    await assert.rejects(db.query("update public.guestbook_officials set key = 'b' where key = 'a'"), /duplicate key/);
    assert.equal((await db.query("select room from public.guestbook_officials where key = 'a'")).rows[0].room, "9");
    await db.query("delete from public.guestbook_officials where key = 'b'");
    assert.equal((await db.query("select * from public.guestbook_officials")).rows.length, 1);
  });
  await as("authenticated", OTHER, async () => {
    await assert.rejects(db.query("insert into public.guestbook_officials (position, key, name) values (3, 'c', 'C')"), /row-level security/);
  });
});

test("the sheet row of an official carries the hotel and room of the list, found by the same name key", async () => {
  await db.exec(`insert into public.guestbook_officials (position, key, name, hotel, room) values (1, 'la bayoni', 'Dr. La Bayoni', 'Hotel Santika', '502')`);
  const key = await one("select private.guestbook_official_key('DR. La  Bayoni, S.H., M.H.') as result");
  assert.equal(key, "la bayoni");
  assert.equal(await one("select private.guestbook_official_key('Dr') as result"), "dr");
  await db.exec("delete from public.guestbook_checkins");
  await db.exec("insert into public.guestbook_checkins (name, phone, email) values ('LA  BAYONI', '081100000001', 'a@example.test'), ('Orang Lain', '081100000002', 'b@example.test')");
  const rows = (await db.query("select (private.guestbook_sheet_row(c, null)->'cells')::text as cells, c.name from public.guestbook_checkins c order by c.name")).rows;
  const room = (name) => Object.fromEntries(JSON.parse(rows.find((r) => r.name === name).cells));
  assert.deepEqual([room("LA  BAYONI").Hotel, room("LA  BAYONI")["Kamar Pejabat"]], ["Hotel Santika", "502"]);
  assert.deepEqual([room("Orang Lain").Hotel, room("Orang Lain")["Kamar Pejabat"]], ["", ""]);
});

test("tickets: only an admin sets them, a path outside tickets/ is refused, a new list keeps them by key, and the phone gets them", async () => {
  await importList([row("Ipung", "ipung"), row("Sahril", "sahril")]);
  await as("authenticated", ADMIN, () =>
    db.query("update public.guestbook_officials set ticket_departure = 'tickets/a.pdf', ticket_return = 'tickets/b.jpg' where key = 'ipung'"),
  );
  await assert.rejects(
    as("authenticated", ADMIN, () => db.query("update public.guestbook_officials set ticket_return = '../x.pdf' where key = 'ipung'")),
    /check constraint/,
  );
  await as("authenticated", OTHER, async () =>
    assert.equal((await db.query("update public.guestbook_officials set ticket_return = 'tickets/z.pdf' returning id")).rows.length, 0),
  );
  // A new list: Ipung is still on it and keeps both tickets; Budi is new and has none; Sahril is gone.
  await importList([row("Ipung", "ipung", { room: "106", return_flight_code: "GA 181", return_from_code: "KNO", return_to_code: "CGK" }), row("Budi", "budi")]);
  const [ipung] = await stays(PHONES.ipung);
  const [budi] = await stays(PHONES.budi);
  assert.deepEqual([ipung.room, ipung.ticket_departure, ipung.ticket_return], ["106", "tickets/a.pdf", "tickets/b.jpg"]);
  assert.deepEqual([budi.ticket_departure, budi.ticket_return], ["", ""]);
  assert.deepEqual([ipung.return_flight_code, ipung.return_from_code, ipung.return_to_code, budi.return_flight_code], ["GA 181", "KNO", "CGK", ""]);
});
