import type { Official } from "../domain/officials";
import { downloadFile } from "../services/download";
import { FONT_STACK } from "../theme";

type Palette = { background: string; onBackground: string; text: string; muted: string; border: string; inputSurface: string; gold: string };

// The room card as a picture an official can keep in their photos (1080 x 760), drawn on a canvas.
export async function downloadRoomPng(official: Official, c: Palette): Promise<void> {
  const { stay } = official;
  if (!stay) return;
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 760;
  const g = canvas.getContext("2d")!;
  const text = (value: string, x: number, y: number, size: number, weight: number, color: string, align: CanvasTextAlign = "left") => {
    g.font = `${weight} ${size}px ${FONT_STACK}`;
    g.fillStyle = color;
    g.textAlign = align;
    g.fillText(value, x, y);
  };
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, 1080, 760);
  // Hotel band.
  g.fillStyle = c.background;
  g.fillRect(0, 0, 1080, 170);
  text(stay.hotel || "Kamar hotel", 64, 84, 46, 800, c.onBackground);
  text(`atas nama ${official.name}`, 64, 134, 30, 500, c.onBackground);
  // Room number.
  text("KAMAR", 64, 250, 28, 700, c.muted);
  text(stay.room, 64, 420, 190, 800, c.text);
  // Check-in and check-out.
  g.fillStyle = c.border;
  g.fillRect(64, 468, 952, 2);
  const when = (label: string, day: string, time: string, x: number) => {
    text(label.toUpperCase(), x, 530, 26, 700, c.muted);
    text(day || "-", x, 590, 44, 800, c.text);
    text(time ? `${time} WIB` : "", x, 636, 32, 500, c.muted);
  };
  when("Check-in", stay.checkIn.day, stay.checkIn.time, 64);
  when("Check-out", stay.checkOut.day, stay.checkOut.time, 564);
  // Footer.
  g.fillStyle = c.inputSurface;
  g.fillRect(0, 676, 1080, 84);
  text([stay.roomType, stay.smoking ? "Merokok" : "Bebas rokok"].filter(Boolean).join("  ·  "), 64, 728, 28, 700, c.text);
  text("Dapat berubah; tanyakan panitia.", 1016, 728, 24, 500, c.muted, "right");
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("Gambar tidak bisa dibuat.");
  const slug = official.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  downloadFile(`kamar-${stay.room.replace(/[^A-Za-z0-9]+/g, "")}-${slug}.png`, blob);
}
