import { expect, test } from "@playwright/test";
import { signInAsAdmin } from "./admin";
import { installSupabaseStub } from "./supabase-stub";

test("the link page shows Registrasi and E-Vote until the admin saves their own buttons", async ({ page }) => {
  await installSupabaseStub(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Selamat Datang" })).toBeVisible();
  await expect(page.getByRole("link", { name: /^Registrasi/ })).toHaveAttribute("href", "/registrasi");
  await expect(page.getByRole("link", { name: /^E-Vote/ })).toHaveAttribute("href", "/vote");
  await expect(page.getByRole("link", { name: /WhatsApp\)$/ })).toHaveCount(0);
});

test("an admin sets the link page's buttons, WhatsApp numbers included, and the page follows", async ({ page }) => {
  const state = await installSupabaseStub(page);
  await page.goto("/admin");
  await signInAsAdmin(page);
  await page.getByRole("link", { name: "Tampilan" }).click();
  const buttons = page.getByRole("group", { name: "Tombol halaman tautan" });

  // Tombol 2 (E-Vote) becomes the rundown; two WhatsApp buttons are added.
  await buttons.getByRole("button", { name: "Tombol 2 ke Rundown" }).click();
  await buttons.getByRole("button", { name: "Tambah tombol" }).click();
  const third = buttons.getByRole("group", { name: "Tombol 3" });
  await third.getByLabel("Nama tombol").fill("Informasi Tiket");
  await third.getByLabel("Nomor WhatsApp").fill("12345");
  await page.getByRole("button", { name: "Simpan", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Tombol 3 (Informasi Tiket): nomor WhatsApp");
  expect(state.settings.link_buttons).toBeUndefined();

  await third.getByLabel("Nomor WhatsApp").fill("0822-8382-8635");
  await third.getByLabel("Pesan awal (opsional)").fill("Halo, soal tiket");
  await buttons.getByRole("button", { name: "Tambah tombol" }).click();
  const fourth = buttons.getByRole("group", { name: "Tombol 4" });
  await fourth.getByLabel("Nama tombol").fill("Informasi Hotel");
  await fourth.getByLabel("Nomor WhatsApp").fill("+62 811 111 2222");
  await buttons.getByRole("button", { name: "Naikkan tombol 4" }).click();
  await buttons.getByRole("button", { name: "Naikkan tombol 3" }).click();
  await page.getByRole("button", { name: "Simpan", exact: true }).click();
  await expect(page.getByText("Tampilan disimpan.", { exact: true })).toBeVisible();
  expect(state.settings.link_buttons).toEqual([
    { kind: "page", label: "Registrasi", page: "registrasi" },
    { kind: "wa", label: "Informasi Hotel", phone: "+62 811 111 2222", message: "" },
    { kind: "page", label: "E-Vote", page: "informasi" },
    { kind: "wa", label: "Informasi Tiket", phone: "0822-8382-8635", message: "Halo, soal tiket" },
  ]);

  await page.goto("/");
  const links = page.getByRole("link");
  await expect(links.filter({ hasText: "Informasi Hotel" })).toHaveAttribute("href", "https://wa.me/628111112222");
  await expect(links.filter({ hasText: "Informasi Tiket" })).toHaveAttribute("href", "https://wa.me/6282283828635?text=Halo%2C%20soal%20tiket");
  await expect(page.getByRole("link", { name: /^E-Vote/ })).toHaveAttribute("href", "/informasi");
  await page.getByRole("link", { name: /^E-Vote/ }).click();
  await expect(page.getByRole("heading", { name: "Rundown acara" })).toBeVisible();
});
