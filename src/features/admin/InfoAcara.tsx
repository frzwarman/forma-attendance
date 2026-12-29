import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { View } from "react-native";
import {
  ArrowDown,
  ArrowUp,
  CalendarDays,
  CircleCheck,
  FilePlus,
  FileText,
  Film,
  ImagePlus,
  Link,
  Presentation,
  RotateCcw,
  Save,
  Trash,
  Upload,
  UserPlus,
  UserRound,
  Users,
  X,
} from "../../components/icons";
import { FileInput } from "../../components/NativeInput";
import { Badge, Button, Card, Divider, Field, IconHeading, Row, T } from "../../components/ui";
import type { EventContent, StoredImage, StoredSlide } from "../../domain/eventContent";
import { formatFileSize } from "../../domain/files";
import { isMentimeterUrl } from "../../domain/mentimeter";
import { useAdminApi } from "../../services/adminContext";
import { BUILT_IN_CONTENT } from "../../services/builtInContent";
import { eventObjectUrl, storedEventContent } from "../../services/eventInfo";
import { useSettings } from "../../services/settings";
import { OPENING } from "../intro/slides";
import { useTheme } from "../../theme";

const move = <V,>(items: V[], from: number, to: number) => {
  if (to < 0 || to >= items.length) return items;
  const next = [...items];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
};
const fileUrl = (path: string) => (path.startsWith("/") ? path : eventObjectUrl(path));
const withoutPdf = (name: string) => name.replace(/\.pdf$/i, "");

export function InfoAcara() {
  const c = useTheme();
  const { settings, ready, isError } = useSettings();
  return (
    <View style={{ gap: 20 }}>
      <View style={{ gap: 2 }}>
        <T size={28} weight="extra" accessibilityRole="header">
          Info acara
        </T>
        <T size={14} color={c.muted}>
          Spanduk, slide pembuka, rundown, narasumber, materi, dan tautan Mentimeter yang tampil di HP peserta.
        </T>
      </View>
      {isError ? (
        <Card>
          <T accessibilityRole="alert" color={c.danger}>
            Pengaturan gagal dimuat. Muat ulang halaman lalu coba lagi; formulir disembunyikan agar info acara tersimpan tidak tertimpa.
          </T>
        </Card>
      ) : !ready ? (
        <Card>
          <T color={c.muted}>Memuat info acara…</T>
        </Card>
      ) : (
        <Editor initial={storedEventContent(settings.event_content)} />
      )}
    </View>
  );
}

function Thumb({ image, size = 56 }: { image?: StoredImage; size?: number }) {
  const c = useTheme();
  if (!image) return null;
  return (
    <img
      src={fileUrl(image.path)}
      width={image.width}
      height={image.height}
      alt=""
      style={{
        display: "block",
        width: size,
        height: Math.round(size * 1.3),
        // The whole picture: profile pictures are often wide, CV pages tall.
        objectFit: "contain",
        borderRadius: 8,
        border: `1px solid ${c.border}`,
        backgroundColor: c.inputSurface,
        flexShrink: 0,
      }}
    />
  );
}

// The opening popup's slides before or after the speakers. null means the built-in ones; adding a slide
// starts the admin's own list, and "Pakai slide bawaan" goes back.
function SlideList({
  title,
  description,
  slides,
  builtIn,
  locked,
  pick,
  onChange,
  onUpload,
}: {
  title: string;
  description: string;
  slides: StoredSlide[] | null;
  builtIn: string;
  locked: boolean;
  pick: string;
  onChange: (slides: StoredSlide[] | null) => void;
  onUpload: (file: File | null) => void;
}) {
  const c = useTheme();
  return (
    <>
      <IconHeading icon={Film} tone="navy" title={title} description={description} />
      {slides === null ? (
        <Row style={{ gap: 8, padding: 12, borderRadius: 12, backgroundColor: c.ground, flexWrap: "wrap" }}>
          <Badge label={builtIn} />
          <Button small variant="ghost" icon={Trash} label="Tanpa slide" disabled={locked} onPress={() => onChange([])} />
        </Row>
      ) : (
        <>
          {!slides.length && (
            <T size={14} color={c.muted}>
              Tidak ada slide di bagian ini.
            </T>
          )}
          {slides.map((slide, i) => (
            <Row key={`${i}-${slide.path}`} style={{ gap: 10, flexWrap: "wrap", padding: 10, borderRadius: 12, backgroundColor: c.ground }}>
              <img
                src={fileUrl(slide.kind === "image" ? slide.path : slide.poster.path)}
                alt=""
                style={{ display: "block", width: 120, height: 68, objectFit: "cover", borderRadius: 8, border: `1px solid ${c.border}`, flexShrink: 0 }}
              />
              <View style={{ flex: 1, gap: 4, minWidth: 140 }}>
                <T size={14} weight="semibold">
                  Slide {i + 1}
                </T>
                <Badge icon={slide.kind === "image" ? ImagePlus : Film} label={slide.kind === "image" ? "Gambar" : "Video"} />
              </View>
              <Button small variant="ghost" icon={ArrowUp} label="Naik" accessibilityLabel={`Naikkan ${title} slide ${i + 1}`} disabled={locked || i === 0} onPress={() => onChange(move(slides, i, i - 1))} />
              <Button
                small
                variant="ghost"
                icon={ArrowDown}
                label="Turun"
                accessibilityLabel={`Turunkan ${title} slide ${i + 1}`}
                disabled={locked || i === slides.length - 1}
                onPress={() => onChange(move(slides, i, i + 1))}
              />
              <Button small variant="danger" icon={Trash} label="Hapus" accessibilityLabel={`Hapus ${title} slide ${i + 1}`} disabled={locked} onPress={() => onChange(slides.filter((_, j) => j !== i))} />
            </Row>
          ))}
        </>
      )}
      <Row style={{ gap: 8, flexWrap: "wrap" }}>
        <FileInput
          key={pick}
          compact
          label={`Tambah slide: ${title}`}
          buttonLabel="Tambah slide"
          icon={Upload}
          accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
          onChange={onUpload}
        />
        {slides !== null && <Button small variant="ghost" icon={RotateCcw} label="Pakai slide bawaan" disabled={locked} onPress={() => onChange(null)} />}
      </Row>
    </>
  );
}

function Editor({ initial }: { initial: EventContent }) {
  const c = useTheme();
  const api = useAdminApi();
  const client = useQueryClient();
  const [draft, setDraft] = useState(initial);
  const [link, setLink] = useState(initial.mentimeter_url ?? "");
  const [linkError, setLinkError] = useState("");
  // The progress of a PDF being converted or a file being uploaded; edits wait until it is done.
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  // Resets the file pickers after each upload, so the same file can be picked again.
  const [picks, setPicks] = useState(0);

  const change = (next: (current: EventContent) => EventContent) => {
    setSaved(false);
    setError("");
    setDraft(next);
  };
  type Speaker = EventContent["speakers"][number];
  // From the latest draft, as an upload finishes after other edits.
  const updateSpeaker = (index: number, next: (speaker: Speaker) => Partial<Speaker>) =>
    change((d) => ({ ...d, speakers: d.speakers.map((s, i) => (i === index ? { ...s, ...next(s) } : s)) }));
  const setSpeaker = (index: number, patch: Partial<Speaker>) => updateSpeaker(index, () => patch);

  async function upload(file: File | null, run: (file: File) => Promise<void>) {
    if (!file || busy) return;
    setError("");
    setSaved(false);
    setBusy("Mengunggah…");
    try {
      await run(file);
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy("");
      setPicks((n) => n + 1);
    }
  }

  async function save() {
    const url = link.trim();
    if (url && !isMentimeterUrl(url)) {
      setLinkError("Tautan harus diawali https://www.menti.com/ atau https://www.mentimeter.com/.");
      return;
    }
    const next: EventContent = {
      ...draft,
      mentimeter_url: url || null,
      speakers: draft.speakers.map((s) => ({
        ...s,
        name: s.name.trim() || "Narasumber",
        materials: s.materials.map((m) => ({ ...m, title: m.title.trim() || m.file_name })),
      })),
      materials: draft.materials.map((m) => ({ ...m, title: m.title.trim() || m.file_name })),
    };
    setSaving(true);
    setError("");
    try {
      const settings = await api.saveEventContent(next);
      client.setQueryData(["settings"], settings);
      const stored = storedEventContent(settings.event_content);
      setDraft(stored);
      setLink(stored.mentimeter_url ?? "");
      setSaved(true);
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const locked = !!busy || saving;
  // A dashed box for "add another" uploads.
  const addBox = { padding: 14, borderRadius: 12, borderWidth: 1.5, borderStyle: "dashed", gap: 4 } as const;
  return (
    <Card style={{ gap: 18, maxWidth: 760 }}>
      <IconHeading icon={ImagePlus} tone="gold" title="Spanduk acara" description="Gambar teratas di halaman peserta setelah check-in. JPG, PNG, atau WebP, sebaiknya lebar dan mendatar." />
      <View style={{ gap: 12, padding: 12, borderRadius: 12, backgroundColor: c.ground }}>
        {draft.banner === false ? (
          <T size={14} color={c.muted}>
            Tanpa spanduk: halaman peserta langsung menampilkan info acara.
          </T>
        ) : (
          <img
            src={draft.banner ? fileUrl(draft.banner.path) : OPENING[0].src()}
            width={draft.banner?.width ?? OPENING[0].width}
            height={draft.banner?.height ?? OPENING[0].height}
            alt={draft.banner ? "Spanduk acara yang diunggah" : "Spanduk bawaan"}
            style={{ display: "block", width: "100%", maxWidth: 480, height: "auto", borderRadius: 10, border: `1px solid ${c.border}` }}
          />
        )}
        <Row style={{ gap: 8, flexWrap: "wrap" }}>
          {draft.banner ? (
            <Badge tone="success" icon={CircleCheck} label="Spanduk diunggah" />
          ) : draft.banner === null ? (
            <Badge label="Spanduk bawaan" />
          ) : (
            <Badge tone="gold" label="Tanpa spanduk" />
          )}
          <FileInput
            key={`banner-${picks}`}
            compact
            label="Spanduk acara (gambar)"
            buttonLabel={draft.banner ? "Ganti spanduk" : "Unggah spanduk"}
            icon={Upload}
            accept="image/jpeg,image/png,image/webp"
            onChange={(file) =>
              void upload(file, async (picture) => {
                const banner = await api.uploadBannerImage(picture);
                change((d) => ({ ...d, banner }));
              })
            }
          />
          {draft.banner !== null && <Button small variant="ghost" icon={RotateCcw} label="Pakai spanduk bawaan" disabled={locked} onPress={() => change((d) => ({ ...d, banner: null }))} />}
          {draft.banner !== false && <Button small variant="danger" icon={Trash} label="Hapus spanduk" disabled={locked} onPress={() => change((d) => ({ ...d, banner: false }))} />}
        </Row>
      </View>
      <Divider />

      <SlideList
        title="Slide pembuka"
        description="Tampil sebelum narasumber di popup pembuka. Gambar (JPG, PNG, WebP) atau video tanpa suara (MP4, WebM, hingga 20 MB; sebaiknya di bawah 3 MB agar cepat di HP)."
        slides={draft.opening}
        builtIn="Slide bawaan: animasi logo dan spanduk"
        locked={locked}
        pick={`opening-${picks}`}
        onChange={(opening) => change((d) => ({ ...d, opening }))}
        onUpload={(file) =>
          void upload(file, async (media) => {
            setBusy(media.type.startsWith("video/") ? "Mengunggah video…" : "Mengunggah…");
            const slide = await api.uploadSlide(media);
            change((d) => ({ ...d, opening: [...(d.opening ?? []), slide] }));
          })
        }
      />
      <Divider />
      <SlideList
        title="Slide penutup"
        description="Tampil sesudah narasumber; slide terakhir memuat tombol Mulai check-in."
        slides={draft.closing}
        builtIn="Slide bawaan: daftar materi"
        locked={locked}
        pick={`closing-${picks}`}
        onChange={(closing) => change((d) => ({ ...d, closing }))}
        onUpload={(file) =>
          void upload(file, async (media) => {
            setBusy(media.type.startsWith("video/") ? "Mengunggah video…" : "Mengunggah…");
            const slide = await api.uploadSlide(media);
            change((d) => ({ ...d, closing: [...(d.closing ?? []), slide] }));
          })
        }
      />
      <Divider />

      <IconHeading icon={Presentation} tone="navy" title="Mentimeter" description="Salin tautan partisipasi di Mentimeter: Share, tab Participants, lalu Copy." />
      <Field
        label="Tautan Mentimeter"
        labelHidden
        leading={<Link size={16} color={c.muted} strokeWidth={2} />}
        value={link}
        onChangeText={(value) => {
          setLinkError("");
          setSaved(false);
          setLink(value);
        }}
        placeholder="https://www.menti.com/..."
        autoCapitalize="none"
        inputMode="url"
        hint="Kosongkan jika tidak memakai Mentimeter."
        error={linkError}
      />
      <Divider />

      <IconHeading icon={CalendarDays} tone="gold" title="Rundown acara" description="Unggah PDF rundown; peserta melihat setiap halaman sebagai gambar yang bisa digeser." />
      <Row style={{ gap: 14, padding: 12, borderRadius: 12, backgroundColor: c.ground, flexWrap: "wrap" }}>
        {draft.rundown.length ? (
          <>
            <Thumb image={draft.rundown[0]} />
            <View style={{ flex: 1, gap: 8, minWidth: 180 }}>
              <Badge tone="gold" icon={FileText} label={`${draft.rundown.length} halaman`} />
              <Row style={{ gap: 8, flexWrap: "wrap" }}>
                <FileInput
                  key={`rundown-${picks}`}
                  compact
                  label="Ganti rundown (PDF)"
                  buttonLabel="Ganti rundown"
                  icon={Upload}
                  accept="application/pdf"
                  onChange={(file) =>
                    void upload(file, async (pdf) => {
                      const pages = await api.uploadPdfPages(pdf, setBusy);
                      change((d) => ({ ...d, rundown: pages }));
                    })
                  }
                />
                <Button small variant="danger" icon={Trash} label="Hapus rundown" disabled={locked} onPress={() => change((d) => ({ ...d, rundown: [] }))} />
              </Row>
            </View>
          </>
        ) : (
          <View style={{ flex: 1, gap: 10 }}>
            <T size={14} color={c.muted}>
              Belum ada rundown; bagian ini tidak tampil di halaman peserta.
            </T>
            <FileInput
              key={`rundown-${picks}`}
              compact
              label="Unggah rundown (PDF)"
              buttonLabel="Unggah rundown"
              icon={Upload}
              accept="application/pdf"
              onChange={(file) =>
                void upload(file, async (pdf) => {
                  const pages = await api.uploadPdfPages(pdf, setBusy);
                  change((d) => ({ ...d, rundown: pages }));
                })
              }
            />
          </View>
        )}
      </Row>
      <Divider />

      <IconHeading
        icon={Users}
        tone="red"
        title={`Narasumber (${draft.speakers.length})`}
        description="Unggah CV dalam PDF. Foto profil (opsional) tampil di popup pembuka; tanpa foto, popup memakai halaman pertama CV. Materi narasumber (PDF, hingga 20 MB) diunduh peserta dari nama narasumber."
      />
      {draft.speakers.map((speaker, i) => (
        <View
          key={i}
          style={{ gap: 12, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: c.border, borderLeftWidth: 4, borderLeftColor: c.accent, backgroundColor: c.surface }}
        >
          <Row style={{ gap: 12, alignItems: "flex-start" }}>
            <View style={{ width: 28, height: 28, borderRadius: 999, backgroundColor: c.accent, alignItems: "center", justifyContent: "center" }}>
              <T size={13} weight="bold" color={c.onAccent}>
                {i + 1}
              </T>
            </View>
            <Thumb image={speaker.profile ?? speaker.pages[0]} size={64} />
            <View style={{ flex: 1, gap: 8 }}>
              <Field
                labelHidden
                label={`Nama narasumber ${i + 1}`}
                leading={<UserRound size={16} color={c.muted} strokeWidth={2} />}
                value={speaker.name}
                onChangeText={(name) => setSpeaker(i, { name })}
              />
              <Row style={{ gap: 6, flexWrap: "wrap" }}>
                <Badge icon={FileText} label={`CV ${speaker.pages.length} halaman`} />
                {speaker.profile ? (
                  <Badge tone="success" icon={CircleCheck} label="Foto profil diunggah" />
                ) : (
                  <Badge tone="gold" icon={ImagePlus} label="Tanpa foto profil" />
                )}
                <Badge icon={FilePlus} label={speaker.materials.length ? `${speaker.materials.length} materi` : "Tanpa materi"} />
              </Row>
            </View>
          </Row>
          <Row style={{ gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <FileInput
              key={`cv-${i}-${picks}`}
              compact
              label={`Ganti CV narasumber ${i + 1} (PDF)`}
              buttonLabel="Ganti CV"
              icon={FileText}
              accept="application/pdf"
              onChange={(file) =>
                void upload(file, async (pdf) => {
                  const pages = await api.uploadPdfPages(pdf, setBusy);
                  setSpeaker(i, { pages });
                })
              }
            />
            <FileInput
              key={`profile-${i}-${picks}`}
              compact
              label={`Foto profil narasumber ${i + 1}`}
              buttonLabel={speaker.profile ? "Ganti foto profil" : "Unggah foto profil"}
              icon={ImagePlus}
              accept="image/jpeg,image/png,image/webp"
              onChange={(file) =>
                void upload(file, async (picture) => {
                  const profile = await api.uploadProfileImage(picture);
                  setSpeaker(i, { profile });
                })
              }
            />
            {!!speaker.profile && (
              <Button small variant="ghost" icon={X} label="Hapus foto" accessibilityLabel={`Hapus foto profil narasumber ${i + 1}`} disabled={locked} onPress={() => setSpeaker(i, { profile: null })} />
            )}
          </Row>
          {/* The speaker's own PDFs: attendees download them from the speaker's entry under Narasumber. */}
          <View style={{ gap: 8 }}>
            {speaker.materials.map((material, j) => (
              <Row key={j} style={{ gap: 10, flexWrap: "wrap", alignItems: "center", padding: 10, borderRadius: 12, backgroundColor: c.ground }}>
                <FileText size={20} color={c.background} />
                <View style={{ flex: 1, gap: 4, minWidth: 180 }}>
                  <Field
                    labelHidden
                    label={`Judul materi ${j + 1} narasumber ${i + 1}`}
                    value={material.title}
                    onChangeText={(title) => updateSpeaker(i, (s) => ({ materials: s.materials.map((m, k) => (k === j ? { ...m, title } : m)) }))}
                  />
                  <T size={12} color={c.muted}>
                    {material.file_name}, {formatFileSize(material.size)}
                  </T>
                </View>
                <Button
                  small
                  variant="danger"
                  icon={Trash}
                  label="Hapus"
                  accessibilityLabel={`Hapus materi ${material.title || j + 1} narasumber ${i + 1}`}
                  disabled={locked}
                  onPress={() => updateSpeaker(i, (s) => ({ materials: s.materials.filter((_, k) => k !== j) }))}
                />
              </Row>
            ))}
            <FileInput
              key={`speaker-material-${i}-${picks}`}
              compact
              label={`Tambah materi narasumber ${i + 1} (PDF)`}
              buttonLabel="Tambah materi"
              icon={FilePlus}
              accept="application/pdf"
              onChange={(file) =>
                void upload(file, async (pdf) => {
                  const material = await api.uploadMaterial(pdf);
                  updateSpeaker(i, (s) => ({ materials: [...s.materials, material] }));
                })
              }
            />
          </View>
          <Row style={{ gap: 4, alignItems: "center", flexWrap: "wrap", paddingTop: 10, borderTopWidth: 1, borderColor: c.border }}>
            <T size={12} color={c.muted} style={{ marginRight: 4 }}>
              Urutan
            </T>
            <Button small variant="ghost" icon={ArrowUp} label="Naik" accessibilityLabel={`Naikkan narasumber ${i + 1}`} disabled={locked || i === 0} onPress={() => change((d) => ({ ...d, speakers: move(d.speakers, i, i - 1) }))} />
            <Button
              small
              variant="ghost"
              icon={ArrowDown}
              label="Turun"
              accessibilityLabel={`Turunkan narasumber ${i + 1}`}
              disabled={locked || i === draft.speakers.length - 1}
              onPress={() => change((d) => ({ ...d, speakers: move(d.speakers, i, i + 1) }))}
            />
            <View style={{ flex: 1 }} />
            <Button
              small
              variant="danger"
              icon={Trash}
              label="Hapus narasumber"
              accessibilityLabel={`Hapus narasumber ${i + 1}`}
              disabled={locked}
              onPress={() => change((d) => ({ ...d, speakers: d.speakers.filter((_, j) => j !== i) }))}
            />
          </Row>
        </View>
      ))}
      <View style={{ ...addBox, borderColor: c.accent, backgroundColor: c.accentSoft }}>
        <FileInput
          key={`speaker-${picks}`}
          label="Tambah narasumber (CV PDF)"
          buttonLabel="Pilih CV"
          icon={UserPlus}
          accept="application/pdf"
          hint="Nama diambil dari nama berkas; ubah sesudahnya."
          onChange={(file) =>
            void upload(file, async (pdf) => {
              const pages = await api.uploadPdfPages(pdf, setBusy);
              change((d) => ({ ...d, speakers: [...d.speakers, { name: withoutPdf(pdf.name), pages, profile: null, materials: [] }] }));
            })
          }
        />
      </View>
      <Divider />

      <IconHeading icon={FileText} tone="navy" title="Materi" description="PDF yang bisa diunduh peserta, hingga 20 MB per berkas." />
      {draft.materials.map((material, i) => (
        <Row key={i} style={{ gap: 10, flexWrap: "wrap", padding: 10, borderRadius: 12, backgroundColor: c.ground }}>
          <View style={{ width: 40, height: 40, borderRadius: 10, backgroundColor: c.surface, alignItems: "center", justifyContent: "center" }}>
            <FileText size={20} color={c.background} />
          </View>
          <View style={{ flex: 1, gap: 4, minWidth: 200 }}>
            <Field
              labelHidden
              label={`Judul materi ${i + 1}`}
              value={material.title}
              onChangeText={(title) => change((d) => ({ ...d, materials: d.materials.map((m, j) => (j === i ? { ...m, title } : m)) }))}
            />
            <T size={12} color={c.muted}>
              {material.file_name}, {formatFileSize(material.size)}
            </T>
          </View>
          <Button small variant="ghost" icon={ArrowUp} label="Naik" accessibilityLabel={`Naikkan materi ${i + 1}`} disabled={locked || i === 0} onPress={() => change((d) => ({ ...d, materials: move(d.materials, i, i - 1) }))} />
          <Button
            small
            variant="ghost"
            icon={ArrowDown}
            label="Turun"
            accessibilityLabel={`Turunkan materi ${i + 1}`}
            disabled={locked || i === draft.materials.length - 1}
            onPress={() => change((d) => ({ ...d, materials: move(d.materials, i, i + 1) }))}
          />
          <Button
            small
            variant="danger"
            icon={Trash}
            label="Hapus"
            accessibilityLabel={`Hapus materi ${material.title || i + 1}`}
            disabled={locked}
            onPress={() => change((d) => ({ ...d, materials: d.materials.filter((_, j) => j !== i) }))}
          />
        </Row>
      ))}
      <View style={{ ...addBox, borderColor: c.border }}>
        <FileInput
          key={`material-${picks}`}
          label="Tambah materi (PDF)"
          buttonLabel="Pilih PDF"
          icon={FilePlus}
          accept="application/pdf"
          onChange={(file) =>
            void upload(file, async (pdf) => {
              const material = await api.uploadMaterial(pdf);
              change((d) => ({ ...d, materials: [...d.materials, material] }));
            })
          }
        />
      </View>
      <Divider />

      {!!busy && (
        <Row style={{ gap: 10, padding: 12, borderRadius: 12, backgroundColor: c.goldSoft }}>
          <Upload size={18} color="#7a5a1f" strokeWidth={2.2} />
          <T accessibilityRole="status" size={14} weight="semibold" color="#7a5a1f">
            {busy}
          </T>
        </Row>
      )}
      <Row style={{ gap: 10, flexWrap: "wrap" }}>
        <Button icon={Save} label="Simpan" loading={saving} loadingLabel="Menyimpan…" disabled={!!busy} onPress={() => void save()} />
        <Button
          variant="secondary"
          icon={RotateCcw}
          label="Pakai data contoh"
          disabled={locked}
          onPress={() => {
            setLinkError("");
            setLink(BUILT_IN_CONTENT.mentimeter_url ?? "");
            change(() => BUILT_IN_CONTENT);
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
          Info acara disimpan. HP peserta menampilkannya saat halaman dibuka lagi.
        </T>
      )}
    </Card>
  );
}
