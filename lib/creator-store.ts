/** The fan's profile on this device. Filled in after signing in (see lib/auth-client.ts). */
const KEY = "cc_creator";
const EVENT = "cc-creator";

/** `secret` proves this browser may act for the creator. It is needed to spend coins. */
export type StoredCreator = { handle: string; code: string; secret?: string };

export function readCreator(): StoredCreator | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as StoredCreator) : null;
  } catch {
    return null;
  }
}

export function writeCreator(creator: StoredCreator) {
  try {
    const previous = readCreator();
    const secret =
      creator.secret ??
      (previous?.code === creator.code ? previous.secret : undefined);
    window.localStorage.setItem(KEY, JSON.stringify({ ...creator, secret }));
    window.dispatchEvent(new Event(EVENT));
  } catch {
    // private mode: the flow still works for this session
  }
}

export function clearCreator() {
  try {
    window.localStorage.removeItem(KEY);
    window.dispatchEvent(new Event(EVENT));
  } catch {
    // nothing to clear
  }
}

/** For useSyncExternalStore: re-render when the profile changes, here or in another tab. */
export function subscribeCreator(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}
