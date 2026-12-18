import { normalizeName, type OfficialEntry, type OfficialRow, type OfficialTickets } from "../domain/officials";
import { getSupabase } from "./supabase";

// PostgREST names a function or table the database does not have: the migration is pending.
function failure(error: { code?: string; message: string }) {
  if (error.code === "PGRST202" || error.code === "PGRST205")
    return new Error("Database belum siap untuk Kamar & Penerbangan. Jalankan migrasi terbaru (npm run db:push).");
  if (error.code === "23505") return new Error("Nama ini sudah ada di daftar.");
  return new Error(error.message);
}

const withKey = <T extends OfficialRow>(row: T) => {
  const {
    phone_key,
    id,
    position,
    ...payload
  } = row as T & {
    phone_key?: string;
    id?: string;
    position?: number;
  };

  return {
    ...payload,
    key: normalizeName(row.name),
    phone: row.phone ?? "",
    departure_flights: row.departure_flights ?? [],
    return_flights: row.return_flights ?? [],
  };
};

export async function fetchOfficials(): Promise<OfficialEntry[]> {
  const { data, error } = await getSupabase().from("guestbook_officials").select("*").order("position");
  if (error) throw failure(error);
  return data as OfficialEntry[];
}

// Replaces the whole list. Returns how many went in.
export async function importOfficials(rows: OfficialRow[]): Promise<number> {
  const { data, error } = await getSupabase().rpc("guestbook_officials_import", { p_rows: rows.map(withKey) });
  if (error) throw failure(error);
  return data as number;
}

// Ubah (with an id) or Tambah (without; goes to the end of the list).
export async function saveOfficial(row: OfficialRow & OfficialTickets, id?: string, position?: number): Promise<void> {
  const table = getSupabase().from("guestbook_officials");
  const { error } = id ? await table.update(withKey(row)).eq("id", id) : await table.insert({ ...withKey(row), position });
  if (error) throw failure(error);
}

export async function removeOfficial(id: string): Promise<void> {
  const { error } = await getSupabase().from("guestbook_officials").delete().eq("id", id);
  if (error) throw failure(error);
}
