// Sends a WhatsApp check-out reminder to everyone still checked in today, through an OpenWA gateway
// on this laptop (http://localhost:2785, see README "Pengingat check-out lewat WhatsApp").
// Run: npm run remind              lists who would get it, sends nothing
//      npm run remind -- --send    sends, a few seconds apart
//      npm run remind -- --to 0812xxxx   one test message to that number
// Needs .env.reminder.local: OPENWA_API_KEY, OPENWA_SESSION_ID, ADMIN_EMAIL, ADMIN_PASSWORD
// and optionally REMINDER_LINK (the public link of the guest book) and OPENWA_URL.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { createClient } from "@supabase/supabase-js";
import { whatsappNumber } from "../src/domain/phone.ts";
import { SESSION_ENDS } from "../src/domain/rundown.ts";

// The pause between two messages, picked at random in this range. A hundred messages take about 15 minutes.
const PAUSE_MS = [6_000, 12_000];
// This many failed sends in a row stop the run: the number may be restricted or the session gone.
const MAX_FAILURES_IN_A_ROW = 3;
const SENT_FILE = ".reminder-sent.json";

const wibDay = (time) => new Date(new Date(time).getTime() + 7 * 3600_000).toISOString().slice(0, 10);

// Who to remind at `now`: not checked out, latest check-in today (WIB), a plausible mobile number,
// one message per number. Demo seed rows (@example.com) carry made-up numbers and are never messaged.
export function recipients(rows, now) {
  const seen = new Set();
  return rows.flatMap((row) => {
    const number = whatsappNumber(row.phone);
    if (row.checked_out_at || wibDay(row.last_checked_in_at ?? row.created_at) !== wibDay(now)) return [];
    if (/@example\.com$/i.test(row.email) || !/^\d{10,15}$/.test(number) || seen.has(number)) return [];
    seen.add(number);
    return [{ id: row.id, name: row.name, number }];
  });
}

// The session end nearest to `now`: a run is remembered under it, so a second run does not message twice.
export const nearestEnd = (now) =>
  SESSION_ENDS.reduce((best, end) => (Math.abs(Date.parse(end) - now) < Math.abs(Date.parse(best) - now) ? end : best));

export const reminderText = (name, link) =>
  `Halo ${name}, sesi ini segera berakhir. Mohon check-out sebelum meninggalkan ruangan: buka ` +
  `${link || "kembali halaman buku tamu"} di ponsel yang Anda pakai saat check-in, pilih Registrasi, ` +
  `lalu Check out sekarang. Terima kasih. (Pesan otomatis dari panitia)`;

async function main() {
  const env = process.env;
  const need = (name) => env[name] || fail(`${name} belum diisi di .env.reminder.local`);
  const fail = (message) => {
    console.error(message);
    process.exit(1);
  };
  const args = process.argv.slice(2);
  const send = args.includes("--send");
  const to = args.includes("--to") ? args[args.indexOf("--to") + 1] : null;
  const base = `${(env.OPENWA_URL || "http://localhost:2785").replace(/\/+$/, "")}/api/sessions/${need("OPENWA_SESSION_ID")}`;
  const openwa = (path, body) =>
    fetch(base + path, {
      method: body ? "POST" : "GET",
      headers: { "X-API-Key": need("OPENWA_API_KEY"), "Content-Type": "application/json" },
      body: body && JSON.stringify(body),
    });
  const sendText = async (number, text) => {
    const response = await openwa("/messages/send-text", { chatId: `${number}@c.us`, text });
    if (!response.ok) throw new Error(`${response.status} ${(await response.text()).slice(0, 200)}`);
  };

  const session = await openwa("").then((r) => (r.ok ? r.json() : fail(`OpenWA menjawab ${r.status}: periksa kunci API dan ID sesi`)), () => fail("OpenWA tidak bisa dihubungi: jalankan dulu (lihat README)"));
  console.log(`Sesi OpenWA "${session.name}": ${session.status}`);
  if ((send || to) && session.status !== "ready") fail("Sesi WhatsApp belum siap (ready): pindai QR di http://localhost:2785 dulu.");

  if (to) {
    await sendText(whatsappNumber(to), reminderText("Panitia (uji coba)", env.REMINDER_LINK));
    return console.log(`Pesan uji coba dikirim ke ${whatsappNumber(to)}`);
  }

  const supabase = createClient(need("EXPO_PUBLIC_SUPABASE_URL"), need("EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY"), { auth: { persistSession: false } });
  const signIn = await supabase.auth.signInWithPassword({ email: need("ADMIN_EMAIL"), password: need("ADMIN_PASSWORD") });
  if (signIn.error) fail(`Masuk sebagai admin gagal: ${signIn.error.message}`);
  // One page of PostgREST (1,000 rows) is plenty for the people still present on one day.
  const { data, error } = await supabase.from("guestbook_checkins").select("id,name,phone,email,created_at,last_checked_in_at,checked_out_at").is("checked_out_at", null);
  if (error) fail(`Membaca check-in gagal: ${error.message}`);

  const key = nearestEnd(Date.now());
  const sent = existsSync(SENT_FILE) ? JSON.parse(readFileSync(SENT_FILE, "utf8")) : {};
  const done = new Set(sent[key] ?? []);
  const list = recipients(data, Date.now()).filter((person) => !done.has(person.id));
  console.log(`Pengingat untuk sesi yang berakhir ${key}: ${list.length} orang belum check-out${done.size ? `, ${done.size} sudah dikirimi` : ""}`);
  if (!send) {
    for (const person of list) console.log(`  ${person.number}  ${person.name}`);
    return console.log("Belum ada yang dikirim. Tambahkan --send untuk mengirim.");
  }

  let failures = 0;
  for (const [index, person] of list.entries()) {
    // Someone may have checked out while the earlier messages went out.
    const { data: row } = await supabase.from("guestbook_checkins").select("checked_out_at").eq("id", person.id).maybeSingle();
    if (row?.checked_out_at) {
      console.log(`${index + 1}/${list.length} ${person.name}: sudah check-out, dilewati`);
      continue;
    }
    try {
      await sendText(person.number, reminderText(person.name, env.REMINDER_LINK));
      failures = 0;
      done.add(person.id);
      writeFileSync(SENT_FILE, JSON.stringify({ ...sent, [key]: [...done] }));
      console.log(`${index + 1}/${list.length} ${person.name}: terkirim`);
    } catch (problem) {
      console.error(`${index + 1}/${list.length} ${person.name} (${person.number}): gagal, ${problem.message}`);
      if (++failures >= MAX_FAILURES_IN_A_ROW) fail(`${failures} gagal berturut-turut: berhenti. Periksa sesi di http://localhost:2785, lalu jalankan lagi (yang sudah terkirim tidak diulang).`);
    }
    if (index < list.length - 1) await sleep(PAUSE_MS[0] + Math.random() * (PAUSE_MS[1] - PAUSE_MS[0]));
  }
  console.log("Selesai.");
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await main();
