// Small text helpers shared by the rules and the screens.

export const normalize = (s) =>
  String(s || '')
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^\p{L}\p{N}&]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

// "a", "a and b", "a, b and c"
export const joinAnd = (parts) => (parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts.join(''));

export const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// An entry that comes once a month like a bill but isn't one: offer to set it up (one at a time).
export const ordinal = (n) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`;
