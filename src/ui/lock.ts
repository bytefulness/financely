import { useSyncExternalStore } from "react";
import { checkPin, createPinRecord, fromB64, lockoutMs, toB64, type PinLength, type PinRecord } from "./pin";

/**
 * Uygulama kilidi: açılışta ve uygulama bir süre arka planda kaldıktan sonra PIN (ya da
 * Face ID / parmak izi) sorar. Ayarlar cihazda (localStorage) tutulur; veriler şifrelenmez.
 *
 * Face ID için WebAuthn kullanılır: cihazın kendi doğrulayıcısında bu siteye bağlı bir anahtar
 * oluşturulur, açarken kullanıcıyı doğrulaması (yüz/parmak izi ya da cihaz kodu) istenir.
 * Sunucu olmadığından imza doğrulanmaz; yalnızca doğrulamanın yapıldığı (UV bayrağı) denetlenir.
 */

const KEY = "finans:lock";
const FAILS_KEY = "finans:lockFails";

export type LockSettings = PinRecord & {
  /** Arka planda bu kadar saniye kalınca kilitlenir; 0 = hemen. */
  delay: number;
  /** Face ID anahtarının kimliği (base64); yoksa yalnızca PIN. */
  credentialId?: string;
};

export const LOCK_DELAYS = [0, 60, 300, 900] as const;

function read(): LockSettings | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as LockSettings) : null;
  } catch {
    return null;
  }
}

// --- Durum: ayarlar ve kilitli mi ---

const listeners = new Set<() => void>();
let settings = read();
/** Kilit açıksa uygulama kilitli başlar. */
let locked = settings !== null;
let snapshot = { settings, locked };

function emit() {
  snapshot = { settings, locked };
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function useLock() {
  return useSyncExternalStore(subscribe, () => snapshot, () => snapshot);
}

function save(next: LockSettings | null) {
  settings = next;
  try {
    if (next) localStorage.setItem(KEY, JSON.stringify(next));
    else localStorage.removeItem(KEY);
  } catch {
    /* depolama kapalı olabilir */
  }
  emit();
}

export function lockNow() {
  if (!settings || locked) return;
  locked = true;
  emit();
}

function unlock() {
  locked = false;
  resetFails();
  emit();
}

// --- PIN ---

type Fails = { count: number; until: number };

function readFails(): Fails {
  try {
    const raw = localStorage.getItem(FAILS_KEY);
    return raw ? (JSON.parse(raw) as Fails) : { count: 0, until: 0 };
  } catch {
    return { count: 0, until: 0 };
  }
}

function resetFails() {
  try {
    localStorage.removeItem(FAILS_KEY);
  } catch {
    /* yok say */
  }
}

/** Yanlış denemeler yüzünden beklenmesi gereken süre (ms); 0 ise denenebilir. */
export function waitMs(now = Date.now()): number {
  return Math.max(0, readFails().until - now);
}

export type PinResult = { ok: true } | { ok: false; wait: number };

/** Kilit ekranında PIN denemesi. Doğruysa kilit açılır. */
export async function tryPin(pin: string): Promise<PinResult> {
  if (!settings) return { ok: true };
  const wait = waitMs();
  if (wait > 0) return { ok: false, wait };
  if (await checkPin(pin, settings)) {
    unlock();
    return { ok: true };
  }
  const count = readFails().count + 1;
  const until = Date.now() + lockoutMs(count);
  try {
    localStorage.setItem(FAILS_KEY, JSON.stringify({ count, until }));
  } catch {
    /* yok say */
  }
  return { ok: false, wait: lockoutMs(count) };
}

/** Ayarlarda: kilidi kapatmak ya da PIN'i değiştirmek için mevcut PIN. Kilidi açmaz. */
export async function verifyPin(pin: string): Promise<boolean> {
  return settings ? checkPin(pin, settings) : false;
}

/** Yeni PIN (ilk kurulum ya da değiştirme). Gecikme ve Face ID ayarı korunur. */
export async function setPin(pin: string, length: PinLength) {
  const record = await createPinRecord(pin, length);
  save({ delay: settings?.delay ?? 60, credentialId: settings?.credentialId, ...record });
  resetFails();
  if (locked) unlock();
}

export function setDelay(delay: number) {
  if (settings) save({ ...settings, delay });
}

export function disableLock() {
  save(null);
  locked = false;
  resetFails();
  emit();
}

// --- Face ID / parmak izi (WebAuthn) ---

/** Cihazda kullanıcıyı doğrulayan bir doğrulayıcı (Face ID, Touch ID, parmak izi) var mı? */
export async function biometricAvailable(): Promise<boolean> {
  try {
    return typeof PublicKeyCredential !== "undefined" && (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable());
  } catch {
    return false;
  }
}

/** iPhone/iPad'de "Face ID", diğerlerinde genel ad. */
export function biometricName(): string {
  const ua = typeof navigator === "undefined" ? "" : navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "Face ID";
  if (/Macintosh/.test(ua)) return "Touch ID";
  return "Parmak izi";
}

const challenge = () => crypto.getRandomValues(new Uint8Array(32));

/** Face ID'yi açar: cihazda anahtar oluşturur (kullanıcı doğrulaması ister). */
export async function enableBiometric(): Promise<boolean> {
  if (!settings) return false;
  try {
    const cred = (await navigator.credentials.create({
      publicKey: {
        challenge: challenge(),
        rp: { name: "Finans" },
        user: { id: crypto.getRandomValues(new Uint8Array(16)), name: "finans", displayName: "Finans" },
        pubKeyCredParams: [
          { type: "public-key", alg: -7 },
          { type: "public-key", alg: -257 },
        ],
        authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required", residentKey: "discouraged" },
        attestation: "none",
        timeout: 60_000,
      },
    })) as PublicKeyCredential | null;
    if (!cred) return false;
    save({ ...settings, credentialId: toB64(new Uint8Array(cred.rawId)) });
    return true;
  } catch {
    return false;
  }
}

export function disableBiometric() {
  if (settings) save({ ...settings, credentialId: undefined });
}

/** Kullanıcıyı Face ID ile doğrular. `unlock` ise kilidi de açar. İptal ya da hata: false. */
export async function verifyBiometric({ unlock: open = true } = {}): Promise<boolean> {
  const id = settings?.credentialId;
  if (!id) return false;
  try {
    const cred = (await navigator.credentials.get({
      publicKey: {
        challenge: challenge(),
        allowCredentials: [{ type: "public-key", id: fromB64(id), transports: ["internal"] }],
        userVerification: "required",
        timeout: 60_000,
      },
    })) as PublicKeyCredential | null;
    const data = cred && new Uint8Array((cred.response as AuthenticatorAssertionResponse).authenticatorData);
    // Bayrak baytı (33.): 0x04 = kullanıcı doğrulandı.
    if (!data || data.length < 33 || (data[32]! & 0x04) === 0) return false;
    if (open) unlock();
    return true;
  } catch {
    return false;
  }
}

// --- Otomatik kilit ---

/** Uygulama `delay` saniyeden uzun arka planda kalırsa dönüşte kilitler. */
export function installAutoLock() {
  let hiddenAt = 0;
  document.addEventListener("visibilitychange", () => {
    if (!settings) return;
    if (document.hidden) {
      hiddenAt = Date.now();
      // "Hemen": uygulama değiştiricide içerik görünmesin diye arka plana geçerken kilitle.
      if (settings.delay === 0) lockNow();
    } else if (hiddenAt && Date.now() - hiddenAt >= settings.delay * 1000) {
      lockNow();
    }
  });
}
