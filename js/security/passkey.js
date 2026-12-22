// Helpers for the Face ID or Touch ID passkey.
import { fromB64, toB64 } from './pin.js';

// Face ID: a passkey made on this phone and kept with the PIN record. Unlocking asks the phone to check
// your face (user verification required), then confirms the answer is for this challenge, this page and
// this passkey. With no server nothing checks the signature, which suits a lock that keeps out a glance.
// The PIN always works too, and Forgot? removes both.
// What the phone calls it. iPhones with a home button (SE) have Touch ID. Those are the ones with a 16:9 screen;
// the shape is used because Display Zoom changes the size. An iPad says "Macintosh" and could have either.
export const bioName = (() => {
  const ua = navigator.userAgent;
  const ipad = /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  if (/iPhone|iPod/.test(ua)) return Math.max(screen.width, screen.height) / Math.min(screen.width, screen.height) > 2 ? 'Face ID' : 'Touch ID';
  if (ipad) return 'Face ID or Touch ID';
  if (/Macintosh/.test(ua)) return 'Touch ID';
  return 'your fingerprint or face';
})();
export const BioName = bioName[0].toUpperCase() + bioName.slice(1);

export const b64u = (bytes) => toB64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const fromB64u = (str) => {
  const t = str.replace(/-/g, '+').replace(/_/g, '/');
  return fromB64(t + '='.repeat((4 - (t.length % 4)) % 4));
};

export function clientOk(resp, type, challenge) {
  try {
    const cd = JSON.parse(new TextDecoder().decode(resp.clientDataJSON));
    return cd.type === type && cd.challenge === b64u(challenge) && cd.origin === location.origin;
  } catch (err) {
    return false;
  }
}
