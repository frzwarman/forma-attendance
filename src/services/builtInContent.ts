import type { EventContent, StoredImage } from "../domain/eventContent";

// Page images rendered by scripts/pdf-to-jpg.swift, all 1240 px wide.
const pages = (prefix: string, count: number, height: number): StoredImage[] =>
  Array.from({ length: count }, (_, i) => ({ path: `${prefix}-${i + 1}.jpg`, width: 1240, height }));
// The name part of a CV is its own picture, <prefix>-profil.jpg.
const speaker = (name: string, prefix: string, count: number, height: number, profile?: [number, number]) => ({
  name,
  pages: pages(prefix, count, height),
  profile: profile ? { path: `${prefix}-profil.jpg`, width: profile[0], height: profile[1] } : null,
  // Uploaded per speaker in Info acara; the built-in speakers have none.
  materials: [],
});

// Shown until an admin saves Info acara, and what "Pakai data contoh" restores. The files are in public/.
export const BUILT_IN_CONTENT: EventContent = {
  mentimeter_url: "https://www.menti.com/",
  banner: null,
  opening: null,
  closing: null,
  rundown: pages("/rundown/rundown", 2, 1755),
  speakers: [
    speaker("Dr. Arif Permana", "/narasumber/arif-permana", 9, 1605, [820, 310]),
    speaker("Muhammad Bagas Al Farid", "/narasumber/muhammad-bagas-al-farid", 7, 1605, [960, 590]),
    speaker("Adrian Teo", "/narasumber/adrian-teo", 1, 1605, [1240, 300]),
    speaker("I Made Dwi Saputra (Dwi)", "/narasumber/dwi-saputra", 4, 1754, [524, 1000]),
    speaker("Bimo Hartawan", "/narasumber/bimo-hartawan", 2, 1754, [1240, 220]),
    speaker("Reza Kurnianto", "/narasumber/reza-kurnianto", 2, 1754, [1060, 140]),
    speaker("Yohanes Pratomo (Anes)", "/narasumber/yohanes-pratomo", 2, 1754, [1240, 520]),
    speaker("Clara Wibisono", "/narasumber/clara-wibisono", 1, 1605, [1240, 232]),
    // A one-page team introduction: every part of it is names and photos, so the whole page is the profile.
    speaker("Tim Panggung", "/narasumber/tim-panggung", 1, 1754),
  ],
  materials: [
    { title: "Panduan peserta", file_name: "panduan-peserta.pdf", path: "/materi/panduan-peserta.pdf", size: 25740 },
    {
      title: "Kelas A: menata ruang untuk seratus orang",
      file_name: "materi-tata-ruang.pdf",
      path: "/materi/materi-tata-ruang.pdf",
      size: 26024,
    },
  ],
};
