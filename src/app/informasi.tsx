import { Link } from "expo-router";
import { View } from "react-native";
import { Backdrop, Logo } from "../components/Brand";
import { ChevronLeft } from "../components/icons";
import { Card, T } from "../components/ui";
import { PageSlider } from "../features/EventGuide";
import { useEventContent } from "../services/eventInfo";
import { useTheme } from "../theme";

// The rundown the admin uploaded in Info acara, for the link page's Rundown button.
export default function Informasi() {
  const c = useTheme();
  const rundown = useEventContent()?.rundown;
  return (
    <Backdrop>
      <View style={{ paddingHorizontal: 20, paddingTop: 36, paddingBottom: 56 }}>
        <View style={{ width: "100%", maxWidth: 560, alignSelf: "center", gap: 24 }}>
          <Logo width={150} />
          <Link href="/" style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <ChevronLeft size={18} color={c.onBackground} />
            <T weight="semibold" color={c.onBackground}>
              Kembali
            </T>
          </Link>
          <Card elevated style={{ gap: 14 }}>
            <T size={24} weight="extra" accessibilityRole="header">
              Rundown acara
            </T>
            {rundown ? <PageSlider doc={rundown} /> : <T color={c.muted}>Rundown belum tersedia.</T>}
          </Card>
        </View>
      </View>
    </Backdrop>
  );
}
