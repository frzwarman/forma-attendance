import { BedDouble, ChartColumn, ClipboardList, FileText, Gift, LayoutList, Mail, Palette, Presentation, Vote, type IconComponent } from "../../components/icons";

// The pages by when they are used: during the event, after it, and the set-up done beforehand.
export const groups: { title: string; items: [string, string, IconComponent][] }[] = [
  {
    title: "Saat acara",
    items: [
      ["Daftar Check-in", "/admin", LayoutList],
      ["E-Vote", "/admin/evote", Vote],
      ["Hasil E-Vote", "/admin/hasil-evote", ChartColumn],
      ["Undian", "/admin/undian", Gift],
      ["Kirim E-mail", "/admin/email", Mail],
    ],
  },
  { title: "Setelah acara", items: [["Laporan", "/admin/laporan", FileText]] },
  {
    title: "Pengaturan",
    items: [
      ["Formulir", "/admin/formulir", ClipboardList],
      ["Info acara", "/admin/acara", Presentation],
      ["Kamar & Penerbangan", "/admin/kamar", BedDouble],
      ["Tampilan", "/admin/tampilan", Palette],
    ],
  },
];
