// Ukládá se jen otisk hesla (PBKDF2-SHA-256), samotné heslo nikde.
export const ITERATIONS = 100000, MIN = 10, MAX = 200;
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join(''), bytes = (s) => Uint8Array.from(s.match(/../g), (x) => parseInt(x, 16));
export async function hashPassword(password, salt = hex(crypto.getRandomValues(new Uint8Array(16))), iterations = ITERATIONS) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password.normalize('NFC')), 'PBKDF2', false, ['deriveBits']);
  return { salt, iterations, hash: hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: bytes(salt), iterations }, key, 256)) };
}
