import { mergeLearning } from "./learning-sync-merge.js";

export function createLearningSync({ account, storage, fetcher = fetch, onStatus = () => {}, onRemote = () => {}, delay = 350 }) {
  const key = `damlu-learning-v2:${encodeURIComponent(account)}`, metaKey = `${key}:sync`;
  const memory = new Map();
  const read = name => { try { return memory.get(name) ?? storage.getItem(name) ?? null; } catch { return memory.get(name) ?? null; } };
  const write = (name, value) => { memory.set(name, value); try { storage.setItem(name, value); memory.delete(name); } catch { /* Keep this session usable. */ } };
  const json = name => { try { return JSON.parse(read(name)); } catch { return null; } };
  const meta = json(metaKey);
  let base = meta?.base ?? null, revision = Number.isSafeInteger(meta?.revision) ? meta.revision : 0, pending = Boolean(meta?.pending);
  let phase = "loading", conflicts = [], conflictRemote = null, active = null, timer;
  const cache = () => write(metaKey, JSON.stringify({ base, revision, pending }));
  function status(next) { phase = next; onStatus(); }
  function adopt(remote, preference) {
    const local = json(key);
    const merged = !local ? { state: remote.state, conflicts: [] }
      : !remote.state ? { state: local, conflicts: [] } : mergeLearning(base, local, remote.state, preference);
    conflicts = merged.conflicts;
    if (conflicts.length && !preference) { conflictRemote = remote; status("conflict"); return false; }
    if (merged.state) write(key, JSON.stringify(merged.state));
    base = remote.state; revision = remote.revision;
    pending = Boolean(merged.state && JSON.stringify(merged.state) !== JSON.stringify(base));
    conflicts = []; conflictRemote = null; cache(); onRemote();
    return true;
  }
  async function request(method, body) {
    const serialized = body ? JSON.stringify(body) : null;
    const response = await fetcher("/api/learning", { method, credentials: "same-origin", cache: "no-store",
      ...(body ? { headers: { "Content-Type": "application/json" }, body: serialized, keepalive: new TextEncoder().encode(serialized).length < 60_000 } : {}),
      signal: AbortSignal.timeout(12000) });
    if (!response.ok && response.status !== 409) throw Object.assign(Error("sync-unavailable"), { status: response.status });
    const result = await response.json();
    if (!Number.isSafeInteger(result.revision) || result.revision < 0 || !Object.hasOwn(result, "state")) throw Error("sync-response");
    return { ...result, conflict: response.status === 409 };
  }
  async function save(preference) {
    if (conflictRemote && !adopt(conflictRemote, preference)) return;
    preference = undefined; // A choice applies only to the versions the person compared.
    for (let retry = 0; pending && retry < 3; retry++) {
      status("saving");
      const snapshot = json(key);
      const result = await request("PUT", { revision, state: snapshot });
      if (result.conflict) { if (!adopt(result, preference)) return; continue; }
      base = result.state; revision = result.revision;
      if (JSON.stringify(json(key)) === JSON.stringify(snapshot)) { write(key, JSON.stringify(base)); pending = false; }
      cache();
    }
    status(pending ? "offline" : "saved");
  }
  function run(task) {
    if (active) return active;
    active = task().catch(error => status(error.status === 401 ? "signed-out" : "offline")).finally(() => { active = null; });
    return active;
  }
  function flush(preference) {
    clearTimeout(timer);
    if (active) return active.then(() => pending && !["conflict", "signed-out"].includes(phase) ? flush(preference) : undefined);
    return run(() => save(preference));
  }
  async function refresh() {
    return run(async () => {
      const remote = await request("GET");
      if (adopt(remote)) await save();
    });
  }
  return {
    storage: { getItem: read, setItem(name, value) {
      write(name, value);
      if (name !== key) return;
      pending = true; cache();
      if (!["conflict", "signed-out"].includes(phase)) status("saving");
      clearTimeout(timer); timer = setTimeout(() => void flush(), delay);
    } },
    refresh, flush, resolve: preference => flush(preference),
    status: () => ({ phase, conflicts }),
    dispose() { clearTimeout(timer); }
  };
}
