import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import vm from "node:vm";
import ts from "typescript";
import "../demo/site/race.js";

const race = globalThis.formaRace;
const root = path.join(import.meta.dirname, ".."), read = (file) => fs.readFileSync(path.join(root, file), "utf8");

// A browser page with only the stand-in in it.
function demoPage(more) {
  const page = { crypto, Headers, Request, Response, URL, setTimeout, location: new URL("http://demo.test/registrasi/"), fetch: () => assert.fail("a request went out"), ...more };
  page.window = page.parent = page;
  return page;
}
const run = (page) => vm.runInNewContext(read("demo/site/race.js") + read("demo/site/backend.js"), page);
const asks = (page) => async (name, body = {}) => (await page.fetch(`/rest/v1/rpc/guestbook_${name}`, { method: "POST", body: JSON.stringify(body) })).json();

test("whatever you pick, 87 phones answer within the time, each once, and your vote decides", () => {
  for (const options of [2, 3, 4, 6, 20])
    for (let mine = 0; mine < options; mine++) {
      const votes = race("00000000-0000-4000-8000-000000000001", options, mine);
      assert.equal(new Set(votes.map((v) => v.phone)).size, 87);
      assert.ok(votes.every((v, i) => v.at >= (votes[i - 1]?.at ?? 0) && v.at <= 18000 && v.pick >= 0 && v.pick < options));
      const count = Array(options).fill(0);
      count[mine]++; // yours, before theirs
      const leaders = new Set();
      for (const { pick } of votes) {
        count[pick]++;
        if (count.filter((n) => n === Math.max(...count)).length === 1) leaders.add(count.indexOf(Math.max(...count)));
      }
      assert.equal(votes.at(-1).pick, mine, "the last phone decides");
      assert.ok(votes.at(-1).at - votes.at(-2).at > 2000, "and the wall, which asks every 2 s, shows the count before it");
      assert.equal(count.reduce((a, b) => a + b), 88);
      assert.equal(Math.max(...count), count[mine]);
      const second = Math.max(...count.filter((_, k) => k !== mine));
      assert.equal(count[mine] - second, options === 2 ? 0 : 1, `${options} options, pick ${mine}: ${count}`);
      assert.ok(leaders.size === 2, "the lead changes hands");
    }
});

test("the same vote always goes the same way", () => {
  assert.deepEqual(race("a", 4, 1), race("a", 4, 1));
  assert.notDeepEqual(race("a", 4, 1), race("b", 4, 1));
});

test("the page opens on a vote whose first numbers are the ones in index.html, and Sharks win it by one", () => {
  const film = globalThis.formaFilm, tally = (votes) => votes.reduce((n, v) => n.with(v.pick, n[v.pick] + 1), [0, 0, 0, 0]);
  assert.equal(new Set(film.map((v) => v.phone)).size, 87, "every phone of the hall, once");
  const rows = [...read("demo/site/index.html").split('id="film"')[1].matchAll(/<li( class="first")? style="--s:([.\d]+)">(\w+)<b>(\d+)<small> · (\d+)%/g)];
  const start = tally(film.filter((v) => v.at < 0)), sum = start.reduce((a, b) => a + b);
  assert.deepEqual(rows.map((r) => +r[4]), start);
  assert.deepEqual(rows.map((r) => [+r[5], +r[2]]), start.map((n) => Math.round((n * 100) / sum)).map((share) => [share, share / 100]));
  assert.deepEqual(rows.map((r) => !!r[1]), start.map((n) => n === Math.max(...start)));
  assert.match(read("demo/site/index.html"), new RegExp(`● ${sum} voted so far`));
  assert.deepEqual(rows.map((r, k) => [r[3], tally(film)[k]]).sort((a, b) => b[1] - a[1]).slice(0, 2), [["Sharks", 35], ["Aliens", 34]]);
  assert.ok(film.at(-1).at < 6500 && film.at(-1).at - film.at(-2).at > 2000, "over in seven seconds, the last phone makes the hall wait");
});

test("a browser that stores nothing still keeps the evening, and no request leaves it", async () => {
  const page = demoPage();
  Object.defineProperty(page, "localStorage", { get: () => { throw new Error("blocked"); } });
  run(page);
  const rpc = asks(page);
  assert.equal((await rpc("check_in", { p_name: "Ada", p_phone: "0812 0000 9999", p_email: "you@example.org" })).status, "created");
  const { poll } = await rpc("poll_results"), ballot = { p_poll_id: poll.id, p_device_id: "a", p_picks: [2] };
  assert.equal((await rpc("cast_ballot", ballot)).status, "recorded");
  assert.deepEqual(await rpc("cast_ballot", { ...ballot, p_picks: [0] }), { status: "already", picks: [2] }, "one phone, one vote");
  const { name, vote, hall } = page.formaDemo.you();
  assert.deepEqual([name, vote, hall.length], ["Ada", 2, 87]);
  await assert.rejects(page.fetch("https://example.com/"), /talks to no server/);
});

test("the vote closes itself once, with the last phone; the next day, or when nothing kept can be read, the evening starts afresh", async () => {
  let clock = Date.now();
  const kept = {}, localStorage = new Proxy(kept, { get: (_, k) => ({ getItem: (key) => kept[key] ?? null, setItem: (key, v) => (kept[key] = v), removeItem: (key) => delete kept[key] })[k] });
  class Clock extends Date { constructor(...t) { super(...(t.length ? t : [clock])); } static now() { return clock; } }
  const open = () => { const page = demoPage({ localStorage, Date: Clock }); run(page); return page; };
  let page = open(), rpc = asks(page);
  await rpc("check_in", { p_name: "Ada", p_phone: "0812 0000 9999", p_email: "you@example.org" });
  await rpc("cast_ballot", { p_poll_id: (await rpc("poll_results")).poll.id, p_device_id: "a", p_picks: [1] });
  const at = page.formaDemo.you().hall.at(-1).at;
  clock = at - 1;
  let now = await rpc("poll_results");
  assert.deepEqual([now.poll.is_open, now.voters], [true, 87]);
  clock = at;
  now = await rpc("poll_results");
  assert.deepEqual([now.poll.is_open, now.voters, now.counts[1]], [false, 88, 35], "the last vote and the end in one answer");
  await rpc("save_poll", { p_options: now.poll.options, p_max_picks: 1, p_title: "Again" });
  assert.equal((await rpc("poll_results")).poll.is_open, true, "opened again by hand, it stays open");

  kept["guestbook.checkouts"] = "[1]";
  assert.equal(open().formaDemo.you().name, "Ada", "the same evening after a reload");
  clock += 13 * 36e5;
  assert.equal(open().formaDemo.you().name, undefined);
  assert.equal(kept["guestbook.checkouts"], undefined, "what the app kept on the phone goes with it");
  Object.assign(kept, { "forma.demo": "{broken", "guestbook.evote": "x" });
  assert.equal(open().formaDemo.you().guests > 100, true);
  assert.equal(kept["guestbook.evote"], undefined);
});

// The demo's pages, everything they import, and the words in there. Not looked at: what only the organiser's other pages use, extra
// questions, materials and slides (this event has none), and the column titles of the exported file.
test("every Indonesian sentence a visitor can meet has an English one", () => {
  const elsewhere = /settingsAdmin|eventAdmin|officials|mail|pdfPages|formFields|NoAccess|Masuk|OfficialStay|roomPng|EventGuide|EventSlides|WhatsAppHelp|domain\/export/i;
  const indonesian = /(^|[^\p{L}])(yang|dan|ke|di|dari|dalam|dengan|sejak|peserta|orang|sudah|belum|tidak|untuk|hari|jawaban|pesan|nama|suara|pilih|pilihan|ganti|unggah|mengunggah|sesi|simpan|tutup|voting|terakhir|baru|judul|boleh|tambah|hitungan|halaman|berkas|ukuran|gambar|foto|kamera|ini|semua|ya|batal|kirim|dikirim|dimulai|tercatat|mulai|masih|lokasi|kamar|telepon|waktu|tampilkan|sembunyikan|pukul|tanggal|cari|cocok|coba|roda|putar|hadiah|pemenang|daftar|acara|laporan|undian|keluar|hapus|menghapus|ubah|kembali|terima|silakan|isi|wajib|gagal|memuat|dimuat|kosongkan|menyimpan|mencatat|mengirim|mengundi|menutup|atau|bila|jumlah|hasil|kesan|panitia|lanjut|sampai|puncak|ramai|lainnya|nilai|divisi|dibuka|ditutup|maksimal|minimal|karakter|layar|nanti|tunggu|opsional|hubungi|pengingat|bagikan|perangkat|kolom|baris|database|koneksi)(?![\p{L}])/iu;
  const page = { document: { documentElement: {} }, MutationObserver: class { constructor(seen) { page.seen = seen; } observe() {} } };
  vm.runInNewContext(read("demo/site/english.js"), page);
  const english = (text) => { const target = { nodeType: 3, nodeValue: text }; page.seen([{ type: "characterData", target }]); return target.nodeValue !== text; };
  const swaps = Object.fromEntries([...read("metro.config.js").matchAll(/"(src[^"]+)": "(demo[^"]+)"/g)].map(([, from, to]) => [from, to]));
  const found = (base) => ["", ".ts", ".tsx"].map((end) => base + end).find((file) => /\.tsx?$/.test(file) && fs.existsSync(path.join(root, file)));
  const todo = ["registrasi", "vote", "informasi", ...["_layout", "index", "evote", "hasil-evote", "undian", "laporan"].map((name) => "admin/" + name)].map((name) => `src/app/${name}.tsx`);
  const seen = new Set(), missing = [];
  for (const file of todo) {
    if (seen.has(file)) continue;
    seen.add(file);
    const code = read(file);
    for (const { fileName } of ts.preProcessFile(code).importedFiles) {
      const base = path.join(path.dirname(file), fileName), next = fileName.startsWith(".") && found(swaps[base] ?? base);
      if (next) todo.push(next);
    }
    if (elsewhere.test(file)) continue;
    // every text an expression can become, with one sample for what is computed
    const forms = (node, sample) =>
      ts.isParenthesizedExpression(node) ? forms(node.expression, sample)
      : ts.isConditionalExpression(node) ? [...forms(node.whenTrue, sample), ...forms(node.whenFalse, sample)]
      : ts.isTemplateExpression(node) ? node.templateSpans.reduce((all, s) => all.flatMap((t) => forms(s.expression, sample).map((v) => t + v + s.literal.text)), [node.head.text])
      : [ts.isStringLiteralLike(node) || ts.isJsxText(node) ? node.text : sample];
    (function walk(node) {
      if (ts.isImportDeclaration(node) || ts.isTypeNode(node)) return;
      const whole = ts.isTemplateExpression(node);
      if (whole || ts.isJsxText(node) || ts.isStringLiteralLike(node)) {
        const tries = ["3", "Sesi 3", ""].map((sample) => forms(node, sample).flatMap((t) => t.split("**")).map((t) => t.replace(/\s+/g, " ").trim()));
        tries[0].forEach((t, i) => {
          const words = tries.map((all) => all[i]), code = /^[\w./:?=&*,()-]+$/.test(t.replace(/^\p{Lu}/u, " "));
          if (indonesian.test(t) && !code && !words.some(english)) missing.push(`${file}: ${t}`);
        });
      }
      if (!whole) ts.forEachChild(node, walk);
    })(ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX));
  }
  assert.ok(seen.size > 50, `only ${seen.size} files`);
  assert.deepEqual(missing, ["src/domain/checkin.ts: Peserta Uji 3"], "that one is what a button on localhost fills in");
});

test("only the demo build takes the files of demo/", () => {
  const swaps = (FORMA_DEMO) => execFileSync(process.execPath, ["-p", "String(require('./metro.config.js').resolver.resolveRequest).includes('demo')"], { cwd: new URL("..", import.meta.url), env: { ...process.env, FORMA_DEMO } }).toString().trim();
  assert.deepEqual([swaps(""), swaps("1")], ["false", "true"]);
});
