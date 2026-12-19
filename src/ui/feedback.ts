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

// --- Fiş yazıcısı efektleri: dosyasız, gürültü + süzgeç + motor titreşimi ---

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

/** Zarf: hızlı yükselir, `hold` boyunca kalır, `release` içinde söner. */
function envelope(c: BaseAudioContext, t: number, peak: number, attack: number, hold: number, release: number): GainNode {
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + attack);
  g.gain.setValueAtTime(peak, t + attack + hold);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + hold + release);
  return g;
}

/**
 * Termal yazıcının bir adımı (~0,15 sn): kâğıdın kafa üstünden geçerken çıkardığı
 * yumuşak hışırtı (alçak merkezli bant geçiren gürültü), step motorun ~70 Hz'lik itişleriyle
 * hafifçe dalgalanır; altta motorun kısık, yuvarlak uğultusu. Kenarlar yumuşak (sinüs
 * dalgalanma, yavaş giriş/çıkış), tiz 2,4 kHz'de kesilir: kulağı tırmalamaz.
 */
function printStep(c: BaseAudioContext, dest: AudioNode, t: number, volume: number) {
  const dur = 0.15;
  // Kâğıt hışırtısı: alçak merkez, geniş bant, üstte tiz süzgeci.
  const bp = c.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = 1500;
  bp.Q.value = 0.6;
  const lp = c.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 2400;
  lp.Q.value = 0.5;
  const hiss = envelope(c, t, 0.075 * volume, 0.025, dur - 0.07, 0.06);
  // Step motor: hışırtı 70 Hz'de yumuşakça dalgalanır (kare değil sinüs; vızıltı yok).
  const am = c.createGain();
  am.gain.value = 0.75;
  const lfo = c.createOscillator();
  lfo.type = "sine";
  lfo.frequency.setValueAtTime(64, t);
  lfo.frequency.linearRampToValueAtTime(74, t + dur);
  const depth = c.createGain();
  depth.gain.value = 0.25;
  lfo.connect(depth).connect(am.gain);
  noiseSource(c, t, dur, Math.random() * 0.5).connect(bp).connect(lp).connect(am).connect(hiss).connect(dest);
  lfo.start(t);
  lfo.stop(t + dur + 0.05);
  // Motor uğultusu: üçgen dalga, alçak süzgeç; testere dişinin cızırtısı yok.
  const motor = c.createOscillator();
  motor.type = "triangle";
  motor.frequency.setValueAtTime(140, t);
  motor.frequency.linearRampToValueAtTime(150, t + dur);
  const mlp = c.createBiquadFilter();
  mlp.type = "lowpass";
  mlp.frequency.value = 320;
  const hum = envelope(c, t, 0.03 * volume, 0.025, dur - 0.07, 0.06);
  motor.connect(mlp).connect(hum).connect(dest);
  motor.start(t);
  motor.stop(t + dur + 0.05);
}

/** Kesici: iki kısa, yumuşak tıkırtı ("tık-tık") ve altında küçük, tok bir vuruş. */
function cutter(c: BaseAudioContext, dest: AudioNode, t: number, volume: number) {
  for (const [at, peak] of [
    [0, 0.045],
    [0.032, 0.03],
  ] as const) {
    // Tiz değil orta bant: kuru "çıt" yerine yumuşak "tık".
    const bp = c.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 1300;
    bp.Q.value = 0.8;
    const g = envelope(c, t + at, peak * volume, 0.004, 0.003, 0.035);
    noiseSource(c, t + at, 0.05, 0.3).connect(bp).connect(g).connect(dest);
  }
  const knock = c.createOscillator();
  knock.type = "sine";
  knock.frequency.setValueAtTime(320, t);
  knock.frequency.exponentialRampToValueAtTime(140, t + 0.06);
  const kg = envelope(c, t, 0.04 * volume, 0.005, 0, 0.08);
  knock.connect(kg).connect(dest);
  knock.start(t);
  knock.stop(t + 0.12);
}

/** Kâğıdın geri çekilmesi: süzgeci yükselen kısa, yumuşak bir hışırtı. */
function whoosh(c: BaseAudioContext, dest: AudioNode, t: number, volume: number) {
  const dur = 0.26;
  const bp = c.createBiquadFilter();
  bp.type = "bandpass";
  bp.Q.value = 1.2;
  bp.frequency.setValueAtTime(500, t);
  bp.frequency.exponentialRampToValueAtTime(2000, t + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(0.1 * volume, t + dur * 0.45);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  noiseSource(c, t, dur, 0.6).connect(bp).connect(g).connect(dest);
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
