export type GameStorage = Pick<Storage, 'getItem' | 'setItem'> & { readonly temporary: boolean };

/** Keep unsaved changes for this visit if storage is blocked or becomes full. */
export function gameStorage(): GameStorage {
  const pending = new Map<string, string>();
  let blocked = false;
  return {
    get temporary() { return blocked || pending.size > 0; },
    getItem(key) {
      if (pending.has(key)) return pending.get(key)!;
      try { return localStorage.getItem(key); } catch { blocked = true; return null; }
    },
    setItem(key, value) {
      try { localStorage.setItem(key, value); blocked = false; pending.delete(key); }
      catch { pending.set(key, value); }
    },
  };
}
