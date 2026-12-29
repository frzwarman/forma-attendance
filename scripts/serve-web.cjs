// node scripts/serve-web.cjs [folder] [port]: a built site on this machine only. An unknown path gets the front page.
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const [folder = "dist", port = "4173"] = process.argv.slice(2);
const root = path.resolve(folder);
const types = {
  ".html": "text/html",
  ".js": "application/javascript",
  ".css": "text/css",
  ".ttf": "font/ttf",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".json": "application/json",
};
http
  .createServer((req, res) => {
    let file = path.resolve(
      root,
      "." + decodeURIComponent(new URL(req.url, "http://localhost").pathname),
    );
    if (!file.startsWith(root + path.sep) && file !== root) {
      res.writeHead(403);
      res.end();
      return;
    }
    if (fs.existsSync(path.join(file, "index.html")))
      file = path.join(file, "index.html");
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory())
      file = path.join(root, "index.html");
    res.setHeader(
      "Content-Type",
      types[path.extname(file)] || "application/octet-stream",
    );
    fs.createReadStream(file).pipe(res);
  })
  .listen(+port, "127.0.0.1", () =>
    console.log(`Forma preview http://127.0.0.1:${port}`),
  );
