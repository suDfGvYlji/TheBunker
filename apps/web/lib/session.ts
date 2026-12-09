import { sessionSchema, type Session } from "@bunker/shared";

const volatileSessions = new Map<string, Session>();
const storageKey = (code: string) => `bunker:session:${code}`;

export function readSession(code: string): Session | undefined {
  try {
    const value = window.localStorage.getItem(storageKey(code));
    if (value) {
      const session = sessionSchema.safeParse(JSON.parse(value));
      if (session.success && session.data.code === code) return session.data;
    }
  } catch {
    // The in-memory copy still works when access to browser storage is restricted.
  }
  return volatileSessions.get(code);
}

export function saveSession(session: Session) {
  volatileSessions.set(session.code, session);
  try {
    window.localStorage.setItem(storageKey(session.code), JSON.stringify(session));
  } catch {
    // Room navigation in this tab can still use the in-memory copy.
  }
}

export function forgetSession(code: string) {
  volatileSessions.delete(code);
  try {
    window.localStorage.removeItem(storageKey(code));
  } catch {
    // The browser may have disabled storage.
  }
}

export const serverUrl = (process.env.NEXT_PUBLIC_GAME_SERVER_URL || "http://localhost:4000").replace(/\/+$/, "");
