import { useEffect, useState } from "react";
import { View } from "react-native";
import { Modal } from "../components/Modal";
import { Button, T } from "../components/ui";
import { endDue } from "../domain/rundown";
import { checkOut, forgetCheckIn, type StoredCheckIn } from "../services/checkout";
import { type CheckedOut } from "./CheckOut";
import { useTheme } from "../theme";

// Popup 5 minutes before a session of the rundown ends: Check-out checks out everyone checked in on
// this phone, then onDone shows the goodbye popup. Closing it is for this end only; the next asks again.
export function CheckoutReminder({ entries, onDone }: { entries: StoredCheckIn[]; onDone: (done: CheckedOut) => void }) {
  const c = useTheme();
  const [now, setNow] = useState(Date.now);
  const [closed, setClosed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, []);
  async function submit() {
    setBusy(true);
    setError("");
    try {
      const done: { name: string; at: string; already: boolean }[] = [];
      for (const entry of entries) {
        const result = await checkOut(entry.token);
        forgetCheckIn(entry.token);
        done.push({ name: result.name, at: result.checked_out_at, already: result.status === "already" });
      }
      onDone({ name: done.map((d) => d.name).join(" & "), at: done[0].at, already: done.every((d) => d.already) });
    } catch (cause) {
      setError(`${(cause as Error).message}. Coba lagi, atau hubungi panitia.`);
    } finally {
      setBusy(false);
    }
  }

  const due = endDue(now);
  if (!due || due === closed || !entries.length) return null;
  return (
    <Modal label="Pengingat check-out" maxWidth={440} onClose={() => setClosed(due)}>
      <View style={{ padding: 24, paddingTop: 28, gap: 18 }}>
        <View style={{ gap: 6 }}>
          <T size={26} weight="extra" accessibilityRole="header">
            Sesi hampir selesai
          </T>
          <T color={c.muted}>Jangan lupa check-out sebelum meninggalkan lokasi acara.</T>
        </View>
        {error !== "" && (
          <T size={13} color={c.danger} accessibilityRole="alert">
            {error}
          </T>
        )}
        <Button large label="Check-out" loading={busy} loadingLabel="Mencatat check-out…" onPress={() => void submit()} />
        <Button large variant="ghost" label="Nanti" onPress={() => setClosed(due)} />
      </View>
    </Modal>
  );
}
