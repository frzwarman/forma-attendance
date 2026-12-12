import { View } from "react-native";
import { Card, SectionTitle, T } from "../components/ui";
import { findOfficial } from "../domain/officials";
import { useTheme } from "../theme";

// The room and flight of each official checked in on this phone; nothing for other attendees.
export function OfficialStay({ names }: { names: string[] }) {
  const c = useTheme();
  const officials = [...new Set(names)].flatMap((name) => findOfficial(name) ?? []);
  if (!officials.length) return null;
  return (
    <Card elevated style={{ gap: 18 }}>
      <SectionTitle title="Kamar dan penerbangan" description="Dapat berubah; hubungi panitia bila ada pertanyaan." />
      {officials.map((official) => (
        <View key={official.name} style={{ gap: 6 }}>
          <T weight="bold">{official.name}</T>
          <T size={14}>
            Kamar: {official.room} · {official.smoking ? "Smoking" : "No Smoking"}
          </T>
          <T size={14} color={official.flight ? c.text : c.muted}>
            Penerbangan: {official.flight ?? "menyusul"}
          </T>
        </View>
      ))}
    </Card>
  );
}
