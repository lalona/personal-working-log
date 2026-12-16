/**
 * "Open the new entry form", asked from anywhere (top bar button, floating button, the
 * `n` shortcut) and answered by the /horas list whenever it's mounted: right away when
 * it's on screen, or once it loads after navigating there. A tiny store for
 * useSyncExternalStore; each request gets a new id, so the form starts fresh.
 */
let requestId: number | null = null;
let nextId = 1;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

export function requestNewEntry(): void {
  requestId = nextId++;
  emit();
}

export function clearNewEntryRequest(): void {
  if (requestId === null) return;
  requestId = null;
  emit();
}

export function subscribeNewEntryRequest(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The pending request's id, or null. */
export function getNewEntryRequest(): number | null {
  return requestId;
}

export function getServerNewEntryRequest(): null {
  return null;
}
