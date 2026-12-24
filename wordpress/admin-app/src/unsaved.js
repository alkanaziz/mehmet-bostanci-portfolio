import { useEffect, useState } from "./react.js";

// Texts that are open with changes. Leaving the page or the browser asks first.
const open = new Set();
const listeners = new Set();
const tell = () => listeners.forEach((fn) => fn(open.size > 0));

export function setUnsaved(key, value) {
  if (value === open.has(key)) return;
  if (value) open.add(key);
  else open.delete(key);
  tell();
}
export const hasUnsaved = () => open.size > 0;
export function forgetUnsaved() {
  open.clear();
  tell();
}
export function useUnsaved() {
  const [value, setValue] = useState(hasUnsaved);
  useEffect(() => (listeners.add(setValue), () => listeners.delete(setValue)), []);
  return value;
}

window.addEventListener("beforeunload", (e) => hasUnsaved() && e.preventDefault());
