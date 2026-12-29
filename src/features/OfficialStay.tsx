import { useRef, useState, type ReactNode } from "react";
import { View } from "react-native";
import { BedDouble, Cigarette, CigaretteOff, Download, Plane, PlaneTakeoff, Ticket } from "../components/icons";
import { Badge, Button, Card, Field, Row, T } from "../components/ui";
import type { Airport, Flight, FlightItinerary, Official } from "../domain/officials";
import { rememberCode, storedCode, ticketUrl, useOfficialStays } from "../services/officials";
import { useTheme } from "../theme";
import { downloadRoomPng } from "./roomPng";

// An official who types the code the organisers e-mailed sees a hotel room card and a boarding-pass flight card.
// Everyone gets the same question, so the page never says whether a phone number is on the list.
export function OfficialStay({ phones }: { phones: string[] }) {
  const c = useTheme();
  const uniquePhones = [...new Set(phones.filter(Boolean))];
  const [typed, setTyped] = useState("");
  const [code, setCode] = useState(storedCode);
  const stays = useOfficialStays(uniquePhones, code);
  const officials = stays.data ?? [];

  if (!uniquePhones.length) return null;
  if (!officials.length) {
    const error = stays.isError ? "Data belum bisa dimuat. Coba lagi." : stays.isSuccess ? "Kode tidak cocok dengan nomor telepon ini." : "";
    const submit = () => {
      const next = typed.trim();
      if (!next) return;
      rememberCode(next);
      if (next === code) void stays.refetch();
      else setCode(next);
    };
    return (
      <Card elevated style={{ gap: 14 }}>
        <T size={18} weight="bold" accessibilityRole="header">
          Kamar & penerbangan
        </T>
        <T size={14} color={c.muted}>
          Khusus peserta yang menerima kode akses dari panitia.
        </T>
        <Field label="Kode akses" value={typed} onChangeText={setTyped} onSubmitEditing={submit} error={error || undefined} autoCapitalize="characters" autoComplete="off" maxLength={32} />
        <Button variant="secondary" label="Tampilkan" loading={stays.isFetching} loadingLabel="Memeriksa…" onPress={submit} />
      </Card>
    );
  }

  return (
    <>
      {officials.map((official) => (
        <View key={official.name} style={{ gap: 16 }}>
          {official.stay && <RoomCard official={official} />}
          <FlightSection official={official} code={code} />
        </View>
      ))}
    </>
  );
}

function parseFlightSegments(raw: string) {
  const lines = raw
    .split(/\n/)
    .map(line => line.trim())
    .filter(Boolean);

  const flights = lines.flatMap(line => {
    const regex =
      /(\d{2}[A-Z]{3}\d{2})\s+([A-Z]{2}-?\d+)\s+([A-Z]{3})-([A-Z]{3})\s+(\d{2}:\d{2})-(\d{2}:\d{2})/g;

    return [...line.matchAll(regex)].map(match => ({
      date: match[1],
      code: match[2],
      from: match[3],
      to: match[4],
      departureTime: match[5],
      arrivalTime: match[6],
    }));
  });

  return flights;
}

function getFlightLegs(
  flight?: Flight | FlightItinerary | null
): Flight[] {
  if (!flight) return [];

  // New itinerary format
  if ("legs" in flight) {
    return Array.isArray(flight.legs)
      ? flight.legs
      : [];
  }

  // Existing single-flight format
  return [flight];
}

function FlightItineraryView({
  itinerary,
  passenger,
  title,
}: {
  itinerary?: Flight | FlightItinerary | null;
  passenger: string;
  title?: string;
}) {
  const c = useTheme();
  const legs = getFlightLegs(itinerary);

  if (!legs.length) return null;

  // Keep the rest of your existing component here.

  const first = legs[0];
  const last = legs[legs.length - 1];

  function transitDuration(previous: Flight, next: Flight) {
    const [ah, am] = previous.arrivalTime.split(":").map(Number);
    const [dh, dm] = next.time.split(":").map(Number);

    const arrival = ah * 60 + am;
    let departure = dh * 60 + dm;

    if (departure < arrival) departure += 1440;

    const diff = departure - arrival;
    // A leg without its times (the file's single flight has no arrival time): no transit length to show.
    if (Number.isNaN(diff)) return "";

    return `${Math.floor(diff / 60)} jam ${diff % 60} menit`;
  }

  return (
    <Card
      elevated
      style={{ padding: 0, overflow: "hidden" }}
      aria-label={`Penerbangan ${(title || "keberangkatan").toLowerCase()} ${first.code} ${first.from.city} ke ${last.to.city}, ${first.date} pukul ${first.time}`}
    >
      {/* Overall journey */}
      <View style={{
        backgroundColor: c.background,
        padding: 20,
        gap: 8,
      }}>
        <T size={16} weight="bold" color={c.onBackground}>
          {title || "Perjalanan keberangkatan"}
        </T>

        <T size={12} color={c.onBackground}>
          {first.airline} · {legs.length} penerbangan
        </T>

        <Row style={{ alignItems: "center", justifyContent: "space-between" }}>
          <View style={{ flex: 1 }}>
            <T size={32} weight="extra" color={c.onBackground}>
              {first.from.code}
            </T>
            <T size={13} color={c.onBackground}>
              {first.from.city}
            </T>
            <T size={17} weight="bold" color={c.onBackground}>
              {first.time}
            </T>
          </View>

          <View style={{ flex: 1, alignItems: "center" }}>
            <Plane size={24} color={c.accent} />
            <T size={11} color={c.onBackground}>
              {legs.length} segmen
            </T>
          </View>

          <View style={{ flex: 1, alignItems: "flex-end" }}>
            <T size={32} weight="extra" color={c.onBackground}>
              {last.to.code}
            </T>
            <T size={13} color={c.onBackground}>
              {last.to.city}
            </T>
            <T size={17} weight="bold" color={c.onBackground}>
              {last.arrivalTime}
            </T>
          </View>
        </Row>
      </View>

      <View style={{ padding: 18, gap: 16 }}>
        {legs.map((leg, index) => (
          <View key={`${leg.code}-${index}`} style={{ gap: 10 }}>
            {/* Flight number */}
            <Row style={{
              justifyContent: "space-between",
              alignItems: "center",
            }}>
              <T weight="bold" size={15}>
                Penerbangan {index + 1}
              </T>
              <Badge label={leg.code} />
            </Row>

            {/* Individual flight route */}
            <Row style={{
              alignItems: "center",
              justifyContent: "space-between",
            }}>
              <View style={{ flex: 1 }}>
                <T size={25} weight="extra">{leg.from.code}</T>
                <T size={12} color={c.muted}>{leg.from.city}</T>
                <T size={17} weight="bold">{leg.time}</T>
              </View>

              <Plane size={20} color={c.accent} />

              <View style={{ flex: 1, alignItems: "flex-end" }}>
                <T size={25} weight="extra">{leg.to.code}</T>
                <T size={12} color={c.muted}>{leg.to.city}</T>
                <T size={17} weight="bold">{leg.arrivalTime}</T>
              </View>
            </Row>

            <Row style={{
              justifyContent: "space-between",
              flexWrap: "wrap",
            }}>
              <T size={12} color={c.muted}>Tanggal: {leg.date}</T>
              <T size={12} color={c.muted}>
                {leg.airline}
              </T>
            </Row>

            {/* Transit information */}
            {index < legs.length - 1 && (
              <View style={{
                backgroundColor: c.inputSurface,
                borderWidth: 1,
                borderColor: c.border,
                borderRadius: 12,
                padding: 14,
                gap: 6,
              }}>
                <Row style={{ alignItems: "center", gap: 8 }}>
                  <PlaneTakeoff size={18} color={c.accent} />
                  <T weight="bold">
                    Transit di {leg.to.city} ({leg.to.code})
                  </T>
                </Row>

                <T size={20} weight="extra" color={c.accent}>
                  {transitDuration(leg, legs[index + 1])}
                </T>

                <T size={12} color={c.muted}>
                  Tiba {leg.arrivalTime} · Lanjut{" "}
                  {legs[index + 1].code} pukul{" "}
                  {legs[index + 1].time}
                </T>
              </View>
            )}

            {index < legs.length - 1 && (
              <View style={{
                borderBottomWidth: 1,
                borderColor: c.border,
                marginTop: 4,
              }} />
            )}
          </View>
        ))}

        <View style={{
          borderTopWidth: 1,
          borderStyle: "dashed",
          borderColor: c.border,
          paddingTop: 14,
        }}>
          <Label>Penumpang</Label>
          <T size={18} weight="bold">{passenger}</T>
        </View>
      </View>
    </Card>
  );
}

// The flight: the boarding pass, and, once an admin uploaded tickets, a second tab Tiket to download them
// (departure and arrival). With only one of the two there is no tab to choose.
function FlightSection({ official, code }: { official: Official & { phone: string }; code: string }) {
  const c = useTheme();
  const [tab, setTab] = useState<"jadwal" | "tiket">("jadwal");
  const tickets = [
    { label: "Tiket keberangkatan", ticket: "departure" as const },
    { label: "Tiket kepulangan", ticket: "return" as const },
  ].filter((t) => official.tickets[t.ticket]);
  const { flight, returnFlight } = official;
  // The departure and, once there is one, the return flight: two cards to swipe between.
  const pass =
  returnFlight ? (
    <Carousel
      cards={[
        ...(flight
          ? [{
              label: "Keberangkatan",
              node: (
                <FlightItineraryView
                  itinerary={flight}
                  passenger={official.name}
                  title="Keberangkatan"
                />
              ),
            }]
          : []),
        {
          label: "Kepulangan",
          node: (
            <FlightItineraryView
              itinerary={returnFlight}
              passenger={official.name}
              title="Kepulangan"
            />
          ),
        },
      ]}
    />
  ) : flight ? (
    <FlightItineraryView
      itinerary={flight}
      passenger={official.name}
    />
  ) : null;
  if (!tickets.length) return pass;
  const list = <TicketList tickets={tickets} phone={official.phone} code={code} />;
  if (!pass) return list;
  const button = (id: typeof tab, label: string) => (
    <button
      type="button"
      role="tab"
      id={`tab-${id}`}
      aria-selected={tab === id}
      aria-controls="tab-panel"
      onClick={() => setTab(id)}
      style={{
        flex: 1,
        minHeight: 44,
        border: 0,
        borderRadius: 10,
        font: "inherit",
        fontWeight: 700,
        cursor: "pointer",
        color: tab === id ? c.onAccent : c.text,
        backgroundColor: tab === id ? c.accent : "transparent",
      }}
    >
      {label}
    </button>
  );
  return (
    <View style={{ gap: 12 }}>
      <div role="tablist" aria-label="Penerbangan" style={{ display: "flex", gap: 4, padding: 4, borderRadius: 14, backgroundColor: c.surface, boxShadow: c.shadow }}>
        {button("jadwal", "Penerbangan")}
        {button("tiket", "Tiket")}
      </div>
      <div role="tabpanel" id="tab-panel" aria-labelledby={`tab-${tab}`}>
        {tab === "jadwal" ? pass : list}
      </div>
    </View>
  );
}

// Cards side by side to swipe (or tap the labels below): each snaps to the full width. With one card, just it.
function Carousel({ cards }: { cards: { label: string; node: ReactNode }[] }) {
  const c = useTheme();
  const track = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  if (cards.length === 1) return <>{cards[0].node}</>;
  return (
    <View style={{ gap: 4 }}>
      <div
        ref={track}
        role="group"
        aria-roledescription="carousel"
        aria-label="Penerbangan"
        onScroll={(event) => setAt(Math.round(event.currentTarget.scrollLeft / event.currentTarget.clientWidth))}
        style={{ display: "flex", overflowX: "auto", scrollSnapType: "x mandatory", scrollbarWidth: "none", margin: "0 -4px", padding: "0 4px 18px" }}
      >
        {cards.map((card, i) => (
          <div
            key={card.label}
            role="group"
            aria-roledescription="slide"
            aria-label={`${i + 1} dari ${cards.length}: ${card.label}`}
            style={{ flex: "0 0 100%", boxSizing: "border-box", scrollSnapAlign: "center", padding: "0 4px" }}
          >
            {card.node}
          </div>
        ))}
      </div>
      <div style={{ display: "flex", justifyContent: "center", gap: 8 }}>
        {cards.map((card, i) => (
          <button
            key={card.label}
            type="button"
            aria-label={`Lihat ${card.label.toLowerCase()}`}
            aria-current={at === i}
            onClick={() => track.current?.scrollTo({ left: i * track.current.clientWidth, behavior: "smooth" })}
            style={{
              minHeight: 36,
              padding: "0 16px",
              border: 0,
              borderRadius: 18,
              font: "inherit",
              fontSize: 13,
              fontWeight: 700,
              cursor: "pointer",
              color: at === i ? c.onAccent : c.onBackground,
              backgroundColor: at === i ? c.accent : "rgba(255, 255, 255, 0.16)",
            }}
          >
            {card.label}
          </button>
        ))}
      </div>
    </View>
  );
}

// Download buttons for the tickets an admin uploaded. Each tap asks for a new link that works for a minute.
function TicketList({ tickets, phone, code }: { tickets: { label: string; ticket: "departure" | "return" }[]; phone: string; code: string }) {
  const c = useTheme();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  async function open(ticket: "departure" | "return") {
    setBusy(ticket);
    setError("");
    try {
      // Served as an attachment: the page stays where it is.
      window.location.assign(await ticketUrl(phone, code, ticket));
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy("");
    }
  }
  return (
    <Card elevated style={{ gap: 12 }}>
      <Row style={{ gap: 10 }}>
        <Ticket size={22} color={c.accent} />
        <T size={20} weight="extra" accessibilityRole="header">
          Tiket pesawat
        </T>
      </Row>
      {tickets.map(({ label, ticket }) => (
        <Button
          key={ticket}
          variant="secondary"
          icon={Download}
          label={label}
          accessibilityLabel={`Unduh ${label.toLowerCase()}`}
          loading={busy === ticket}
          loadingLabel="Membuka…"
          onPress={() => void open(ticket)}
        />
      ))}
      {!!error && (
        <T accessibilityRole="alert" color={c.danger}>
          {error}
        </T>
      )}
    </Card>
  );
}

// Small label above a value, as on a hotel key card or a ticket.
function Label({ children, color }: { children: string; color?: string }) {
  const c = useTheme();
  return (
    <T size={12} weight="semibold" color={color ?? c.muted} style={{ letterSpacing: 0.6, textTransform: "uppercase" }}>
      {children}
    </T>
  );
}

// A label above a value, for the check times and the boarding pass.
function Cell({ label, value, sub, flex = 1 }: { label: string; value: string; sub?: string; flex?: number }) {
  const c = useTheme();
  return (
    <View style={{ flex, minWidth: 96, gap: 2 }}>
      <Label>{label}</Label>
      <T size={16} weight="bold" style={{ fontVariant: ["tabular-nums"] }}>
        {value}
      </T>
      {!!sub && (
        <T size={14} color={c.muted} style={{ fontVariant: ["tabular-nums"] }}>
          {sub}
        </T>
      )}
    </View>
  );
}

// The hotel, the room number large like on a key card, then the check-in and check-out times.
function RoomCard({ official }: { official: Official }) {
  const c = useTheme();
  const stay = official.stay!;
  return (
    <Card elevated style={{ padding: 0, overflow: "hidden" }} aria-label={`${stay.hotel}, kamar ${stay.room}`}>
      <Row style={{ gap: 16, padding: 22, alignItems: "center" }}>
        <View style={{ width: 52, height: 52, borderRadius: 14, backgroundColor: c.goldSoft, alignItems: "center", justifyContent: "center" }}>
          <BedDouble size={26} color="#7a5a1f" strokeWidth={2} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <T size={28} weight="extra" accessibilityRole="header">
            Kamar {stay.room}
          </T>
          <T size={14} color={c.muted}>
            {stay.hotel} · atas nama {official.name}
          </T>
        </View>
      </Row>
      <Row style={{ flexWrap: "wrap", alignItems: "flex-start", rowGap: 14, paddingHorizontal: 22, paddingBottom: 20 }}>
        <Cell label="Check-in" value={stay.checkIn.day} sub={`${stay.checkIn.time} WIB`} />
        <Cell label="Check-out" value={stay.checkOut.day} sub={`${stay.checkOut.time} WIB`} />
      </Row>
      <Row style={{ justifyContent: "space-between", flexWrap: "wrap", gap: 8, paddingHorizontal: 22, paddingVertical: 14, backgroundColor: c.inputSurface, borderTopWidth: 1, borderColor: c.border }}>
        <Row style={{ gap: 6, flexWrap: "wrap" }}>
          {!!stay.roomType && <Badge label={stay.roomType} />}
          <Badge tone={stay.smoking ? "gold" : "neutral"} icon={stay.smoking ? Cigarette : CigaretteOff} label={stay.smoking ? "Merokok" : "Bebas rokok"} />
        </Row>
        <T size={12} color={c.muted}>
          Dapat berubah; tanyakan panitia.
        </T>
      </Row>
      <View style={{ padding: 16, paddingTop: 0, backgroundColor: c.inputSurface }}>
        <Button small variant="secondary" icon={Download} label="Simpan kamar sebagai PNG" onPress={() => void downloadRoomPng(official, c)} />
      </View>
    </Card>
  );
}

function Port({ airport, align }: { airport: Airport; align: "left" | "right" }) {
  const c = useTheme();
  return (
    <View style={{ alignItems: align === "left" ? "flex-start" : "flex-end" }}>
      <T size={40} weight="extra" style={{ letterSpacing: -1 }}>
        {airport.code}
      </T>
      <T size={14} color={c.muted}>
        {airport.city}
      </T>
    </View>
  );
}

// A boarding pass: the airline band, the route in large airport codes, then date, time and passenger
// below a torn-off line.
function BoardingPass({ flight, passenger, title }: { flight: Flight; passenger: string; title?: string }) {
  const c = useTheme();
  return (
    <Card
      elevated
      style={{ padding: 0, overflow: "hidden" }}
      aria-label={`Penerbangan ${title ? `${title.toLowerCase()} ` : ""}${flight.code} ${flight.from.city} ke ${flight.to.city}, ${flight.date} pukul ${flight.time}`}
    >
      <Row style={{ justifyContent: "space-between", paddingHorizontal: 22, paddingVertical: 14, backgroundColor: c.background }}>
        <Row style={{ gap: 10, flex: 1, minWidth: 0 }}>
          <PlaneTakeoff size={20} color={c.onBackground} />
          <T size={15} weight="bold" color={c.onBackground}>
            {[title, flight.airline || (title ? "" : "Penerbangan")].filter(Boolean).join(" · ")}
          </T>
        </Row>
        <T size={15} weight="extra" color={c.onBackground} style={{ letterSpacing: 0.8, flexShrink: 0, marginLeft: 12 }}>
          {flight.code}
        </T>
      </Row>
      <Row style={{ padding: 22, gap: 12, alignItems: "center" }}>
        <Port airport={flight.from} align="left" />
        <Row style={{ flex: 1, gap: 8 }} aria-hidden>
          <View style={{ flex: 1, borderTopWidth: 2, borderStyle: "dashed", borderColor: c.border }} />
          {/* lucide's plane points up-right; turned to fly along the route. */}
          <View style={{ transform: [{ rotate: "45deg" }] }}>
            <Plane size={22} color={c.accent} />
          </View>
          <View style={{ flex: 1, borderTopWidth: 2, borderStyle: "dashed", borderColor: c.border }} />
        </Row>
        <Port airport={flight.to} align="right" />
      </Row>
      <View style={{ borderTopWidth: 2, borderStyle: "dashed", borderColor: c.border, marginHorizontal: 22 }} />
      <Row style={{ flexWrap: "wrap", alignItems: "flex-start", rowGap: 14, padding: 22 }}>
        <Cell label="Tanggal" value={flight.date} flex={2} />
        <Cell label="Berangkat" value={`${flight.time} WIB`} />
        <Cell label="Penumpang" value={passenger} flex={3} />
      </Row>
    </Card>
  );
}
