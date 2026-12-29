import type { Session } from "@supabase/supabase-js";

// In place of src/services/auth.ts: the organiser's pages stand open, and leaving them starts the invented event again.
const session = { user: { id: "demo", email: "demo@example.com" } } as Session;
export const useSession = () => ({ session, loading: false });
export const isAdmin = async () => true;
export const signIn = async () => {};
export const signOut = async () => (window as unknown as { formaDemo: { again: () => void } }).formaDemo.again();
