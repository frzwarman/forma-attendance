import { Link } from "expo-router";
import { Pressable, View, type ViewStyle } from "react-native";
import { Logo } from "../components/Brand";
import { ChevronRight, ClipboardList, MessageCircle, Presentation, Vote, type IconComponent } from "../components/icons";
import { T } from "../components/ui";
import { LINK_PAGES, waLink, type LinkButton } from "../domain/linkButtons";
import { useTheme } from "../theme";

const PAGE_ICON: Record<keyof typeof LINK_PAGES, IconComponent> = { registrasi: ClipboardList, vote: Vote, informasi: Presentation };

// The event link's page: logo, heading, the page buttons under it, and the WhatsApp buttons pinned to the
// bottom of the screen, as in the client's mock-up. compact: the small phone in Tampilan's preview, where
// nothing can be opened.
export function LinkPageBody({ buttons, eventName, compact = false, logoSrc, logoPlain }: { buttons: LinkButton[]; eventName: string; compact?: boolean; logoSrc?: string; logoPlain?: boolean }) {
  const c = useTheme();
  const pages = buttons.filter((button) => button.kind === "page");
  const chats = buttons.filter((button) => button.kind === "wa");
  return (
    <View style={{ flexGrow: 1, alignSelf: "stretch", alignItems: "center", gap: compact ? 16 : 28, pointerEvents: compact ? "none" : "auto" } as ViewStyle}>
      <Logo width={compact ? 150 : 240} height={compact ? 100 : 160} centered src={logoSrc} plain={logoPlain} />
      <View style={{ gap: 4, alignItems: "center" }}>
        <T size={compact ? 24 : 34} weight="extra" color={c.onBackground} accessibilityRole="header" style={{ textAlign: "center" }}>
          Selamat Datang
        </T>
        {/* The event name under it: Tampilan's welcome text is for the registration form. */}
        <T size={compact ? 13 : 16} color={c.onBackgroundMuted} style={{ textAlign: "center" }}>
          {eventName}
        </T>
      </View>
      <View style={{ gap: compact ? 10 : 14, alignSelf: "stretch" }}>
        {pages.map((button, i) => (
          <LinkCard key={`${i}-${button.label}`} button={button} compact={compact} />
        ))}
      </View>
      {/* marginTop auto: down to the bottom edge however few buttons there are above. */}
      <View style={{ gap: compact ? 10 : 14, alignSelf: "stretch", marginTop: "auto" } as ViewStyle}>
        {chats.map((button, i) => (
          <LinkCard key={`${i}-${button.label}`} button={button} compact={compact} />
        ))}
      </View>
    </View>
  );
}

function LinkCard({ button, compact }: { button: LinkButton; compact: boolean }) {
  const c = useTheme();
  const wa = button.kind === "wa";
  const Icon = wa ? MessageCircle : PAGE_ICON[button.page];
  const size = compact ? 36 : 44;
  const body = (pressed: boolean) => (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: compact ? 10 : 14,
        minHeight: compact ? 52 : 68,
        paddingHorizontal: compact ? 12 : 16,
        paddingVertical: compact ? 8 : 12,
        borderRadius: 16,
        // Solid on hover too: the theme's hover tint is see-through over the backdrop.
        backgroundColor: c.surface,
        boxShadow: c.shadow,
        transform: [{ scale: pressed ? 0.98 : 1 }],
        transitionProperty: "transform",
        transitionDuration: "150ms",
      } as ViewStyle}
    >
      <View style={{ width: size, height: size, borderRadius: 12, backgroundColor: wa ? "#1f9d55" : c.accentSoft, alignItems: "center", justifyContent: "center" }}>
        <Icon size={compact ? 20 : 24} color={wa ? "#ffffff" : c.accent} strokeWidth={2.2} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <T size={compact ? 14 : 17} weight="bold">
          {button.label || "Tanpa nama"}
        </T>
        {!compact && (
          <T size={13} color={c.muted}>
            {wa ? "Hubungi lewat WhatsApp" : LINK_PAGES[button.page].description}
          </T>
        )}
      </View>
      <ChevronRight size={compact ? 18 : 22} color={c.muted} />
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
