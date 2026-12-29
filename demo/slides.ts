import type { Slide } from "../src/domain/eventContent";
// In place of src/features/intro/slides.ts: no animation, no list of speakers.
// One empty picture, not none: src/app/registrasi.tsx:107 reads OPENING[0] while the settings load.
export const OPENING = [{ src: () => "data:image/gif;base64,R0lGODlhAQABAAAAACw=", width: 1, height: 1, alt: "" }];
export const builtInOpening = (): Slide[] => [];
export const builtInClosing = (): Slide[] => [];
