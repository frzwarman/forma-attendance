// A one-minute download link for an official's flight ticket. The database checks the phone and the code
// (guestbook_official_stays, as the anonymous role); only then is the private file signed with the service key.
declare const Deno: { env: { get(name: string): string | undefined }; serve(handler: (request: Request) => Promise<Response>): void };

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: object, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" } });

export async function handler(request: Request): Promise<Response> {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (request.method !== "POST") return json({ message: "Metode tidak didukung" }, 405);
  const input = await request.json().catch(() => null);
  const { phone, code, ticket } = input ?? {};
  if (typeof phone !== "string" || typeof code !== "string" || (ticket !== "departure" && ticket !== "return")) return json({ message: "Permintaan tidak valid" }, 400);

  const url = Deno.env.get("SUPABASE_URL");
  const as = (key: string | undefined) => ({ apikey: key ?? "", Authorization: `Bearer ${key}`, "Content-Type": "application/json" });
  const found = await fetch(`${url}/rest/v1/rpc/guestbook_official_stays`, {
    method: "POST",
    headers: as(Deno.env.get("SUPABASE_ANON_KEY")),
    body: JSON.stringify({ p_phone: phone, p_code: code }),
  });
  if (!found.ok) return json({ message: "Tiket belum bisa dibuka. Coba lagi." }, 502);
  const path = (await found.json())[0]?.[`ticket_${ticket}`];
  if (!path) return json({ message: "Tiket tidak ditemukan" }, 404);

  const signed = await fetch(`${url}/storage/v1/object/sign/guestbook-tickets/${path}`, {
    method: "POST",
    headers: as(Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")),
    body: JSON.stringify({ expiresIn: 60 }),
  });
  if (!signed.ok) return json({ message: "Berkas tiket tidak ditemukan. Hubungi panitia." }, 502);
  const { signedURL } = await signed.json();
  const file = `tiket-${ticket === "departure" ? "keberangkatan" : "kepulangan"}${path.slice(path.lastIndexOf("."))}`;
  // Relative: inside Supabase the function sees an internal address, the phone needs the public one.
  return json({ path: `/storage/v1${signedURL}&download=${file}` });
}

if (typeof Deno !== "undefined") Deno.serve(handler);
