// The only place that touches localStorage.

export const storage = { ok: true };

export function read(key) {
  try {
    const v = localStorage.getItem(key);
    storage.ok = true;
    return v;
  } catch (err) {
    storage.ok = false;
    return null;
  }
}
export function write(key, value) {
  try {
    localStorage.setItem(key, value);
    storage.ok = true;
  } catch (err) {
    storage.ok = false;
  }
  return storage.ok;
}
export function forget(keys) {
  try {
    keys.forEach((k) => localStorage.removeItem(k));
  } catch (err) {
    storage.ok = false;
  }
}
export const parseJSON = (raw) => {
  try {
    return raw == null ? undefined : JSON.parse(raw);
  } catch (err) {
    return undefined;
  }
};
