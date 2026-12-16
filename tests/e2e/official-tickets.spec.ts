import { expect, test } from "@playwright/test";
import * as XLSX from "xlsx";
import { signInAsAdmin } from "./admin";
import { fillForm } from "./form";
import { installSupabaseStub, officialEntry } from "./supabase-stub";

const pdf = (name: string) => ({ name, mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n% ticket\n") });

test("an admin attaches flight tickets to a name, and they stay when a new list is uploaded", async ({ page }) => {
  const state = await installSupabaseStub(page, { officials: [officialEntry({ name: "Ipung", key: "ipung", room: "105" })] });
  await page.goto("/admin");
  await signInAsAdmin(page);
  await page.getByRole("link", { name: "Kamar & Penerbangan" }).click();
  await page.getByRole("button", { name: "Ubah Ipung" }).click();
  await page.getByLabel("Unggah tiket keberangkatan").setInputFiles(pdf("berangkat.pdf"));
  await expect(page.getByRole("link", { name: "Lihat tiket keberangkatan" })).toBeVisible();
  await page.getByLabel("Unggah tiket kedatangan").setInputFiles(pdf("datang.pdf"));
  await expect(page.getByRole("link", { name: "Lihat tiket kedatangan" })).toBeVisible();
  await page.getByRole("button", { name: "Simpan" }).click();
  const row = page.getByTestId("official-row").filter({ hasText: "Ipung" });
  await expect(row).toContainText("Tiket berangkat");
  await expect(row).toContainText("Tiket datang");
  const saved = state.officials[0];
  expect(saved.ticket_departure).toMatch(/^tickets\/[0-9a-f-]+\.pdf$/);
  expect(state.uploads.map((u) => u.path)).toEqual([saved.ticket_departure, saved.ticket_arrival]);

  // Removing one ticket and saving keeps the other.
  await page.getByRole("button", { name: "Ubah Ipung" }).click();
  await page.getByRole("button", { name: "Hapus tiket keberangkatan" }).click();
  await page.getByRole("button", { name: "Simpan" }).click();
  await expect(row).not.toContainText("Tiket berangkat");
  await expect(row).toContainText("Tiket datang");

  // A new list from a file keeps the tickets of the names still on it.
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([["Nama", "Kamar"], ["Ipung", "106"]]), "Sheet1");
  await page.getByLabel("Unggah kamar dan penerbangan").setInputFiles({ name: "k.xlsx", mimeType: "application/octet-stream", buffer: Buffer.from(XLSX.write(book, { type: "array", bookType: "xlsx" })) });
  await page.getByRole("button", { name: "Ya, ganti" }).click();
  await expect(row).toContainText("106");
  await expect(row).toContainText("Tiket datang");
});

test("an official downloads the tickets from the Tiket tab next to the flight", async ({ page }) => {
  await installSupabaseStub(page, {
    officials: [
      officialEntry({
        name: "Ipung", key: "ipung", flight_code: "GA 180", flight_date: "Jumat, 18 Des 2026", flight_time: "07.00", from_code: "CGK", to_code: "DPS",
        ticket_departure: "tickets/aaa.pdf", ticket_arrival: "tickets/bbb.pdf",
      }),
      officialEntry({ name: "Sahril", key: "sahril", ticket_arrival: "tickets/ccc.pdf" }),
    ],
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/registrasi");
  await fillForm(page, { name: "ipung" });
  await page.getByRole("button", { name: "Kirim", exact: true }).click();
  await page.getByRole("dialog", { name: "Check-in berhasil" }).getByRole("button", { name: /Tutup|Lanjut|Selesai/ }).first().click();
  await expect(page.getByLabel(/Penerbangan GA 180/)).toBeVisible();
  await page.getByRole("tab", { name: "Tiket" }).click();
  await expect(page.getByLabel(/Penerbangan GA 180/)).toHaveCount(0);
  const departure = page.getByRole("link", { name: "Unduh tiket keberangkatan" });
  await expect(departure).toHaveAttribute("href", /\/tickets\/aaa\.pdf\?download=tiket-keberangkatan-ipung\.pdf$/);
  await expect(page.getByRole("link", { name: "Unduh tiket kedatangan" })).toHaveAttribute("href", /bbb\.pdf/);
  await page.getByRole("tab", { name: "Penerbangan" }).click();
  await expect(page.getByLabel(/Penerbangan GA 180/)).toBeVisible();
});

test("an official with tickets but no flight sees just the tickets, no tabs", async ({ page }) => {
  await installSupabaseStub(page, { officials: [officialEntry({ name: "Sahril", key: "sahril", ticket_arrival: "tickets/ccc.pdf" })] });
  await page.goto("/registrasi");
  await fillForm(page, { name: "Sahril" });
  await page.getByRole("button", { name: "Kirim", exact: true }).click();
  await page.getByRole("dialog", { name: "Check-in berhasil" }).getByRole("button", { name: /Tutup|Lanjut|Selesai/ }).first().click();
  await expect(page.getByRole("link", { name: "Unduh tiket kedatangan" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Unduh tiket keberangkatan" })).toHaveCount(0);
  await expect(page.getByRole("tab")).toHaveCount(0);
});
