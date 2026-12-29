// Builds the public demo into dist-demo/, a plain folder of static files: npm run demo:build
// It is the app's own web export with the files of demo/ in place of the event's own (metro.config.js) and an invented event
// in the browser in place of the database (demo/site/backend.js). DEMO_URL=https://… makes the share picture's address
// absolute, which most sites that show a preview ask for.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = path.join(import.meta.dirname, ".."), out = path.join(root, "dist-demo"), at = (...p) => path.join(out, ...p);
const every = () => fs.readdirSync(out, { recursive: true });

fs.rmSync(out, { recursive: true, force: true });
execFileSync("npx", ["expo", "export", "--platform", "web", "--output-dir", out, "--clear"], { cwd: root, stdio: "inherit", env: { ...process.env, FORMA_DEMO: "1", EXPO_NO_TELEMETRY: "1", CI: "1" } });

// Nothing of the real event: its files in public/, and the pages the demo's menu does not have (pdf is read on one of them).
for (const name of fs.readdirSync(path.join(root, "public"))) fs.rmSync(at(name), { recursive: true, force: true });
fs.rmSync(at("metadata.json"), { force: true });
for (const file of every()) if (/\/web\/(acara|email|formulir|kamar|tampilan|pdf|pdf\.worker)-[0-9a-f]+\.js$/.test(file)) fs.rmSync(at(file));

const app = fs.readFileSync(at("index.html"), "utf8");
fs.cpSync(path.join(root, "demo/site"), out, { recursive: true });
fs.mkdirSync(at("storage/v1/object/public/guestbook-brand"), { recursive: true });
fs.copyFileSync(path.join(root, "demo/site/forma-logo.svg"), at("storage/v1/object/public/guestbook-brand/forma-logo.svg"));

// The app's page, with the stand-in loaded first and nothing asked of any other host.
// (zod, in the app, tries out "new Function" and does without where it may not: allowed here, so the console stays clean.)
const csp = "default-src 'self'; script-src 'self' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; object-src 'none'; base-uri 'none'";
const font = '@font-face{font-family:"Plus Jakarta Sans";src:url(/fonts/plus-jakarta-sans-latin.woff2) format("woff2");font-weight:200 800;font-display:swap}';
const swaps = [
  ['<html lang="id">', '<html lang="en">'],
  ['<meta charset="utf-8" />', `<meta charset="utf-8" /><meta http-equiv="Content-Security-Policy" content="${csp}"><meta name="robots" content="noindex">`],
  [/<title>.*<\/title>/, "<title>Forma demo</title>"],
  [/<link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com[^>]*>/, `<style>${font}</style>`],
  ['href="/favicon.ico"', 'href="/forma-mark.svg"'],
  ["</head>", ["race", "backend", "english", "frame"].map((f) => `<script src="/${f}.js"></script>`).join("") + "</head>"],
];
const page = swaps.reduce((html, [from, to]) => {
  if (!(from instanceof RegExp ? from.test(html) : html.includes(from))) throw new Error(`The app's page has no ${from}`);
  return html.replace(from, () => to);
}, app);
for (const route of ["registrasi", "vote", "informasi", "admin", "admin/evote", "admin/hasil-evote", "admin/undian", "admin/laporan"]) {
  fs.mkdirSync(at(route), { recursive: true });
  fs.writeFileSync(at(route, "index.html"), page);
}
if (process.env.DEMO_URL) fs.writeFileSync(at("index.html"), fs.readFileSync(at("index.html"), "utf8").replace('content="/share.jpg"', `content="${new URL("/share.jpg", process.env.DEMO_URL)}"`));

// The gate: a demo that carries a real address is not published.
const bad = /cfBeacon\s*[:=]\s*JSON\.stringify\(\{token:"[^"]|[a-z]{20}\.supabase\.co|workers\.dev/i;
const hits = every().flatMap((file) => {
  const text = /\.(js|html|css|json|svg|map)$/.test(file) && fs.readFileSync(at(file), "utf8").match(bad);
  return [...(bad.test(file) ? [file] : []), ...(text ? [`${file}: ${text[0]}`] : [])];
});
if (hits.length) {
  console.error("NOT CLEAN\n" + hits.join("\n"));
  process.exit(1);
}
console.log(`dist-demo is clean: ${every().filter((f) => fs.statSync(at(f)).isFile()).length} files`);
