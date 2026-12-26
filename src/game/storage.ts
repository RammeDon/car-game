import { SLOTS } from './saves.ts';

export type GameStorage = Pick<Storage, 'getItem' | 'setItem'> & {
  readonly temporary: boolean; removeItem(key: string): void;
  /** Whose save is read and written: the id of an account, null without one. Each has its own, so nobody finds somebody else's times. What belongs to the computer is shared. */ owner: string | null;
  /** A part of the save has been written. */ onWrite: (key: string) => void;
};
const PERSONAL: ReadonlySet<string> = new Set([...Object.values(SLOTS), 'gravel-best']);
/** The name under which the save of an account lies in the browser. */
export const under = (owner: string | null, key: string): string => owner && PERSONAL.has(key) ? `@${owner}/${key}` : key;

/** Keep unsaved changes for this visit if storage is blocked or becomes full. `box`: where to keep them, asked for every time because reading the property alone may throw. */
export function gameStorage(box: () => Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> = () => localStorage): GameStorage {
  const pending = new Map<string, string>();
  let blocked = false;
  return {
    owner: null, onWrite: () => undefined,
    get temporary() { return blocked || pending.size > 0; },
    getItem(name) {
      const key = under(this.owner, name);
      if (pending.has(key)) return pending.get(key)!;
      try { return box().getItem(key); } catch { blocked = true; return null; }
    },
    setItem(name, value) {
      const key = under(this.owner, name);
      try { box().setItem(key, value); blocked = false; pending.delete(key); }
      catch { pending.set(key, value); }
      this.onWrite(name);
    },
    removeItem(name) {
      const key = under(this.owner, name); pending.delete(key);
      try { box().removeItem(key); } catch { /* blocked: there is nothing to remove */ }
    },
  };
}
