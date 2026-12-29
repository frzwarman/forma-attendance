import type { Mail, Recipient } from "../domain/mailBlast";
import { getSupabase } from "./supabase";

// Kirim E-mail (supabase/migrations/20261222100000_guestbook_official_email_blast.sql): the recipients come
// from the database, the e-mails go out through the Google Sheet's Apps Script (scripts/google-sheet/Code.gs).
export type MailEndpoint = { url: string; secret: string };
export type MailResult = { sent: string[]; failed: { to: string; error: string }[]; remaining: number };

function failure(error: { code?: string; message: string }) {
  if (error.code === "PGRST202") return new Error("Database belum siap untuk Kirim E-mail. Jalankan migrasi terbaru (npm run db:push).");
  return new Error(error.message);
}

export async function fetchMailRecipients(): Promise<Recipient[]> {
  const { data, error } = await getSupabase().rpc("guestbook_mail_recipients");
  if (error) throw failure(error);
  return data as Recipient[];
}

// Null until the Google Sheet is set up (README, "Google Sheet").
export async function fetchMailEndpoint(): Promise<MailEndpoint | null> {
  const { data, error } = await getSupabase().rpc("guestbook_mail_endpoint");
  if (error) throw failure(error);
  return (data as MailEndpoint | null) ?? null;
}

// A plain-text body keeps it a simple request: no CORS preflight, which Apps Script does not answer.
async function post<T>(endpoint: MailEndpoint, payload: object): Promise<T> {
  let result: { ok?: boolean; error?: string } & T;
  try {
    const response = await fetch(endpoint.url, { method: "POST", body: JSON.stringify({ secret: endpoint.secret, ...payload }) });
    result = await response.json();
  } catch {
    throw new Error("Google Sheet tidak menjawab. Periksa koneksi, lalu coba lagi.");
  }
  if (result.error === "forbidden") throw new Error("Google Sheet menolak kunci rahasia. Samakan SECRET di Apps Script dengan yang di database.");
  // An older script, without Kirim E-mail, answers every request with just { ok: true }.
  if (!result.ok || !("remaining" in result)) throw new Error("Apps Script di Google Sheet belum bisa mengirim e-mail. Pasang versi terbaru (README, Google Sheet).");
  return result;
}

export const fetchMailQuota = (endpoint: MailEndpoint) => post<{ remaining: number }>(endpoint, { mail_quota: true }).then((result) => result.remaining);
export const sendMails = (endpoint: MailEndpoint, sender: string, mail: Mail[]) => post<MailResult>(endpoint, { sender, mail });
