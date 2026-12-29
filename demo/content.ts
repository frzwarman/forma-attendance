import type { EventContent } from "../src/domain/eventContent";
// In place of src/services/builtInContent.ts: no speakers, no slides, no files.
export const BUILT_IN_CONTENT: EventContent = { mentimeter_url: null, banner: false, opening: [], closing: [], rundown: [], speakers: [], materials: [] };
