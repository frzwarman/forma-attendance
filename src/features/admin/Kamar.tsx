import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ScrollView, View, TextInput } from "react-native";
import { BedDouble, Download, Pencil, Plane, Plus, Ticket, Trash, Upload } from "../../components/icons";
import { Modal } from "../../components/Modal";
import { FileInput } from "../../components/NativeInput";
import { Badge, Button, Card, Field, IconHeading, Row, T } from "../../components/ui";
import { loadXlsx } from "../../domain/export";
import {
  EMAIL,
  OFFICIAL_TEXT_MAX,
  officialsHeaderLabel,
  officialsSheet,
  parseOfficialsFile,
  SAMPLE_ROWS,
  FlightSegment,
  type OfficialEntry,
  type OfficialRow,
  type OfficialTickets,
} from "../../domain/officials";
import { useAdminApi, useOfficials } from "../../services/adminContext";
import { downloadFile } from "../../services/download";
import { useTheme } from "../../theme";

const ACCEPT = ".csv,.xlsx,.xls,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const count = (n: number) => n.toLocaleString("id-ID");
const EMPTY: OfficialRow = {
  name: "",
  phone: "",
  email: "",
  hotel: "",
  room: "",
  room_type: "",
  smoking: false,
  check_in_day: "",
  check_in_time: "",
  check_out_day: "",
  check_out_time: "",

  flight_code: "",
  flight_date: "",
  flight_time: "",
  from_code: "",
  to_code: "",

  return_flight_code: "",
  return_flight_date: "",
  return_flight_time: "",
  return_from_code: "",
  return_to_code: "",

  departure_flights: [],
  return_flights: [],
};

// The officials' room and flight: an admin uploads the list (Excel or CSV), then corrects, adds or removes a
// name here. The check-in page shows each official the cards for their own name.
export function Kamar() {
  const c = useTheme();
  const client = useQueryClient();
  const api = useAdminApi();
  const list = useOfficials();
  const entries = list.data ?? [];
  const [pending, setPending] = useState<OfficialRow[]>();
  const [importing, setImporting] = useState(false);
  const [uploaded, setUploaded] = useState("");
  const [fileError, setFileError] = useState("");
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");
  // The popup: an entry to change, or a blank one to add.
  const [editing, setEditing] = useState<OfficialEntry | "new">();
  const [removing, setRemoving] = useState<OfficialEntry>();
  const [deleting, setDeleting] = useState(false);
  const refresh = () => client.invalidateQueries({ queryKey: ["officials"] });
  const [search, setSearch] = useState("");

  const filteredEntries = entries.filter((entry) => {
  const query = search.trim().toLowerCase();

  if (!query) return true;

  const normalizedQuery = query.replace(/\D/g, "");

  const nameMatch = (entry.name ?? "")
    .toLowerCase()
    .includes(query);

  const phoneMatch = normalizedQuery.length > 0 &&
    (entry.phone ?? "")
      .replace(/\D/g, "")
      .includes(normalizedQuery);

  const hotelMatch = (entry.hotel ?? "")
    .toLowerCase()
    .includes(query);

  const roomMatch = (entry.room ?? "")
    .toLowerCase()
    .includes(query);

  return nameMatch || phoneMatch || hotelMatch || roomMatch;
});

  async function read(file: File | null) {
    if (!file) return;
    setFileError("");
    setUploaded("");
    try {
      const XLSX = await loadXlsx();
      const workbook = XLSX.read(await file.arrayBuffer(), { type: "array" });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const rows = parseOfficialsFile(sheet ? XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: "", raw: false }) : []);
      // Edits made here go with the old list: ask first.
      if (entries.length) setPending(rows);
      else await send(rows);
    } catch (cause) {
      setFileError((cause as Error).message);
    }
  }

  async function send(rows: OfficialRow[]) {
    setImporting(true);
    try {
      setUploaded(`${count(await api.importOfficials(rows))} nama diunggah.`);
      await refresh();
    } catch (cause) {
      setFileError((cause as Error).message);
    } finally {
      setPending(undefined);
      setImporting(false);
    }
  }

  async function remove(entry: OfficialEntry) {
    setDeleting(true);
    setError("");
    try {
      await api.removeOfficial(entry.id);
      await refresh();
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setRemoving(undefined);
      setDeleting(false);
    }
  }

  async function sample() {
    setFileError("");
    try {
      const XLSX = await loadXlsx();
      const book = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(officialsSheet(SAMPLE_ROWS)), "Kamar & Penerbangan");
      const bytes = XLSX.write(book, { type: "array", bookType: "xlsx" });
      downloadFile("contoh-kamar-penerbangan.xlsx", new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
    } catch (cause) {
      setFileError((cause as Error).message);
    }
  }

  return (
    <View style={{ gap: 20 }}>
      <Row style={{ justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 14 }}>
        <View style={{ gap: 2, flexShrink: 1 }}>
          <T size={28} weight="extra" accessibilityRole="header">
            Kamar & Penerbangan
          </T>
          <T size={14} color={c.muted}>
            Pejabat yang check-in melihat kartu kamar dan penerbangannya sendiri, dicocokkan dari nama (huruf besar atau kecil tidak berpengaruh).
          </T>
        </View>
        <Button icon={Plus} label="Tambah nama" onPress={() => setEditing("new")} />
      </Row>
      <Card style={{ gap: 16 }}>
        <IconHeading
          icon={Upload}
          tone="gold"
          title="Unggah daftar"
          description="File Excel atau CSV. Baris pertama judul kolom; hanya Nama yang wajib. Mengunggah mengganti seluruh daftar."
        />
        {/* The file can be dropped anywhere on this box. dragover must be cancelled for drop to fire. */}
        <div
          data-testid="dropzone"
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            void read(event.dataTransfer.files[0] ?? null);
          }}
          style={{
            padding: 12,
            borderRadius: 12,
            border: `2px dashed ${dragging ? c.accent : c.border}`,
            backgroundColor: dragging ? c.accentSoft : "transparent",
            transition: "border-color 150ms, background-color 150ms",
          }}
        >
          <FileInput
            label="Unggah kamar dan penerbangan"
            accept={ACCEPT}
            buttonLabel="Pilih file"
            icon={Upload}
            hint="Atau tarik file ke kotak ini."
            error={fileError}
            onChange={(file) => void read(file)}
          />
        </div>
        <T size={13} color={c.muted}>
          Kolom: Nama, Nomor Telepon, E-mail (untuk Kirim E-mail), Hotel, Kamar, Tipe Kamar, Merokok (Ya/Tidak), Check-in Hari, Check-in Jam, Check-out Hari, Check-out Jam, Penerbangan (mis. GA 180), Tanggal
          Terbang, Jam Terbang, Dari dan Ke (kode bandara, mis. CGK). Tanpa Kamar tidak ada kartu kamar; tanpa Penerbangan tidak ada kartu penerbangan.
        </T>
        <Row style={{ gap: 10, flexWrap: "wrap" }}>
          <Button small variant="secondary" icon={Download} label="Unduh contoh" onPress={sample} />
        </Row>
        {!!uploaded && (
          <T accessibilityRole="status" color={c.success} weight="semibold">
            {uploaded}
          </T>
        )}
      </Card>
      <Card style={{ gap: 12 }}>
  <T size={17} weight="bold" accessibilityRole="header">
    Daftar ({count(entries.length)})
  </T>

  {!!error && (
    <T accessibilityRole="alert" color={c.danger}>
      {error}
    </T>
  )}

  {list.isError && !list.data ? (
    <T accessibilityRole="alert" color={c.danger}>
      {(list.error as Error).message}
    </T>
  ) : !list.data ? (
    <T color={c.muted}>Memuat daftar…</T>
  ) : entries.length === 0 ? (
    <T color={c.muted}>
      Belum ada daftar. Unggah file di atas atau tambah satu nama.
    </T>
  ) : (
    <>
      <TextInput
  value={search}
  onChangeText={setSearch}
  placeholder="Cari nama atau nomor telepon..."
  placeholderTextColor={c.muted}
  style={{
    height: 44,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 10,
    paddingHorizontal: 14,
    color: c.text,
    backgroundColor: c.surface,
    fontSize: 14,
  }}
/>

      {filteredEntries.length === 0 ? (
        <T color={c.muted}>Tidak ada hasil pencarian.</T>
      ) : (
        <div style={{ maxHeight: 560, overflowY: "auto" }}>
          {filteredEntries.map((entry) => (
            <Row
              key={entry.id}
              testID="official-row"
              style={{
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: 10,
                borderTopWidth: 1,
                borderColor: c.border,
                paddingVertical: 12,
              }}
            >
              <View style={{ flex: 1, minWidth: 220, gap: 6 }}>
                <T weight="bold">{entry.name}</T>

                <Row style={{ gap: 6, flexWrap: "wrap" }}>
                  {entry.room ? (
                    <Badge
                      icon={BedDouble}
                      label={`${entry.hotel ? `${entry.hotel} · ` : ""}${entry.room}`}
                      tone="gold"
                    />
                  ) : (
                    <Badge label="Tanpa kamar" />
                  )}

                  {entry.departure_flights?.length ? (
                    <Badge
                      icon={Plane}
                      label={`${entry.departure_flights.length} penerbangan berangkat`}
                    />
                  ) : entry.flight_code ? (
                    <Badge
                      icon={Plane}
                      label={`${entry.flight_code} · ${entry.from_code}→${entry.to_code}`}
                    />
                  ) : (
                    <Badge label="Tanpa penerbangan" />
                  )}

                  {entry.return_flights?.length ? (
                    <Badge
                      icon={Plane}
                      label={`${entry.return_flights.length} penerbangan pulang`}
                    />
                  ) : entry.return_flight_code ? (
                    <Badge
                      icon={Plane}
                      label={`Pulang ${entry.return_flight_code}`}
                    />
                  ) : null}

                  {!!entry.ticket_departure && (
                    <Badge icon={Ticket} label="Tiket berangkat" tone="gold" />
                  )}

                  {!!entry.ticket_return && (
                    <Badge icon={Ticket} label="Tiket pulang" tone="gold" />
                  )}

                  {!!entry.access_code && <Badge label={`Kode ${entry.access_code}`} />}
                </Row>

                {!!(entry.check_in_day || entry.check_out_day) && (
                  <T size={13} color={c.muted}>
                    Masuk {entry.check_in_day} {entry.check_in_time}
                    {" · "}
                    Keluar {entry.check_out_day} {entry.check_out_time}
                  </T>
                )}
              </View>

              <Row style={{ gap: 8 }}>
                <Button
                  small
                  variant="secondary"
                  icon={Pencil}
                  label="Ubah"
                  accessibilityLabel={`Ubah ${entry.name}`}
                  onPress={() => setEditing(entry)}
                />

                <Button
                  small
                  variant="danger"
                  icon={Trash}
                  label="Hapus"
                  accessibilityLabel={`Hapus ${entry.name}`}
                  onPress={() => setRemoving(entry)}
                />
              </Row>
            </Row>
          ))}
        </div>
      )}
    </>
  )}
</Card>

      {editing && (
        <EditOfficial
          entry={editing === "new" ? undefined : editing}
          onClose={() => setEditing(undefined)}
          onSave={async (row) => {
            const last = entries.reduce((max, entry) => Math.max(max, entry.position), 0);
            await api.saveOfficial(row, editing === "new" ? undefined : editing.id, last + 1);
            setEditing(undefined);
            await refresh();
          }}
        />
      )}
      {removing && (
        <Modal label="Hapus nama" maxWidth={460} onClose={() => !deleting && setRemoving(undefined)}>
          <View style={{ padding: 24, paddingTop: 28, gap: 16 }}>
            <T size={22} weight="extra" accessibilityRole="header" style={{ paddingRight: 48 }}>
              Hapus {removing.name} dari daftar?
            </T>
            <T color={c.muted}>Kartu kamar dan penerbangannya tidak muncul lagi. Unggah file lagi untuk mengembalikannya.</T>
            <Row style={{ gap: 10, flexWrap: "wrap", justifyContent: "flex-end" }}>
              <Button variant="ghost" label="Batal" disabled={deleting} onPress={() => setRemoving(undefined)} />
              <Button variant="danger" icon={Trash} label="Ya, hapus" loading={deleting} loadingLabel="Menghapus…" onPress={() => void remove(removing)} />
            </Row>
          </View>
        </Modal>
      )}
      {pending && (
        <Modal label="Ganti daftar" maxWidth={460} onClose={() => !importing && setPending(undefined)}>
          <View style={{ padding: 24, paddingTop: 28, gap: 16 }}>
            <T size={22} weight="extra" accessibilityRole="header" style={{ paddingRight: 48 }}>
              Ganti daftar?
            </T>
            <T color={c.muted}>
              Daftar sekarang ({count(entries.length)} nama, termasuk perubahan yang dibuat di sini) diganti dengan isi file ({count(pending.length)} nama).
            </T>
            <Row style={{ gap: 10, flexWrap: "wrap", justifyContent: "flex-end" }}>
              <Button variant="ghost" label="Batal" disabled={importing} onPress={() => setPending(undefined)} />
              <Button label="Ya, ganti" loading={importing} loadingLabel="Mengunggah…" onPress={() => void send(pending)} />
            </Row>
          </View>
        </Modal>
      )}
    </View>
  );
}

// The popup's fields in titled sections; the flight sections both read Penerbangan, Tanggal Terbang, Jam Terbang,
// Dari and Ke (the file's columns for the return flight are told apart by "Pulang").
const SECTIONS: [string, (keyof OfficialRow)[][]][] = [
  ["", [["hotel", "room", "room_type"], ["check_in_day", "check_in_time"], ["check_out_day", "check_out_time"]]],
  ["Keberangkatan", [["flight_code", "flight_date", "flight_time"], ["from_code", "to_code"]]],
  ["Kepulangan", [["return_flight_code", "return_flight_date", "return_flight_time"], ["return_from_code", "return_to_code"]]],
];
const FIELD_LABEL: Partial<Record<keyof OfficialRow, string>> = {
  return_flight_code: "Penerbangan", return_flight_date: "Tanggal Terbang", return_flight_time: "Jam Terbang", return_from_code: "Dari", return_to_code: "Ke",
};


const EMPTY_SEGMENT: FlightSegment = {
  code: "",
  date: "",
  from_code: "",
  to_code: "",
  departure_time: "",
  arrival_time: "",
};

function FlightSegments({
  title,
  flights,
  disabled,
  onChange,
}: {
  title: string;
  flights: FlightSegment[];
  disabled: boolean;
  onChange: (flights: FlightSegment[]) => void;
}) {
  const c = useTheme();

  function update(index: number, field: keyof FlightSegment, value: string) {
    onChange(
      flights.map((flight, i) =>
        i === index ? { ...flight, [field]: value } : flight
      )
    );
  }

  function add() {
    onChange([...flights, { ...EMPTY_SEGMENT }]);
  }

  function remove(index: number) {
    onChange(flights.filter((_, i) => i !== index));
  }

  return (
    <View role="group" aria-label={title} style={{ gap: 14 }}>
      <View style={{ gap: 3 }}>
        <T size={16} weight="bold">
          {title}
        </T>
        <T size={13} color={c.muted}>
          {flights.length} segmen penerbangan. Tambahkan segmen baru
          jika perjalanan memiliki transit.
        </T>
      </View>

      {flights.map((flight, index) => (
        <Card
          key={index}
          style={{
            gap: 14,
            borderWidth: 1,
            borderColor: c.border,
          }}
        >
          <Row
            style={{
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <Row style={{ gap: 8, alignItems: "center" }}>
              <Plane size={18} color={c.accent} />
              <T weight="bold">
                Penerbangan {index + 1}
              </T>
            </Row>

            <Button
              small
              variant="danger"
              icon={Trash}
              label="Hapus"
              disabled={disabled}
              onPress={() => remove(index)}
            />
          </Row>

          <Field
            label="Nomor penerbangan"
            value={flight.code}
            maxLength={OFFICIAL_TEXT_MAX}
            editable={!disabled}
            onChangeText={(value) =>
              update(index, "code", value)
            }
          />

          <Field
            label="Tanggal terbang"
            value={flight.date}
            maxLength={OFFICIAL_TEXT_MAX}
            editable={!disabled}
            onChangeText={(value) =>
              update(index, "date", value)
            }
          />

          <Row style={{ gap: 12, flexWrap: "wrap" }}>
            <View style={{ flex: 1, minWidth: 120 }}>
              <Field
                label="Dari (kode bandara)"
                value={flight.from_code}
                maxLength={3}
                editable={!disabled}
                onChangeText={(value) =>
                  update(index, "from_code", value.toUpperCase())
                }
              />
            </View>

            <View style={{ flex: 1, minWidth: 120 }}>
              <Field
                label="Ke (kode bandara)"
                value={flight.to_code}
                maxLength={3}
                editable={!disabled}
                onChangeText={(value) =>
                  update(index, "to_code", value.toUpperCase())
                }
              />
            </View>
          </Row>

          <Row style={{ gap: 12, flexWrap: "wrap" }}>
            <View style={{ flex: 1, minWidth: 120 }}>
              <Field
                label="Jam keberangkatan"
                value={flight.departure_time}
                maxLength={5}
                editable={!disabled}
                onChangeText={(value) =>
                  update(index, "departure_time", value)
                }
              />
            </View>

            <View style={{ flex: 1, minWidth: 120 }}>
              <Field
                label="Jam kedatangan"
                value={flight.arrival_time}
                maxLength={5}
                editable={!disabled}
                onChangeText={(value) =>
                  update(index, "arrival_time", value)
                }
              />
            </View>
          </Row>
        </Card>
      ))}

      <Button
        small
        variant="secondary"
        icon={Plus}
        label="Tambah penerbangan"
        disabled={disabled}
        onPress={add}
      />
    </View>
  );
}

// Ubah or Tambah: every column of one row. The name may not be empty.
function EditOfficial({ entry, onClose, onSave }: { entry?: OfficialEntry; onClose: () => void; onSave: (row: OfficialRow & OfficialTickets) => Promise<void> }) {
  const c = useTheme();
  const [row, setRow] = useState<OfficialRow & OfficialTickets>(() => {
  if (!entry) {
    return {
      ...EMPTY,
      ticket_departure: "",
      ticket_return: "",
    };
  }

  const {
    id: _id,
    position: _position,
    ...rest
  } = entry;

  return {
    ...rest,
    departure_flights: rest.departure_flights ?? [],
    return_flights: rest.return_flights ?? [],
  };
});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save() {
    const clean = Object.fromEntries(Object.entries(row).map(([key, value]) => [key, typeof value === "string" ? value.trim() : value])) as OfficialRow & OfficialTickets;
    if (!clean.name) return setError("Nama wajib diisi.");
    if (clean.email && !EMAIL.test(clean.email)) return setError("E-mail tidak valid.");
    if (clean.flight_code && (!clean.from_code || !clean.to_code)) return setError("Isi Dari dan Ke untuk penerbangan keberangkatan.");
    if (clean.return_flight_code && (!clean.return_from_code || !clean.return_to_code)) return setError("Isi Dari dan Ke untuk penerbangan kepulangan.");

    for (const [title, flights] of [
  ["Keberangkatan", clean.departure_flights],
  ["Kepulangan", clean.return_flights],
] as const) {
  for (let i = 0; i < flights.length; i++) {
    const flight = flights[i];

    if (!flight.code || !flight.from_code || !flight.to_code) {
      return setError(
        `${title}, penerbangan ${i + 1}: nomor penerbangan, Dari dan Ke wajib diisi.`
      );
    }

    if (!flight.departure_time || !flight.arrival_time) {
      return setError(
        `${title}, penerbangan ${i + 1}: jam keberangkatan dan kedatangan wajib diisi.`
      );
    }
  }
}
    setBusy(true);
    setError("");
    try {
      await onSave(clean);
    } catch (cause) {
      setError((cause as Error).message);
      setBusy(false);
    }
  }

  return (
    <Modal label={entry ? "Ubah nama" : "Tambah nama"} maxWidth={620} onClose={() => !busy && onClose()}>
      <ScrollView style={{ maxHeight: "85vh" as unknown as number }}>
        <View style={{ padding: 24, paddingTop: 28, gap: 16 }}>
          <T size={22} weight="extra" accessibilityRole="header" style={{ paddingRight: 48 }}>
            {entry ? "Ubah nama" : "Tambah nama"}
          </T>
          <Field label="Nama" value={row.name} maxLength={OFFICIAL_TEXT_MAX} editable={!busy} onChangeText={(name) => setRow({ ...row, name })} />
            <Field
  label="Nomor Telepon"
  value={row.phone ?? ""}
  maxLength={32}
  editable={!busy}
  onChangeText={(phone) => setRow({ ...row, phone })}
  placeholder="Contoh: 081234567890"
/>
          <Field
            label="E-mail"
            value={row.email ?? ""}
            maxLength={160}
            editable={!busy}
            keyboardType="email-address"
            autoCapitalize="none"
            onChangeText={(email) => setRow({ ...row, email })}
            hint="Untuk Kirim E-mail. Kosong: dipakai e-mail yang diisi saat check-in dengan nomor yang sama."
          />

          {/* Hotel */}
        <View style={{ gap: 16 }}>
  <T size={14} weight="semibold">
    Informasi kamar
  </T>

  <Row style={{ gap: 12, flexWrap: "wrap" }}>
    {(["hotel", "room", "room_type"] as const).map((field) => (
      <View key={field} style={{ flex: 1, minWidth: 150 }}>
        <Field
          label={{
            hotel: "Hotel",
            room: "Nomor kamar",
            room_type: "Tipe kamar",
          }[field]}
          value={row[field]}
          maxLength={OFFICIAL_TEXT_MAX}
          editable={!busy}
          onChangeText={(value) =>
            setRow({ ...row, [field]: value })
          }
        />
      </View>
    ))}
  </Row>

  <Row style={{ gap: 12, flexWrap: "wrap" }}>
    {(["check_in_day", "check_in_time", "check_out_day", "check_out_time"] as const).map((field) => (
      <View key={field} style={{ flex: 1, minWidth: 120 }}>
        <Field
          label={{
            check_in_day: "Check-in hari",
            check_in_time: "Check-in jam",
            check_out_day: "Check-out hari",
            check_out_time: "Check-out jam",
          }[field]}
          value={row[field]}
          maxLength={OFFICIAL_TEXT_MAX}
          editable={!busy}
          onChangeText={(value) =>
            setRow({ ...row, [field]: value })
          }
        />
      </View>
    ))}
  </Row>
</View>

<FlightSegments
  title="Penerbangan keberangkatan"
  flights={row.departure_flights}
  disabled={busy}
  onChange={(flights) =>
    setRow({ ...row, departure_flights: flights })
  }
/>

<FlightSegments
  title="Penerbangan kepulangan"
  flights={row.return_flights}
  disabled={busy}
  onChange={(flights) =>
    setRow({ ...row, return_flights: flights })
  }
/>
          <Row style={{ gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <T size={14} weight="semibold">
              Rokok
            </T>
            <Button small variant={row.smoking ? "secondary" : "primary"} label="Bebas rokok" disabled={busy} onPress={() => setRow({ ...row, smoking: false })} />
            <Button small variant={row.smoking ? "primary" : "secondary"} label="Merokok" disabled={busy} onPress={() => setRow({ ...row, smoking: true })} />
          </Row>
          <Tickets row={row} disabled={busy} onChange={(tickets) => setRow({ ...row, ...tickets })} />
          {!!error && (
            <T accessibilityRole="alert" color={c.danger}>
              {error}
            </T>
          )}
          <Row style={{ gap: 10, flexWrap: "wrap", justifyContent: "flex-end" }}>
            <Button variant="ghost" label="Batal" disabled={busy} onPress={onClose} />
            <Button label="Simpan" loading={busy} loadingLabel="Menyimpan…" onPress={() => void save()} />
          </Row>
        </View>
      </ScrollView>
    </Modal>
  );
}

// The flight tickets of one name: a file each for the departure and the arrival, uploaded at once; they are
// saved with the name (Simpan). Lihat opens the file as the official will get it.
function Tickets({ row, disabled, onChange }: { row: OfficialTickets; disabled: boolean; onChange: (tickets: Partial<OfficialTickets>) => void }) {
  const c = useTheme();
  const api = useAdminApi();
  const [busy, setBusy] = useState<keyof OfficialTickets>();
  const [error, setError] = useState("");
  const slots: [keyof OfficialTickets, string][] = [
    ["ticket_departure", "keberangkatan"],
    ["ticket_return", "kepulangan"],
  ];

  async function upload(field: keyof OfficialTickets, file: File | null) {
    if (!file) return;
    setBusy(field);
    setError("");
    try {
      onChange({ [field]: await api.uploadTicket(file) });
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(undefined);
    }
  }

  // Open the tab synchronously so popup blockers allow it, then point it at the signed URL.
  async function view(field: keyof OfficialTickets) {
    const tab = window.open("", "_blank");
    setError("");
    try {
      const url = await api.signedTicketUrl(row[field]);
      if (tab) tab.location.href = url;
      else window.open(url, "_blank");
    } catch (cause) {
      tab?.close();
      setError(`Gagal membuka tiket: ${(cause as Error).message}`);
    }
  }

  return (
    <View style={{ gap: 10 }}>
      <T size={14} weight="semibold">
        Tiket pesawat
      </T>
      {slots.map(([field, label]) => (
        <Row key={field} style={{ gap: 10, flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", padding: 12, borderRadius: 12, backgroundColor: c.inputSurface }}>
          <View style={{ flex: 1, minWidth: 180, gap: 2 }}>
            <T weight="bold">Tiket {label}</T>
            <T size={13} color={c.muted}>
              {busy === field ? "Mengunggah…" : row[field] ? "Sudah diunggah" : "Belum ada berkas"}
            </T>
          </View>
          <Row style={{ gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            {!!row[field] && (
              <>
                <Button small variant="ghost" label="Lihat" accessibilityLabel={`Lihat tiket ${label}`} onPress={() => void view(field)} />
                <Button small variant="danger" icon={Trash} label="Hapus" accessibilityLabel={`Hapus tiket ${label}`} disabled={disabled || !!busy} onPress={() => onChange({ [field]: "" })} />
              </>
            )}
            <FileInput
              label={`Unggah tiket ${label}`}
              buttonLabel={row[field] ? "Ganti" : "Unggah"}
              icon={Upload}
              compact
              accept=".pdf,application/pdf,image/jpeg,image/png,image/webp"
              onChange={(file) => void upload(field, file)}
            />
          </Row>
        </Row>
      ))}
      {!!error && (
        <T accessibilityRole="alert" color={c.danger}>
          {error}
        </T>
      )}
    </View>
  );
}
