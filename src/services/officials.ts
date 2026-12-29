
import { useQuery } from "@tanstack/react-query";
import {
  normalizePhone,
  toOfficial,
  type Official,
  type OfficialRow,
  type OfficialTickets,
} from "../domain/officials";
import { callFunction, callEdgeFunction } from "./rest";

// The code the organisers e-mailed, kept on this phone like its check-ins.
const KEY = "guestbook.official-code";
export function storedCode(): string {
  try {
    return localStorage.getItem(KEY) ?? "";
  } catch {
    return "";
  }
}
export function rememberCode(code: string) {
  try {
    localStorage.setItem(KEY, code);
  } catch {
    /* storage unavailable: the code is typed again next time */
  }
}

export const ticketUrl = (phone: string, code: string, ticket: "departure" | "return") => callEdgeFunction("official-tickets", { phone, code, ticket });

// Each official with the phone number that found them. Nothing is asked until there is a code.
export function useOfficialStays(phones: string[], code: string) {
  const normalizedPhones = [
    ...new Set(phones.map(normalizePhone).filter(Boolean)),
  ];

  return useQuery({
    queryKey: ["official-stays", normalizedPhones, code],
    enabled: normalizedPhones.length > 0 && !!code,
    retry: false,
    queryFn: async (): Promise<(Official & { phone: string })[]> => {
      const results = await Promise.all(
        normalizedPhones.map(async (phone) => {
          return callFunction<(OfficialRow & Partial<OfficialTickets>)[]>(
            "guestbook_official_stays",
            { p_phone: phone, p_code: code }
          );
        })
      );

      return results.flatMap((rows, i) => rows.map((row) => ({ ...toOfficial(row), phone: normalizedPhones[i] })));
    },
  });
}
