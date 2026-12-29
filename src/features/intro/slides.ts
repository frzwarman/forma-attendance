import { Asset } from "expo-asset";
import type { Slide } from "../../domain/eventContent";

// The opening popup: two animations (INTRO, BANNER), then the speakers, then the CLOSING picture; the
// page after check-in shows the banner as a still picture (OPENING). To change a picture, replace its file in
// assets/event/ (WebP, near 1000 px wide) and update its size and the description read out by screen readers.
export type SlidePicture = { src: () => string; width: number; height: number; alt: string };
const picture = (module: number, width: number, height: number, alt: string): SlidePicture => ({ src: () => Asset.fromModule(module).uri, width, height, alt });

// An animation played as a looping video. end is a still of it, shown instead with reduced motion or
// where the video cannot play.
export type SlideVideo = { webm: () => string; mp4: () => string; poster: () => string; end: () => string; label: string };

// The first slide: Forma's logo, a few seconds of video of which a phone downloads one file: AV1 in WebM (Chrome, Android,
// Firefox) or H.264 in MP4 (Safari). The poster is its first frame, shown until the video plays; end is its last frame,
// shown instead with reduced motion or where it cannot play. scripts/sample-event.mjs draws all of it.
export const INTRO: SlideVideo = {
  webm: () => Asset.fromModule(require("../../../assets/event/intro.webm")).uri,
  mp4: () => Asset.fromModule(require("../../../assets/event/intro.mp4")).uri,
  poster: () => Asset.fromModule(require("../../../assets/event/intro-poster.webp")).uri,
  end: () => Asset.fromModule(require("../../../assets/event/intro-end.webp")).uri,
  label: "Animasi pembuka: titik merah, lalu logo Forma",
};

// The second slide: the event banner animated, 1280 px wide so its text stays readable. end is the full banner at 4 s,
// since the video's last frame is the bare background.
export const BANNER: SlideVideo = {
  webm: () => Asset.fromModule(require("../../../assets/event/kv-forma.webm")).uri,
  mp4: () => Asset.fromModule(require("../../../assets/event/kv-forma.mp4")).uri,
  poster: () => Asset.fromModule(require("../../../assets/event/kv-forma-poster.webp")).uri,
  end: () => Asset.fromModule(require("../../../assets/event/kv-forma-end.webp")).uri,
  label:
    "Animasi spanduk acara: Forma Day 2026. Dua hari tentang acara yang berjalan lancar. Bandung, 10 - 11 Desember 2026",
};

// The banner as a picture, for the page after check-in. 960 px wide so the first visit stays light.
export const OPENING: SlidePicture[] = [
  picture(
    require("../../../assets/event/kv-forma.webp"),
    960,
    611,
    "Forma Day 2026. Dua hari tentang acara yang berjalan lancar. Bandung, 10 - 11 Desember 2026",
  ),
];

// The list of materials and their speakers. 1400 px wide so its small text stays
// sharp when zoomed; it loads only once the attendee nears the end. The description is the text on it.
export const CLOSING = picture(
  require("../../../assets/event/materi.webp"),
  1400,
  781,
  [
    "Materi.",
    "1: Alur peserta dari pintu sampai kursi, Dr. Arif Permana.",
    "2: Daftar hadir yang selalu cocok, Muhammad Bagas Al Farid.",
    "3: Suara yang jelas di aula besar, Adrian Teo.",
    "4: Layar yang terbaca dari baris belakang, I Made Dwi Saputra (Dwi).",
    "5: Mengurai antrean pukul delapan, Bimo Hartawan.",
    "6: Satu ponsel, satu suara, Reza Kurnianto.",
    "7: Undian yang ditunggu semua orang, Yohanes Pratomo (Anes).",
    "8: Dari angka menjadi cerita, Clara Wibisono.",
    "9: Bekerja dalam gelap, Tim Panggung.",
  ].join(" "),
);

// The built-in slides in the shape the popup shows, used until an admin saves their own in Info acara.
const AV1 = 'video/webm; codecs="av01.0.04M.08"';
const asSlide = (clip: SlideVideo): Slide => ({
  kind: "video",
  // AV1 where supported, H.264 elsewhere (older Safari).
  sources: [
    { src: clip.webm(), type: AV1 },
    { src: clip.mp4(), type: "video/mp4" },
  ],
  poster: clip.poster(),
  end: clip.end(),
  label: clip.label,
});
export const builtInOpening = (): Slide[] => [asSlide(INTRO), asSlide(BANNER)];
export const builtInClosing = (): Slide[] => [{ kind: "image", src: CLOSING.src(), width: CLOSING.width, height: CLOSING.height, alt: CLOSING.alt }];
