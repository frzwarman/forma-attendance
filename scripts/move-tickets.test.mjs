import assert from "node:assert/strict";
import { test } from "node:test";
import { createClient } from "@supabase/supabase-js";
import { listTickets, moveTickets } from "./move-tickets.mjs";

// The real client against a pretend Storage API.
function storage({ files, isPublic = false, missingBucket = false, refuse = () => false }) {
  const buckets = { "guestbook-event": new Set(files), "guestbook-tickets": new Set() };
  const fetch = async (input, init) => {
    const { pathname } = new URL(input);
    const body = init.body ? JSON.parse(init.body) : {};
    if (pathname.includes("/bucket/")) return missingBucket ? Response.json({ message: "Bucket not found" }, { status: 404 }) : Response.json({ id: "guestbook-tickets", public: isPublic });
    if (pathname.includes("/object/list/")) {
      const all = [...buckets[pathname.split("/").pop()]].filter((p) => p.startsWith(`${body.prefix}/`)).sort();
      return Response.json(all.slice(body.offset, body.offset + body.limit).map((p) => ({ id: p, name: p.slice(body.prefix.length + 1) })));
    }
    assert.ok(pathname.endsWith("/object/move"), pathname);
    if (refuse(body.sourceKey)) return Response.json({ message: "refused" }, { status: 500 });
    assert.ok(buckets[body.bucketId].delete(body.sourceKey));
    buckets[body.destinationBucket].add(body.destinationKey);
    return Response.json({ message: "Successfully moved" });
  };
  return { buckets, client: createClient("https://db.test", "key", { auth: { persistSession: false }, global: { fetch } }) };
}
const tickets = Array.from({ length: 369 }, (_, i) => `tickets/${String(i).padStart(4, "0")}.pdf`);

test("every ticket moves under the same path, and the other event files stay", async () => {
  const { client, buckets } = storage({ files: [...tickets, "docs/a/1.jpg", "banners/b.jpg"] });
  assert.deepEqual(await moveTickets(client), { found: 369, moved: 369, failed: [], missing: [], left: 0 });
  assert.deepEqual([...buckets["guestbook-tickets"]].sort(), tickets);
  assert.deepEqual([...buckets["guestbook-event"]], ["docs/a/1.jpg", "banners/b.jpg"]);
  assert.equal((await moveTickets(client)).found, 0);
});

test("a refused file is reported and moves on the next run", async () => {
  let broken = true;
  const { client } = storage({ files: tickets.slice(0, 7), refuse: (path) => broken && path === tickets[3] });
  const first = await moveTickets(client);
  assert.deepEqual([first.moved, first.left, first.missing], [6, 1, [tickets[3]]]);
  assert.match(first.failed[0], /0003\.pdf: refused/);
  broken = false;
  assert.deepEqual(await moveTickets(client), { found: 1, moved: 1, failed: [], missing: [], left: 0 });
});

test("nothing moves into a missing or public bucket, and long lists are read to the end", async () => {
  for (const setup of [{ isPublic: true }, { missingBucket: true }]) {
    const { client, buckets } = storage({ files: tickets, ...setup });
    await assert.rejects(moveTickets(client), /guestbook-tickets/);
    assert.equal(buckets["guestbook-event"].size, 369);
  }
  assert.equal((await listTickets(storage({ files: tickets }).client, "guestbook-event", 100)).length, 369);
});
