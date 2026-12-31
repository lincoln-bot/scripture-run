// A failed write must shadow stale persisted data, including after removal.
const memory = new Map<string, string | null>();
const pending = new Set<string>();
let blocked = false;

function write(key: string, value: string | null) {
  memory.set(key, value);
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
    pending.delete(key);
  } catch {
    pending.add(key);
  }
}
export const safeStorage = {
  get temporary() {
    return blocked || pending.size > 0;
  },
  getItem(key: string) {
    if (!pending.has(key)) {
      try {
        memory.set(key, localStorage.getItem(key));
      } catch {
        blocked = true;
      }
    }
    return memory.get(key) ?? null;
  },
  setItem(key: string, value: string) {
    write(key, String(value));
  },
  removeItem(key: string) {
    write(key, null);
  },
};
