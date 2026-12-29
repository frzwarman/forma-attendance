import type { EventContent, StoredImage, StoredMaterial, StoredSlide, VideoType } from "../domain/eventContent";
import { EVENT_BUCKET } from "./eventInfo";
import { pdfToJpegs } from "./pdfPages";
import { updateSettings } from "./settingsAdmin";
import { getSupabase } from "./supabase";
import { compressImage } from "./uploads";

export const MAX_EVENT_PDF = 20 * 1024 * 1024;
const isPdf = (file: File) => file.type === "application/pdf" || /\.pdf$/i.test(file.name);

function checkPdf(file: File) {
  if (!isPdf(file)) throw new Error("Pilih berkas PDF.");
  if (file.size > MAX_EVENT_PDF) throw new Error("Ukuran PDF maksimal 20 MB.");
}

const TICKET_BUCKET = "guestbook-tickets";
async function put(path: string, blob: Blob, contentType: string, bucket = EVENT_BUCKET) {
  const { error } = await getSupabase().storage.from(bucket).upload(path, blob, { contentType, upsert: false });
  if (error) throw new Error(`Gagal mengunggah berkas: ${error.message}`);
}

// A rundown or a CV: each page becomes a JPEG in its own folder, so a replaced PDF never
// overwrites pages an attendee may still be looking at.
// ponytail: replaced or removed files stay in the bucket; add a cleanup if storage ever matters.
export async function uploadPdfPages(file: File, onProgress: (message: string) => void): Promise<StoredImage[]> {
  checkPdf(file);
  onProgress("Membuka PDF…");
  const pages = await pdfToJpegs(file, (done, total) => onProgress(`Mengubah halaman ${done} dari ${total}…`));
  onProgress(`Mengunggah ${pages.length} halaman…`);
  const folder = `docs/${crypto.randomUUID()}`;
  return Promise.all(
    pages.map(async (page, i) => {
      const path = `${folder}/${i + 1}.jpg`;
      await put(path, page.blob, "image/jpeg");
      return { path, width: page.width, height: page.height };
    }),
  );
}

// A picture resized to at most maxWidth and stored as JPEG under folder/.
async function uploadImage(file: File, folder: string, what: string, maxWidth: number, bucket?: string): Promise<StoredImage> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) throw new Error(`${what} harus berupa JPG, PNG, atau WebP.`);
  const blob = await compressImage(file, maxWidth);
  const bitmap = await createImageBitmap(blob);
  const image = { width: bitmap.width, height: bitmap.height };
  bitmap.close();
  const path = `${folder}/${crypto.randomUUID()}.jpg`;
  await put(path, blob, "image/jpeg", bucket);
  return { path, ...image };
}

// The name-and-photo picture for the opening popup.
export const uploadProfileImage = (file: File) => uploadImage(file, "profiles", "Foto profil", 1240);
// The banner on the page after check-in: wide enough for its small print to stay readable.
export const uploadBannerImage = (file: File) => uploadImage(file, "banners", "Spanduk", 1920);

// A slide of the opening popup: a picture, or a looping MP4/WebM video (no sound) with a still of
// its first second, taken here in the browser.
export async function uploadSlide(file: File): Promise<StoredSlide> {
  if (file.type.startsWith("image/")) return { kind: "image", ...(await uploadImage(file, "slides", "Slide", 1920)) };
  const type = file.type as VideoType;
  if (type !== "video/mp4" && type !== "video/webm") throw new Error("Slide harus berupa gambar (JPG, PNG, WebP) atau video (MP4, WebM).");
  if (file.size > MAX_EVENT_PDF) throw new Error("Ukuran video maksimal 20 MB.");
  const still = await videoStill(file);
  const id = crypto.randomUUID();
  const poster = { path: `slides/${id}.jpg`, width: still.width, height: still.height };
  await put(poster.path, still.blob, "image/jpeg");
  const path = `slides/${id}.${type === "video/mp4" ? "mp4" : "webm"}`;
  await put(path, file, type);
  return { kind: "video", path, type, poster };
}

// A JPEG of the frame at 1 s (or the middle of a shorter video), at most 1280 px wide.
function videoStill(file: File): Promise<{ blob: Blob; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    const fail = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Video tidak bisa dibuka di browser ini. Coba MP4 (H.264)."));
    };
    video.muted = true;
    video.preload = "auto";
    video.onerror = fail;
    video.onloadedmetadata = () => (video.currentTime = Math.min(1, video.duration / 2 || 0));
    video.onseeked = () => {
      const scale = Math.min(1, 1280 / video.videoWidth);
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(video.videoWidth * scale);
      canvas.height = Math.round(video.videoHeight * scale);
      canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(
        (blob) => {
          URL.revokeObjectURL(url);
          if (blob && canvas.width && canvas.height) resolve({ blob, width: canvas.width, height: canvas.height });
          else fail();
        },
        "image/jpeg",
        0.82,
      );
    };
    video.src = url;
  });
}

export async function uploadMaterial(file: File): Promise<StoredMaterial> {
  checkPdf(file);
  const path = `materials/${crypto.randomUUID()}.pdf`;
  await put(path, file, "application/pdf");
  return { title: file.name.replace(/\.pdf$/i, ""), file_name: file.name, path, size: file.size };
}

// A flight ticket: a PDF as is, a picture as a JPEG, in the private bucket. Returns the bucket path.
export async function uploadTicket(file: File): Promise<string> {
  if (isPdf(file)) {
    checkPdf(file);
    const path = `tickets/${crypto.randomUUID()}.pdf`;
    await put(path, file, "application/pdf", TICKET_BUCKET);
    return path;
  }
  return (await uploadImage(file, "tickets", "Tiket (PDF atau gambar)", 2400, TICKET_BUCKET)).path;
}
export async function signedTicketUrl(path: string): Promise<string> {
  const { data, error } = await getSupabase().storage.from(TICKET_BUCKET).createSignedUrl(path, 60);
  if (error) throw new Error(error.message);
  return data.signedUrl;
}

export const saveEventContent = (content: EventContent) => updateSettings({ event_content: content });
