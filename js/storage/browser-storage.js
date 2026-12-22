// The only place that touches localStorage. Reading `window.localStorage` can itself throw, so it is looked up each time.
export const area = () => window.localStorage;

// Null when the key isn't there, and also when storage can't be read: the ledger store tells those apart itself.
export function read(key) {
  try {
    return area().getItem(key);
  } catch (err) {
    return null;
  }
}
export function write(key, value) {
  try {
    area().setItem(key, value);
    return true;
  } catch (err) {
    return false;
  }
}
export function forget(keys) {
  try {
    for (const k of keys) area().removeItem(k);
    return true;
  } catch (err) {
    return false;
  }
}
export const parseJSON = (raw) => {
  try {
    return raw == null ? undefined : JSON.parse(raw);
  } catch (err) {
    return undefined;
  }
};
