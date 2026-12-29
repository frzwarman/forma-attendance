// One time: moves every flight ticket from the public guestbook-event bucket to the private guestbook-tickets
// bucket (migration 20261229000000_guestbook_official_privacy.sql). Paths stay the same, so each ticket stays with
// its name. Nothing is deleted. Safe to run again: it only takes what is still in the public bucket.
//   npm run tickets:move            counts only
//   npm run tickets:move -- --move  moves
import { createInterface } from "node:readline";
import { pathToFileURL } from "node:url";
import { createClient } from "@supabase/supabase-js";

const FROM = "guestbook-event";
const TO = "guestbook-tickets";
const FOLDER = "tickets";

export async function listTickets(client, bucket, page = 1000) {
  const paths = [];
  for (let offset = 0; ; offset += page) {
    const { data, error } = await client.storage.from(bucket).list(FOLDER, { limit: page, offset, sortBy: { column: "name", order: "asc" } });
    if (error) throw new Error(`${bucket}: ${error.message}`);
    // A subfolder has no id.
    paths.push(...data.filter((file) => file.id).map((file) => `${FOLDER}/${file.name}`));
    if (data.length < page) return paths;
  }
}

export async function moveTickets(client, log = () => {}) {
  const { data: bucket, error } = await client.storage.getBucket(TO);
  if (error) throw new Error(`Bucket ${TO} is not there yet. Run npm run db:push first. (${error.message})`);
  if (bucket.public) throw new Error(`Bucket ${TO} is public. Nothing was moved.`);
  const paths = await listTickets(client, FROM);
  const failed = [];
  let done = 0;
  const queue = [...paths];
  await Promise.all(
    Array.from({ length: 5 }, async () => {
      for (let path = queue.shift(); path; path = queue.shift()) {
        const { error } = await client.storage.from(FROM).move(path, path, { destinationBucket: TO });
        if (error) failed.push(`${path}: ${error.message}`);
        else if (++done % 50 === 0) log(`${done} of ${paths.length} moved`);
      }
    }),
  );
  const arrived = new Set(await listTickets(client, TO));
  const missing = paths.filter((path) => !arrived.has(path));
  return { found: paths.length, moved: done, failed, missing, left: (await listTickets(client, FROM)).length };
}

// Asks for the key without showing or storing it.
function askKey() {
  return new Promise((resolve) => {
    const prompt = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    prompt.question("Supabase secret key (not shown while you paste): ", (key) => {
      prompt.close();
      console.log();
      resolve(key.trim());
    });
    prompt._writeToOutput = () => {};
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  try {
    const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
    if (!url) throw new Error("EXPO_PUBLIC_SUPABASE_URL is missing from .env.local");
    console.log(`Project: ${url}`);
    const client = createClient(url, await askKey(), { auth: { persistSession: false } });
    if (process.argv.includes("--move")) {
      const result = await moveTickets(client, console.log);
      console.log(`${result.moved} of ${result.found} tickets moved. Still public: ${result.left}.`);
      for (const line of result.failed) console.error(`Not moved: ${line}`);
      for (const path of result.missing) console.error(`Not in the private bucket: ${path}`);
      if (result.failed.length || result.missing.length || result.left) throw new Error("Not finished. Run it again.");
      console.log("Done: every ticket is private.");
    } else {
      console.log(`${(await listTickets(client, FROM)).length} tickets are public. To move them: npm run tickets:move -- --move`);
    }
  } catch (cause) {
    console.error(cause.message);
    process.exitCode = 1;
  }
}
