import { useEffect, useRef, useState, type CSSProperties } from "react";
import { View, useWindowDimensions } from "react-native";
import { useBrandBackground } from "../../components/Brand";
import { Maximize } from "../../components/icons";
import { Button, Card, Row, T } from "../../components/ui";
import { countIn, shares, votesToCountIn, voteSubtitle, voteTitle } from "../../domain/evote";
import { usePollResults } from "../../services/adminContext";
import type { PollResults } from "../../services/evoteAdmin";
import { FONT_STACK, useTheme } from "../../theme";

// Under the bands, dark enough for white words (4.5:1) whatever picture or colour the admin puts behind the stage.
const BAND = "rgba(0, 22, 42, 0.72)";
const BAR = "rgba(108, 172, 238, 0.38)";

// The answer the stage shows, its new votes counted in one after the other until the next answer comes.
function useCountedIn(data: PollResults | undefined, still: boolean) {
  const [shown, setShown] = useState(data);
  const now = useRef(data);
  useEffect(() => {
    const show = (next: PollResults | undefined) => setShown((now.current = next));
    const from = now.current;
    const votes = from && data && !still ? votesToCountIn(from, data) : 0;
    if (!from || !data || !votes) return show(data);
    const start = performance.now();
    const pace = Math.min(120, 1_800 / votes); // ms a vote
    const timer = setInterval(() => {
      const n = Math.floor((performance.now() - start) / pace);
      show(n < votes ? { ...data, ...countIn(from, data, n) } : data);
      if (n >= votes) clearInterval(timer);
    }, 100);
    return () => clearInterval(timer);
  }, [data, still]);
  return shown;
}

// The count for the big monitor: no settings here. Layar penuh fills the screen with the stage alone
// (Esc to go back). Sizes are in container units (cqw), so it reads the same on the page and on the monitor.
export function HasilEVote() {
  const c = useTheme();
  const { width } = useWindowDimensions();
  const results = usePollResults(2_000);
  const background = useBrandBackground();
  const stage = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const changed = () => setFull(!!stage.current && document.fullscreenElement === stage.current);
    document.addEventListener("fullscreenchange", changed);
    return () => document.removeEventListener("fullscreenchange", changed);
  }, []);

  async function fill() {
    setError("");
    try {
      await stage.current?.requestFullscreen();
    } catch (cause) {
      setError(`Layar penuh tidak bisa dibuka: ${(cause as Error).message}`);
    }
  }

  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const data = useCountedIn(results.data, still);
  const poll = data?.poll ?? null;
  const percent = data ? shares(data.counts, data.voters) : [];
  const light = c.onBackground !== "#ffffff"; // the organiser's own background colour
  // Every option fits the stage whatever their number. Up to six fill it as bands, to be read from the back row:
  // the whole band is the bar, and only the leader's has the accent colour. A longer list has text over a thin bar, in two
  // columns past 10, each row's sizes from its share (in cqh) of the room under the header, up to a cap.
  const n = poll?.options.length ?? 0;
  const bands = n <= 6;
  const most = Math.max(0, ...(data?.counts ?? []));
  // Names this long wrap to a second line, so they are set smaller.
  const long = !!poll?.options.some((option) => option.length > 20);
  const cols = n > 10 ? 2 : 1;
  const budget = 66 / Math.max(1, Math.ceil(n / cols));
  return (
    <View style={{ gap: 20 }}>
      <Row style={{ justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 14 }}>
        <View style={{ gap: 2, flexShrink: 1 }}>
          <T size={28} weight="extra" accessibilityRole="header">
            Hasil E-Vote
          </T>
          <T size={14} color={c.muted}>
            Diperbarui otomatis setiap 2 detik. Layar penuh menampilkan hasilnya saja di monitor; tekan Esc untuk kembali.
          </T>
        </View>
        {document.fullscreenEnabled && <Button icon={Maximize} label="Layar penuh" onPress={() => void fill()} />}
      </Row>
      {!!error && (
        <T accessibilityRole="alert" color={c.danger}>
          {error}
        </T>
      )}
      {results.isError && !data ? (
        <Card>
          <T accessibilityRole="alert" color={c.danger}>
            {(results.error as Error).message}
          </T>
        </Card>
      ) : (
        <div
          ref={stage}
          data-testid="evote-stage"
          style={{
            // "size": the rows are measured in cqh too.
            containerType: "size",
            // On a phone the monitor's shape would squeeze the rows to a line each.
            aspectRatio: width < 600 ? "4 / 5" : "16 / 9",
            overflow: "auto",
            borderRadius: full ? 0 : 20,
            color: c.onBackground,
            backgroundColor: c.background,
            backgroundImage: `url(${background})`,
            backgroundSize: "cover",
            backgroundPosition: "center",
            fontFamily: FONT_STACK,
          }}
        >
          <div style={{ height: "100%", boxSizing: "border-box", display: "flex", flexDirection: "column", gap: "min(2.4cqw, 3.5cqh)", padding: "3.5cqh 6cqw" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "2cqw" }}>
              <div>
                <div style={{ fontSize: "max(22px, 4.2cqw)", fontWeight: 800, lineHeight: 1.1 }}>{poll ? voteTitle(poll, "Hasil E-Vote") : "Hasil E-Vote"}</div>
                {poll && <div style={{ marginTop: "0.8cqw", fontSize: "max(13px, 1.7cqw)", color: c.onBackgroundMuted }}>{voteSubtitle(poll)}</div>}
              </div>
              {poll && (
                <div
                  style={{
                    padding: "0.6cqw 1.6cqw",
                    borderRadius: 999,
                    fontSize: "max(12px, 1.5cqw)",
                    fontWeight: 700,
                    whiteSpace: "nowrap",
                    color: poll.is_open ? "#0b3d1a" : "#ffffff",
                    backgroundColor: poll.is_open ? "#8ce99a" : light ? BAND : "rgba(255, 255, 255, 0.2)",
                  }}
                >
                  {poll.is_open ? "Voting dibuka" : "Voting ditutup"}
                </div>
              )}
            </div>
            {!data ? (
              <div style={{ fontSize: "max(14px, 2cqw)", color: c.onBackgroundMuted }}>Memuat hasil…</div>
            ) : !poll ? (
              <div style={{ fontSize: "max(14px, 2cqw)", color: c.onBackgroundMuted }}>Belum ada voting. Buat pilihannya di halaman E-Vote.</div>
            ) : (
              <div
                style={{
                  flex: 1,
                  minHeight: 0,
                  display: "grid",
                  gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
                  gridTemplateRows: bands ? `repeat(${n}, minmax(0, 1fr))` : `repeat(${Math.ceil(n / cols)}, auto)`,
                  gridAutoFlow: "column",
                  alignContent: bands ? "stretch" : "start",
                  columnGap: "4cqw",
                  rowGap: `min(2.4cqw, ${budget * 0.15}cqh)`,
                }}
              >
                {poll.options.map((option, i) => {
                  const count = data.counts[i] ?? 0;
                  const share = percent[i] ?? 0;
                  const leads = count > 0 && count === most;
                  const over = !poll.is_open && most > 0; // the final result: the others step back
                  const words = (
                    <>
                      <span
                        style={{
                          display: "-webkit-box",
                          WebkitBoxOrient: "vertical",
                          WebkitLineClamp: 2,
                          overflow: "hidden",
                          fontSize: long ? "max(12px, min(4.6cqw, 34cqh))" : "max(12px, min(6.4cqw, 47cqh))",
                          lineHeight: 1.25,
                          fontWeight: 700,
                        }}
                      >
                        {option}
                      </span>
                      <span
                        style={{
                          whiteSpace: "nowrap",
                          fontSize: "max(14px, min(12.5cqw, 79cqh))",
                          lineHeight: 1,
                          fontWeight: 800,
                          letterSpacing: "-0.03em",
                          fontVariantNumeric: "tabular-nums",
                        }}
                      >
                        {count.toLocaleString("id-ID")}
                        <span style={{ fontSize: "0.46em", fontWeight: 600, letterSpacing: 0 }}> · {share}%</span>
                      </span>
                    </>
                  );
                  const layer: CSSProperties = { position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "space-between", gap: "3.4cqw", padding: "0 3cqw" };
                  return bands ? (
                    <div
                      key={i}
                      data-testid="result-row"
                      // The text is measured by its own band, however much room a long title takes.
                      style={{ containerType: "size", position: "relative", minHeight: 0, borderRadius: "min(1.2cqw, 2cqh)", overflow: "hidden", backgroundColor: BAND }}
                    >
                      <div
                        aria-hidden
                        style={{ position: "absolute", inset: 0, transformOrigin: "0 0", transform: `scaleX(${share / 100})`, backgroundColor: BAR, opacity: over ? 0.5 : 1, transition: still ? "none" : "transform 300ms linear" }}
                      />
                      <div style={{ ...layer, color: over && !leads ? "rgba(255, 255, 255, 0.7)" : "#ffffff" }}>{words}</div>
                      {/* The leader's bar carries the same words again in the colour that reads on it, cut off where the bar ends. */}
                      <div
                        aria-hidden
                        style={{ ...layer, color: c.onAccent, backgroundColor: c.accent, clipPath: `inset(0 ${100 - share}% 0 0)`, opacity: leads ? 1 : 0, transition: still ? "none" : "clip-path 300ms linear, opacity 300ms linear" }}
                      >
                        {words}
                      </div>
                    </div>
                  ) : (
                    <div key={i} data-testid="result-row" style={{ display: "flex", flexDirection: "column", gap: `min(0.8cqw, ${budget * 0.08}cqh)`, minWidth: 0 }}>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          gap: "2cqw",
                          fontSize: `max(12px, min(2.6cqw, ${budget * 0.4}cqh))`,
                          lineHeight: 1.3,
                          fontWeight: 700,
                        }}
                      >
                        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{option}</span>
                        <span style={{ color: light ? c.onBackground : c.gold, whiteSpace: "nowrap" }}>
                          {count.toLocaleString("id-ID")} · {share}%
                        </span>
                      </div>
                      <div style={{ height: `max(6px, min(2.4cqw, ${budget * 0.28}cqh))`, borderRadius: 999, backgroundColor: "rgba(255, 255, 255, 0.14)", overflow: "hidden" }}>
                        <div style={{ width: `${share}%`, height: "100%", borderRadius: 999, backgroundColor: c.accent, transition: "width 500ms ease" }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            {poll && data && (
              <div style={{ marginTop: "auto", fontSize: "max(13px, 1.7cqw)", fontWeight: 600, color: results.isError ? (light ? "#8a4b00" : "#ffc078") : light ? "#1b6b30" : "#8ce99a" }}>
                ● {data.voters.toLocaleString("id-ID")} orang sudah memilih · {results.isError ? "koneksi terputus, mencoba lagi…" : "diperbarui langsung"}
              </div>
            )}
          </div>
        </div>
      )}
    </View>
  );
}
