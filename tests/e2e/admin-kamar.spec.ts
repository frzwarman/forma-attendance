import { expect, test } from "@playwright/test";
import * as XLSX from "xlsx";
import { officialsSheet, SAMPLE_ROWS } from "../../src/domain/officials";
import { signInAsAdmin } from "./admin";
import { fillForm } from "./form";
import { installSupabaseStub, officialEntry } from "./supabase-stub";

const xlsx = (rows: string[][]) => {
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows), "Sheet1");
  return { name: "kamar.xlsx", mimeType: "application/octet-stream", buffer: Buffer.from(XLSX.write(book, { type: "array", bookType: "xlsx" })) };
};

test("an admin uploads an Excel list, changes a room, adds and removes a name; a bad file is refused", async ({ page }) => {
  const state = await installSupabaseStub(page);
  await page.goto("/admin");
  await signInAsAdmin(page);
  await page.getByRole("link", { name: "Kamar & Penerbangan" }).click();
  await expect(page.getByText("Belum ada daftar.")).toBeVisible();

  await page.getByLabel("Unggah kamar dan penerbangan").setInputFiles(xlsx([["Nama", "Warna"], ["Budi", "x"]]));
  await expect(page.getByText('Kolom "Warna" tidak dikenal.', { exact: false })).toBeVisible();
  expect(state.officials).toHaveLength(0);

  await page.getByLabel("Unggah kamar dan penerbangan").setInputFiles(xlsx(officialsSheet(SAMPLE_ROWS)));
  await expect(page.getByRole("status")).toHaveText("4 nama diunggah.");
  const rows = page.getByTestId("official-row");
  await expect(rows).toHaveCount(4);
  expect(state.officials.map((o) => [o.name, o.key, o.room])).toContainEqual(["Dr. La Bayoni", "la bayoni", "502"]);

  await page.getByRole("button", { name: "Ubah Ipung" }).click();
  await page.getByLabel("Nomor kamar", { exact: true }).fill("901");
  await page.getByRole("button", { name: "Simpan" }).click();
  await expect(rows.filter({ hasText: "Ipung" })).toContainText("901");
  expect(state.officials.find((o) => o.name === "Ipung")?.room).toBe("901");

  await page.getByRole("button", { name: "Tambah nama" }).click();
  await page.getByRole("button", { name: "Simpan" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Nama wajib diisi." })).toBeVisible();
  await page.getByLabel("Nama", { exact: true }).fill("Sahril");
  await page.getByLabel("Nomor kamar", { exact: true }).fill("105");
  await page.getByRole("button", { name: "Simpan" }).click();
  await expect(rows).toHaveCount(5);
  expect(state.officials.at(-1)).toMatchObject({ name: "Sahril", key: "sahril", room: "105", position: expect.any(Number) });

  await page.getByRole("button", { name: "Hapus Sahril" }).click();
  await page.getByRole("button", { name: "Ya, hapus" }).click();
  await expect(rows).toHaveCount(4);

  // A new upload replaces the list, after asking.
  await page.getByLabel("Unggah kamar dan penerbangan").setInputFiles(xlsx([["Nama", "Kamar"], ["Budi", "1"]]));
  await page.getByRole("button", { name: "Ya, ganti" }).click();
  await expect(rows).toHaveCount(1);
});

test("an official who checks in sees the room and flight cards however the name is typed, and can save the room as a PNG", async ({ page }) => {
  await installSupabaseStub(page, {
    officials: [
      officialEntry({ name: "Dr. La Bayoni", key: "la bayoni", phone: "0812 1111 2222", room: "502", room_type: "Suite Room", flight_code: "GA 180", flight_date: "Jumat, 18 Des 2026", flight_time: "07.00", from_code: "CGK", to_code: "KNO" }),
    ],
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/registrasi");
  // Matched on the phone number, however it is typed, not on the name.
  await fillForm(page, { name: "LA  BAYONI", phone: "+62 812-1111-2222" });
  await page.getByRole("button", { name: "Kirim", exact: true }).click();
  await page.getByRole("dialog", { name: "Check-in berhasil" }).getByRole("button", { name: /Tutup|Lanjut|Selesai/ }).first().click();
  await expect(page.getByRole("heading", { name: "Kamar 502" })).toBeVisible();
  await expect(page.getByLabel(/Penerbangan keberangkatan GA 180 Jakarta ke Medan/)).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Simpan kamar sebagai PNG" }).click();
  expect((await download).suggestedFilename()).toBe("kamar-502-dr-la-bayoni.png");
});

test("someone not on the list sees no cards", async ({ page }) => {
  await installSupabaseStub(page, { officials: [officialEntry({ name: "Ipung", key: "ipung" })] });
  await page.goto("/registrasi");
  await fillForm(page);
  await page.getByRole("button", { name: "Kirim", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Check-in berhasil" })).toBeVisible();
  await expect(page.getByRole("heading", { name: /^Kamar / })).toHaveCount(0);
});
