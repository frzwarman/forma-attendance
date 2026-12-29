import { expect, test } from "@playwright/test";
import * as XLSX from "xlsx";
import { signInAsAdmin } from "./admin";
import { fillForm } from "./form";
import { installSupabaseStub, officialEntry } from "./supabase-stub";

const pdf = (name: string) => ({ name, mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n% ticket\n") });

test("an admin attaches flight tickets to a name, and they stay when a new list is uploaded", async ({ page }) => {
  const state = await installSupabaseStub(page, { officials: [officialEntry({ name: "Danu", key: "danu", room: "105" })] });
  await page.goto("/admin");
  await signInAsAdmin(page);
  await page.getByRole("link", { name: "Kamar & Penerbangan" }).click();
  await page.getByRole("button", { name: "Ubah Danu" }).click();
  const back = page.getByRole("group", { name: "Penerbangan kepulangan" });
  await back.getByRole("button", { name: "Tambah penerbangan" }).click();
  await back.getByLabel("Nomor penerbangan").fill("GA 181");
  await back.getByLabel("Dari (kode bandara)").fill("DPS");
  await back.getByLabel("Ke (kode bandara)").fill("CGK");
  await back.getByLabel("Jam keberangkatan").fill("15.30");
  await back.getByLabel("Jam kedatangan").fill("17.00");
  await page.getByLabel("Unggah tiket keberangkatan").setInputFiles(pdf("berangkat.pdf"));
  await expect(page.getByRole("button", { name: "Lihat tiket keberangkatan" })).toBeVisible();
  await page.getByLabel("Unggah tiket kepulangan").setInputFiles(pdf("datang.pdf"));
  await expect(page.getByRole("button", { name: "Lihat tiket kepulangan" })).toBeVisible();
  await page.getByRole("button", { name: "Simpan" }).click();
  const row = page.getByTestId("official-row").filter({ hasText: "Danu" });
  await expect(row).toContainText("Tiket berangkat");
  await expect(row).toContainText("Tiket pulang");
  await expect(row).toContainText("1 penerbangan pulang");
  const saved = state.officials[0];
  expect(saved.ticket_departure).toMatch(/^tickets\/[0-9a-f-]+\.pdf$/);
  expect(state.uploads.map((u) => u.path)).toEqual([saved.ticket_departure, saved.ticket_return]);
  expect(state.uploads.map((u) => u.bucket)).toEqual(["guestbook-tickets", "guestbook-tickets"]);

  // Removing one ticket and saving keeps the other.
  await page.getByRole("button", { name: "Ubah Danu" }).click();
  await page.getByRole("button", { name: "Hapus tiket keberangkatan" }).click();
  await page.getByRole("button", { name: "Simpan" }).click();
  await expect(row).not.toContainText("Tiket berangkat");
  await expect(row).toContainText("Tiket pulang");

  // A new list from a file keeps the tickets of the names still on it.
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([["Nama", "Kamar"], ["Danu", "106"]]), "Sheet1");
  await page.getByLabel("Unggah kamar dan penerbangan").setInputFiles({ name: "k.xlsx", mimeType: "application/octet-stream", buffer: Buffer.from(XLSX.write(book, { type: "array", bookType: "xlsx" })) });
  await page.getByRole("button", { name: "Ya, ganti" }).click();
  await expect(row).toContainText("106");
  await expect(row).toContainText("Tiket pulang");
});

test("an official downloads the tickets from the Tiket tab next to the flight", async ({ page }) => {
  await installSupabaseStub(page, {
    officials: [
      officialEntry({
        name: "Danu", key: "danu", phone: "0812 1111 2222", flight_code: "GA 180", flight_date: "Jumat, 18 Des 2026", flight_time: "07.00", from_code: "CGK", to_code: "DPS",
        return_flight_code: "GA 181", return_flight_date: "Senin, 21 Des 2026", return_flight_time: "15.30", return_from_code: "DPS", return_to_code: "CGK",
        ticket_departure: "tickets/aaa.pdf", ticket_return: "tickets/bbb.pdf",
      }),
      officialEntry({ name: "Galih", key: "galih", ticket_return: "tickets/ccc.pdf" }),
    ],
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/registrasi");
  await fillForm(page, { name: "someone else", phone: "+62 812-1111-2222" });
  await page.getByRole("button", { name: "Kirim", exact: true }).click();
  await page.getByRole("dialog", { name: "Check-in berhasil" }).getByRole("button", { name: /Tutup|Lanjut|Selesai/ }).first().click();
  await page.getByLabel("Kode akses").fill("abcdef0123");
  await page.getByRole("button", { name: "Tampilkan" }).click();
  await expect(page.getByLabel(/Penerbangan keberangkatan GA 180/)).toBeVisible();
  await expect(page.getByLabel(/Penerbangan kepulangan GA 181 Denpasar ke Jakarta/)).toBeAttached();
  // Two cards in a carousel: tapping Kepulangan scrolls to the second, back to the first.
  const track = page.getByRole("group", { name: "Penerbangan", exact: true });
  await page.getByRole("button", { name: "Lihat kepulangan" }).click();
  await expect.poll(() => track.evaluate((el) => Math.round(el.scrollLeft / el.clientWidth))).toBe(1);
  await expect(page.getByRole("button", { name: "Lihat kepulangan" })).toHaveAttribute("aria-current", "true");
  await page.getByRole("button", { name: "Lihat keberangkatan" }).click();
  await expect.poll(() => track.evaluate((el) => el.scrollLeft)).toBe(0);
  await page.getByRole("tab", { name: "Tiket" }).click();
  await expect(page.getByLabel(/Penerbangan keberangkatan GA 180/)).toHaveCount(0);
  const departure = page.getByRole("button", { name: "Unduh tiket keberangkatan" });
  const download = page.waitForEvent("download");
  await departure.click();
  expect((await download).suggestedFilename()).toBe("tiket-keberangkatan.pdf");
  await expect(page.getByRole("button", { name: "Unduh tiket kepulangan" })).toBeVisible();
  await page.getByRole("tab", { name: "Penerbangan" }).click();
  await expect(page.getByLabel(/Penerbangan keberangkatan GA 180/)).toBeVisible();
});

test("an official with tickets but no flight sees just the tickets, no tabs", async ({ page }) => {
  await installSupabaseStub(page, { officials: [officialEntry({ name: "Galih", key: "galih", phone: "0812 1111 2222", ticket_return: "tickets/ccc.pdf" })] });
  await page.goto("/registrasi");
  await fillForm(page, { name: "Galih" });
  await page.getByRole("button", { name: "Kirim", exact: true }).click();
  await page.getByRole("dialog", { name: "Check-in berhasil" }).getByRole("button", { name: /Tutup|Lanjut|Selesai/ }).first().click();
  await page.getByLabel("Kode akses").fill("abcdef0123");
  await page.getByRole("button", { name: "Tampilkan" }).click();
  await expect(page.getByRole("button", { name: "Unduh tiket kepulangan" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Unduh tiket keberangkatan" })).toHaveCount(0);
  await expect(page.getByRole("tab")).toHaveCount(0);
});
