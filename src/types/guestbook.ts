// Row shapes of the guestbook_ tables, as PostgREST returns them.
export type Settings = {
  id: 1;
  event_name: string;
  welcome_text: string;
  logo_path: string | null;
  background_path: string | null;
  accent_color: string;
  background_color: string;
  surface_color: string;
  text_color: string;
  whatsapp_number: string | null;
  // The picture in the top right corner: an uploaded one (guestbook-brand bucket), or hidden; the built-in sphere
  // otherwise. Absent until migration 20261218000000_guestbook_illustration.sql is applied.
  illustration_path?: string | null;
  illustration_hidden?: boolean;
  // The logo without the white capsule behind it (migration 20261220000000_guestbook_logo_plain.sql).
  logo_plain?: boolean;
  // Kirim E-mail's saved sender name, subject and message; empty: the Google account's name and the built-in
  // text (migration 20261224000000_guestbook_mail_template.sql).
  mail_sender?: string;
  mail_subject?: string;
  mail_message?: string;
  // The buttons of the event link's page (see src/domain/linkButtons.ts); absent until migration
  // 20261219000000_guestbook_link_buttons.sql is applied, null until an admin saves them.
  link_buttons?: unknown;
  // The Info acara content (see src/domain/eventContent.ts); absent until migration
  // 20261030000000_guestbook_event_content.sql is applied, null until an admin saves it.
  event_content?: unknown;
  // The questions after Nama, Nomor Telepon and E-mail (see src/domain/formFields.ts); absent until
  // migration 20261031000000_guestbook_form_fields.sql is applied, null until an admin saves them.
  form_fields?: unknown;
  updated_at: string;
};

export type CheckIn = {
  id: string;
  created_at: string;
  name: string;
  phone: string;
  email: string;
  // No longer collected on the form; older rows may still hold a value.
  jabatan: string | null;
  // Absent until migration 20261029000000_guestbook_divisi.sql is applied; null on older rows.
  divisi?: string | null;
  // Absent until migration 20261028000000_guestbook_room_number_optional_address.sql is applied.
  room_number?: string | null;
  // Answers to the admin's added questions, label -> text; absent until migration
  // 20261031000000_guestbook_form_fields.sql is applied.
  answers?: Record<string, string> | null;
  // No longer collected on the form (no address, no map pin); older rows may still hold values.
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  file_path: string | null;
  check_in_date: string;
  // Legacy visit date; check-out time is checked_out_at.
  check_out_date: string | null;
  checked_out_at: string | null;
  // The latest repeat check-in and how many there were in all; absent until migration
  // 20261101000000_guestbook_repeat_checkin.sql is applied, null for someone who came once.
  last_checked_in_at?: string | null;
  checkin_count?: number;
};

export type Winner = {
  id: string;
  checkin_id: string;
  prize: string;
  drawn_at: string;
  drawn_by: string | null;
};

// A Kesan & Pesan message, sent from the attendee's page under their check-in (admins read them).
export type Feedback = { id: string; created_at: string; checkin_id: string; message: string };

// Undian's wheel: the list an admin uploads (guestbook_wheel_entries), in file order. A winner keeps its row,
// with won_at and the prize set, until an admin puts it back on the wheel.
export type WheelEntry = { id: string; position: number; name: string; note: string; prize: string; won_at: string | null };

// checkout_token: the phone keeps it to check out later. A repeat check-in (same phone or e-mail) is
// "returning", with the time of this visit, and gets a new code when the name typed is the stored
// one (from migration 20261102000000_guestbook_repeat_checkout_code.sql). A database without
// 20261101000000_guestbook_repeat_checkin.sql answers "duplicate" and records nothing.
export type CheckInResult = {
  status: "created" | "returning" | "duplicate";
  created_at: string;
  last_checked_in_at?: string;
  checkout_token?: string;
};
