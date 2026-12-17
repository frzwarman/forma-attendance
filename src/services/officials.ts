
import { useQuery } from "@tanstack/react-query";
import {
  normalizePhone,
  toOfficial,
  type Official,
  type OfficialRow,
  type OfficialTickets,
} from "../domain/officials";
import { callFunction } from "./rest";

export function useOfficialStays(phones: string[]) {
  const normalizedPhones = [
    ...new Set(phones.map(normalizePhone).filter(Boolean)),
  ];

  return useQuery({
    queryKey: ["official-stays", normalizedPhones],
    enabled: normalizedPhones.length > 0,
    retry: false,
    queryFn: async (): Promise<Official[]> => {
      const results = await Promise.all(
        normalizedPhones.map(async (phone) => {
          return callFunction<(OfficialRow & Partial<OfficialTickets>)[]>(
            "guestbook_official_stays",
            { p_phone: phone }
          );
        })
      );

      return results.flat().map(toOfficial);
    },
  });
}
