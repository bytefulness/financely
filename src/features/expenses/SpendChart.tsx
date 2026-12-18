import { useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import type { Day } from "../../domain/dates";
import { projectWeeks, type SpendBucket } from "../../domain/expenses";
import { relativeDay, shortDate } from "../../domain/format";
import { feedback } from "../../ui/feedback";
import { useMoney } from "../../ui/privacy";

const ACCENT = "#6C4CF5";
const GRID = "#EFEDF5";
const H = 136;
const TOP = 34; // çizim alanının üstü (etiket hapı bunun üstünde)
const BASE = 112; // sıfır çizgisi
const PEAK_Y = 44; // en yüksek değerin yüksekliği
const PAD = 20;

/** Kapsayıcının genişliği; SVG metinleri ölçeklenmesin diye viewBox yerine gerçek genişlik. */
function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(318);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => e && setW(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/** Noktalardan yumuşak, aşmayan eğri (monoton kübik, Fritsch–Carlson). */
function curve(pts: readonly { x: number; y: number }[]): string {
  const n = pts.length;
  if (n === 0) return "";
  if (n === 1) return `M${pts[0]!.x} ${pts[0]!.y}`;
  const d = pts.slice(1).map((p, i) => (p.y - pts[i]!.y) / (p.x - pts[i]!.x));
  // İç noktalarda eğimler aynı yöndeyse sınırlı ortalama, değilse düz (tepe/dip aşılmaz).
  const inner = pts.map((_, i) => {
    if (i === 0 || i === n - 1) return 0;
    const a = d[i - 1]!;
    const b = d[i]!;
    return (Math.sign(a) + Math.sign(b)) * Math.min(Math.abs(a), Math.abs(b), 0.25 * Math.abs(a + b));
  });
  const m = inner.map((t, i) =>
    i === 0 ? (n > 2 ? (3 * d[0]! - inner[1]!) / 2 : d[0]!) : i === n - 1 ? (n > 2 ? (3 * d[n - 2]! - inner[n - 2]!) / 2 : d[n - 2]!) : t,
  );
  let path = `M${pts[0]!.x} ${pts[0]!.y}`;
  for (let i = 1; i < n; i++) {
    const p = pts[i - 1]!;
    const q = pts[i]!;
    const h = (q.x - p.x) / 3;
    path += ` C${p.x + h} ${p.y + m[i - 1]! * h} ${q.x - h} ${q.y - m[i]! * h} ${q.x} ${q.y}`;
  }
  return path;
}

/** "8–14 Ara"; ay değişiyorsa "29 Ara–4 Oca". */
function weekRange(from: Day, to: Day): string {
  return from.slice(0, 7) === to.slice(0, 7) ? `${Number(from.slice(8))}–${shortDate(to)}` : `${shortDate(from)}–${shortDate(to)}`;
}

export type ChartView = "day" | "week" | "month";

const NOUN: Record<ChartView, string> = { day: "gün", week: "hafta", month: "ay" };
const TITLE: Record<ChartView, string> = { day: "Günlük", week: "Haftalık", month: "Aylık" };

/** Günlükte yalnızca 1., 8., 15., … günlerin etiketi (ve ızgara çizgisi) çizilir; 30 etiket sığmaz. */
const DAY_LABEL_EVERY = 7;

/**
 * Harcama grafiği: günlük (dönemin günleri, çubuk), haftalık (dönemin 4 haftası) ya da aylık (son 6 dönem).
 * Haftalıkta bu ayın kalan haftaları bugüne kadarki günlük ortalamayla tahmin edilip kesikli
 * çizilir; diğerlerinde gelecek dilimler çizilmez. Hap en yüksek dilimi gösterir. Parmakla basılı
 * tutup yatay sürükleyince seçim dilimden dilime kayar (her geçişte hafif titreşim); bırakınca seçili
 * dilim kalır. Dikey kaydırma sayfaya bırakılır, uzun basış metin seçmez ya da menü açmaz.
 */
export function SpendChart({ buckets, view, today }: { buckets: SpendBucket[]; view: ChartView; today: Day }) {
  const money = useMoney();
  const [ref, W] = useWidth();
  const data = view === "week" ? projectWeeks(buckets, today) : buckets.map((b) => ({ ...b, value: b.total, projected: false }));
  const showLabel = (i: number) => view !== "day" || i % DAY_LABEL_EVERY === 0;
  // Günlük harcama sıçramalı (çoğu gün 0): çizgi yerine çubuk.
  const bars = view === "day";
  const known = data.filter((d) => !d.projected && d.status !== "future");
  const max = Math.max(1, ...data.map((d) => d.value));
  const peakIdx = known.some((d) => d.value > 0) ? data.indexOf(known.reduce((a, b) => (b.value > a.value ? b : a))) : -1;
  const [picked, setPicked] = useState<number | null>(null);
  const dragging = useRef(false);
  // Gelecekteki (tahminsiz) haftalar seçilemez; hepsi sonda olduğu için üst sınır yeter.
  const lastPickable = data.findLastIndex((d) => !(d.status === "future" && !d.projected));
  const active = picked !== null && picked <= lastPickable ? picked : peakIdx;

  const step = (W - 2 * PAD) / Math.max(1, data.length - 1);
  const pts = data.map((d, i) => ({ x: PAD + i * step, y: BASE - (d.value / max) * (BASE - PEAK_Y) }));
  const lastKnown = data.findLastIndex((d) => !d.projected && d.status !== "future");
  const drawn = data.some((d) => d.projected) ? pts : pts.slice(0, lastKnown + 1);
  const solid = pts.slice(0, lastKnown + 1);
  const dashed = data.some((d) => d.projected) ? pts.slice(Math.max(0, lastKnown)) : [];

  const rangeText = (b: { from: Day; to: Day }) => (view === "day" ? relativeDay(b.from, today) : weekRange(b.from, b.to));

  const a = active >= 0 ? data[active] : undefined;
  const ap = active >= 0 ? pts[active] : undefined;
  // Tahmin kuruşlu gösterilmez: tam liraya yuvarlanır.
  const pillText = a ? (a.projected ? `≈ ${money.tl(Math.round(a.value / 100) * 100)}` : money.tl(a.value)) : "";
  const pillW = Math.max(56, pillText.length * 7.4 + 22);
  const pillX = ap ? Math.min(Math.max(ap.x - pillW / 2, 0), W - pillW) : 0;

  const pick = (e: PointerEvent<SVGSVGElement>) => {
    if (lastPickable < 0) return;
    const x = e.clientX - e.currentTarget.getBoundingClientRect().left;
    const i = Math.min(lastPickable, Math.max(0, Math.round((x - PAD) / step)));
    if (i !== active) {
      setPicked(i);
      if (dragging.current && e.pointerType !== "mouse") feedback("tap");
    }
  };
  const release = () => {
    dragging.current = false;
  };

  const peak = peakIdx >= 0 ? data[peakIdx] : undefined;
  const summary = peak
    ? `${TITLE[view]} harcama: en yüksek ${NOUN[view]} ${rangeText(peak)}, ${money.tl(peak.value)}`
    : `${TITLE[view]} harcama: henüz harcama yok`;

  return (
    <figure className="m-0">
      <div ref={ref} className="w-full touch-pan-y select-none [-webkit-tap-highlight-color:transparent] [-webkit-touch-callout:none]">
        <svg
          width={W}
          height={H}
          aria-hidden="true"
          className="block cursor-pointer overflow-visible"
          onPointerDown={(e) => {
            dragging.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            pick(e);
          }}
          onPointerMove={(e) => {
            if (dragging.current || e.pointerType === "mouse") pick(e);
          }}
          onPointerUp={release}
          onPointerCancel={release}
          onPointerLeave={(e) => {
            if (e.pointerType === "mouse" && !dragging.current) setPicked(null);
          }}
          onContextMenu={(e) => e.preventDefault()}
        >
          <defs>
            <linearGradient id="wk-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#8B6BFF" stopOpacity={0.28} />
              <stop offset="1" stopColor="#8B6BFF" stopOpacity={0} />
            </linearGradient>
          </defs>
          {pts.map((p, i) => showLabel(i) && <line key={i} x1={p.x} y1={TOP} x2={p.x} y2={BASE} stroke={GRID} />)}
          {bars &&
            data.map((d, i) => {
              if (d.status === "future" || d.value <= 0) return null;
              const p = pts[i]!;
              const h = Math.max(3, BASE - p.y);
              const w = Math.max(3, Math.min(10, step * 0.62));
              return (
                <rect
                  key={d.from}
                  x={p.x - w / 2}
                  y={BASE - h}
                  width={w}
                  height={h}
                  rx={Math.min(3, w / 2)}
                  fill={ACCENT}
                  fillOpacity={i === active ? 1 : 0.4}
                />
              );
            })}
          {!bars && drawn.length > 1 && (
            <path d={`${curve(drawn)} L${drawn.at(-1)!.x} ${BASE} L${drawn[0]!.x} ${BASE} Z`} fill="url(#wk-fill)" />
          )}
          {!bars && solid.length > 1 && <path d={curve(solid)} fill="none" stroke={ACCENT} strokeWidth={2.5} strokeLinecap="round" />}
          {!bars && dashed.length > 1 && (
            <path d={curve(dashed)} fill="none" stroke={ACCENT} strokeWidth={2.5} strokeLinecap="round" strokeDasharray="5 5" />
          )}
          {a && ap && known.length > 0 && (
            <g>
              <line x1={ap.x} y1={28} x2={ap.x} y2={bars ? Math.min(BASE, ap.y) - 3 : BASE} stroke={ACCENT} strokeWidth={1.5} />
              {!bars && <circle cx={ap.x} cy={ap.y} r={5} fill="#FFFFFF" stroke={ACCENT} strokeWidth={2.5} />}
              <rect x={pillX} y={2} width={pillW} height={26} rx={13} fill="#17123A" />
              <text x={pillX + pillW / 2} y={19} textAnchor="middle" fontSize={12} fontWeight={700} fill="#FFFFFF">
                {pillText}
              </text>
            </g>
          )}
          {data.map((d, i) =>
            !showLabel(i) ? null : (
            <text
              key={d.from}
              x={pts[i]!.x}
              y={130}
              textAnchor="middle"
              fontSize={11}
              fontWeight={i === active ? 700 : 500}
              fill={i === active ? "#17123A" : "#6E6A85"}
            >
              {d.label}
            </text>
          ))}
        </svg>
      </div>
      {a && known.length > 0 && (
        <p aria-hidden="true" className="flex items-center justify-between text-label text-muted">
          <span>
            {rangeText(a)}
            {a.projected ? " · tahmin" : a.status === "current" && view !== "day" ? " · sürüyor" : ""}
          </span>
          {picked === null && <span>En yüksek {NOUN[view]}</span>}
        </p>
      )}
      <figcaption className="sr-only">{summary}</figcaption>
      <table className="sr-only">
        <caption>{TITLE[view]} harcama tablosu</caption>
        <thead>
          <tr>
            <th scope="col">{view === "day" ? "Gün" : view === "week" ? "Hafta" : "Ay"}</th>
            <th scope="col">Günler</th>
            <th scope="col">Tutar</th>
          </tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.from}>
              <th scope="row">{d.label}</th>
              <td>{rangeText(d)}</td>
              <td>
                {d.projected
                  ? `tahmini ${money.tl(d.value)}`
                  : d.status === "future"
                    ? "henüz gelmedi"
                    : money.tl(d.total) + (d.status === "current" ? " (devam ediyor)" : "")}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
