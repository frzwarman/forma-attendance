import { useQuery } from "@tanstack/react-query";
import { normalizeName, toOfficial, type Official, type OfficialRow, type OfficialTickets } from "../domain/officials";
import { callFunction } from "./rest";

// The officials among the names checked in on this phone, with their room and flight (public page: no supabase-js).
// "LA BAYONI" and "La Bayoni" give one key, so one pair of cards. An error (the migration pending, offline) shows nothing.
export function useOfficialStays(names: string[]) {
  const keys = [...new Set(names.map(normalizeName).filter(Boolean))].slice(0, 10).sort();
  return useQuery({
    queryKey: ["official-stays", keys],
    enabled: keys.length > 0,
    retry: false,
    queryFn: async (): Promise<Official[]> => (await callFunction<(OfficialRow & Partial<OfficialTickets>)[]>("guestbook_official_stays", { p_keys: keys })).map(toOfficial),
  });
}
