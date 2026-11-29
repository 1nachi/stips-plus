/** Offline demo mode uses the repository's own JSON fixtures. No requests leave the browser. */
const KEY = 'stipsplus.demo';
let demo = typeof localStorage !== 'undefined' && localStorage.getItem(KEY) === '1';
const listeners = new Set<() => void>();

export function isDemo(): boolean {
  return demo;
}

export function setDemo(value: boolean): void {
  demo = value;
  if (typeof localStorage !== 'undefined') {
    if (value) localStorage.setItem(KEY, '1');
    else localStorage.removeItem(KEY);
  }
  listeners.forEach((listener) => listener());
}

export function subscribeDemo(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
