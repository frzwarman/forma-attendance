import { expect, test } from "@playwright/test";
import { checkInRow, installSupabaseStub } from "./supabase-stub";

test("5 minutes before a session ends, a popup checks the attendee out", async ({ page }) => {
  const budi = checkInRow({ name: "Budi Santoso" });
  const state = await installSupabaseStub(page, { checkins: [budi], tokens: { "code-budi": budi.id } });
  await page.clock.install({ time: new Date("2026-12-19T11:50:00+07:00") });
  await page.addInitScript(() =>
    localStorage.setItem("guestbook.checkouts", JSON.stringify([{ token: "code-budi", name: "Budi Santoso", at: "2026-12-19T02:00:00Z" }])),
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/registrasi");
  await expect(page.getByRole("heading", { name: "Anda sudah check-in" })).toBeVisible();
  const reminder = page.getByRole("dialog", { name: "Pengingat check-out" });
  await expect(reminder).toHaveCount(0);
  await page.clock.fastForward("05:00");
  await expect(reminder).toBeVisible();
  await reminder.getByRole("button", { name: "Check-out", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Check-out berhasil" })).toContainText("Sampai jumpa, Budi Santoso!");
  expect(state.checkins[0].checked_out_at).toBeTruthy();
});
