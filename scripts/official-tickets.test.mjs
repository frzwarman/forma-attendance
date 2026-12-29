import assert from "node:assert/strict";
import { afterEach, test } from "node:test";

globalThis.Deno = { env: { get: (name) => ({ SUPABASE_URL: "https://db.test", SUPABASE_ANON_KEY: "anon", SUPABASE_SERVICE_ROLE_KEY: "service" })[name] }, serve() {} };
const { handler } = await import("../supabase/functions/official-tickets/index.ts");
const realFetch = globalThis.fetch;
afterEach(() => (globalThis.fetch = realFetch));
const ask = (body) => handler(new Request("https://fn.test", { method: "POST", body: JSON.stringify(body) }));
const stub = (rows) => {
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push([url, init.headers.apikey, JSON.parse(init.body)]);
    return Response.json(url.includes("/rpc/") ? rows : { signedURL: "/object/sign/guestbook-tickets/tickets/a.pdf?token=t" });
  };
  return calls;
};

test("a ticket is signed for a minute, after the database accepts the phone and code as a visitor", async () => {
  const calls = stub([{ ticket_departure: "tickets/a.pdf", ticket_return: "" }]);
  const response = await ask({ phone: "0811", code: "ABC", ticket: "departure" });
  assert.deepEqual(await response.json(), { path: "/storage/v1/object/sign/guestbook-tickets/tickets/a.pdf?token=t&download=tiket-keberangkatan.pdf" });
  assert.deepEqual(calls, [
    ["https://db.test/rest/v1/rpc/guestbook_official_stays", "anon", { p_phone: "0811", p_code: "ABC" }],
    ["https://db.test/storage/v1/object/sign/guestbook-tickets/tickets/a.pdf", "service", { expiresIn: 60 }],
  ]);
});

test("a wrong code, a missing ticket and a bad request sign nothing", async () => {
  let calls = stub([]);
  assert.equal((await ask({ phone: "0811", code: "no", ticket: "departure" })).status, 404);
  assert.equal(calls.length, 1);
  calls = stub([{ ticket_departure: "tickets/a.pdf", ticket_return: "" }]);
  assert.equal((await ask({ phone: "0811", code: "ABC", ticket: "return" })).status, 404);
  assert.equal(calls.length, 1);
  calls = stub([]);
  for (const body of [null, {}, { phone: "1", code: "2", ticket: "key" }, { phone: 1, code: "2", ticket: "return" }]) assert.equal((await ask(body)).status, 400);
  assert.equal(calls.length, 0);
});
