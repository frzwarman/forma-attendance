import { expect, test, type Page } from "@playwright/test";
import { signInAsAdmin } from "./admin";
import { checkInRow, installSupabaseStub, officialEntry } from "./supabase-stub";

const SCRIPT = "https://script.google.com/macros/s/AKfycbx-mail/exec";
type Sent = { name: string; to: string; subject: string; body: string };

// The Google Sheet's Apps Script: answers the quota and sends, failing the addresses in `bounce`.
// `hold` keeps the next sends waiting until the function it returns is called; `down` drops them.
async function stubScript(page: Page, bounce: string[] = []) {
  const batches: Sent[][] = [];
  const senders: string[] = [];
  let remaining = 100;
  let held: Promise<void> | undefined;
  const script = {
    batches,
    senders,
    down: false,
    hold() {
      let release = () => {};
      held = new Promise((resolve) => (release = resolve));
      return () => {
        held = undefined;
        release();
      };
    },
  };
  // Apps Script's answer carries this header, so the page may read it.
  const headers = { "access-control-allow-origin": "*" };
  await page.route(SCRIPT, async (route) => {
    const body = JSON.parse(route.request().postData() ?? "{}");
    if (body.secret !== "s".repeat(32)) return route.fulfill({ headers, json: { ok: false, error: "forbidden" } });
    if (body.mail_quota) return route.fulfill({ headers, json: { ok: true, remaining } });
    await held;
    if (script.down) return route.abort();
    batches.push(body.mail);
    senders.push(body.sender);
    const sent = body.mail.filter((mail: Sent) => !bounce.includes(mail.to)).map((mail: Sent) => mail.to);
    remaining -= sent.length;
    const failed = body.mail.filter((mail: Sent) => bounce.includes(mail.to)).map((mail: Sent) => ({ to: mail.to, error: "Invalid email" }));
    return route.fulfill({ headers, json: { ok: true, sent, failed, remaining } });
  });
  return script;
}

const officials = [
  officialEntry({ name: "Wahyu", phone: "081100028803", email: "danu@example.com", room: "105", check_out_day: "19 Des 2026", check_out_time: "22.00" }),
  officialEntry({ name: "La Baruna", phone: "081100000002", room: "502", check_out_day: "Senin", check_out_time: "12.00" }),
  officialEntry({ name: "Galih", phone: "081100000003", room: "" }),
  officialEntry({ name: "Ratih", phone: "081100000004", email: "ratih@example.test", room: "503", check_out_day: "Senin", check_out_time: "11.00" }),
];

test("an admin writes one message, previews it filled in, and sends it to one name, the ticked names or everyone", async ({ page }) => {
  await installSupabaseStub(page, {
    officials,
    // La Baruna has no e-mail on the list: the one typed at check-in under the same phone is used.
    checkins: [checkInRow({ name: "La Baruna", phone: "+62 811-0000-0002", email: "baruna@example.test" })],
    mailEndpoint: { url: SCRIPT, secret: "s".repeat(32) },
  });
  const script = await stubScript(page, ["ratih@example.test"]);
  const batches = script.batches;
  const toast = page.getByTestId("mail-toast");
  await page.goto("/admin");
  await signInAsAdmin(page);
  await page.getByRole("link", { name: "Kirim E-mail" }).click();
  await expect(page.getByText("3 dari 4 nama punya e-mail · Kuota Gmail tersisa hari ini: 100")).toBeVisible();
  const rows = page.getByTestId("mail-row");
  await expect(rows).toHaveCount(4);
  await expect(rows.filter({ hasText: "La Baruna" })).toContainText("baruna@example.test · dari check-in");
  await expect(rows.filter({ hasText: "Galih" })).toContainText("Tanpa e-mail");
  await expect(page.getByRole("checkbox", { name: "Pilih Galih" })).toBeDisabled();

  // The preview: the first name with an e-mail, filled in.
  const preview = page.getByLabel("Pratinjau e-mail");
  await expect(preview).toContainText("Kepada: danu@example.com");
  await expect(preview).toContainText("Pengingat check-out kamar 105");
  await expect(preview).toContainText("Tanggal: 19 Des 2026");
  await expect(preview).toContainText("Jam: 22.00");

  // A placeholder that is no column stops every send.
  await page.getByLabel("Pesan", { exact: true }).fill("Halo {Nama}, check-out {Tanggal}");
  await expect(page.getByText("{Tanggal} bukan nama kolom.", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "Kirim ke semua (3)" })).toBeDisabled();
  await page.getByLabel("Pesan", { exact: true }).fill("Halo {Nama}, check-out {check-out hari} jam {Check-out Jam}.");

  // The sender's name is the admin's own, not the event name.
  await expect(preview).toContainText("Dari: nama akun Google pengirim");
  await page.getByLabel("Nama pengirim").fill("Panitia Forma");
  await expect(preview).toContainText("Dari: Panitia Forma");

  // One name, from its own row: its button spins and a toast says it is sending, then that it went.
  await page.getByRole("button", { name: "Kirim ke Wahyu" }).click();
  const confirm = page.getByRole("dialog", { name: "Kirim e-mail" });
  await expect(confirm).toContainText("Kirim e-mail ke Wahyu?");
  const release = script.hold();
  await confirm.getByRole("button", { name: "Kirim", exact: true }).click();
  await expect(toast).toHaveAttribute("role", "status");
  await expect(toast).toContainText("Mengirim e-mail ke Wahyu…danu@example.com");
  await expect(page.getByRole("button", { name: "Kirim ke Wahyu" })).toHaveAttribute("aria-busy", "true");
  await expect(page.getByRole("button", { name: "Kirim ke semua (3)" })).toBeDisabled();
  release();
  await expect(toast).toContainText("E-mail terkirimKe danu@example.com.");
  await expect(page.getByRole("button", { name: "Kirim ke Wahyu" })).not.toHaveAttribute("aria-busy", "true");
  await expect(rows.filter({ hasText: "Wahyu" })).toContainText("Terkirim");
  expect(batches).toEqual([
    [{ name: "Wahyu", to: "danu@example.com", subject: "Pengingat check-out kamar 105", body: "Halo Wahyu, check-out 19 Des 2026 jam 22.00." }],
  ]);
  expect(script.senders).toEqual(["Panitia Forma"]);
  await expect(page.getByText("Kuota Gmail tersisa hari ini: 99")).toBeVisible();

  // The search finds a name; ticking it sends to that name only.
  await page.getByLabel("Cari penerima").fill("baruna");
  await expect(rows).toHaveCount(1);
  await page.getByRole("checkbox", { name: "Pilih La Baruna" }).check();
  await expect(preview).toContainText("Contoh untuk La Baruna (nama pertama yang dipilih)");
  await page.getByRole("button", { name: "Kirim ke yang dipilih (1)" }).click();
  await confirm.getByRole("button", { name: "Kirim", exact: true }).click();
  await expect(toast).toContainText("E-mail terkirimKe baruna@example.test.");
  expect(batches[1].map((mail) => [mail.to, mail.body])).toEqual([["baruna@example.test", "Halo La Baruna, check-out Senin jam 12.00."]]);
  // Sent: no longer ticked.
  await expect(page.getByRole("checkbox", { name: "Pilih La Baruna" })).not.toBeChecked();
  await expect(page.getByRole("button", { name: "Kirim ke yang dipilih (0)" })).toBeDisabled();

  // Everyone with an e-mail, whatever the search shows; a bounced address is marked and counted.
  await page.getByLabel("Cari penerima").fill("");
  await page.getByRole("button", { name: "Kirim ke semua (3)" }).click();
  await expect(confirm).toContainText("Kirim e-mail ke 3 orang?");
  const releaseAll = script.hold();
  await confirm.getByRole("button", { name: "Kirim", exact: true }).click();
  await expect(toast).toContainText("Mengirim e-mail…0 dari 3 selesai");
  const all = page.getByRole("button", { name: "Kirim ke semua (3)" });
  await expect(all).toHaveAttribute("aria-busy", "true");
  await expect(all).toHaveText("Mengirim… 0 dari 3");
  releaseAll();
  // A bounced address: the toast stays, as an alert, until closed.
  await expect(toast).toHaveAttribute("role", "alert");
  await expect(toast).toContainText("2 terkirim, 1 gagalLihat tanda Gagal di daftar untuk alasannya.");
  expect(batches[2].map((mail) => mail.to)).toEqual(["danu@example.com", "baruna@example.test", "ratih@example.test"]);
  await expect(rows.filter({ hasText: "Ratih" })).toContainText("Gagal: Invalid email");
  await page.getByRole("button", { name: "Tutup pemberitahuan" }).click();
  await expect(toast).toHaveCount(0);

  // The script does not answer: sending stops and says so.
  script.down = true;
  await page.getByRole("button", { name: "Kirim ke Ratih" }).click();
  await confirm.getByRole("button", { name: "Kirim", exact: true }).click();
  await expect(toast).toHaveAttribute("role", "alert");
  await expect(toast).toContainText("Pengiriman berhenti");
  await expect(toast).toContainText("0 terkirim sebelum berhenti");
});

test("Simpan keeps the sender's name, subject and message for the next visit, and sending uses them", async ({ page }) => {
  const state = await installSupabaseStub(page, { officials, mailEndpoint: { url: SCRIPT, secret: "s".repeat(32) } });
  const script = await stubScript(page);
  await page.goto("/admin/email");
  await signInAsAdmin(page);
  const save = page.getByRole("button", { name: "Simpan", exact: true });
  await expect(page.getByLabel("Subjek")).toHaveValue("Pengingat check-out kamar {Kamar}");
  await expect(save).toBeDisabled();
  await expect(page.getByText("Tersimpan untuk semua admin.")).toBeVisible();

  await page.getByLabel("Nama pengirim").fill(" Panitia Forma ");
  await page.getByLabel("Subjek").fill("Check-out {Kamar}");
  await page.getByLabel("Pesan", { exact: true }).fill("Halo {Nama}");
  await expect(page.getByText("Ada perubahan yang belum disimpan.")).toBeVisible();
  await save.click();
  await expect(page.getByTestId("mail-toast")).toContainText("Pesan tersimpan");
  expect([state.settings.mail_sender, state.settings.mail_subject, state.settings.mail_message]).toEqual(["Panitia Forma", "Check-out {Kamar}", "Halo {Nama}"]);
  await expect(save).toBeDisabled();

  await page.reload();
  await expect(page.getByLabel("Nama pengirim")).toHaveValue("Panitia Forma");
  await expect(page.getByLabel("Subjek")).toHaveValue("Check-out {Kamar}");
  await expect(page.getByLabel("Pesan", { exact: true })).toHaveValue("Halo {Nama}");
  await page.getByRole("button", { name: "Kirim ke Wahyu" }).click();
  await page.getByRole("dialog", { name: "Kirim e-mail" }).getByRole("button", { name: "Kirim", exact: true }).click();
  await expect(page.getByTestId("mail-toast")).toContainText("E-mail terkirim");
  expect(script.senders).toEqual(["Panitia Forma"]);
  expect(script.batches[0][0]).toMatchObject({ subject: "Check-out 105", body: "Halo Wahyu" });
});

test("without a Google Sheet the page says so and sends nothing", async ({ page }) => {
  await installSupabaseStub(page, { officials });
  await page.goto("/admin/email");
  await signInAsAdmin(page);
  await expect(page.getByText("Google Sheet belum terhubung")).toBeVisible();
  await expect(page.getByRole("button", { name: "Kirim ke semua (2)" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Kirim ke Wahyu" })).toBeDisabled();
});
