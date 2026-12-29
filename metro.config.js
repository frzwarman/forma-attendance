const fs = require("node:fs");
const path = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");
const config = getDefaultConfig(__dirname);
// FORMA_DEMO=1: the public demo is this same app with these files in place of the event's own (scripts/demo-build.mjs).
const demo = {
  "src/services/auth": "demo/auth",
  "src/services/config": "demo/config",
  "src/features/admin/menu": "demo/menu",
  "src/services/builtInContent": "demo/content",
  "src/features/intro/slides": "demo/slides",
  "assets/brand/forma-logo.png": "demo/logo.png",
  "assets/brand/forma-background.jpg": "demo/background.jpg",
  "assets/brand/forma-sphere.webp": "demo/blank.png",
};
if (process.env.FORMA_DEMO) {
  const moved = Object.keys(demo).find((file) => !["", ".ts", ".tsx"].some((end) => fs.existsSync(path.join(__dirname, file + end))));
  if (moved) throw new Error(`${moved} is not there any more: the demo would show what replaced it, not demo/`);
  config.resolver.resolveRequest = (context, name, platform) => {
    const to = name.startsWith(".") && demo[path.relative(__dirname, path.resolve(path.dirname(context.originModulePath), name))];
    return context.resolveRequest(context, to ? path.join(__dirname, to) : name, platform);
  };
}
module.exports = config;
