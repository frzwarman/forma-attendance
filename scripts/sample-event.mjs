// Draws every picture, video and PDF of the invented event, and Forma's icons: node scripts/sample-event.mjs
// Nobody in it exists. Needs ffmpeg, cwebp and Playwright's Chromium (or PLAYWRIGHT_CHROMIUM_EXECUTABLE).
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium } from "@playwright/test";

const root = path.join(import.meta.dirname, ".."), at = (...p) => path.join(root, ...p), read = (f) => fs.readFileSync(at(f));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "forma-event-"));
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined });
const page = await browser.newPage();
const data = (f, type) => `data:${type};base64,${read(f).toString("base64")}`;
const FONT = data("demo/site/fonts/plus-jakarta-sans-latin.woff2", "font/woff2"), BACK = data("demo/background.jpg", "image/jpeg");
const LOGO = read("demo/site/forma-logo.svg").toString(), WHITE = read("demo/site/forma-logo-white.svg").toString();
const css = `@font-face{font-family:J;src:url(${FONT});font-weight:200 800}*{box-sizing:border-box;margin:0}html{-webkit-print-color-adjust:exact}
body{font:500 26px/1.5 J;color:#1e1e1e;background:#fff}.dark{background:#00243f url(${BACK}) center/cover;color:#fff}h1{font-weight:800;line-height:1.08;letter-spacing:-.02em}.red{color:#ec1c24}
.mono{display:grid;place-items:center;border-radius:50%;background:#00243f;color:#fff;font-weight:800;flex:none}`;
async function show(width, height, body, cls = "") {
  await page.setViewportSize({ width, height });
  await page.setContent(`<style>${css}</style><body class="${cls}">${body}`);
  await page.evaluate(async () => { await document.fonts.ready; for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame); });
}
const jpg = (file) => page.screenshot({ path: at(file), type: "jpeg", quality: 82 });
async function webp(file, alpha) {
  const png = path.join(tmp, "a.png");
  await page.screenshot({ path: png, omitBackground: !!alpha });
  execFileSync("cwebp", ["-quiet", "-q", "82", png, "-o", at(file)]);
}

// Icons, logo, background and the ring in the corner of the check-in page.
const mark = (r) => `<rect width="32" height="32" fill="#00243f"/><g transform="translate(16 16) scale(${r})"><circle r="9.5" fill="none" stroke="#fff" stroke-width="4"/><circle r="3.6" fill="#ec1c24"/></g>`;
for (const [name, size, r] of [["app-icon", 1024, 1], ["adaptive-icon", 1024, 0.8], ["favicon", 64, 1]]) {
  await show(size, size, `<svg style="display:block" viewBox="0 0 32 32">${mark(r)}</svg>`);
  await page.screenshot({ path: at(`assets/brand/${name}.png`) });
}
fs.copyFileSync(at("demo/logo.png"), at("assets/brand/forma-logo.png"));
fs.copyFileSync(at("demo/background.jpg"), at("assets/brand/forma-background.jpg"));
const rings = [215, 170, 125, 80].map((r, i) => `<circle r="${r}" fill="none" stroke="#fff" stroke-width="${3 + i * 4}" stroke-opacity="${0.25 + i * 0.25}" stroke-dasharray="${i % 2 ? "2 14" : "none"}" stroke-linecap="round"/>`).join("");
await show(480, 502, `<style>body{background:none!important}</style><svg style="display:block" viewBox="-240 -251 480 502">${rings}<circle r="34" fill="#ec1c24"/></svg>`);
await webp("assets/brand/forma-sphere.webp", true);

// The opening animation and the banner: a page drawn at a moment t, filmed frame by frame.
const EVENT = { name: "Forma Day 2026", line: "Dua hari tentang acara yang berjalan lancar", where: "Bandung, 10 - 11 Desember 2026", note: "Contoh acara. Tidak ada peserta sungguhan." };
async function film(name, still, width, height, seconds, body, draw, poster, full) {
  await show(width, height, body, "dark");
  await page.evaluate((code) => (window.draw = new Function("t", "const $=(s)=>document.querySelector(s),e=(a,b)=>{const k=Math.min(1,Math.max(0,(t-a)/(b-a)));return 1-(1-k)**3};" + code)), draw);
  const dir = fs.mkdtempSync(path.join(tmp, "f"));
  for (let i = 0; i < seconds * 25; i++) {
    await page.evaluate((t) => window.draw(t), i / 25);
    await page.screenshot({ path: path.join(dir, `${String(i).padStart(4, "0")}.png`) });
  }
  const ff = (...a) => execFileSync("ffmpeg", ["-v", "error", "-y", "-framerate", "25", "-i", path.join(dir, "%04d.png"), "-vf", "format=yuv420p", "-an", ...a], { stdio: ["ignore", "ignore", "inherit"] });
  ff("-c:v", "libsvtav1", "-preset", "5", "-crf", "46", at(`assets/event/${name}.webm`));
  ff("-c:v", "libx264", "-preset", "veryslow", "-crf", "30", "-profile:v", "high", "-level:v", "4.0", "-movflags", "+faststart", at(`assets/event/${name}.mp4`));
  const pick = (t, file, ...size) => execFileSync("cwebp", ["-quiet", "-q", "82", ...size, path.join(dir, `${String(Math.round(t * 25)).padStart(4, "0")}.png`), "-o", at(file)]);
  pick(poster, `assets/event/${name}-poster.webp`, "-resize", "480", "0");
  pick(full, still);
}
await film("intro", "assets/event/intro-end.webp", 960, 568, 5,
  `<div style="position:absolute;inset:0;display:grid;place-items:center"><i id="r" style="position:absolute;width:150px;height:150px;border:44px solid #fff;border-radius:50%"></i><i id="d" style="position:absolute;width:52px;height:52px;background:#ec1c24;border-radius:50%"></i><div id="l">${WHITE}</div></div>`,
  "const out=1-e(1.8,2.4);$('#d').style.transform='scale('+(e(0.1,.8)*out)+')';$('#r').style.transform='scale('+(e(.6,1.5)*out)+')';const l=e(2.1,3);$('#l').style.cssText='opacity:'+l+';transform:scale('+(.9+.1*l)+')'", 0, 4.9);
await film("kv-forma", "assets/event/kv-forma-end.webp", 1280, 548, 7,
  `<div style="padding:52px 80px"><div style="width:210px;margin-left:-20px">${WHITE.replace("<svg", '<svg style="width:100%;height:auto"')}</div><h1 id="a" style="font-size:104px;margin-top:34px">${EVENT.name}</h1><p id="b" style="font-size:36px;margin-top:14px">${EVENT.line}</p><p id="c" style="font-size:30px;font-weight:700;margin-top:34px">${EVENT.where}</p></div>`,
  "const out=1-e(6.2,6.9);['a','b','c'].forEach((n,i)=>{const k=e(.4+i*.4,1.4+i*.4);$('#'+n).style.cssText+=';opacity:'+k*out+';transform:translateY('+(1-k)*30+'px)'})", 0, 4);
await show(960, 611, `<div style="padding:64px"><div style="width:190px;margin-left:-18px">${WHITE.replace("<svg", '<svg style="width:100%;height:auto"')}</div><h1 style="font-size:92px;margin-top:70px">${EVENT.name}</h1><p style="font-size:32px;margin-top:18px">${EVENT.line}</p><p style="font-weight:700;margin-top:44px">${EVENT.where}</p></div>`, "dark");
await webp("assets/event/kv-forma.webp");

// Nine speakers who do not exist: initials instead of a photograph.
const people = [
  ["Dr. Arif Permana", "arif-permana", 9, 1605, [820, 310], "Perancang acara", "Alur peserta dari pintu sampai kursi"],
  ["Muhammad Bagas Al Farid", "muhammad-bagas-al-farid", 7, 1605, [960, 590], "Pengelola data peserta", "Daftar hadir yang selalu cocok"],
  ["Adrian Teo", "adrian-teo", 1, 1605, [1240, 300], "Penata suara", "Suara yang jelas di aula besar"],
  ["I Made Dwi Saputra (Dwi)", "dwi-saputra", 4, 1754, [524, 1000], "Penata panggung", "Layar yang terbaca dari baris belakang"],
  ["Bimo Hartawan", "bimo-hartawan", 2, 1754, [1240, 220], "Koordinator lapangan", "Mengurai antrean pukul delapan"],
  ["Reza Kurnianto", "reza-kurnianto", 2, 1754, [1060, 140], "Pemandu voting", "Satu ponsel, satu suara"],
  ["Yohanes Pratomo (Anes)", "yohanes-pratomo", 2, 1754, [1240, 520], "Pembawa acara", "Undian yang ditunggu semua orang"],
  ["Clara Wibisono", "clara-wibisono", 1, 1605, [1240, 232], "Penulis laporan", "Dari angka menjadi cerita"],
  ["Tim Panggung", "tim-panggung", 1, 1754, null, "Kru di balik layar", "Bekerja dalam gelap"],
];
const initials = (name) => name.replace(/^Dr\. |\(.*/g, "").trim().split(" ").slice(0, 2).map((w) => w[0]).join("");
const lines = (n) => Array.from({ length: n }, (_, i) => `<div style="height:16px;border-radius:8px;background:#e3e8ec;margin-top:22px;width:${[96, 88, 93, 71][i % 4]}%"></div>`).join("");
for (const [name, file, count, height, profile, role, talk] of people) {
  for (let i = 1; i <= count; i++) {
    const head = i === 1 ? `<div style="display:flex;gap:44px;align-items:center"><div class="mono" style="width:190px;height:190px;font-size:72px">${initials(name)}</div><div><h1 style="font-size:64px">${name}</h1><p style="font-size:32px">${role}</p></div></div>` : "";
    await show(1240, height, `<div style="padding:90px">${head}<h1 class="red" style="font-size:36px;margin-top:70px">${i === 1 ? "Materi: " + talk : "Pengalaman, bagian " + (i - 1)}</h1>${lines(18)}<p style="margin-top:60px;color:#66727c">Orang ini rekaan, untuk contoh acara Forma. Halaman ${i} dari ${count}</p></div>`);
    await jpg(`public/narasumber/${file}-${i}.jpg`);
  }
  if (!profile) continue;
  const [w, h] = profile, tall = h > w, m = tall ? 300 : Math.round(Math.min(h * 0.66, 260)), f = tall ? 50 : Math.max(26, Math.min(64, Math.round(h * 0.19)));
  await show(w, h, `<div style="height:100%;display:flex;flex-direction:${tall ? "column" : "row"};align-items:center;justify-content:${tall ? "center" : "flex-start"};gap:${tall ? 44 : 36}px;padding:0 44px;text-align:${tall ? "center" : "left"}"><div class="mono" style="width:${m}px;height:${m}px;font-size:${m * 0.38}px">${initials(name)}</div><div><h1 style="font-size:${f}px">${name}</h1><p style="font-size:${Math.round(f * 0.55)}px;margin-top:6px">${role}</p></div></div><style>body{height:${h}px}</style>`);
  await jpg(`public/narasumber/${file}-profil.jpg`);
}
await show(1400, 781, `<div style="padding:48px 70px"><h1 style="font-size:58px">Materi</h1><div style="margin-top:22px">${people.map((p, i) => `<div style="display:flex;gap:26px;padding:10px 0;border-top:1px solid #ffffff40;font-size:27px"><b style="width:40px">${i + 1}</b><b style="flex:1">${p[6]}</b><span>${p[0]}</span></div>`).join("")}</div></div>`, "dark");
await webp("assets/event/materi.webp");

const days = [
  ["Hari 1", [["08.00", "Registrasi"], ["09.00", "Pembukaan"], ["10.00", "Alur peserta dari pintu sampai kursi"], ["12.00", "Makan siang"], ["13.30", "Daftar hadir yang selalu cocok"], ["15.30", "Voting: tata ruang besok"]]],
  ["Hari 2", [["08.00", "Registrasi"], ["09.00", "Suara yang jelas di aula besar"], ["11.00", "Satu ponsel, satu suara"], ["12.00", "Makan siang"], ["13.30", "Undian"], ["15.00", "Penutupan"]]],
];
for (const [i, [day, rows]] of days.entries()) {
  await show(1240, 1755, `<div style="padding:90px"><div style="width:260px;margin-left:-24px">${LOGO.replace("<svg", '<svg style="width:100%;height:auto"')}</div><h1 style="font-size:84px;margin-top:60px">Rundown, ${day.toLowerCase()}</h1><p style="font-size:32px;margin-top:12px">${EVENT.name} · ${EVENT.where}</p><div style="margin-top:60px">${rows.map(([t, what]) => `<div style="display:flex;gap:60px;padding:34px 0;border-top:2px solid #d9e0e5;font-size:38px"><b class="red">${t}</b><span>${what}</span></div>`).join("")}</div><p style="margin-top:60px;color:#66727c">${EVENT.note}</p></div>`);
  await jpg(`public/rundown/rundown-${i + 1}.jpg`);
}
for (const [file, title, text] of [
  ["panduan-peserta", "Panduan peserta", ["Buka tautan acara di ponsel Anda.", "Isi formulir check-in satu kali.", "Pilih jawaban Anda saat voting dibuka.", "Tulis kesan dan pesan sebelum pulang."]],
  ["materi-tata-ruang", "Kelas A: menata ruang untuk seratus orang", ["Meja bundar untuk diskusi.", "Kelas untuk mencatat.", "Teater untuk menonton.", "Huruf U untuk saling melihat."]],
]) {
  await show(1240, 1754, `<div style="padding:60px"><h1 style="font-size:48px">${title}</h1><ol style="margin-top:40px">${text.map((t) => `<li style="margin-top:14px">${t}</li>`).join("")}</ol><p style="margin-top:60px;color:#66727c">${EVENT.note}</p></div>`);
  await page.pdf({ path: at(`public/materi/${file}.pdf`), format: "A4", printBackground: true });
}
await browser.close();
fs.rmSync(tmp, { recursive: true });
