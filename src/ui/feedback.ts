import { useSyncExternalStore } from "react";

/**
 * Sesli ve dokunsal geri bildirim. Sesler dosyasız, Web Audio ile üretilir: kısa,
 * kısık, yumuşak çan tınıları. iOS'ta "ambient" ses oturumu kullanılır; böylece
 * sessiz modda çalmaz ve arka plandaki müziği durdurmaz. Titreşim yalnızca
 * destekleyen cihazlarda (Android); iOS Safari web'e titreşim vermez.
 */
export type FeedbackKind =
  | "success"
  | "remove"
  | "warn"
  | "celebrate"
  | "error"
  | "tick"
  | "tap"
  /** Fiş: termal yazıcının bir adımlık kâğıt ilerletmesi. */
  | "print"
  /** Fiş: kâğıt kesicinin kuru "çıt"ı. */
  | "cut"
  /** Fiş: kâğıt geri çekilirken hafif sürtünme. */
  | "whoosh";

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
  print: 7,
  cut: 14,
  whoosh: 0,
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

function bell(c: BaseAudioContext, f: number, t: number, dur: number, gain: number, dest: AudioNode) {
  const env = c.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(gain, t + 0.012);
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  env.connect(dest);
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

// --- Fiş efektleri: dosyasız, yumuşak sinüs tonları (geri çekilmede boğuk hava sesi) ---

const noiseCache = new WeakMap<BaseAudioContext, AudioBuffer>();

/** 1 sn beyaz gürültü; bağlam başına bir kez üretilir. */
function noise(c: BaseAudioContext): AudioBuffer {
  let buf = noiseCache.get(c);
  if (buf) return buf;
  buf = c.createBuffer(1, c.sampleRate, c.sampleRate);
  const data = buf.getChannelData(0);
  // Sabit tohumlu üreteç: her seferinde aynı tını.
  let seed = 22222;
  for (let i = 0; i < data.length; i++) {
    seed = (seed * 16807) % 2147483647;
    data[i] = (seed / 2147483647) * 2 - 1;
  }
  noiseCache.set(c, buf);
  return buf;
}

function noiseSource(c: BaseAudioContext, t: number, dur: number, offset = 0): AudioBufferSourceNode {
  const src = c.createBufferSource();
  src.buffer = noise(c);
  src.start(t, offset, dur + 0.05);
  return src;
}

/**
 * Yumuşak "pıt": saf sinüs, yavaş giriş, perdesi hafifçe düşer. Gürültü ve üst ses yok;
 * telefon hoparlöründe bile cızırtı vermez.
 */
function softPop(c: BaseAudioContext, dest: AudioNode, t: number, f: number, peak: number, decay: number) {
  const o = c.createOscillator();
  o.type = "sine";
  o.frequency.setValueAtTime(f, t);
  o.frequency.exponentialRampToValueAtTime(f * 0.82, t + decay);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
  o.connect(g).connect(dest);
  o.start(t);
  o.stop(t + decay + 0.05);
}

/**
 * Yazıcının bir adımı: kısık, yumuşak bir "pıt". Kâğıt hışırtısı ve motor sesi denendi,
 * telefonda sert duyuldu; yerine yalnızca yuvarlak bir ton.
 */
function printStep(c: BaseAudioContext, dest: AudioNode, t: number, volume: number) {
  softPop(c, dest, t, 520, 0.03 * volume, 0.11);
}

/** Kesici: iki yumuşak, tok "tık" (alçalan iki ton). */
function cutter(c: BaseAudioContext, dest: AudioNode, t: number, volume: number) {
  softPop(c, dest, t, 440, 0.035 * volume, 0.12);
  softPop(c, dest, t + 0.07, 330, 0.025 * volume, 0.14);
}

/** Kâğıdın geri çekilmesi: çok kısık, boğuk bir hava sesi; tizi kesik. */
function whoosh(c: BaseAudioContext, dest: AudioNode, t: number, volume: number) {
  const dur = 0.26;
  const bp = c.createBiquadFilter();
  bp.type = "bandpass";
  bp.Q.value = 0.7;
  bp.frequency.setValueAtTime(350, t);
  bp.frequency.exponentialRampToValueAtTime(900, t + dur);
  const lp = c.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 1200;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(0.06 * volume, t + dur * 0.5);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  noiseSource(c, t, dur, 0.6).connect(bp).connect(lp).connect(g).connect(dest);
}

type Fx = (c: BaseAudioContext, dest: AudioNode, t: number, volume: number) => void;
const FX: Partial<Record<FeedbackKind, Fx>> = { print: printStep, cut: cutter, whoosh };

/**
 * Bir sesi verilen bağlama çizer. Çanlar `bellOut`'tan (yumuşatma süzgeci) geçer; gürültülü
 * fiş efektleri doğrudan çıkışa gider, yoksa kâğıt hışırtısının tizi kesilir. Dinleme dosyası
 * üretmek için `OfflineAudioContext` ile de çalışır.
 */
export function renderSound(c: BaseAudioContext, kind: FeedbackKind, t: number, volume = 1, bellOut: AudioNode = c.destination) {
  const fx = FX[kind];
  if (fx) return fx(c, c.destination, t, volume);
  const sound = SOUNDS[kind];
  if (!sound) return;
  for (const n of sound.notes) bell(c, n.f, t + n.at, sound.dur, sound.gain * volume, bellOut);
}

const last = new Map<FeedbackKind, number>();

/**
 * Bir olayın sesini çalar ve/veya titreşimini verir; tercihlere uyar, hiç hata fırlatmaz.
 * `volume` sesi kısar ya da açar (1 = olağan).
 */
export function feedback(kind: FeedbackKind, volume = 1) {
  const now = performance.now();
  // Aynı geri bildirim üst üste binmesin; tuş titreşimi hızlı yazmaya yetişsin.
  if (now - (last.get(kind) ?? -1e9) < (kind === "tap" ? 30 : 120)) return;
  last.set(kind, now);
  try {
    if (canVibrate && readFlag(HAPTICS_KEY) && VIBRATION[kind]) navigator.vibrate(VIBRATION[kind]);
  } catch {
    /* yok say */
  }
  if (!(SOUNDS[kind] || FX[kind]) || !readFlag(SOUND_KEY) || document.hidden) return;
  try {
    const c = audio();
    if (!c) return;
    if (c.state !== "running") void c.resume();
    const t0 = c.currentTime + 0.01;
    renderSound(c, kind, t0, volume, out!);
  } catch {
    /* ses yoksa sessiz geç */
  }
}
