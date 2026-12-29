import { parseEventContent, resolveEventContent, type EventContent, type EventView } from "../domain/eventContent";
import { BUILT_IN_CONTENT } from "./builtInContent";
import { publicObjectUrl } from "./rest";
import { useSettings } from "./settings";

export const EVENT_BUCKET = "guestbook-event";

export const eventObjectUrl = (path: string) => publicObjectUrl(EVENT_BUCKET, path);

// The saved event information, or the built-in one when nothing is saved yet (or before migration
// 20261030000000_guestbook_event_content.sql, or when settings fail to load).
export function storedEventContent(raw: unknown): EventContent {
  return parseEventContent(raw) ?? BUILT_IN_CONTENT;
}

// Null while the settings load, so the opening popup does not show the built-in speakers first.
// After one failed attempt it uses the built-in content rather than wait for the retries.
export function useEventContent(): EventView | null {
  const { settings, ready, failureCount } = useSettings();
  if (!ready && !failureCount) return null;
  return resolveEventContent(storedEventContent(settings.event_content), eventObjectUrl);
}
