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

  await third.getByLabel("Nomor WhatsApp").fill("0812-5550-0123");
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
    { kind: "wa", label: "Informasi Tiket", phone: "0812-5550-0123", message: "Halo, soal tiket" },
  ]);

  await page.goto("/");
  const links = page.getByRole("link");
  await expect(links.filter({ hasText: "Informasi Hotel" })).toHaveAttribute("href", "https://wa.me/628111112222");
  await expect(links.filter({ hasText: "Informasi Tiket" })).toHaveAttribute("href", "https://wa.me/6281255500123?text=Halo%2C%20soal%20tiket");
  await expect(page.getByRole("link", { name: /^E-Vote/ })).toHaveAttribute("href", "/informasi");
  await page.getByRole("link", { name: /^E-Vote/ }).click();
  await expect(page.getByRole("heading", { name: "Rundown acara" })).toBeVisible();
});

test("the admin's logo shows without the built-in one flashing first, in a fixed box however big the image is", async ({ page }) => {
  await installSupabaseStub(page, { settings: { logo_path: "logo-9.png" } });
  // A tall logo, and settings that arrive late: until then no logo at all.
  const tall = Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="900"><rect width="300" height="900" fill="#c00"/></svg>',
  );
  await page.route("**/storage/v1/object/public/guestbook-brand/logo-9.png", (route) => route.fulfill({ contentType: "image/svg+xml", body: tall }));
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/rest/v1/guestbook_settings*", async (route) => {
    await held;
    await route.fallback();
  });
  const sources: string[] = [];
  await page.exposeFunction("logoSeen", (src: string) => sources.push(src));
  await page.addInitScript(() => {
    new MutationObserver(() => {
      for (const img of Array.from(document.querySelectorAll("img"))) if (img.src) (window as unknown as { logoSeen: (s: string) => void }).logoSeen(img.src);
    }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["src"] });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Selamat Datang" })).toBeVisible();
  await expect(page.locator("img")).toHaveCount(0);
  release();
  const logo = page.getByRole("img", { name: "Buku Tamu" }).first();
  await expect(logo).toHaveAttribute("src", /logo-9\.png$/);
  expect(sources.filter((src) => /bawaslu-logo/.test(src))).toEqual([]);
  const box = (await logo.boundingBox())!;
  expect([Math.round(box.width), Math.round(box.height)]).toEqual([240, 160]);
  // The buttons stay where they were: the tall logo did not push them down.
  expect((await page.getByRole("link", { name: /^Registrasi/ }).boundingBox())!.y).toBeLessThan(400);
});
