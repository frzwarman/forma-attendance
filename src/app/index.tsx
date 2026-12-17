import { Link } from "expo-router";
import { Pressable, View, type ViewStyle } from "react-native";
import { Backdrop, Logo } from "../components/Brand";
import { ChevronRight, ClipboardList, MessageCircle, Presentation, Vote, type IconComponent } from "../components/icons";
import { T } from "../components/ui";
import { WhatsAppHelp } from "../components/WhatsAppHelp";
import { DEFAULT_LINK_BUTTONS, LINK_PAGES, parseLinkButtons, waLink, type LinkButton } from "../domain/linkButtons";
import { useSettings } from "../services/settings";
import { useTheme } from "../theme";

const PAGE_ICON: Record<keyof typeof LINK_PAGES, IconComponent> = { registrasi: ClipboardList, vote: Vote, informasi: Presentation };

// What the event link and QR code open: the buttons the admin chose in Tampilan (Registrasi and E-Vote
// until then): pages of the site and WhatsApp chats.
export default function Links() {
  const c = useTheme();
  const { settings } = useSettings();
  const buttons = parseLinkButtons(settings.link_buttons) ?? DEFAULT_LINK_BUTTONS;
  return (
    <>
      <Backdrop>
        <View style={{ paddingHorizontal: 20, paddingTop: 48, paddingBottom: 104 }}>
          <View style={{ width: "100%", maxWidth: 420, alignSelf: "center", gap: 28, alignItems: "center" }}>
            <Logo width={200} centered />
            <View style={{ gap: 4, alignItems: "center" }}>
              <T size={34} weight="extra" color={c.onBackground} accessibilityRole="header" style={{ textAlign: "center" }}>
                Selamat Datang
              </T>
              {/* The event name under it: Tampilan's welcome text is for the registration form. */}
              <T size={16} color={c.onBackgroundMuted} style={{ textAlign: "center" }}>
                {settings.event_name}
              </T>
            </View>
            <View style={{ gap: 14, alignSelf: "stretch" }}>
              {buttons.map((button, i) => (
                <LinkCard key={`${i}-${button.label}`} button={button} />
              ))}
            </View>
          </View>
        </View>
      </Backdrop>
      <WhatsAppHelp />
    </>
  );
}

function LinkCard({ button }: { button: LinkButton }) {
  const c = useTheme();
  const wa = button.kind === "wa";
  const Icon = wa ? MessageCircle : PAGE_ICON[button.page];
  const body = (pressed: boolean) => (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 14,
        minHeight: 68,
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderRadius: 16,
        // Solid on hover too: the theme's hover tint is see-through over the backdrop.
        backgroundColor: c.surface,
        boxShadow: c.shadow,
        transform: [{ scale: pressed ? 0.98 : 1 }],
        transitionProperty: "transform",
        transitionDuration: "150ms",
      } as ViewStyle}
    >
      <View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: wa ? "#1f9d55" : c.accentSoft, alignItems: "center", justifyContent: "center" }}>
        <Icon size={24} color={wa ? "#ffffff" : c.accent} strokeWidth={2.2} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <T size={17} weight="bold">
          {button.label}
        </T>
        <T size={13} color={c.muted}>
          {wa ? "Hubungi lewat WhatsApp" : LINK_PAGES[button.page].description}
        </T>
      </View>
      <ChevronRight size={22} color={c.muted} />
    </View>
  );
  // A plain anchor: the Pressable of React Native has no href.
  if (wa)
    return (
      <a href={waLink(button)} target="_blank" rel="noreferrer" aria-label={`${button.label} (WhatsApp)`} style={{ textDecoration: "none", color: "inherit" }}>
        {body(false)}
      </a>
    );
  return (
    <Link href={LINK_PAGES[button.page].path} asChild>
      <Pressable accessibilityRole="link">{({ pressed }: { pressed: boolean }) => body(pressed)}</Pressable>
    </Link>
  );
}
