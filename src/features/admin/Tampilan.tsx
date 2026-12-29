import { useQueryClient } from "@tanstack/react-query";
import { Asset } from "expo-asset";
import { ArrowDown, ArrowUp, Plus, RotateCcw, Save, Trash } from "../../components/icons";
import { useEffect, useMemo, useState } from "react";
import { View, useWindowDimensions } from "react-native";
import { Illustration } from "../../components/Brand";
import { ColorInput, FileInput } from "../../components/NativeInput";
import { Button, Card, Divider, Field, Row, SectionTitle, T } from "../../components/ui";
import {
  checkLinkButtons,
  DEFAULT_LINK_BUTTONS,
  LINK_BUTTONS_MAX,
  LINK_LABEL_MAX,
  LINK_MESSAGE_MAX,
  parseLinkButtons,
  type LinkButton,
  type LinkPage,
} from "../../domain/linkButtons";
import { DEFAULT_COLORS, isHexColor, type ThemeColors } from "../../domain/theme";
import { LinkPageBody } from "../../features/LinkPage";
import { useAdminApi } from "../../services/adminContext";
import { brandImageUrl, settingsColors, useSettings } from "../../services/settings";
import { FONT_STACK, ThemeProvider, useTheme } from "../../theme";
import type { Settings } from "../../types/guestbook";

type Draft = ThemeColors & {
  event_name: string;
  welcome_text: string;
  whatsapp_number: string;
  logo_path: string | null;
  background_path: string | null;
  illustration_path: string | null;
  illustration_hidden: boolean;
  logo_plain: boolean;
  link_buttons: LinkButton[];
};
const fromSettings = (settings: Settings): Draft => ({
  ...settingsColors(settings),
  event_name: settings.event_name,
  welcome_text: settings.welcome_text,
  whatsapp_number: settings.whatsapp_number ?? "",
  logo_path: settings.logo_path,
  background_path: settings.background_path,
  illustration_path: settings.illustration_path ?? null,
  illustration_hidden: settings.illustration_hidden ?? false,
  logo_plain: settings.logo_plain ?? false,
  link_buttons: parseLinkButtons(settings.link_buttons) ?? DEFAULT_LINK_BUTTONS,
});
const bundledLogo = require("../../../assets/brand/forma-logo.png");
const bundledBackground = require("../../../assets/brand/forma-background.jpg");

function useObjectUrl(file: File | null) {
  const url = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => {
    if (url) URL.revokeObjectURL(url);
  }, [url]);
  return url;
}

export function Tampilan() {
  const c = useTheme();
  const { settings, ready, isError } = useSettings();
  if (isError)
    return (
      <Card>
        <T accessibilityRole="alert" color={c.danger}>
          Pengaturan gagal dimuat. Muat ulang halaman lalu coba lagi; formulir disembunyikan agar tampilan tersimpan tidak tertimpa.
        </T>
      </Card>
    );
  if (!ready)
    return (
      <Card>
        <T color={c.muted}>Memuat pengaturan…</T>
      </Card>
    );
  return <TampilanForm initial={settings} />;
}

function TampilanForm({ initial }: { initial: Settings }) {
  const c = useTheme();
  const { width } = useWindowDimensions();
  const wide = width >= 1000;
  const client = useQueryClient();
  const api = useAdminApi();
  const [draft, setDraft] = useState<Draft>(() => fromSettings(initial));
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [backgroundFile, setBackgroundFile] = useState<File | null>(null);
  const [illustrationFile, setIllustrationFile] = useState<File | null>(null);
  // Which page the phone preview shows: the event link's page, or the registration form.
  const [previewPage, setPreviewPage] = useState<"link" | "form">("link");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const logoPreview = useObjectUrl(logoFile);
  const backgroundPreview = useObjectUrl(backgroundFile);
  const illustrationPreview = useObjectUrl(illustrationFile);
  const update = (patch: Partial<Draft>) => {
    setSaved(false);
    setDraft({ ...draft, ...patch });
  };
  const colors: ThemeColors = { accent: draft.accent, background: draft.background, surface: draft.surface, text: draft.text };
  const logoSrc = logoPreview ?? brandImageUrl(draft.logo_path) ?? Asset.fromModule(bundledLogo).uri;
  const backgroundSrc = backgroundPreview ?? brandImageUrl(draft.background_path) ?? Asset.fromModule(bundledBackground).uri;

  async function save() {
    if (busy) return;
    setBusy(true);
    setError("");
    setSaved(false);
    try {
      for (const value of [draft.accent, draft.background, draft.surface, draft.text])
        if (!isHexColor(value)) throw new Error("Warna harus berformat #rrggbb");
      const patch: Partial<Omit<Settings, "id" | "updated_at">> = {
        event_name: draft.event_name.trim() || "Buku Tamu",
        welcome_text: draft.welcome_text.trim(),
        whatsapp_number: draft.whatsapp_number.trim() || null,
        accent_color: draft.accent.toLowerCase(),
        background_color: draft.background.toLowerCase(),
        surface_color: draft.surface.toLowerCase(),
        text_color: draft.text.toLowerCase(),
        logo_path: logoFile ? await api.uploadBrandImage("logo", logoFile) : draft.logo_path,
        background_path: backgroundFile ? await api.uploadBrandImage("background", backgroundFile) : draft.background_path,
        illustration_path: illustrationFile ? await api.uploadBrandImage("illustration", illustrationFile) : draft.illustration_path,
        illustration_hidden: draft.illustration_hidden,
        logo_plain: draft.logo_plain,
        link_buttons: checkLinkButtons(draft.link_buttons),
      };
      const next = await api.updateSettings(patch);
      client.setQueryData(["settings"], next);
      setDraft(fromSettings(next));
      setLogoFile(null);
      setBackgroundFile(null);
      setIllustrationFile(null);
      setSaved(true);
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const form = (
    <Card style={{ gap: 18, flex: wide ? 1.15 : undefined }}>
      <SectionTitle title="Acara" description="Nama dan teks sambutan di halaman check-in." />
      <Field label="Nama acara" value={draft.event_name} onChangeText={(event_name) => update({ event_name })} editable={!busy} />
      <Field
        label="Teks sambutan"
        value={draft.welcome_text}
        onChangeText={(welcome_text) => update({ welcome_text })}
        multiline
        style={{ minHeight: 88, textAlignVertical: "top" }}
        editable={!busy}
      />
      <Field
        label="Nomor WhatsApp panitia"
        value={draft.whatsapp_number}
        onChangeText={(whatsapp_number) => update({ whatsapp_number })}
        keyboardType="phone-pad"
        placeholder="0812-3456-7890"
        hint="Kosongkan jika tidak ingin menampilkan tombol WhatsApp."
        editable={!busy}
      />
      <Divider />
      <SectionTitle title="Gambar" description="Logo tampil di atas kapsul putih (bisa dimatikan); latar diperkecil otomatis ke 1920 px." />
      <FileInput label="Logo" accept="image/png,image/jpeg,image/webp" hint="PNG transparan dianjurkan" onChange={(file) => { setSaved(false); setLogoFile(file); }} />
      <Button small variant="secondary" label={draft.logo_plain ? "Pakai kapsul putih" : "Tanpa kapsul putih"} disabled={busy} onPress={() => update({ logo_plain: !draft.logo_plain })} />
      <FileInput label="Gambar latar" accept="image/png,image/jpeg,image/webp" hint="Foto atau key visual acara" onChange={(file) => { setSaved(false); setBackgroundFile(file); }} />
      <FileInput
        label="Ilustrasi pojok kanan atas"
        accept="image/png,image/jpeg,image/webp"
        hint="Bawaan: lingkaran Forma. PNG transparan dianjurkan"
        onChange={(file) => {
          setSaved(false);
          setIllustrationFile(file);
          if (file) setDraft({ ...draft, illustration_hidden: false });
        }}
      />
      <Row style={{ gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <Button
          small
          variant="secondary"
          label={draft.illustration_hidden ? "Tampilkan ilustrasi" : "Sembunyikan ilustrasi"}
          disabled={busy}
          onPress={() => update({ illustration_hidden: !draft.illustration_hidden })}
        />
        {(draft.illustration_path || illustrationFile) && (
          <Button
            small
            variant="ghost"
            label="Pakai gambar bawaan"
            disabled={busy}
            onPress={() => {
              setIllustrationFile(null);
              update({ illustration_path: null, illustration_hidden: false });
            }}
          />
        )}
      </Row>
      <Divider />
      <LinkButtonsEditor buttons={draft.link_buttons} disabled={busy} onChange={(link_buttons) => update({ link_buttons })} />
      <Divider />
      <SectionTitle title="Warna" description="Empat warna dasar; warna lainnya diturunkan otomatis." />
      <Row style={{ gap: 16, flexWrap: "wrap", alignItems: "flex-start" }}>
        <ColorInput label="Warna aksen" value={draft.accent} onChange={(accent) => update({ accent })} />
        <ColorInput label="Warna latar" value={draft.background} onChange={(background) => update({ background })} />
        <ColorInput label="Warna permukaan" value={draft.surface} onChange={(surface) => update({ surface })} />
        <ColorInput label="Warna teks" value={draft.text} onChange={(text) => update({ text })} />
      </Row>
      <Row style={{ gap: 10, flexWrap: "wrap", marginTop: 4 }}>
        <Button icon={Save} label="Simpan" loading={busy} loadingLabel="Menyimpan…" onPress={() => void save()} />
        <Button
          variant="secondary"
          icon={RotateCcw}
          label="Gunakan preset Forma"
          disabled={busy}
          onPress={() => {
            setLogoFile(null);
            setBackgroundFile(null);
            setIllustrationFile(null);
            update({ ...DEFAULT_COLORS, logo_plain: false, logo_path: null, background_path: null, illustration_path: null, illustration_hidden: false });
          }}
        />
      </Row>
      {!!error && (
        <T accessibilityRole="alert" color={c.danger}>
          {error}
        </T>
      )}
      {saved && (
        <T accessibilityRole="status" color={c.success} weight="semibold">
          Tampilan disimpan.
        </T>
      )}
    </Card>
  );

  const preview = (
    <View style={{ flex: wide ? 0.85 : undefined, gap: 12, alignItems: wide ? "center" : "flex-start" }}>
      <T size={13} weight="semibold" color={c.muted}>
        Pratinjau {previewPage === "link" ? "halaman tautan" : "halaman check-in"}
      </T>
      <Row style={{ gap: 6 }} role="group" aria-label="Halaman pratinjau">
        <Button small variant={previewPage === "link" ? "primary" : "secondary"} label="Halaman tautan" onPress={() => setPreviewPage("link")} />
        <Button small variant={previewPage === "form" ? "primary" : "secondary"} label="Halaman check-in" onPress={() => setPreviewPage("form")} />
      </Row>
      <ThemeProvider colors={colors}>
        <div
          style={{
            width: 320,
            maxWidth: "100%",
            borderRadius: 40,
            padding: 10,
            backgroundColor: "#0b1220",
            boxShadow: c.shadow,
          }}
        >
          <div
            style={{
              borderRadius: 31,
              overflow: "hidden",
              minHeight: 560,
              backgroundColor: draft.background,
              backgroundImage: `url(${backgroundSrc})`,
              backgroundSize: "cover",
              backgroundPosition: "left top",
              padding: "28px 18px",
              fontFamily: FONT_STACK,
              display: "flex",
              flexDirection: "column",
            }}
          >
            {previewPage === "link" ? (
              <LinkPageBody buttons={draft.link_buttons} eventName={draft.event_name || "Buku Tamu"} logoSrc={logoSrc} logoPlain={draft.logo_plain} compact />
            ) : (
              <Preview draft={draft} logoSrc={logoSrc} illustrationSrc={illustrationPreview} />
            )}
          </div>
        </div>
      </ThemeProvider>
    </View>
  );

  return (
    <View style={{ gap: 20 }}>
      <View style={{ gap: 2 }}>
        <T size={28} weight="extra" accessibilityRole="header">
          Tampilan
        </T>
        <T size={14} color={c.muted}>
          Perubahan terlihat di pratinjau sebelum disimpan.
        </T>
      </View>
      <Row style={{ gap: 24, alignItems: "flex-start", flexDirection: wide ? "row" : "column" }}>
        {form}
        {preview}
      </Row>
    </View>
  );
}

function Preview({ draft, logoSrc, illustrationSrc }: { draft: Draft; logoSrc: string; illustrationSrc: string | null }) {
  const c = useTheme();
  return (
    <View style={{ gap: 14, alignItems: "flex-start" }}>
      <div style={{ display: "flex", alignSelf: "stretch", justifyContent: "space-between", alignItems: "flex-start" }}>
        <div style={{ display: "inline-flex", padding: draft.logo_plain ? 0 : "7px 12px", borderRadius: 999, backgroundColor: draft.logo_plain ? "transparent" : "#ffffff" }}>
          <img alt="" src={logoSrc} style={{ width: 110, height: "auto", display: "block" }} />
        </div>
        <Illustration width={96} path={draft.illustration_path} hidden={draft.illustration_hidden} src={illustrationSrc} />
      </div>
      <T size={22} weight="extra" color={c.onBackground}>
        {draft.event_name || "Buku Tamu"}
      </T>
      <T size={13} color={c.onBackgroundMuted}>
        {draft.welcome_text}
      </T>
      <Card style={{ gap: 12, padding: 16, alignSelf: "stretch" }}>
        <T weight="bold">Formulir Check-in</T>
        <View style={{ height: 38, borderRadius: 10, backgroundColor: c.inputSurface, borderWidth: 1, borderColor: c.border }} />
        <View style={{ height: 38, borderRadius: 10, backgroundColor: c.inputSurface, borderWidth: 1, borderColor: c.border }} />
        <Button label="Kirim" onPress={() => {}} />
      </Card>
    </View>
  );
}

const TYPES: { id: LinkPage | "wa"; label: string }[] = [
  { id: "registrasi", label: "Registrasi" },
  { id: "vote", label: "E-Vote" },
  { id: "informasi", label: "Rundown" },
  { id: "wa", label: "WhatsApp" },
];

// The buttons on the event link's page, in order: each goes to a page of the site or opens a WhatsApp chat.
function LinkButtonsEditor({ buttons, disabled, onChange }: { buttons: LinkButton[]; disabled: boolean; onChange: (buttons: LinkButton[]) => void }) {
  const c = useTheme();
  const set = (i: number, button: LinkButton) => onChange(buttons.map((b, at) => (at === i ? button : b)));
  const move = (i: number, by: number) => {
    const next = [...buttons];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    onChange(next);
  };
  const pick = (i: number, type: LinkPage | "wa") => {
    const old = buttons[i];
    set(i, type === "wa" ? { kind: "wa", label: old.label, phone: old.kind === "wa" ? old.phone : "", message: old.kind === "wa" ? old.message : "" } : { kind: "page", label: old.label, page: type });
  };
  return (
    <View style={{ gap: 14 }} role="group" aria-label="Tombol halaman tautan">
      <SectionTitle title="Halaman tautan" description="Tombol di halaman yang dibuka tautan dan kode QR acara: ke halaman situs atau ke chat WhatsApp (nomor panitia, hotel, tiket, dan seterusnya)." />
      {buttons.map((button, i) => {
        const type = button.kind === "wa" ? "wa" : button.page;
        return (
          <View key={i} role="group" aria-label={`Tombol ${i + 1}`} style={{ gap: 10, padding: 14, borderRadius: 14, backgroundColor: c.inputSurface }}>
            <Field label="Nama tombol" value={button.label} maxLength={LINK_LABEL_MAX} editable={!disabled} onChangeText={(label) => set(i, { ...button, label })} />
            <Row style={{ gap: 6, flexWrap: "wrap" }}>
              {TYPES.map((t) => (
                <Button key={t.id} small variant={type === t.id ? "primary" : "secondary"} label={t.label} accessibilityLabel={`Tombol ${i + 1} ke ${t.label}`} disabled={disabled} onPress={() => pick(i, t.id)} />
              ))}
            </Row>
            {button.kind === "wa" && (
              <>
                <Field label="Nomor WhatsApp" value={button.phone} onChangeText={(phone) => set(i, { ...button, phone })} keyboardType="phone-pad" placeholder="0812-3456-7890" editable={!disabled} />
                <Field label="Pesan awal (opsional)" value={button.message} maxLength={LINK_MESSAGE_MAX} onChangeText={(message) => set(i, { ...button, message })} placeholder="Halo, saya ingin bertanya tentang tiket." editable={!disabled} />
              </>
            )}
            <Row style={{ gap: 8, flexWrap: "wrap" }}>
              <Button small variant="secondary" icon={ArrowUp} label="Naik" accessibilityLabel={`Naikkan tombol ${i + 1}`} disabled={disabled || i === 0} onPress={() => move(i, -1)} />
              <Button small variant="secondary" icon={ArrowDown} label="Turun" accessibilityLabel={`Turunkan tombol ${i + 1}`} disabled={disabled || i === buttons.length - 1} onPress={() => move(i, 1)} />
              <Button small variant="danger" icon={Trash} label="Hapus" accessibilityLabel={`Hapus tombol ${i + 1}`} disabled={disabled} onPress={() => onChange(buttons.filter((_, at) => at !== i))} />
            </Row>
          </View>
        );
      })}
      {!buttons.length && <T color={c.muted}>Belum ada tombol: halaman tautan kosong.</T>}
      <Row style={{ gap: 8, flexWrap: "wrap" }}>
        <Button
          small
          variant="secondary"
          icon={Plus}
          label="Tambah tombol"
          disabled={disabled || buttons.length >= LINK_BUTTONS_MAX}
          onPress={() => onChange([...buttons, { kind: "wa", label: "", phone: "", message: "" }])}
        />
        <Button small variant="ghost" label="Kembalikan bawaan" disabled={disabled} onPress={() => onChange(DEFAULT_LINK_BUTTONS)} />
      </Row>
    </View>
  );
}
