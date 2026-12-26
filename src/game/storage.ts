type Store = Pick<Storage, 'getItem' | 'setItem'>;

/** Keep unsaved changes for this visit if storage is blocked or becomes full. */
export function gameStorage(): Store {
  const pending = new Map<string, string>();
  return {
    getItem(key) {
      if (pending.has(key)) return pending.get(key)!;
      try { return localStorage.getItem(key); } catch { return null; }
    },
    setItem(key, value) {
      try { localStorage.setItem(key, value); pending.delete(key); }
      catch { pending.set(key, value); }
    },
  };
}
