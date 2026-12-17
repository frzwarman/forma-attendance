import assert from "node:assert/strict";
import { it } from "node:test";
import { checkLinkButtons, DEFAULT_LINK_BUTTONS, parseLinkButtons, waLink, waNumber } from "./linkButtons";

it("reads the saved list, leaving out what is not well formed; nothing saved gives null", () => {
  assert.equal(parseLinkButtons(null), null);
  assert.equal(parseLinkButtons("x"), null);
  assert.deepEqual(
    parseLinkButtons([
      { kind: "page", label: " Registrasi ", page: "registrasi" },
      { kind: "page", label: "Salah", page: "admin" },
      { kind: "wa", label: "Tiket", phone: "0812-5550-0123" },
      { kind: "wa", label: "", phone: "0811" },
      { kind: "wa", label: "Hotel", phone: "" },
      7,
    ]),
    [
      { kind: "page", label: "Registrasi", page: "registrasi" },
      { kind: "wa", label: "Tiket", phone: "0812-5550-0123", message: "" },
    ],
  );
  assert.deepEqual(parseLinkButtons([]), []);
  assert.equal(DEFAULT_LINK_BUTTONS.length, 2);
});

it("addresses WhatsApp the same however the number is typed, with an optional first message", () => {
  for (const typed of ["0812-5550-0123", "+62 812-5550-0123", "6281255500123", " 0812 5550 0123 "]) assert.equal(waNumber(typed), "6281255500123", typed);
  assert.equal(waLink({ kind: "wa", label: "Tiket", phone: "0812-5550-0123", message: "" }), "https://wa.me/6281255500123");
  assert.equal(waLink({ kind: "wa", label: "Tiket", phone: "0812", message: "Halo & selamat" }), "https://wa.me/62812?text=Halo%20%26%20selamat");
});

it("refuses a button without a name or a plausible number, naming it", () => {
  const wa = (phone: string, label = "Tiket") => ({ kind: "wa" as const, label, phone, message: "" });
  assert.deepEqual(checkLinkButtons([wa(" 0812-5550-0123 ", " Tiket ")]), [wa("0812-5550-0123")]);
  assert.throws(() => checkLinkButtons([{ kind: "page", label: " ", page: "vote" }]), /Tombol 1: isi nama/);
  assert.throws(() => checkLinkButtons([{ kind: "page", label: "A", page: "vote" }, wa("12345")]), /Tombol 2 \(Tiket\): nomor WhatsApp/);
  assert.throws(() => checkLinkButtons(Array.from({ length: 13 }, () => wa("0812-5550-0123"))), /Maksimal 12/);
});
