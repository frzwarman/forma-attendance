import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ActivityIndicator, Pressable, TextInput, View } from "react-native";
import { CircleAlert, CircleCheck, Mail, Send, X } from "../../components/icons";
import { Modal } from "../../components/Modal";
import { Badge, Button, Card, Field, IconHeading, Row, T } from "../../components/ui";
import { DEFAULT_MESSAGE, DEFAULT_SUBJECT, emptyColumns, MAIL_BATCH, mailFor, PLACEHOLDERS, unknownPlaceholders, type Recipient } from "../../domain/mailBlast";
import { useAdminApi } from "../../services/adminContext";
import { useSettings } from "../../services/settings";
import { FONT_STACK, useTheme } from "../../theme";

const count = (n: number) => n.toLocaleString("id-ID");
type Outcome = { sent: true } | { sent: false; error: string };
// "picked", "all" or one person's id: the button pressed, which shows the spinner.
type Source = string;
type Toast = { tone: "busy" | "success" | "danger"; title: string; detail: string };

// Kirim E-mail: one message to the names on Kamar & Penerbangan, filled in with each one's row, sent from
// the Google Sheet's Apps Script. To everyone with an e-mail, to the ticked names, or to one name.
export function EmailBlast() {
  const c = useTheme();
  const api = useAdminApi();
  const client = useQueryClient();
  const { settings } = useSettings();
  const recipients = useQuery({ queryKey: ["mail-recipients"], queryFn: api.fetchMailRecipients });
  const endpoint = useQuery({ queryKey: ["mail-endpoint"], queryFn: api.fetchMailEndpoint });
  const quota = useQuery({
    queryKey: ["mail-quota", endpoint.data?.url],
    queryFn: () => api.fetchMailQuota(endpoint.data!),
    enabled: !!endpoint.data,
    retry: false,
  });
  // What Simpan stored (empty: the built-in text), and the admin's edits on top until the next Simpan.
  const saved = {
    sender: settings.mail_sender ?? "",
    subject: settings.mail_subject || DEFAULT_SUBJECT,
    message: settings.mail_message || DEFAULT_MESSAGE,
  };
  const [draft, setDraft] = useState<Partial<typeof saved>>({});
  const { sender, subject, message } = { ...saved, ...draft };
  const edit = (field: keyof typeof saved) => (text: string) => setDraft((before) => ({ ...before, [field]: text }));
  const unsaved = sender !== saved.sender || subject !== saved.subject || message !== saved.message;
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [outcome, setOutcome] = useState<Record<string, Outcome>>({});
  const [confirming, setConfirming] = useState<{ people: Recipient[]; from: Source }>();
  const [progress, setProgress] = useState<{ done: number; total: number; from: Source }>();
  const [toast, setToast] = useState<Toast>();
  // Success fades on its own; a failure stays until closed.
  useEffect(() => {
    if (toast?.tone !== "success") return;
    const timer = setTimeout(() => setToast(undefined), 6000);
    return () => clearTimeout(timer);
  }, [toast]);

  const people = recipients.data ?? [];
  const reachable = people.filter((person) => person.email);
  const query = search.trim().toLowerCase();
  const shown = people.filter((person) =>
    !query || [person.name, person.email, person.hotel, person.room].some((text) => (text ?? "").toLowerCase().includes(query)),
  );
  const shownReachable = shown.filter((person) => person.email);
  const chosen = reachable.filter((person) => picked.has(person.id));
  const unknown = unknownPlaceholders(subject, message);
  const preview = chosen[0] ?? shownReachable[0] ?? reachable[0];
  const sending = !!progress;
  const progressLabel = progress ? `Mengirim… ${count(progress.done)} dari ${count(progress.total)}` : undefined;
  const ready = !!endpoint.data && !unknown.length && !!subject.trim() && !!message.trim() && !sending;

  const toggle = (ids: string[], on: boolean) =>
    setPicked((before) => {
      const next = new Set(before);
      ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
      return next;
    });

  // For every admin, next time too: the settings row, like Tampilan.
  async function save() {
    setSaving(true);
    try {
      const next = await api.updateSettings({ mail_sender: sender.trim(), mail_subject: subject, mail_message: message });
      client.setQueryData(["settings"], next);
      setDraft({});
      setToast({ tone: "success", title: "Pesan tersimpan", detail: "Nama pengirim, subjek dan pesan dipakai lagi saat halaman ini dibuka." });
    } catch (cause) {
      setToast({ tone: "danger", title: "Pesan tidak tersimpan", detail: (cause as Error).message });
    } finally {
      setSaving(false);
    }
  }

  async function send(list: Recipient[], from: Source) {
    setConfirming(undefined);
    const one = list.length === 1 ? list[0] : undefined;
    const busy = (done: number) => {
      setProgress({ done, total: list.length, from });
      setToast({
        tone: "busy",
        title: one ? `Mengirim e-mail ke ${one.name}…` : "Mengirim e-mail…",
        detail: one ? one.email : `${count(done)} dari ${count(list.length)} selesai`,
      });
    };
    let sent = 0;
    let failed = 0;
    let stopped = "";
    let reason = "";
    busy(0);
    for (let at = 0; at < list.length; at += MAIL_BATCH) {
      const batch = list.slice(at, at + MAIL_BATCH);
      const results: Record<string, Outcome> = {};
      try {
        const result = await api.sendMails(endpoint.data!, sender.trim(), batch.map((person) => mailFor(person, subject, message)));
        for (const person of batch) {
          const failure = result.failed.find((item) => item.to === person.email);
          results[person.id] = failure ? { sent: false, error: failure.error } : { sent: true };
        }
      } catch (cause) {
        // The script did not answer: this batch is unknown, the rest is not sent. Stop here.
        setOutcome((before) => ({ ...before, ...Object.fromEntries(batch.map((person) => [person.id, { sent: false, error: (cause as Error).message }])) }));
        stopped = `${(cause as Error).message} ${count(sent)} terkirim sebelum berhenti; periksa tab E-mail di Google Sheet sebelum mengirim lagi.`;
        break;
      }
      const ok = batch.filter((person) => results[person.id].sent);
      for (const result of Object.values(results)) if (!result.sent) reason = result.error;
      sent += ok.length;
      failed += batch.length - ok.length;
      setOutcome((before) => ({ ...before, ...results }));
      // Sent: no longer ticked, so pressing again does not send it twice.
      toggle(ok.map((person) => person.id), false);
      busy(Math.min(at + MAIL_BATCH, list.length));
    }
    setProgress(undefined);
    setToast(
      stopped
        ? { tone: "danger", title: "Pengiriman berhenti", detail: stopped }
        : !failed
          ? { tone: "success", title: one ? "E-mail terkirim" : `${count(sent)} e-mail terkirim`, detail: one ? `Ke ${one.email}.` : "Tercatat di tab E-mail Google Sheet." }
          : {
              tone: "danger",
              title: sent ? `${count(sent)} terkirim, ${count(failed)} gagal` : one ? "E-mail gagal dikirim" : `${count(failed)} e-mail gagal dikirim`,
              detail: one ? reason : "Lihat tanda Gagal di daftar untuk alasannya.",
            },
    );
    void quota.refetch();
  }

  const checkbox = (label: string, checked: boolean, onChange: (on: boolean) => void, disabled = false) => (
    <input
      type="checkbox"
      aria-label={label}
      checked={checked}
      disabled={disabled || sending}
      onChange={(event) => onChange(event.target.checked)}
      style={{ width: 18, height: 18, margin: 0, accentColor: c.accent, cursor: disabled ? "not-allowed" : "pointer", flexShrink: 0 }}
    />
  );

  return (
    <View style={{ gap: 20 }}>
      <View style={{ gap: 2 }}>
        <T size={28} weight="extra" accessibilityRole="header">
          Kirim E-mail
        </T>
        <T size={14} color={c.muted}>
          Satu pesan untuk nama-nama di Kamar & Penerbangan, diisi data tiap orang. Dikirim dari akun Google yang menjalankan Apps Script Google Sheet.
        </T>
      </View>

      {endpoint.isSuccess && !endpoint.data && (
        <Card style={{ gap: 6 }}>
          <T weight="bold" accessibilityRole="alert">
            Google Sheet belum terhubung
          </T>
          <T size={14} color={c.muted}>
            E-mail dikirim lewat Apps Script Google Sheet. Hubungkan dulu (README, bagian Google Sheet), lalu muat ulang halaman ini.
          </T>
        </Card>
      )}

      <Row style={{ gap: 20, flexWrap: "wrap", alignItems: "stretch" }}>
        <Card style={{ gap: 16, flexGrow: 1, flexBasis: 420, maxWidth: "100%" }}>
          <IconHeading icon={Mail} tone="red" title="Pesan" description="Teks dalam kurung kurawal diganti data tiap orang dari kolom Kamar & Penerbangan." />
          <Field
            label="Nama pengirim"
            value={sender}
            onChangeText={edit("sender")}
            maxLength={80}
            editable={!sending}
            placeholder="Contoh: Panitia Forma"
            hint="Nama yang tampil di kotak masuk penerima. Kosong: nama akun Google pengirim."
          />
          <Field label="Subjek" value={subject} onChangeText={edit("subject")} maxLength={200} editable={!sending} />
          <Field
            label="Pesan"
            value={message}
            onChangeText={edit("message")}
            maxLength={5000}
            editable={!sending}
            multiline
            style={{ minHeight: 220, textAlignVertical: "top" }}
            error={unknown.length ? `${unknown.join(", ")} bukan nama kolom. Pakai salah satu di bawah.` : undefined}
          />
          <T size={13} color={c.muted}>
            Bisa dipakai: {PLACEHOLDERS.join(" ")}
          </T>
          <Row style={{ gap: 12, alignItems: "center", flexWrap: "wrap" }}>
            <Button variant="secondary" label="Simpan" loading={saving} loadingLabel="Menyimpan…" disabled={!unsaved || sending} onPress={() => void save()} />
            <T size={13} color={c.muted}>
              {unsaved ? "Ada perubahan yang belum disimpan." : "Tersimpan untuk semua admin."}
            </T>
          </Row>
        </Card>

        <Card style={{ gap: 12, flexGrow: 1, flexBasis: 320 }}>
          <T size={17} weight="bold" accessibilityRole="header">
            Pratinjau
          </T>
          {preview ? (
            <View accessibilityLabel="Pratinjau e-mail" style={{ gap: 10 }}>
              <T size={13} color={c.muted}>
                Contoh untuk {preview.name}
                {chosen.length ? " (nama pertama yang dipilih)" : ""}
              </T>
              <View style={{ gap: 4, padding: 14, borderRadius: 10, backgroundColor: c.ground }}>
                <T size={13} color={c.muted}>
                  Dari: {sender.trim() || "nama akun Google pengirim"}
                </T>
                <T size={13} color={c.muted}>
                  Kepada: {preview.email}
                </T>
                <T weight="bold">{mailFor(preview, subject, message).subject || "(tanpa subjek)"}</T>
                <T size={14} style={{ marginTop: 8, whiteSpace: "pre-wrap" } as object}>
                  {mailFor(preview, subject, message).body}
                </T>
              </View>
            </View>
          ) : (
            <T color={c.muted}>Pratinjau tampil setelah ada nama yang punya e-mail.</T>
          )}
        </Card>
      </Row>

      <Card style={{ gap: 14 }}>
        <Row style={{ justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 12 }}>
          <View style={{ gap: 4, flexShrink: 1 }}>
            <T size={17} weight="bold" accessibilityRole="header">
              Penerima
            </T>
            <T size={13} color={c.muted}>
              {recipients.data ? `${count(reachable.length)} dari ${count(people.length)} nama punya e-mail` : "Memuat daftar…"}
              {endpoint.data && (quota.isSuccess ? ` · Kuota Gmail tersisa hari ini: ${count(quota.data)}` : quota.isError ? ` · ${(quota.error as Error).message}` : "")}
            </T>
          </View>
          <Row style={{ gap: 10, flexWrap: "wrap", flexShrink: 1 }}>
            <Button
              icon={Send}
              label={`Kirim ke yang dipilih (${count(chosen.length)})`}
              loading={progress?.from === "picked"}
              loadingLabel={progressLabel}
              disabled={!ready || !chosen.length}
              onPress={() => setConfirming({ people: chosen, from: "picked" })}
            />
            <Button
              variant="secondary"
              label={`Kirim ke semua (${count(reachable.length)})`}
              loading={progress?.from === "all"}
              loadingLabel={progressLabel}
              disabled={!ready || !reachable.length}
              onPress={() => setConfirming({ people: reachable, from: "all" })}
            />
          </Row>
        </Row>

        {recipients.isError && (
          <T accessibilityRole="alert" color={c.danger}>
            {(recipients.error as Error).message}
          </T>
        )}

        <TextInput
          value={search}
          onChangeText={setSearch}
          accessibilityLabel="Cari penerima"
          placeholder="Cari nama, e-mail, hotel atau kamar…"
          placeholderTextColor={c.muted}
          style={{ height: 44, borderWidth: 1, borderColor: c.border, borderRadius: 10, paddingHorizontal: 14, color: c.text, backgroundColor: c.surface, fontSize: 14 }}
        />

        {recipients.data && people.length === 0 ? (
          <T color={c.muted}>Belum ada nama. Unggah daftar di Kamar & Penerbangan.</T>
        ) : recipients.data && shown.length === 0 ? (
          <T color={c.muted}>Tidak ada hasil pencarian.</T>
        ) : (
          <>
            <label style={{ display: "flex", alignItems: "center", gap: 10, fontFamily: FONT_STACK, fontSize: 14, color: c.text, paddingBottom: 4 }}>
              {checkbox(
                "Pilih semua yang tampil",
                shownReachable.length > 0 && shownReachable.every((person) => picked.has(person.id)),
                (on) => toggle(shownReachable.map((person) => person.id), on),
                !shownReachable.length,
              )}
              Pilih semua yang tampil ({count(shownReachable.length)})
            </label>
            <div style={{ maxHeight: 560, overflowY: "auto" }}>
              {shown.map((person) => {
                const done = outcome[person.id];
                const gaps = emptyColumns(person, subject, message);
                return (
                  <Row key={person.id} testID="mail-row" style={{ gap: 12, borderTopWidth: 1, borderColor: c.border, paddingVertical: 12, alignItems: "center", flexWrap: "wrap" }}>
                    {checkbox(`Pilih ${person.name}`, picked.has(person.id), (on) => toggle([person.id], on), !person.email)}
                    <View style={{ flex: 1, minWidth: 220, gap: 4 }}>
                      <T weight="bold">{person.name}</T>
                      <T size={13} color={person.email ? c.text : c.muted}>
                        {person.email || "Tanpa e-mail"}
                        {person.email_from === "checkin" ? " · dari check-in" : ""}
                      </T>
                      {!!(person.room || person.check_out_day) && (
                        <T size={13} color={c.muted}>
                          {[person.room && `Kamar ${person.room}`, (person.check_out_day || person.check_out_time) && `Check-out ${person.check_out_day} ${person.check_out_time}`.trim()]
                            .filter(Boolean)
                            .join(" · ")}
                        </T>
                      )}
                    </View>
                    <Row style={{ gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                      {done?.sent && <Badge tone="success" label="Terkirim" />}
                      {done && !done.sent && <Badge tone="danger" label={`Gagal: ${done.error}`} />}
                      {!done && !!person.email && gaps.length > 0 && <Badge tone="gold" label={`Kosong: ${gaps.join(", ")}`} />}
                      <Button
                        small
                        variant="secondary"
                        icon={Send}
                        label="Kirim"
                        loading={progress?.from === person.id}
                        loadingLabel="Mengirim…"
                        accessibilityLabel={`Kirim ke ${person.name}`}
                        disabled={!ready || !person.email}
                        onPress={() => setConfirming({ people: [person], from: person.id })}
                      />
                    </Row>
                  </Row>
                );
              })}
            </div>
          </>
        )}
      </Card>

      {confirming && (
        <Confirm
          people={confirming.people}
          subject={subject}
          message={message}
          remaining={quota.data}
          onSend={() => void send(confirming.people, confirming.from)}
          onClose={() => setConfirming(undefined)}
        />
      )}
      {toast && <SendToast toast={toast} onClose={() => setToast(undefined)} />}
    </View>
  );
}

// Bottom right, over the page: the spinner while sending, then how it went. In <body>, like Modal:
// inside the admin ScrollView position: fixed would follow the scrolled content, not the screen.
function SendToast({ toast, onClose }: { toast: Toast; onClose: () => void }) {
  const c = useTheme();
  const color = { busy: c.text, success: c.success, danger: c.danger }[toast.tone];
  const Icon = toast.tone === "success" ? CircleCheck : CircleAlert;
  return createPortal(
    <View
      testID="mail-toast"
      accessibilityRole={toast.tone === "danger" ? "alert" : "status"}
      style={
        {
          position: "fixed",
          right: 20,
          bottom: 20,
          left: 20,
          maxWidth: 400,
          marginLeft: "auto",
          zIndex: 50,
          flexDirection: "row",
          alignItems: "flex-start",
          gap: 12,
          padding: 16,
          borderRadius: 14,
          backgroundColor: c.surface,
          borderWidth: 1,
          borderColor: c.border,
          boxShadow: "0 12px 32px rgba(15, 23, 42, 0.16)",
        } as object
      }
    >
      <View style={{ width: 22, height: 22, alignItems: "center", justifyContent: "center", marginTop: 1 }}>
        {toast.tone === "busy" ? <ActivityIndicator size="small" color={c.accent} /> : <Icon size={22} color={color} strokeWidth={2.2} />}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <T weight="bold" color={toast.tone === "busy" ? c.text : color}>
          {toast.title}
        </T>
        {!!toast.detail && (
          <T size={13} color={c.muted}>
            {toast.detail}
          </T>
        )}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Tutup pemberitahuan" onPress={onClose} hitSlop={8} style={{ padding: 2 }}>
        <X size={18} color={c.muted} />
      </Pressable>
    </View>,
    document.body,
  );
}

function Confirm({
  people,
  subject,
  message,
  remaining,
  onSend,
  onClose,
}: {
  people: Recipient[];
  subject: string;
  message: string;
  remaining?: number;
  onSend: () => void;
  onClose: () => void;
}) {
  const c = useTheme();
  const gaps = people.filter((person) => emptyColumns(person, subject, message).length);
  const one = people.length === 1 ? people[0] : undefined;
  return (
    <Modal label="Kirim e-mail" maxWidth={480} onClose={onClose}>
      <View style={{ padding: 24, paddingTop: 28, gap: 14 }}>
        <T size={22} weight="extra" accessibilityRole="header" style={{ paddingRight: 48 }}>
          {one ? `Kirim e-mail ke ${one.name}?` : `Kirim e-mail ke ${count(people.length)} orang?`}
        </T>
        <T color={c.muted}>
          {one ? `Ke ${one.email}. ` : ""}E-mail yang sudah terkirim tidak bisa ditarik kembali.
        </T>
        {gaps.length > 0 && (
          <T size={14} color="#7a5a1f">
            {one ? "Ada kolom yang kosong" : `${count(gaps.length)} orang punya kolom kosong`} yang dipakai pesan: bagian itu kosong di e-mailnya.
          </T>
        )}
        {remaining !== undefined && people.length > remaining && (
          <T size={14} color={c.danger}>
            Kuota tersisa hari ini {count(remaining)}: sisanya gagal dan bisa dikirim lagi besok.
          </T>
        )}
        <Row style={{ gap: 10, flexWrap: "wrap" }}>
          <Button icon={Send} label="Kirim" onPress={onSend} />
          <Button variant="secondary" label="Batal" onPress={onClose} />
        </Row>
      </View>
    </Modal>
  );
}
