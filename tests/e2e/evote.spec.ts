import { expect, test, type Page } from "@playwright/test";
import { signInAsAdmin } from "./admin";
import { finishIntro } from "./intro";
import { deviceId, installSupabaseStub, pollRow } from "./supabase-stub";

const toRegistrasi = (page: Page) => page.getByRole("link", { name: "Lanjut ke Registrasi" });

test("the link page at / shows the event name without the welcome text, opens E-Vote and Registrasi, and the slideshow waits for Registrasi", async ({ page }) => {
  const welcome = "Silakan isi data diri Anda di meja registrasi.";
  await installSupabaseStub(page, { intro: true, settings: { event_name: "Forma Day 2026", welcome_text: welcome }, polls: [pollRow()] });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Selamat Datang" })).toBeVisible();
  await expect(page.getByText("Forma Day 2026", { exact: true })).toBeVisible();
  // Name and welcome text come from the same settings: with the name shown, the text would be too.
  await expect(page.getByText(welcome)).toHaveCount(0);
  await expect(page.getByRole("dialog", { name: "Informasi acara" })).toHaveCount(0);
  await page.getByRole("link", { name: /^E-Vote/ }).click();
  await expect(page).toHaveURL(/\/vote$/);
  await expect(page.getByRole("radio", { name: "Round table" })).toBeVisible();
  await page.goBack();
  await page.getByRole("link", { name: /^Registrasi/ }).click();
  await expect(page).toHaveURL(/\/registrasi$/);
  await finishIntro(page);
  await expect(page.getByText("Formulir Check-in")).toBeVisible();
  await expect(page.getByText(welcome)).toBeVisible();
});

test("an attendee picks one option and votes once; the phone keeps its vote and goes on to Registrasi", async ({ page }) => {
  const poll = pollRow({ options: ["Round table", "Classroom"], max_picks: 1 });
  const state = await installSupabaseStub(page, { polls: [poll] });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/vote");
  await expect(page.getByText("Pilih 1 dari pilihan di bawah", { exact: true })).toBeVisible();
  const round = page.getByRole("radio", { name: "Round table" });
  const classroom = page.getByRole("radio", { name: "Classroom" });
  const send = page.getByRole("button", { name: "Kirim suara", exact: true });
  await expect(send).toBeDisabled();
  await round.click();
  await expect(round).toBeChecked();
  await classroom.click();
  await expect(classroom).toBeChecked();
  await expect(round).not.toBeChecked();
  await send.click();
  await expect(page.getByText("Terima kasih!", { exact: true })).toBeVisible();
  await expect(page.getByTestId("my-picks")).toHaveText("Classroom");
  expect(state.ballots).toEqual([{ poll_id: poll.id, device_id: expect.stringMatching(/^[0-9a-f]{32}$/), picks: [1] }]);
  // A full-size button (the large one is 54 px tall), not a bare text link.
  expect((await toRegistrasi(page).boundingBox())!.height).toBeGreaterThanOrEqual(54);

  // Opened again on the same phone: the thanks, no second ballot.
  await page.reload();
  await expect(page.getByText("Terima kasih!", { exact: true })).toBeVisible();
  await expect(page.getByRole("radio")).toHaveCount(0);
  expect(state.ballots).toHaveLength(1);

  await toRegistrasi(page).click();
  await expect(page).toHaveURL(/\/registrasi$/);
  await expect(page.getByText("Formulir Check-in")).toBeVisible();
});

test("a phone that already voted, from another tab, is shown its first picks instead of a second vote", async ({ page }) => {
  const poll = pollRow({ options: ["Round table", "Classroom"], max_picks: 1 });
  const state = await installSupabaseStub(page, { polls: [poll], ballots: [{ poll_id: poll.id, device_id: deviceId(7), picks: [0] }] });
  // The phone's ID, kept from the first tab; that tab's record of the vote is not there.
  await page.addInitScript((device) => localStorage.setItem("guestbook.evote", JSON.stringify({ device, votes: {} })), deviceId(7));
  await page.goto("/vote");
  await page.getByRole("radio", { name: "Classroom" }).click();
  await page.getByRole("button", { name: "Kirim suara", exact: true }).click();
  await expect(page.getByText("Terima kasih!", { exact: true })).toBeVisible();
  await expect(page.getByTestId("my-picks")).toHaveText("Round table");
  expect(state.ballots).toHaveLength(1);
  expect(state.rpcCalls.find((call) => call.name === "guestbook_cast_ballot")?.body.p_device_id).toBe(deviceId(7));
});

test("with several picks allowed, the attendee ticks up to the limit, in any order", async ({ page }) => {
  const poll = pollRow({ options: ["Round table", "Classroom", "U-shape"], max_picks: 2 });
  const state = await installSupabaseStub(page, { polls: [poll] });
  await page.goto("/vote");
  await expect(page.getByText("Pilih maksimal 2 dari pilihan di bawah", { exact: true })).toBeVisible();
  const box = (name: string) => page.getByRole("checkbox", { name });
  await box("U-shape").click();
  await box("Classroom").click();
  await expect(page.getByText("2 dari 2 dipilih", { exact: true })).toBeVisible();
  await expect(box("Round table")).toBeDisabled();
  await box("Classroom").click();
  await expect(box("Classroom")).not.toBeChecked();
  await expect(box("Round table")).toBeEnabled();
  await box("Round table").click();
  await page.getByRole("button", { name: "Kirim suara", exact: true }).click();
  await expect(page.getByTestId("my-picks")).toHaveText("Round table, U-shape");
  expect(state.ballots.map((ballot) => ballot.picks)).toEqual([[0, 2]]);
});

test("before voting opens the page waits and opens by itself; after it closes it says so; both lead to Registrasi", async ({ page }) => {
  const state = await installSupabaseStub(page);
  await page.goto("/vote");
  await expect(page.getByText("Voting belum dibuka", { exact: true })).toBeVisible();
  await expect(toRegistrasi(page)).toBeVisible();
  state.polls.push(pollRow());
  await expect(page.getByRole("radio", { name: "Round table" })).toBeVisible({ timeout: 15000 });
  state.polls[0].is_open = false;
  await page.reload();
  await expect(page.getByText("Voting sudah ditutup", { exact: true })).toBeVisible();
  await expect(page.getByRole("radio")).toHaveCount(0);
  await expect(toRegistrasi(page)).toBeVisible();
});

test("a ballot sent after the admin changed the options or closed voting is not counted, and the page says why", async ({ page }) => {
  const state = await installSupabaseStub(page, { polls: [pollRow({ created_at: "2026-11-04T01:00:00.000Z" })] });
  await page.goto("/vote");
  await page.getByRole("radio", { name: "Round table" }).click();
  state.polls.push(pollRow({ options: ["Nasi goreng", "Soto"], created_at: "2026-11-04T02:00:00.000Z" }));
  await page.getByRole("button", { name: "Kirim suara", exact: true }).click();
  await expect(page.getByText("Voting dimulai ulang. Silakan pilih lagi.", { exact: true })).toBeVisible();
  await expect(page.getByRole("radio", { name: "Round table" })).toHaveCount(0);
  await page.getByRole("radio", { name: "Soto" }).click();
  state.polls[1].is_open = false;
  await page.getByRole("button", { name: "Kirim suara", exact: true }).click();
  await expect(page.getByText("Voting sudah ditutup", { exact: true })).toBeVisible();
  expect(state.ballots).toHaveLength(0);
});

test("an admin sets the options and how many each person may pick, opens voting, closes it and opens it again", async ({ page }) => {
  const state = await installSupabaseStub(page);
  await page.goto("/admin");
  await signInAsAdmin(page);
  await page.getByRole("link", { name: "E-Vote", exact: true }).click();
  await expect(page.getByRole("heading", { name: "E-Vote", exact: true })).toBeVisible();
  await expect(page.getByText("Belum ada voting", { exact: true })).toBeVisible();
  const save = page.getByRole("button", { name: "Simpan & buka voting", exact: true });
  const close = page.getByRole("button", { name: "Tutup voting", exact: true });
  const more = page.getByRole("button", { name: "Tambah jumlah pilihan", exact: true });
  const picks = page.getByTestId("max-picks");
  await expect(close).toBeDisabled();

  await page.getByLabel("Pilihan 1", { exact: true }).fill("Round table");
  await save.click();
  await expect(page.getByRole("alert")).toHaveText("Isi minimal 2 pilihan.");
  expect(state.polls).toHaveLength(0);

  await page.getByLabel("Pilihan 2", { exact: true }).fill("Classroom");
  await page.getByRole("button", { name: "Tambah pilihan", exact: true }).click();
  await page.getByLabel("Pilihan 3", { exact: true }).fill("U-shape");
  await more.click();
  await more.click();
  await expect(picks).toHaveText("3");
  await expect(more).toBeDisabled();
  // One option fewer: no more picks than options.
  await page.getByRole("button", { name: "Hapus pilihan 3", exact: true }).click();
  await expect(picks).toHaveText("2");
  await page.getByRole("button", { name: "Tambah pilihan", exact: true }).click();
  await page.getByLabel("Pilihan 3", { exact: true }).fill("U-shape");

  await save.click();
  await expect(page.getByText("Voting dibuka", { exact: true })).toBeVisible();
  await expect(page.getByText("Voting baru dibuka.", { exact: true })).toBeVisible();
  expect(state.polls).toEqual([expect.objectContaining({ options: ["Round table", "Classroom", "U-shape"], max_picks: 2, is_open: true })]);

  await close.click();
  await expect(page.getByText("Voting ditutup", { exact: true })).toBeVisible();
  await expect(close).toBeDisabled();
  expect(state.polls[0].is_open).toBe(false);

  // The same options again: the same vote opens again, without asking.
  await save.click();
  await expect(page.getByText("Voting dibuka lagi.", { exact: true })).toBeVisible();
  await expect(page.getByText("Voting dibuka", { exact: true })).toBeVisible();
  expect(state.polls).toHaveLength(1);
  expect(state.polls[0].is_open).toBe(true);
});

test("changing the options of a vote that has votes asks first, then starts a new vote from zero", async ({ page }) => {
  const poll = pollRow({ options: ["Round table", "Classroom"], max_picks: 1 });
  const state = await installSupabaseStub(page, {
    polls: [poll],
    ballots: [1, 2, 3].map((n) => ({ poll_id: poll.id, device_id: deviceId(n), picks: [0] })),
  });
  await page.goto("/admin");
  await signInAsAdmin(page);
  await page.getByRole("link", { name: "E-Vote", exact: true }).click();
  const second = page.getByLabel("Pilihan 2", { exact: true });
  await expect(second).toHaveValue("Classroom");
  await second.fill("U-shape");
  const save = page.getByRole("button", { name: "Simpan & buka voting", exact: true });
  const dialog = page.getByRole("dialog", { name: "Mulai voting baru" });
  await save.click();
  await expect(dialog).toContainText("3 orang");
  await dialog.getByRole("button", { name: "Batal", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect(state.polls).toHaveLength(1);

  await save.click();
  await dialog.getByRole("button", { name: "Ya, mulai voting baru", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText("Voting baru dibuka.", { exact: true })).toBeVisible();
  expect(state.polls).toHaveLength(2);
  expect(state.polls[1]).toMatchObject({ options: ["Round table", "U-shape"], max_picks: 1, is_open: true });
  await expect(page.getByLabel("Pilihan 2", { exact: true })).toHaveValue("U-shape");
});

test("Hasil E-Vote shows the live count on a page of its own, in the admin's order, and fills the screen", async ({ page }) => {
  const poll = pollRow({ options: ["Round table", "Classroom"], max_picks: 1 });
  const state = await installSupabaseStub(page, {
    polls: [poll],
    ballots: [[0], [0], [1]].map((picks, i) => ({ poll_id: poll.id, device_id: deviceId(i + 1), picks })),
  });
  await page.goto("/admin");
  await signInAsAdmin(page);
  await page.getByRole("link", { name: "Hasil E-Vote", exact: true }).click();
  const stage = page.getByTestId("evote-stage");
  const rows = stage.getByTestId("result-row");
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText("Round table");
  await expect(rows.nth(0)).toContainText("2 · 67%");
  await expect(rows.nth(1)).toContainText("Classroom");
  await expect(rows.nth(1)).toContainText("1 · 33%");
  await expect(stage).toContainText("3 orang sudah memilih");
  // Only the leader's band has the accent colour.
  const red = (i: number) => rows.nth(i).locator("[aria-hidden]").last();
  await expect(red(0)).toHaveCSS("opacity", "1");
  await expect(red(1)).toHaveCSS("opacity", "0");
  // The settings are on the E-Vote page, not here.
  await expect(page.getByLabel("Pilihan 1", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Simpan & buka voting" })).toHaveCount(0);

  // Votes arrive: the count follows without a reload, and the bars keep their order.
  state.ballots.push(...[4, 5].map((n) => ({ poll_id: poll.id, device_id: deviceId(n), picks: [1] })));
  await expect(stage).toContainText("5 orang sudah memilih", { timeout: 6000 });
  await expect(rows.nth(0)).toContainText("Round table");
  await expect(rows.nth(0)).toContainText("2 · 40%");
  await expect(rows.nth(1)).toContainText("3 · 60%");
  await expect(red(0)).toHaveCSS("opacity", "0");
  await expect(red(1)).toHaveCSS("opacity", "1");

  await page.getByRole("button", { name: "Layar penuh", exact: true }).click();
  await expect.poll(() => page.evaluate(() => document.fullscreenElement?.getAttribute("data-testid") ?? null)).toBe("evote-stage");
});

test("Hasil E-Vote fits all 20 options in the stage, with nothing to scroll", async ({ page }) => {
  const options = Array.from({ length: 20 }, (_, i) => `Pilihan ${i + 1}`);
  const poll = pollRow({ options, max_picks: 1 });
  await installSupabaseStub(page, { polls: [poll], ballots: [1, 2, 3].map((n) => ({ poll_id: poll.id, device_id: deviceId(n), picks: [n] })) });
  await page.goto("/admin");
  await signInAsAdmin(page);
  await page.getByRole("link", { name: "Hasil E-Vote", exact: true }).click();
  const stage = page.getByTestId("evote-stage");
  const rows = stage.getByTestId("result-row");
  await expect(rows).toHaveCount(20);
  await expect(rows.nth(19)).toContainText("Pilihan 20");
  await expect(stage).toContainText("3 orang sudah memilih");
  // Nothing hidden below the edge: the stage has no scroll room, and the last row's bottom is inside it.
  expect(await stage.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1);
  const box = (await stage.boundingBox())!;
  const last = (await rows.nth(19).boundingBox())!;
  expect(last.y + last.height).toBeLessThanOrEqual(box.y + box.height);
  // Still readable: the label is at least 12px.
  expect(await rows.nth(0).evaluate((el) => parseFloat(getComputedStyle(el.firstElementChild!).fontSize))).toBeGreaterThanOrEqual(12);
});

test("Hasil E-Vote fills the stage with up to six options, long names included, on a monitor and on a phone", async ({ page }) => {
  const options = ["Meja bundar", "Kelas", "Teater", "Huruf U", "Jambore dengan nama yang panjang sekali", "Gelanggang"];
  const poll = pollRow({ options, max_picks: 1, title: "Tata ruang besok" });
  await installSupabaseStub(page, { polls: [poll], ballots: [1, 2, 3].map((n) => ({ poll_id: poll.id, device_id: deviceId(n), picks: [n] })) });
  await page.goto("/admin");
  await signInAsAdmin(page);
  await page.getByRole("link", { name: "Hasil E-Vote", exact: true }).click();
  const stage = page.getByTestId("evote-stage");
  const rows = stage.getByTestId("result-row");
  await expect(rows).toHaveCount(6);
  for (const size of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(size);
    await expect.poll(() => stage.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1);
    // Every band is whole inside the stage, and its text inside the band.
    const cut = await rows.evaluateAll((all) => {
      const sticksOut = (row: Element) => {
        const band = row.getBoundingClientRect();
        return Array.from(row.querySelectorAll("span"), (text) => text.getBoundingClientRect()).some((text) => text.bottom > band.bottom + 1 || text.right > band.right + 1);
      };
      return all.filter(sticksOut).length;
    });
    expect(cut).toBe(0);
    const box = (await stage.boundingBox())!;
    const last = (await rows.nth(5).boundingBox())!;
    expect(last.y + last.height).toBeLessThanOrEqual(box.y + box.height);
  }
});

test("Hasil E-Vote can be read with a light background and a light accent colour", async ({ page }) => {
  const poll = pollRow({ options: ["Round table", "Classroom"], max_picks: 1 });
  await installSupabaseStub(page, { settings: { background_color: "#f4f1ea", accent_color: "#ffd400" }, polls: [poll], ballots: [{ poll_id: poll.id, device_id: deviceId(1), picks: [0] }] });
  await page.goto("/admin");
  await signInAsAdmin(page);
  await page.getByRole("link", { name: "Hasil E-Vote", exact: true }).click();
  const words = page.getByTestId("result-row").nth(0).locator("> div");
  // White on the dark band, and dark where the leader's yellow bar lies over them.
  await expect(words.nth(1)).toHaveCSS("color", "rgb(255, 255, 255)");
  await expect(words.nth(2)).toHaveCSS("color", "rgb(30, 30, 30)");
  await expect(words.nth(2)).toHaveCSS("background-color", "rgb(255, 212, 0)");
  await expect(page.getByText("1 orang sudah memilih")).toHaveCSS("color", "rgb(27, 107, 48)");
});

test("Hasil E-Vote before the first vote points to the E-Vote page", async ({ page }) => {
  await installSupabaseStub(page);
  await page.goto("/admin");
  await signInAsAdmin(page);
  await page.getByRole("link", { name: "Hasil E-Vote", exact: true }).click();
  await expect(page.getByTestId("evote-stage")).toContainText("Belum ada voting.");
});

test("before the E-Vote migration, the vote page says it cannot load and the admin page says what to run", async ({ page }) => {
  await installSupabaseStub(page, { legacyEvote: true });
  await page.goto("/vote");
  await expect(page.getByRole("alert")).toContainText("E-Vote gagal dimuat");
  await page.goto("/admin");
  await signInAsAdmin(page);
  await page.getByRole("link", { name: "E-Vote", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("npm run db:push");
  await page.getByRole("link", { name: "Hasil E-Vote", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("npm run db:push");
});

test("Reset hitungan asks first, then starts the same vote again from zero", async ({ page }) => {
  const poll = pollRow({ options: ["Round table", "Classroom table"], max_picks: 1 });
  const state = await installSupabaseStub(page, {
    polls: [poll],
    ballots: [1, 2, 3].map((n) => ({ poll_id: poll.id, device_id: deviceId(n), picks: [n % 2] })),
  });
  await page.goto("/admin");
  await signInAsAdmin(page);
  await page.getByRole("link", { name: "E-Vote", exact: true }).click();
  const reset = page.getByRole("button", { name: "Reset hitungan", exact: true });
  const dialog = page.getByRole("dialog", { name: "Reset hitungan" });
  await reset.click();
  await expect(dialog).toContainText("3 orang");
  await dialog.getByRole("button", { name: "Batal", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect(state.polls).toHaveLength(1);

  await reset.click();
  await dialog.getByRole("button", { name: "Ya, reset", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText("Hitungan direset: voting dimulai dari nol.", { exact: true })).toBeVisible();
  expect(state.polls).toHaveLength(2);
  expect(state.polls[1]).toMatchObject({ options: ["Round table", "Classroom table"], max_picks: 1, is_open: true });
  expect(state.polls[1].id).not.toBe(poll.id);
  await expect(page.getByLabel("Pilihan 1", { exact: true })).toHaveValue("Round table");
  await page.getByRole("link", { name: "Hasil E-Vote", exact: true }).click();
  await expect(page.getByTestId("evote-stage")).toContainText("0 orang sudah memilih");
});

test("Reset hitungan waits for a vote to exist", async ({ page }) => {
  await installSupabaseStub(page);
  await page.goto("/admin");
  await signInAsAdmin(page);
  await page.getByRole("link", { name: "E-Vote", exact: true }).click();
  await expect(page.getByRole("button", { name: "Reset hitungan", exact: true })).toBeDisabled();
});

test("after a reset, a phone that already voted can vote again", async ({ page }) => {
  const poll = pollRow({ options: ["Round table", "Classroom table"], max_picks: 1, created_at: "2026-11-04T06:00:00.000Z" });
  const state = await installSupabaseStub(page, { polls: [poll] });
  await page.goto("/vote");
  await page.getByRole("radio", { name: "Round table" }).click();
  await page.getByRole("button", { name: "Kirim suara", exact: true }).click();
  await expect(page.getByText("Terima kasih!", { exact: true })).toBeVisible();
  // The admin presses Reset hitungan: the same options, a new count.
  state.polls.push({ ...poll, id: "00000000-0000-4000-8000-0000000reset", created_at: "2026-11-04T07:00:00.000Z" });
  await page.reload();
  await page.getByRole("radio", { name: "Classroom table" }).click();
  await page.getByRole("button", { name: "Kirim suara", exact: true }).click();
  await expect(page.getByTestId("my-picks")).toHaveText("Classroom table");
  expect(state.ballots.map((ballot) => [ballot.poll_id, ballot.picks])).toEqual([
    [poll.id, [0]],
    ["00000000-0000-4000-8000-0000000reset", [1]],
  ]);
});

test("the admin gives the vote a title and subtitle, shown on Hasil E-Vote and on the attendee's page, without starting a new vote", async ({ page }) => {
  const poll = pollRow({ options: ["Round table", "Classroom"], max_picks: 1 });
  const state = await installSupabaseStub(page, {
    polls: [poll],
    ballots: [1, 2].map((n) => ({ poll_id: poll.id, device_id: deviceId(n), picks: [0] })),
  });
  await page.goto("/admin");
  await signInAsAdmin(page);
  await page.getByRole("link", { name: "E-Vote", exact: true }).click();
  await expect(page.getByLabel("Pilihan 2", { exact: true })).toHaveValue("Classroom");
  await page.getByLabel("Judul", { exact: true }).fill("Layout Ruangan Besok");
  await page.getByLabel("Subjudul", { exact: true }).fill("Mau duduk bagaimana?");
  await page.getByRole("button", { name: "Simpan & buka voting", exact: true }).click();
  await expect(page.getByText("Voting dibuka lagi.", { exact: true })).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Mulai voting baru" })).toHaveCount(0);
  expect(state.polls).toEqual([expect.objectContaining({ id: poll.id, title: "Layout Ruangan Besok", subtitle: "Mau duduk bagaimana?" })]);
  expect(state.rpcCalls.find((call) => call.name === "guestbook_save_poll")?.body).toMatchObject({
    p_title: "Layout Ruangan Besok",
    p_subtitle: "Mau duduk bagaimana?",
  });

  await page.getByRole("link", { name: "Hasil E-Vote", exact: true }).click();
  const stage = page.getByTestId("evote-stage");
  await expect(stage).toContainText("Layout Ruangan Besok");
  await expect(stage).toContainText("Mau duduk bagaimana?");
  await expect(stage).toContainText("2 orang sudah memilih");
  await expect(stage).not.toContainText("Hasil E-Vote");
  await expect(stage).not.toContainText("Pilih 1 dari pilihan di bawah");

  await page.goto("/vote");
  await expect(page.getByRole("heading", { name: "Layout Ruangan Besok" })).toBeVisible();
  await expect(page.getByText("Mau duduk bagaimana?", { exact: true })).toBeVisible();
  await expect(page.getByText("Pilih 1 dari pilihan di bawah", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("radio", { name: "Round table" })).toBeVisible();
  await expect(page.getByRole("radio", { name: "Classroom" })).toBeVisible();
});
