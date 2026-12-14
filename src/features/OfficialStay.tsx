import { View } from "react-native";
import { BedDouble, Cigarette, CigaretteOff, Download, Plane, PlaneTakeoff } from "../components/icons";
import { Badge, Button, Card, Row, T } from "../components/ui";
import type { Airport, Flight, Official } from "../domain/officials";
import { useOfficialStays } from "../services/officials";
import { useTheme } from "../theme";
import { downloadRoomPng } from "./roomPng";

// For each official checked in on this phone, a hotel room card and a boarding-pass flight card.
// Other attendees see nothing.
export function OfficialStay({ names }: { names: string[] }) {
  // The list is the admin's (Kamar & Penerbangan), matched by name however it is typed.
  const officials = useOfficialStays(names).data ?? [];
  if (!officials.length) return null;
  return (
    <>
      {officials.map((official) => (
        <View key={official.name} style={{ gap: 16 }}>
          {official.stay && <RoomCard official={official} />}
          {official.flight && <BoardingPass flight={official.flight} passenger={official.name} />}
        </View>
      ))}
    </>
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
function BoardingPass({ flight, passenger }: { flight: Flight; passenger: string }) {
  const c = useTheme();
  return (
    <Card
      elevated
      style={{ padding: 0, overflow: "hidden" }}
      aria-label={`Penerbangan ${flight.code} ${flight.from.city} ke ${flight.to.city}, ${flight.date} pukul ${flight.time}`}
    >
      <Row style={{ justifyContent: "space-between", paddingHorizontal: 22, paddingVertical: 14, backgroundColor: c.background }}>
        <Row style={{ gap: 10 }}>
          <PlaneTakeoff size={20} color={c.onBackground} />
          <T size={15} weight="bold" color={c.onBackground}>
            {flight.airline || "Penerbangan"}
          </T>
        </Row>
        <T size={15} weight="extra" color={c.onBackground} style={{ letterSpacing: 0.8 }}>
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
