const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/* eslint-disable no-bitwise */
export function base64ToUint8Array(base64: string): Uint8Array {
  const sanitized = base64.replace(/[^A-Za-z0-9+/=]/g, '');
  const paddingLength = sanitized.endsWith('==') ? 2 : sanitized.endsWith('=') ? 1 : 0;
  const byteLength = (sanitized.length * 3) / 4 - paddingLength;
  const bytes = new Uint8Array(byteLength);

  let byteIndex = 0;
  for (let i = 0; i < sanitized.length; i += 4) {
    const c1 = BASE64_CHARS.indexOf(sanitized[i]);
    const c2 = BASE64_CHARS.indexOf(sanitized[i + 1]);
    const c3 = sanitized[i + 2] === '=' ? 0 : BASE64_CHARS.indexOf(sanitized[i + 2]);
    const c4 = sanitized[i + 3] === '=' ? 0 : BASE64_CHARS.indexOf(sanitized[i + 3]);

    const triplet = (c1 << 18) | (c2 << 12) | (c3 << 6) | c4;
    if (byteIndex < byteLength) {
      bytes[byteIndex++] = (triplet >> 16) & 0xff;
    }
    if (byteIndex < byteLength) {
      bytes[byteIndex++] = (triplet >> 8) & 0xff;
    }
    if (byteIndex < byteLength) {
      bytes[byteIndex++] = triplet & 0xff;
    }
  }
  return bytes;
}

export function uint8ArrayToBase64(bytes: Uint8Array): string {
  let result = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b1 = bytes[i];
    const hasB2 = i + 1 < bytes.length;
    const hasB3 = i + 2 < bytes.length;
    const b2 = hasB2 ? bytes[i + 1] : 0;
    const b3 = hasB3 ? bytes[i + 2] : 0;

    const triplet = (b1 << 16) | (b2 << 8) | b3;
    result += BASE64_CHARS[(triplet >> 18) & 0x3f];
    result += BASE64_CHARS[(triplet >> 12) & 0x3f];
    result += hasB2 ? BASE64_CHARS[(triplet >> 6) & 0x3f] : '=';
    result += hasB3 ? BASE64_CHARS[triplet & 0x3f] : '=';
  }
  return result;
}
/* eslint-enable no-bitwise */
