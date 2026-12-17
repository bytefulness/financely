import { CartesianGrid, ComposedChart, Area, Line, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { WeekBucket } from "../../domain/expenses";
import { shortDate } from "../../domain/format";
import { useMoney } from "../../ui/privacy";

type Point = {
  label: string;
  total: number;
  fill: number | null;
  solid: number | null;
  dashed: number | null;
  range: string;
  status: WeekBucket["status"];
};

const ACCENT = "#6C4CF5";
const GRID = "#EFEDF5";

/**
 * Haftalık alan grafiği. Biten haftalar düz, devam eden hafta kesikli çizilir;
 * gelecek haftalar boş kalır. En yüksek hafta işaretlenir ve tutarı yazılır.
 */
export function WeeklyChart({ weeks }: { weeks: WeekBucket[] }) {
  const money = useMoney();
  const lastPast = weeks.findLastIndex((w) => w.status === "past");
  const current = weeks.findIndex((w) => w.status === "current");
  const lastShown = current >= 0 ? current : lastPast;

  const data: Point[] = weeks.map((w, i) => ({
    label: w.label,
    total: w.total,
    status: w.status,
    range: `${Number(w.from.slice(8))}–${shortDate(w.to)}`,
    fill: i <= lastShown ? w.total : null,
    solid: i <= lastPast ? w.total : null,
    dashed: current >= 0 && i >= Math.max(0, lastPast) && i <= current ? w.total : null,
  }));

  const shown = data.filter((d) => d.fill !== null);
  const peak = shown.reduce<Point | null>((best, d) => (d.total > (best?.total ?? 0) ? d : best), null);
  const max = Math.max(1, ...shown.map((d) => d.total));

  const summary = peak
    ? `Haftalık harcama: en yüksek ${peak.label.replace(" hf", " hafta")}, ${money.tl(peak.total)}`
    : "Haftalık harcama: bu ay henüz harcama yok";

  return (
    <figure className="m-0">
      <div aria-hidden="true" className="h-[150px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 34, right: 4, bottom: 0, left: 4 }}>
            <defs>
              <linearGradient id="wk-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#8B6BFF" stopOpacity={0.28} />
                <stop offset="1" stopColor="#8B6BFF" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid horizontal={false} stroke={GRID} />
            <XAxis
              dataKey="label"
              axisLine={false}
              tickLine={false}
              interval={0}
              padding={{ left: 18, right: 18 }}
              tick={({ x, y, payload }: { x?: number | string; y?: number | string; payload?: { value?: unknown } }) => (
                <text
                  x={Number(x)}
                  y={Number(y) + 12}
                  textAnchor="middle"
                  fontSize={11}
                  fontWeight={payload?.value === peak?.label ? 700 : 500}
                  fill={payload?.value === peak?.label ? "#17123A" : "#6E6A85"}
                >
                  {String(payload?.value ?? "")}
                </text>
              )}
            />
            <YAxis hide domain={[0, max * 1.1]} />
            <Tooltip
              cursor={{ stroke: ACCENT, strokeWidth: 1.5 }}
              content={({ active, payload }) => {
                const p = payload?.[0]?.payload as Point | undefined;
                if (!active || !p || p.fill === null) return null;
                return (
                  <div className="rounded-[12px] bg-ink px-3 py-2 text-[12px] font-semibold text-white shadow-nav">
                    <div className="opacity-75">
                      {p.label} · {p.range}
                    </div>
                    <div className="text-[13px] font-bold">{money.tl(p.total)}</div>
                  </div>
                );
              }}
            />
            <Area dataKey="fill" type="monotone" stroke="none" fill="url(#wk-fill)" isAnimationActive={false} connectNulls={false} activeDot={false} />
            <Line dataKey="solid" type="monotone" stroke={ACCENT} strokeWidth={2.5} strokeLinecap="round" dot={false} activeDot={false} isAnimationActive={false} />
            <Line
              dataKey="dashed"
              type="monotone"
              stroke={ACCENT}
              strokeWidth={2.5}
              strokeDasharray="5 5"
              strokeLinecap="round"
              dot={false}
              activeDot={false}
              isAnimationActive={false}
            />
            {peak && (
              <>
                <ReferenceLine x={peak.label} stroke={ACCENT} strokeWidth={1.5} />
                <ReferenceDot
                  x={peak.label}
                  y={peak.total}
                  r={5}
                  fill="#FFFFFF"
                  stroke={ACCENT}
                  strokeWidth={2.5}
                  label={({ viewBox }: { viewBox?: { x?: number; y?: number } }) => {
                    const cx = viewBox?.x ?? 0;
                    const text = money.tl(peak.total);
                    const w = Math.max(56, text.length * 7.6 + 20);
                    return (
                      <g>
                        <rect x={cx - w / 2} y={2} width={w} height={26} rx={13} fill="#17123A" />
                        <text x={cx} y={19} textAnchor="middle" fontSize={12} fontWeight={700} fill="#FFFFFF">
                          {text}
                        </text>
                      </g>
                    );
                  }}
                />
              </>
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="sr-only">{summary}</figcaption>
      <table className="sr-only">
        <caption>Haftalık harcama tablosu</caption>
        <thead>
          <tr>
            <th scope="col">Hafta</th>
            <th scope="col">Günler</th>
            <th scope="col">Tutar</th>
          </tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.label}>
              <th scope="row">{d.label}</th>
              <td>{d.range}</td>
              <td>{d.status === "future" ? "henüz gelmedi" : money.tl(d.total) + (d.status === "current" ? " (devam ediyor)" : "")}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
