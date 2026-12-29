import "../../global.css";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Slot } from "expo-router";
import type { ReactNode } from "react";
import { View } from "react-native";
import { Card, T } from "../components/ui";
import { DEFAULT_COLORS } from "../domain/theme";
import { settingsColors, useSettings } from "../services/settings";
import { CF_BEACON_TOKEN, CONFIG_ERROR, supabaseConfigured } from "../services/config";
import { ThemeProvider } from "../theme";

const client = new QueryClient({ defaultOptions: { queries: { staleTime: 30000, retry: 1 } } });

// Cloudflare Web Analytics: page views and visitors, without cookies (Cloudflare no longer charts requests
// for a Worker that only serves files). The token is public: it only names the site to report to. Not on
// localhost, so local runs and the tests send nothing. spa: route changes count as page views too.
if (CF_BEACON_TOKEN && typeof document !== "undefined" && !/^(localhost|127\.0\.0\.1|\[::1\])$|\.localhost$/.test(location.hostname)) {
  const beacon = document.createElement("script");
  beacon.type = "module"; // as in Cloudflare's snippet
  beacon.src = "https://static.cloudflareinsights.com/beacon.min.js";
  beacon.dataset.cfBeacon = JSON.stringify({ token: CF_BEACON_TOKEN, spa: true });
  document.head.appendChild(beacon);
}

function AppTheme({ children }: { children: ReactNode }) {
  const { settings } = useSettings();
  return <ThemeProvider colors={settingsColors(settings)}>{children}</ThemeProvider>;
}

export default function RootLayout() {
  if (!supabaseConfigured())
    return (
      <ThemeProvider colors={DEFAULT_COLORS}>
        <View style={{ flex: 1, padding: 24, justifyContent: "center" }}>
          <Card style={{ maxWidth: 480, width: "100%", alignSelf: "center" }}>
            <T accessibilityRole="alert">{CONFIG_ERROR}</T>
          </Card>
        </View>
      </ThemeProvider>
    );
  return (
    <QueryClientProvider client={client}>
      <AppTheme>
        <Slot />
      </AppTheme>
    </QueryClientProvider>
  );
}
