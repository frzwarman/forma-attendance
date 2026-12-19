import { Asset } from "expo-asset";
import type { ComponentRef, ReactNode, RefObject } from "react";
import { ScrollView, View, useWindowDimensions } from "react-native";
import { brandImageUrl, useSettings } from "../services/settings";
import { useTheme } from "../theme";
import { T } from "./ui";

const bundled = {
  background: require("../../assets/brand/bawaslu-background.jpg"),
  logo: require("../../assets/brand/bawaslu-logo.png"),
  sphere: require("../../assets/brand/bawaslu-sphere.webp"),
};
export const sphereUri = () => bundledUri(bundled.sphere);
const bundledUri = (module: number) => Asset.fromModule(module).uri;

export function useBrandBackground() {
  const { settings } = useSettings();
  return brandImageUrl(settings.background_path) ?? bundledUri(bundled.background);
}

// The site is web only, so the backdrop and logo are plain DOM elements.
// scrollRef: the page's scroller, e.g. to go back to the top.
export function Backdrop({ children, scrollRef }: { children: ReactNode; scrollRef?: RefObject<ComponentRef<typeof ScrollView> | null> }) {
  const c = useTheme();
  const { settings } = useSettings();
  const image = brandImageUrl(settings.background_path) ?? bundledUri(bundled.background);
  // Expo's web shell keeps the document itself unscrollable (body overflow hidden),
  // so pages scroll inside this ScrollView; the image layer fills the container behind it.
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <div
        data-testid="backdrop-image"
        aria-hidden
        style={{
          position: "absolute",
          inset: 0,
          backgroundColor: c.background,
          backgroundImage: `url(${image})`,
          backgroundSize: "cover",
          backgroundPosition: "left top",
          backgroundRepeat: "no-repeat",
        }}
      />
      <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
    </View>
  );
}

// "pill" places the logo on a white capsule for dark grounds; "bare" is for white surfaces.
export function Logo({ width = 200, variant = "pill", centered = false, src: override, plain: plainOverride, height }: { width?: number; variant?: "pill" | "bare"; centered?: boolean; src?: string; plain?: boolean; height?: number }) {
  const { settings, ready, failureCount } = useSettings();
  // Until the settings arrive, an empty box of the logo's size: neither the bundled logo nor the capsule
  // flashes before the admin's own (once a load failed, the defaults show).
  if (!override && !ready && !failureCount)
    return <div aria-hidden style={{ width, height: height ?? Math.round(width * 0.3), alignSelf: centered ? "center" : "flex-start" }} />;
  // height: a fixed box (width x height) that any logo shape fits into, for places with no room to grow (the admin sidebar).
  // override: a logo not saved yet, for the preview in Tampilan.
  const src = override ?? brandImageUrl(settings.logo_path) ?? bundledUri(bundled.logo);
  // plain: no capsule, as set in Tampilan (the admin screens follow it too).
  const plain = variant === "bare" || (plainOverride ?? settings.logo_plain);
  // Without a capsule, a logo narrower than its box sits on the left edge, in line with what is under it.
  const image = <img alt={settings.event_name} src={src} style={{ width, height: height ?? "auto", objectFit: "contain", objectPosition: plain && !centered ? "left center" : "center", display: "block" }} />;
  if (plain) return <div style={{ alignSelf: centered ? "center" : "flex-start" }}>{image}</div>;
  return (
    <div
      style={{
        display: "inline-flex",
        alignSelf: centered ? "center" : "flex-start",
        alignItems: "center",
        padding: `${Math.round(width * 0.06)}px ${Math.round(width * 0.1)}px`,
        borderRadius: 999,
        backgroundColor: "#ffffff",
        boxShadow: "0 10px 30px rgba(0, 0, 0, 0.25)",
      }}
    >
      {image}
    </div>
  );
}

// The network sphere from the key visual. Its transparent glow sits on a soft navy
// halo so it reads as clearly as on the original artwork over any part of the backdrop.
export function Sphere({ width, testID }: { width: number; testID?: string }) {
  return (
    <div
      data-testid={testID}
      aria-hidden
      style={{
        width,
        flexShrink: 0,
        background: "radial-gradient(closest-side, rgba(0, 28, 72, 0.9), rgba(0, 28, 72, 0.55) 72%, rgba(0, 28, 72, 0))",
      }}
    >
      <img src={sphereUri()} alt="" style={{ width: "100%", height: "auto", display: "block" }} />
    </div>
  );
}

// The corner picture of the header: the admin's own (Tampilan), else the built-in sphere; nothing once hidden.
// src: a picture to show instead, e.g. a file chosen but not yet saved.
export function Illustration({ width, testID, path, hidden, src }: { width: number; testID?: string; path?: string | null; hidden?: boolean; src?: string | null }) {
  if (hidden) return null;
  const url = src ?? brandImageUrl(path ?? null);
  if (!url) return <Sphere width={width} testID={testID} />;
  return <img data-testid={testID} alt="" aria-hidden src={url} style={{ width, maxHeight: width, objectFit: "contain", flexShrink: 0, display: "block" }} />;
}

// title: in place of the event name and welcome text (which asks to check in), e.g. after check-in.
export function EventHeader({ title }: { title?: string }) {
  const c = useTheme();
  const { settings } = useSettings();
  const { width } = useWindowDimensions();
  // Logo on the left and the network sphere on the right, as in the key visual.
  const content = Math.min(width - 40, 560);
  const logoWidth = Math.min(170, Math.round(content * 0.46));
  const art = Math.min(210, content - Math.round(logoWidth * 1.2) - 12);
  return (
    <View style={{ gap: 18 }}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
        <View style={{ paddingTop: 8 }}>
          <Logo width={logoWidth} />
        </View>
        <Illustration width={art} testID="event-illustration" path={settings.illustration_path} hidden={settings.illustration_hidden} />
      </View>
      <View style={{ gap: 8 }}>
        <T size={34} weight="extra" color={c.onBackground} accessibilityRole="header" style={{ maxWidth: 520 }}>
          {title ?? settings.event_name}
        </T>
        {!title && (
          <T size={16} color={c.onBackgroundMuted} style={{ maxWidth: 480 }}>
            {settings.welcome_text}
          </T>
        )}
      </View>
    </View>
  );
}
