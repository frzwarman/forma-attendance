// The buttons on the event link's page, as the admin sets them in Tampilan (guestbook_settings.link_buttons).
export type LinkPage = "registrasi" | "vote" | "informasi";
export type LinkButton = { kind: "page"; label: string; page: LinkPage } | { kind: "wa"; label: string; phone: string; message: string };

export const LINK_BUTTONS_MAX = 12;
export const LINK_LABEL_MAX = 40;
export const LINK_MESSAGE_MAX = 300;
// Where each page button goes, and the line under its label.
export const LINK_PAGES: Record<LinkPage, { path: string; name: string; description: string }> = {
  registrasi: { path: "/registrasi", name: "Registrasi", description: "Isi buku tamu / check-in" },
  vote: { path: "/vote", name: "E-Vote", description: "Berikan suara Anda" },
  informasi: { path: "/informasi", name: "Rundown", description: "Lihat rundown acara" },
};
// What the page shows until an admin saves its own list.
export const DEFAULT_LINK_BUTTONS: LinkButton[] = [
  { kind: "page", label: "Registrasi", page: "registrasi" },
  { kind: "page", label: "E-Vote", page: "vote" },
];

const text = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");

// The saved list; entries that are not well formed are left out. Null when nothing is saved (the default shows).
export function parseLinkButtons(raw: unknown): LinkButton[] | null {
  if (!Array.isArray(raw)) return null;
  return raw.slice(0, LINK_BUTTONS_MAX).flatMap((item): LinkButton[] => {
    const v = (item ?? {}) as Record<string, unknown>;
    const label = text(v.label, LINK_LABEL_MAX);
    if (!label) return [];
    if (v.kind === "page" && typeof v.page === "string" && v.page in LINK_PAGES) return [{ kind: "page", label, page: v.page as LinkPage }];
    const phone = text(v.phone, 30);
    return v.kind === "wa" && phone ? [{ kind: "wa", label, phone, message: text(v.message, LINK_MESSAGE_MAX) }] : [];
  });
}

// WhatsApp's address of a number typed any usual way: 0822-8382-8635, +62 822 8382 8635 and 62822… all give 628228382… .
export function waNumber(value: string): string {
  const digits = value.replace(/\D/g, "");
  return digits.startsWith("0") ? `62${digits.slice(1)}` : digits;
}

export const waLink = (button: Extract<LinkButton, { kind: "wa" }>) =>
  `https://wa.me/${waNumber(button.phone)}${button.message ? `?text=${encodeURIComponent(button.message)}` : ""}`;

// What the admin typed, checked and tidied before it is saved; the error names the button (1-based).
export function checkLinkButtons(list: LinkButton[]): LinkButton[] {
  if (list.length > LINK_BUTTONS_MAX) throw new Error(`Maksimal ${LINK_BUTTONS_MAX} tombol.`);
  return list.map((button, i) => {
    const label = button.label.trim();
    if (!label) throw new Error(`Tombol ${i + 1}: isi nama tombol.`);
    if (label.length > LINK_LABEL_MAX) throw new Error(`Tombol ${i + 1}: nama maksimal ${LINK_LABEL_MAX} karakter.`);
    if (button.kind === "page") return { ...button, label };
    const phone = button.phone.trim();
    if (!/^\d{10,15}$/.test(waNumber(phone))) throw new Error(`Tombol ${i + 1} (${label}): nomor WhatsApp harus 10 sampai 15 angka.`);
    if (button.message.length > LINK_MESSAGE_MAX) throw new Error(`Tombol ${i + 1} (${label}): pesan maksimal ${LINK_MESSAGE_MAX} karakter.`);
    return { ...button, label, phone, message: button.message.trim() };
  });
}
