import { expect, test } from "@playwright/test";
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { signInAsAdmin } from "./admin";
import { installSupabaseStub } from "./supabase-stub";

test("theme changes are saved and reflected on the public page", async ({ page }) => {
  const state = await installSupabaseStub(page);
  await page.goto("/admin");
  await signInAsAdmin(page);
  await page.getByRole("link", { name: "Tampilan" }).click();
  await expect(page.getByRole("heading", { name: "Tampilan" })).toBeVisible();
  await page.getByLabel("Nama acara", { exact: true }).fill("Rakernas Bawaslu 2026");
  await page.getByLabel("Warna aksen", { exact: true }).fill("#005bbb");
  await page.getByRole("button", { name: "Simpan", exact: true }).click();
  await expect(page.getByText("Tampilan disimpan.", { exact: true })).toBeVisible();
  expect(state.settings.event_name).toBe("Rakernas Bawaslu 2026");
  expect(state.settings.accent_color).toBe("#005bbb");
  await page.goto("/registrasi");
  await expect(page.getByRole("heading", { name: "Rakernas Bawaslu 2026" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Kirim", exact: true })).toHaveCSS("background-color", "rgb(0, 91, 187)");
});

test("the Bawaslu preset restores the defaults and a logo upload is stored in the brand bucket", async ({ page }) => {
  const fixture = path.resolve("tests/fixtures/sample-2400.png");
  if (!fs.existsSync(fixture)) execSync("node scripts/make-test-fixtures.cjs", { stdio: "ignore" });
  const state = await installSupabaseStub(page, { settings: { accent_color: "#005bbb", logo_path: "logo-1.png" } });
  await page.goto("/admin");
  await signInAsAdmin(page);
  await page.getByRole("link", { name: "Tampilan" }).click();
  await expect(page.getByLabel("Warna aksen", { exact: true })).toHaveValue("#005bbb");
  await page.getByRole("button", { name: "Gunakan preset Bawaslu", exact: true }).click();
  await expect(page.getByLabel("Warna aksen", { exact: true })).toHaveValue("#ec1c24");
  await page.getByLabel("Logo", { exact: true }).setInputFiles(fixture);
  // The link page's preview (the first one) shows the chosen logo before it is saved.
  await expect(page.locator("img[src^='blob:']")).toHaveCount(1);
  await page.getByRole("button", { name: "Simpan", exact: true }).click();
  await expect(page.getByText("Tampilan disimpan.", { exact: true })).toBeVisible();
  expect(state.uploads.at(-1)?.bucket).toBe("guestbook-brand");
  expect(state.settings.logo_path).toMatch(/^logo-\d+\.(png|jpg)$/);
  expect(state.settings.accent_color).toBe("#ec1c24");
  expect(state.settings.logo_plain).toBe(false);

  await page.getByRole("button", { name: "Tanpa kapsul putih" }).click();
  await page.getByRole("button", { name: "Simpan", exact: true }).click();
  await expect(page.getByText("Tampilan disimpan.", { exact: true })).toBeVisible();
  expect(state.settings.logo_plain).toBe(true);
  await page.goto("/");
  const capsule = page.getByRole("img", { name: "Buku Tamu" }).first().locator("..");
  await expect(capsule).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await page.goto("/admin");
  await expect(page.getByRole("img", { name: "Buku Tamu" }).first().locator("..")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
});

test("the settings form is withheld when settings failed to load", async ({ page }) => {
  await installSupabaseStub(page, { failSettings: true });
  await page.goto("/admin");
  await signInAsAdmin(page);
  await page.getByRole("link", { name: "Tampilan" }).click();
  await expect(page.getByRole("alert")).toContainText("Pengaturan gagal dimuat");
  await expect(page.getByRole("button", { name: "Simpan", exact: true })).toHaveCount(0);
});

test("a settings save the database refuses explains the missing admin right", async ({ page }) => {
  await installSupabaseStub(page, { settingsWriteDenied: true });
  await page.goto("/admin");
  await signInAsAdmin(page);
  await page.getByRole("link", { name: "Tampilan" }).click();
  await page.getByLabel("Nomor WhatsApp panitia", { exact: true }).fill("082113028803");
  await page.getByRole("button", { name: "Simpan", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("tidak memiliki izin admin");
});

test("the corner illustration can be replaced, hidden, and put back to the built-in sphere", async ({ page }) => {
  const fixture = path.resolve("tests/fixtures/sample-2400.png");
  if (!fs.existsSync(fixture)) execSync("node scripts/make-test-fixtures.cjs", { stdio: "ignore" });
  const state = await installSupabaseStub(page);
  const art = page.getByTestId("event-illustration");
  await page.goto("/registrasi");
  await expect(art).toBeVisible();
  await expect(art.locator("img")).toHaveCount(1); // the built-in sphere, on its halo

  await page.goto("/admin");
  await signInAsAdmin(page);
  await page.getByRole("link", { name: "Tampilan" }).click();
  await page.getByLabel("Ilustrasi pojok kanan atas", { exact: true }).setInputFiles(fixture);
  await page.getByRole("button", { name: "Simpan", exact: true }).click();
  await expect(page.getByText("Tampilan disimpan.", { exact: true })).toBeVisible();
  expect(state.uploads.at(-1)?.bucket).toBe("guestbook-brand");
  expect(state.settings.illustration_path).toMatch(/^illustration-\d+\.(png|jpg)$/);
  await page.goto("/registrasi");
  await expect(art).toHaveAttribute("src", /guestbook-brand\/illustration-\d+/);

  await page.goto("/admin/tampilan");
  await page.getByRole("button", { name: "Sembunyikan ilustrasi", exact: true }).click();
  await page.getByRole("button", { name: "Simpan", exact: true }).click();
  await expect(page.getByText("Tampilan disimpan.", { exact: true })).toBeVisible();
  expect(state.settings.illustration_hidden).toBe(true);
  await page.goto("/registrasi");
  await expect(page.getByRole("heading", { name: "Buku Tamu" })).toBeVisible();
  await expect(art).toHaveCount(0);

  await page.goto("/admin/tampilan");
  await page.getByRole("button", { name: "Tampilkan ilustrasi", exact: true }).click();
  await page.getByRole("button", { name: "Pakai bola bawaan", exact: true }).click();
  await page.getByRole("button", { name: "Simpan", exact: true }).click();
  await expect(page.getByText("Tampilan disimpan.", { exact: true })).toBeVisible();
  expect(state.settings.illustration_path).toBeNull();
  await page.goto("/registrasi");
  await expect(art.locator("img")).toHaveCount(1);
});
