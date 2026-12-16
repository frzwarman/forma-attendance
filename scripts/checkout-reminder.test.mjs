import assert from "node:assert/strict";
import { it } from "node:test";
import { nearestEnd, recipients, reminderText } from "./checkout-reminder.mjs";

const now = Date.parse("2026-12-19T11:50:00+07:00");
const row = (over) => ({ id: "a", name: "Budi", phone: "0812-1111-2222", email: "budi@kantor.id", created_at: "2026-12-19T02:00:00Z", last_checked_in_at: null, checked_out_at: null, ...over });

it("reminds only people still checked in today, once per number, never demo rows", () => {
  const rows = [
    row({}),
    row({ id: "b", name: "Budi lagi", phone: "+62 812 1111 2222" }), // same number
    row({ id: "c", phone: "081300000001", checked_out_at: "2026-12-19T04:00:00Z" }),
    row({ id: "d", phone: "081300000002", created_at: "2026-12-18T02:00:00Z" }), // yesterday, never came back
    row({ id: "e", phone: "081300000003", created_at: "2026-12-18T02:00:00Z", last_checked_in_at: "2026-12-19T01:00:00Z" }),
    row({ id: "f", phone: "081300000004", email: "demo@example.com" }),
    row({ id: "g", phone: "12345" }),
    row({ id: "h", phone: "081300000005", created_at: "2026-12-18T17:30:00Z" }), // 00:30 WIB today
  ];
  assert.deepEqual(recipients(rows, now), [
    { id: "a", name: "Budi", number: "6281211112222" },
    { id: "e", name: "Budi", number: "6281300000003" },
    { id: "h", name: "Budi", number: "6281300000005" },
  ]);
});

it("files a run under the nearest session end", () => {
  assert.equal(nearestEnd(now), "2026-12-19T12:00:00+07:00");
  assert.equal(nearestEnd(Date.parse("2026-12-19T15:40:00+07:00")), "2026-12-19T16:00:00+07:00");
});

it("writes the reminder with the name and the link", () => {
  assert.match(reminderText("Budi", "https://acara.example"), /^Halo Budi, .*buka https:\/\/acara\.example di ponsel/);
  assert.match(reminderText("Budi", ""), /buka kembali halaman buku tamu di ponsel/);
});
