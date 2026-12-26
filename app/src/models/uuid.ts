/** Ids made on the phone. The backend takes a UUID chosen by the app for pantry items and list items. */

/** A random version 4 UUID. Not for secrets: only so that two items do not share an id. */
export function uuidV4(random: () => number = Math.random): string {
  const hex = (n: number) => Array.from({ length: n }, () => Math.floor(random() * 16).toString(16)).join('');
  const variant = (8 + Math.floor(random() * 4)).toString(16);
  return `${hex(8)}-${hex(4)}-4${hex(3)}-${variant}${hex(3)}-${hex(12)}`;
}

function sha1(bytes: number[]): number[] {
  const rotl = (x: number, n: number) => ((x << n) | (x >>> (32 - n))) >>> 0;
  const h = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0];
  const padded = [...bytes, 0x80];
  while (padded.length % 64 !== 56) padded.push(0);
  const bits = bytes.length * 8;
  for (let i = 7; i >= 0; i--) padded.push(i >= 4 ? 0 : (bits >>> (i * 8)) & 0xff);
  for (let chunk = 0; chunk < padded.length; chunk += 64) {
    const w: number[] = [];
    for (let i = 0; i < 16; i++) {
      const j = chunk + i * 4;
      w.push(((padded[j] << 24) | (padded[j + 1] << 16) | (padded[j + 2] << 8) | padded[j + 3]) >>> 0);
    }
    for (let i = 16; i < 80; i++) w.push(rotl(w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 1));
    let [a, b, c, d, e] = h;
    for (let i = 0; i < 80; i++) {
      const [f, k] =
        i < 20
          ? [(b & c) | (~b & d), 0x5a827999]
          : i < 40
            ? [b ^ c ^ d, 0x6ed9eba1]
            : i < 60
              ? [(b & c) | (b & d) | (c & d), 0x8f1bbcdc]
              : [b ^ c ^ d, 0xca62c1d6];
      const temp = (rotl(a, 5) + (f >>> 0) + e + k + w[i]) >>> 0;
      e = d;
      d = c;
      c = rotl(b, 30);
      b = a;
      a = temp;
    }
    h[0] = (h[0] + a) >>> 0;
    h[1] = (h[1] + b) >>> 0;
    h[2] = (h[2] + c) >>> 0;
    h[3] = (h[3] + d) >>> 0;
    h[4] = (h[4] + e) >>> 0;
  }
  return h.flatMap((x) => [(x >>> 24) & 0xff, (x >>> 16) & 0xff, (x >>> 8) & 0xff, x & 0xff]);
}

const utf8 = (text: string): number[] => Array.from(unescape(encodeURIComponent(text)), (ch) => ch.charCodeAt(0));
const parseUuid = (uuid: string): number[] => (uuid.replace(/-/g, '').match(/../g) ?? []).map((h) => parseInt(h, 16));

/** A version 5 UUID: the same name in the same namespace always gives the same one. */
export function uuidV5(name: string, namespace: string): string {
  const hash = sha1([...parseUuid(namespace), ...utf8(name)]).slice(0, 16);
  hash[6] = (hash[6] & 0x0f) | 0x50;
  hash[8] = (hash[8] & 0x3f) | 0x80;
  const hex = hash.map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Namespace for the pantry item made from a shopping list item. */
export const PANTRY_FROM_LIST_NAMESPACE = 'b6f0a8e2-3c1d-5e7a-9f40-2d8c6a1b7e53';
export const pantryIdForListItem = (listItemId: string) => uuidV5(listItemId, PANTRY_FROM_LIST_NAMESPACE);
