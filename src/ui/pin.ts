/**
 * PIN'in saklanması ve denetimi. PIN'in kendisi hiçbir yerde tutulmaz: rastgele tuzla
 * PBKDF2-SHA256'dan geçirilmiş özeti saklanır. Sunucu yok; bu bir uygulama kilididir
 * (telefonu başkasına verince ya da yandan bakılınca veriler görünmesin), şifreleme değil.
 */

export const PIN_ITERATIONS = 150_000;
export const PIN_LENGTHS = [4, 6] as const;
export type PinLength = (typeof PIN_LENGTHS)[number];

export type PinRecord = { salt: string; hash: string; iterations: number; length: PinLength };

const toB64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export const isPin = (pin: string, length: PinLength) => pin.length === length && /^\d+$/.test(pin);

async function derive(pin: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations }, key, 256);
  return new Uint8Array(bits);
}

export async function createPinRecord(pin: string, length: PinLength, iterations = PIN_ITERATIONS): Promise<PinRecord> {
  if (!isPin(pin, length)) throw new Error("PIN yalnızca rakamlardan oluşmalı");
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return { salt: toB64(salt), hash: toB64(await derive(pin, salt, iterations)), iterations, length };
}

export async function checkPin(pin: string, record: PinRecord): Promise<boolean> {
  if (!isPin(pin, record.length)) return false;
  const got = await derive(pin, fromB64(record.salt), record.iterations);
  const want = fromB64(record.hash);
  if (got.length !== want.length) return false;
  // Sabit süreli karşılaştırma.
  let diff = 0;
  for (let i = 0; i < got.length; i++) diff |= got[i]! ^ want[i]!;
  return diff === 0;
}

/**
 * Art arda yanlış denemeden sonra bekleme: ilk 4 yanlış serbest, 5.'de 30 sn; sonra her
 * 5 yanlışta iki katı (en çok 15 dk). Sayaç cihazda tutulur, sayfayı yenilemek sıfırlamaz.
 */
export function lockoutMs(fails: number): number {
  if (fails < 5) return 0;
  const step = Math.floor((fails - 5) / 5);
  return Math.min(30_000 * 2 ** step, 15 * 60_000);
}

export { fromB64, toB64 };
