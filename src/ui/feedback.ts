import { useSyncExternalStore } from "react";

/**
 * Sesli ve dokunsal geri bildirim. Sesler dosyasız, Web Audio ile üretilir: kısa,
 * kısık, yumuşak çan tınıları. iOS'ta "ambient" ses oturumu kullanılır; böylece
 * sessiz modda çalmaz ve arka plandaki müziği durdurmaz. Titreşim yalnızca
 * destekleyen cihazlarda (Android); iOS Safari web'e titreşim vermez.
 */
export type FeedbackKind = "success" | "remove" | "warn" | "celebrate" | "error" | "tick" | "tap";

type Note = { f: number; at: number };
type Sound = { notes: Note[]; dur: number; gain: number };

// Notalar pentatonik; aralıklar yumuşak (beşli, dörtlü). Kazanç düşük tutuldu.
const SOUNDS: Partial<Record<FeedbackKind, Sound>> = {
  success: { notes: [{ f: 659.25, at: 0 }, { f: 987.77, at: 0.07 }], dur: 0.34, gain: 0.07 },
  remove: { notes: [{ f: 587.33, at: 0 }, { f: 440, at: 0.08 }], dur: 0.3, gain: 0.05 },
  warn: { notes: [{ f: 587.33, at: 0 }, { f: 493.88, at: 0.14 }], dur: 0.45, gain: 0.065 },
  celebrate: {
    notes: [
      { f: 523.25, at: 0 },
      { f: 659.25, at: 0.08 },
      { f: 783.99, at: 0.16 },
      { f: 1046.5, at: 0.26 },
    ],
    dur: 0.55,
    gain: 0.06,
  },
  error: { notes: [{ f: 293.66, at: 0 }, { f: 261.63, at: 0.09 }], dur: 0.22, gain: 0.05 },
  tick: { notes: [{ f: 1318.5, at: 0 }], dur: 0.09, gain: 0.03 },
};

const VIBRATION: Record<FeedbackKind, number | number[]> = {
  success: 12,
  remove: 10,
  warn: [18, 70, 18],
  celebrate: [14, 50, 14, 50, 28],
  error: [28, 45, 28],
  tick: 6,
  tap: 5,
};

// --- Tercihler (cihazda saklanır, varsayılan açık) ---

const SOUND_KEY = "finans:sound";
const HAPTICS_KEY = "finans:haptics";
const listeners = new Set<() => void>();

function readFlag(key: string): boolean {
  try {
    return localStorage.getItem(key) !== "0";
  } catch {
    return true;
  }
}

function writeFlag(key: string, on: boolean) {
  try {
    localStorage.setItem(key, on ? "1" : "0");
  } catch {
    /* depolama kapalı olabilir */
  }
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export const canVibrate = typeof navigator !== "undefined" && typeof navigator.vibrate === "function";

export function useFeedbackPrefs() {
  const sound = useSyncExternalStore(subscribe, () => readFlag(SOUND_KEY), () => true);
  const haptics = useSyncExternalStore(subscribe, () => readFlag(HAPTICS_KEY), () => true);
  return {
    sound,
    haptics,
    setSound: (on: boolean) => {
      writeFlag(SOUND_KEY, on);
      if (on) feedback("success");
    },
    setHaptics: (on: boolean) => {
      writeFlag(HAPTICS_KEY, on);
      if (on) feedback("success");
    },
  };
}

// --- Ses motoru ---

let ctx: AudioContext | null = null;
let out: AudioNode | null = null;

function audio(): AudioContext | null {
  if (ctx) return ctx;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  try {
    ctx = new AC();
  } catch {
    return null;
  }
  // Tizliği yumuşatan alçak geçiren süzgeç; tüm sesler bundan geçer.
  const lp = ctx.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 2800;
  lp.connect(ctx.destination);
  out = lp;
  return ctx;
}

/** İlk dokunuşta ses bağlamını açar; tarayıcılar sesi ancak bir dokunuştan sonra izin verir. */
export function installFeedback() {
  const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
  if (session) {
    try {
      session.type = "ambient";
    } catch {
      /* desteklenmiyor */
    }
  }
  const unlock = () => {
    if (!readFlag(SOUND_KEY)) return;
    const c = audio();
    if (c && c.state !== "running") void c.resume();
  };
  window.addEventListener("pointerdown", unlock, { passive: true });
  window.addEventListener("keydown", unlock);
  // Uygulama arka plana geçince bağlamı uyut; pil ve ses oturumu için.
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && ctx?.state === "running") void ctx.suspend();
  });
}

function bell(c: AudioContext, f: number, t: number, dur: number, gain: number) {
  const env = c.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(gain, t + 0.012);
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  env.connect(out!);
  // Temel ton + kısık bir üst ses: çan benzeri, sert olmayan tını.
  for (const [mult, level] of [
    [1, 1],
    [2, 0.12],
  ] as const) {
    const o = c.createOscillator();
    o.type = "sine";
    o.frequency.value = f * mult;
    if (level === 1) o.connect(env);
    else {
      const g = c.createGain();
      g.gain.value = level;
      o.connect(g).connect(env);
    }
    o.start(t);
    o.stop(t + dur + 0.05);
  }
}

const last = new Map<FeedbackKind, number>();

/** Bir olayın sesini çalar ve/veya titreşimini verir; tercihlere uyar, hiç hata fırlatmaz. */
export function feedback(kind: FeedbackKind) {
  const now = performance.now();
  // Aynı geri bildirim üst üste binmesin; tuş titreşimi hızlı yazmaya yetişsin.
  if (now - (last.get(kind) ?? -1e9) < (kind === "tap" ? 30 : 120)) return;
  last.set(kind, now);
  try {
    if (canVibrate && readFlag(HAPTICS_KEY)) navigator.vibrate(VIBRATION[kind]);
  } catch {
    /* yok say */
  }
  const sound = SOUNDS[kind];
  if (!sound || !readFlag(SOUND_KEY) || document.hidden) return;
  try {
    const c = audio();
    if (!c) return;
    if (c.state !== "running") void c.resume();
    const t0 = c.currentTime + 0.01;
    for (const n of sound.notes) bell(c, n.f, t0 + n.at, sound.dur, sound.gain);
  } catch {
    /* ses yoksa sessiz geç */
  }
}
