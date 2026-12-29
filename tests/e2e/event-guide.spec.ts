import { expect, test, type Locator, type Page } from "@playwright/test";
import fs from "node:fs";
import { signInAsAdmin } from "./admin";
import { fillForm } from "./form";
import { finishIntro } from "./intro";
import { pdfWithPages } from "./pdf";
import { installSupabaseStub } from "./supabase-stub";

async function download(page: Page, name: string) {
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name, exact: true }).click()]);
  return { name: file.suggestedFilename(), head: fs.readFileSync((await file.path())!).subarray(0, 5).toString() };
}

test("after check-in the attendee finds the Mentimeter link and the materials", async ({ page }) => {
  await installSupabaseStub(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/registrasi");
  await expect(page.getByRole("button", { name: "Kirim", exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Panduan acara" })).toHaveCount(0);
  await fillForm(page);
  await page.getByRole("button", { name: "Kirim", exact: true }).click();
  await page.getByRole("button", { name: "Lihat informasi acara", exact: true }).click();
  const guide = page.getByRole("region", { name: "Panduan acara" });
  const menti = guide.getByRole("link", { name: "Ikut polling di Mentimeter" });
  await expect(menti).toHaveAttribute("href", "https://www.menti.com/");
  await expect(menti).toHaveAttribute("target", "_blank");
  await expect(guide.getByRole("list", { name: "Ruangan" })).toHaveCount(0);
  await expect(guide.getByRole("list", { name: "Materi" }).getByRole("listitem")).toHaveCount(2);
  expect(await download(page, "Unduh Panduan peserta")).toEqual({ name: "panduan-peserta.pdf", head: "%PDF-" });
});

test("the rundown shows one page at a time with next and back, and each speaker's CV opens as images, with no download", async ({ page }) => {
  await installSupabaseStub(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/registrasi");
  await fillForm(page);
  await page.getByRole("button", { name: "Kirim", exact: true }).click();
  await page.getByRole("button", { name: "Lihat informasi acara", exact: true }).click();
  const guide = page.getByRole("region", { name: "Panduan acara" });
  const loaded = (image: Locator) => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth);
  // One rundown page at a time; the arrows (or a swipe) move between them.
  const first = guide.getByRole("img", { name: "Rundown acara, halaman 1 dari 2" });
  const second = guide.getByRole("img", { name: "Rundown acara, halaman 2 dari 2" });
  await first.scrollIntoViewIfNeeded();
  await expect.poll(() => loaded(first)).toBe(1240);
  await expect(first).toBeInViewport({ ratio: 0.9 });
  await expect(second).not.toBeInViewport({ ratio: 0.05 });
  await expect(guide.getByText("Halaman 1 dari 2", { exact: true })).toBeVisible();
  await expect(guide.getByRole("button", { name: "Halaman sebelumnya" })).toBeDisabled();
  await guide.getByRole("button", { name: "Halaman berikutnya" }).click();
  await expect(guide.getByText("Halaman 2 dari 2", { exact: true })).toBeVisible();
  await expect(second).toBeInViewport({ ratio: 0.9 });
  await expect(first).not.toBeInViewport({ ratio: 0.05 });
  await expect(guide.getByRole("button", { name: "Halaman berikutnya" })).toBeDisabled();
  await guide.getByRole("button", { name: "Halaman sebelumnya" }).click();
  await expect(guide.getByText("Halaman 1 dari 2", { exact: true })).toBeVisible();
  // A swipe moves the track the same way.
  await guide.getByRole("region", { name: "Halaman 1 dari 2" }).evaluate((slide) => slide.parentElement!.scrollTo({ left: slide.parentElement!.clientWidth }));
  await expect(guide.getByText("Halaman 2 dari 2", { exact: true })).toBeVisible();
  // The slider fits the card instead of widening the page.
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  const speakers = guide.getByRole("list", { name: "Narasumber" });
  await expect(speakers.getByRole("listitem")).toHaveCount(9);
  // Each speaker opens like an accordion, one at a time, with Lihat CV (and their materials, once uploaded:
  // the built-in speakers have none).
  await expect(speakers.getByRole("link")).toHaveCount(0);
  await expect(speakers.getByRole("button", { name: /^Dr\. Arif Permana/ })).toContainText(/CV$/);
  const agus = speakers.getByRole("button", { name: /^Dr\. Arif Permana/ });
  await expect(agus).toHaveAttribute("aria-expanded", "false");
  await agus.click();
  await expect(agus).toHaveAttribute("aria-expanded", "true");
  await expect(speakers.getByRole("button", { name: "Lihat CV Dr. Arif Permana", exact: true })).toBeVisible();
  await expect(speakers.getByRole("link")).toHaveCount(0);
  await speakers.getByRole("button", { name: /^Adrian Teo/ }).click();
  await expect(agus).toHaveAttribute("aria-expanded", "false");
  await expect(speakers.getByRole("button", { name: "Lihat CV Dr. Arif Permana", exact: true })).toHaveCount(0);
  await agus.click();
  await speakers.getByRole("button", { name: "Lihat CV Dr. Arif Permana", exact: true }).click();
  const viewer = page.getByRole("dialog", { name: "CV Dr. Arif Permana" });
  const pages = viewer.getByRole("img", { name: /^Dr\. Arif Permana, halaman \d+ dari 9$/ });
  await expect(pages).toHaveCount(9);
  await expect.poll(() => loaded(pages.first())).toBe(1240);
  await page.keyboard.press("Escape");
  await expect(viewer).toHaveCount(0);
});

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=", "base64");

test("an admin uploads the rundown, a speaker's CV, profile picture and materials, and a material; attendees see them", async ({ page }) => {
  const state = await installSupabaseStub(page);
  await page.goto("/admin");
  await signInAsAdmin(page);
  await page.getByRole("link", { name: "Info acara" }).click();
  await expect(page.getByRole("heading", { name: "Info acara", exact: true })).toBeVisible();
  // Nothing saved yet: the tab starts from the rundown and CVs built into the site.
  await expect(page.getByLabel("Nama narasumber 9", { exact: true })).toHaveValue("Tim Panggung");

  const link = page.getByLabel("Tautan Mentimeter", { exact: true });
  await link.fill("https://example.com/polling");
  await page.getByRole("button", { name: "Simpan", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("menti.com");
  await link.fill("https://www.menti.com/al1b2c3d4e5f");

  const idle = () => expect(page.getByRole("status")).toHaveCount(0);
  await page.getByLabel("Ganti rundown (PDF)", { exact: true }).setInputFiles({ name: "rundown.pdf", mimeType: "application/pdf", buffer: pdfWithPages(2) });
  await idle();
  await expect(page.getByText("2 halaman", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Hapus narasumber 9", exact: true }).click();
  await page.getByLabel("Tambah narasumber (CV PDF)", { exact: true }).setInputFiles({ name: "Budi Narasumber.pdf", mimeType: "application/pdf", buffer: pdfWithPages(3) });
  await idle();
  await expect(page.getByLabel("Nama narasumber 9", { exact: true })).toHaveValue("Budi Narasumber");
  await page.getByRole("button", { name: "Naikkan narasumber 9", exact: true }).click();
  await expect(page.getByLabel("Nama narasumber 8", { exact: true })).toHaveValue("Budi Narasumber");
  await page.getByLabel("Foto profil narasumber 8", { exact: true }).setInputFiles({ name: "budi.png", mimeType: "image/png", buffer: PNG });
  await idle();
  await expect(page.getByText("CV 3 halaman", { exact: true })).toBeVisible();
  // The eight built-in speakers kept have their cropped profile pictures, and the new one now has one too.
  await expect(page.getByText("Foto profil diunggah", { exact: true })).toHaveCount(9);
  await expect(page.getByText("Tanpa foto profil", { exact: true })).toHaveCount(0);
  // The speaker's own materials, downloaded from their entry under Narasumber.
  await expect(page.getByText("Tanpa materi", { exact: true })).toHaveCount(9);
  const speakerMaterial = (name: string) =>
    page.getByLabel("Tambah materi narasumber 8 (PDF)", { exact: true }).setInputFiles({ name, mimeType: "application/pdf", buffer: pdfWithPages(1) });
  await speakerMaterial("Paparan Budi.pdf");
  await idle();
  await expect(page.getByLabel("Judul materi 1 narasumber 8", { exact: true })).toHaveValue("Paparan Budi");
  await expect(page.getByText("1 materi", { exact: true })).toBeVisible();
  await speakerMaterial("salah.pdf");
  await idle();
  await page.getByRole("button", { name: "Hapus materi salah narasumber 8", exact: true }).click();
  await speakerMaterial("Studi kasus.pdf");
  await idle();
  await page.getByLabel("Judul materi 2 narasumber 8", { exact: true }).fill("Studi kasus Budi");
  await expect(page.getByText("2 materi", { exact: true })).toBeVisible();

  const material = page.getByLabel("Tambah materi (PDF)", { exact: true });
  await material.setInputFiles({ name: "besar.pdf", mimeType: "application/pdf", buffer: Buffer.concat([Buffer.from("%PDF-"), Buffer.alloc(21 * 1024 * 1024)]) });
  await expect(page.getByRole("alert")).toContainText("20 MB");
  await page.getByLabel("Tambah materi (PDF)", { exact: true }).setInputFiles({ name: "paparan.pdf", mimeType: "application/pdf", buffer: pdfWithPages(1) });
  await expect(page.getByLabel("Judul materi 3", { exact: true })).toHaveValue("paparan");
  await page.getByLabel("Judul materi 3", { exact: true }).fill("Paparan narasumber");

  await page.getByRole("button", { name: "Simpan", exact: true }).click();
  await expect(page.getByText("Info acara disimpan. HP peserta menampilkannya saat halaman dibuka lagi.", { exact: true })).toBeVisible();
  // Every page became a JPEG in the public event bucket; the material stays a PDF.
  const uploads = state.uploads.filter((u) => u.bucket === "guestbook-event");
  expect(uploads.map((u) => [u.path.split("/")[0], u.contentType])).toEqual(
    expect.arrayContaining([["docs", "image/jpeg"], ["profiles", "image/jpeg"], ["materials", "application/pdf"]]),
  );
  expect(uploads.filter((u) => u.path.startsWith("docs/"))).toHaveLength(5);
  const saved = state.settings.event_content as { rundown: { path: string }[]; speakers: { name: string; profile: unknown; materials: { title: string }[] }[] };
  expect(saved.rundown).toHaveLength(2);
  expect(saved.speakers.map((s) => s.materials.map((m) => m.title))).toEqual([[], [], [], [], [], [], [], ["Paparan Budi", "Studi kasus Budi"], []]);
  expect(saved.speakers.map((s) => s.name).slice(-2)).toEqual(["Budi Narasumber", "Clara Wibisono"]);

  await page.evaluate(() =>
    localStorage.setItem("guestbook.checkouts", JSON.stringify([{ token: "kode-1", name: "Budi Santoso", at: new Date().toISOString() }])),
  );
  await page.goto("/registrasi");
  const guide = page.getByRole("region", { name: "Panduan acara" });
  await expect(guide.getByRole("link", { name: "Ikut polling di Mentimeter" })).toHaveAttribute("href", "https://www.menti.com/al1b2c3d4e5f");
  await expect(guide.getByRole("img", { name: "Rundown acara, halaman 1 dari 2" })).toHaveAttribute("src", /\/storage\/v1\/object\/public\/guestbook-event\/docs\/.+\/1\.jpg$/);
  const speakers = guide.getByRole("list", { name: "Narasumber" }).getByRole("listitem");
  await expect(speakers).toHaveCount(9);
  await expect(speakers.nth(7)).toContainText("Budi Narasumber");
  await speakers.nth(7).getByRole("button", { name: /^Budi Narasumber/ }).click();
  await speakers.nth(7).getByRole("button", { name: "Lihat CV Budi Narasumber" }).click();
  await expect(page.getByRole("dialog", { name: "CV Budi Narasumber" }).getByRole("img", { name: /^Budi Narasumber, halaman \d dari 3$/ })).toHaveCount(3);
  await page.keyboard.press("Escape");
  // With two materials each shows its title.
  await expect(speakers.nth(7).getByRole("link", { name: "Unduh materi Budi Narasumber: Paparan Budi" })).toHaveText("Paparan Budi");
  await expect(speakers.nth(7).getByRole("link", { name: "Unduh materi Budi Narasumber: Studi kasus Budi" })).toHaveAttribute(
    "href",
    /guestbook-event\/materials\/.+\.pdf\?download=Studi%20kasus\.pdf$/,
  );
  expect(await download(page, "Unduh materi Budi Narasumber: Paparan Budi")).toEqual({ name: "Paparan Budi.pdf", head: "%PDF-" });
  await expect(guide.getByRole("link", { name: "Unduh Paparan narasumber" })).toHaveAttribute("href", /guestbook-event\/materials\/.+\.pdf\?download=paparan\.pdf$/);
  expect(await download(page, "Unduh Paparan narasumber")).toEqual({ name: "paparan.pdf", head: "%PDF-" });

  // "Pakai data contoh" brings back the built-in rundown and CVs.
  await page.goto("/admin/acara");
  await page.getByRole("button", { name: "Pakai data contoh", exact: true }).click();
  await expect(page.getByLabel("Tautan Mentimeter", { exact: true })).toHaveValue("https://www.menti.com/");
  await expect(page.getByLabel("Nama narasumber 9", { exact: true })).toHaveValue("Tim Panggung");
  await page.getByRole("button", { name: "Simpan", exact: true }).click();
  await expect(page.getByText(/^Info acara disimpan/)).toBeVisible();
  await page.goto("/registrasi");
  const materials = page.getByRole("region", { name: "Panduan acara" }).getByRole("list", { name: "Materi" });
  await expect(materials.getByRole("listitem")).toHaveCount(2);
  await expect(materials).not.toContainText("Paparan narasumber");
});

test("the opening popup shows the speakers the admin saved", async ({ page }) => {
  const event_content = {
    mentimeter_url: null,
    rundown: [],
    speakers: [
      { name: "Sari Narasumber", pages: [{ path: "docs/s/1.jpg", width: 1240, height: 1754 }], profile: { path: "profiles/s.jpg", width: 800, height: 300 } },
    ],
    materials: [],
  };
  await installSupabaseStub(page, { intro: true, settings: { event_content } });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/registrasi");
  const popup = page.getByRole("dialog", { name: "Informasi acara" });
  // After the opening animation and the banner.
  await popup.getByRole("button", { name: "Slide berikutnya" }).click();
  await expect(popup.getByText("2 dari 4", { exact: true })).toBeVisible();
  await popup.getByRole("button", { name: "Slide berikutnya" }).click();
  await expect(popup.getByRole("heading", { name: "Sari Narasumber" })).toBeInViewport();
  await expect(popup.getByRole("img", { name: "Profil Sari Narasumber" })).toHaveAttribute("src", /guestbook-event\/profiles\/s\.jpg$/);
  await expect(popup.getByRole("region", { name: /^Slide \d dari 4$/ })).toHaveCount(4);
  await finishIntro(page);
  await fillForm(page);
  await page.getByRole("button", { name: "Kirim", exact: true }).click();
  await page.getByRole("button", { name: "Lihat informasi acara", exact: true }).click();
  // An empty rundown and no materials hide those sections.
  const guide = page.getByRole("region", { name: "Panduan acara" });
  await expect(guide.getByText("Rundown acara", { exact: true })).toHaveCount(0);
  await expect(guide.getByRole("list", { name: "Materi" })).toHaveCount(0);
  await expect(guide.getByRole("list", { name: "Narasumber" }).getByRole("listitem")).toHaveCount(1);
});

test("before migration 20261030000000 is applied, saving explains what to run and attendees keep the built-in content", async ({ page }) => {
  await installSupabaseStub(page, { legacyEventContent: true });
  await page.goto("/admin");
  await signInAsAdmin(page);
  await page.getByRole("link", { name: "Info acara" }).click();
  await page.getByRole("button", { name: "Simpan", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("kolom event_content belum ada");
  await expect(page.getByRole("alert")).toContainText("npm run db:push");
});

test("when the settings cannot be loaded the opening popup shows the built-in speakers without waiting for retries", async ({ page }) => {
  await installSupabaseStub(page, { intro: true, failSettings: true });
  await page.goto("/registrasi");
  // TanStack Query retries for several seconds; the popup must not appear later over a half-filled form.
  await expect(page.getByRole("dialog", { name: "Informasi acara" }).getByRole("heading", { name: "Dr. Arif Permana" })).toBeVisible({ timeout: 900 });
});

test("closing a CV leaves the page where the attendee was, with focus back on Lihat CV", async ({ page }) => {
  await installSupabaseStub(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/registrasi");
  await fillForm(page);
  await page.getByRole("button", { name: "Kirim", exact: true }).click();
  await page.getByRole("button", { name: "Lihat informasi acara", exact: true }).click();
  const list = page.getByRole("list", { name: "Narasumber" });
  await list.getByRole("button", { name: /^Bimo Hartawan/ }).click();
  const cv = list.getByRole("button", { name: "Lihat CV Bimo Hartawan" });
  await cv.scrollIntoViewIfNeeded();
  // The page scrolls inside its own container, not the window.
  const scrolled = () => page.evaluate(() => Math.max(...Array.from(document.querySelectorAll("div")).map((el) => el.scrollTop)));
  const before = await scrolled();
  expect(before).toBeGreaterThan(500);
  await cv.click();
  await expect(page.getByRole("dialog", { name: "CV Bimo Hartawan" })).toBeVisible();
  expect(await scrolled()).toBe(before);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "CV Bimo Hartawan" })).toHaveCount(0);
  expect(await scrolled()).toBe(before);
  await expect(cv).toBeFocused();
});
