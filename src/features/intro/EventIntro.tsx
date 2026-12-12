import { useState } from "react";
import { useWindowDimensions } from "react-native";
import { Modal } from "../../components/Modal";
import { Button } from "../../components/ui";
import { storedCheckIns } from "../../services/checkout";
import { useEventContent } from "../../services/eventInfo";
import { EventSlides } from "./EventSlides";
import { builtInClosing, builtInOpening } from "./slides";

// Shown once per browser session when the public page opens.
const SEEN_KEY = "guestbook.intro.seen";
function alreadySeen() {
  try {
    return sessionStorage.getItem(SEEN_KEY) === "1";
  } catch {
    return false;
  }
}
function rememberSeen() {
  try {
    sessionStorage.setItem(SEEN_KEY, "1");
  } catch {
    /* storage unavailable: the slideshow simply shows again next time */
  }
}

export function EventIntro() {
  const { width } = useWindowDimensions();
  const wide = width >= 700;
  // Attendees back on this phone (to check in again) have seen the event information already.
  const [open, setOpen] = useState(() => !alreadySeen() && storedCheckIns().length === 0);
  const content = useEventContent();
  // Opens once the settings are in, with the speakers the admin saved.
  if (!open || !content) return null;
  const opening = content.opening ?? builtInOpening();
  const closing = content.closing ?? builtInClosing();
  // Nothing to show when the admin removed every slide and there are no speakers.
  if (!opening.length && !content.speakers.length && !closing.length) return null;
  function close() {
    rememberSeen();
    setOpen(false);
  }
  return (
    // No close button, Escape or backdrop: the way out is Mulai check-in on the last slide.
    <Modal label="Informasi acara" maxWidth={wide ? 780 : 440}>
      <EventSlides wide={wide} opening={opening} closing={closing} speakers={content.speakers} action={<Button large label="Mulai check-in" onPress={close} />} />
    </Modal>
  );
}
