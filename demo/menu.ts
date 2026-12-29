import { ChartColumn, FileText, Gift, LayoutList, Vote, type IconComponent } from "../src/components/icons";

// In place of src/features/admin/menu.ts: the pages that have something to show without a server.
// One group, so that the menu fits beside the hall on a small laptop too.
export const groups: { title: string; items: [string, string, IconComponent][] }[] = [
  {
    title: "The event",
    items: [
      ["Daftar Check-in", "/admin", LayoutList],
      ["E-Vote", "/admin/evote", Vote],
      ["Hasil E-Vote", "/admin/hasil-evote", ChartColumn],
      ["Undian", "/admin/undian", Gift],
      ["Laporan", "/admin/laporan", FileText],
    ],
  },
];
