import { useId, useMemo, useState } from "react";
import { Area, AreaChart, Line, LineChart, ResponsiveContainer, Tooltip, YAxis } from "recharts";
import { PROFIT_ACCOUNT_ID } from "../../db";
import { useLedger } from "../../db/queries";
import { assetsView, type PotView } from "../../domain/assets";
import { formatTL, parseTL, type Kurus } from "../../domain/money";
import type { PotDraw } from "../../domain/pots";
import { MoneyInput } from "../../ui/MoneyInput";
import { useMoney } from "../../ui/privacy";
import { cx } from "../../ui/primitives";
import { useToday } from "../../ui/useToday";

/** Defterden ekran görünümü; yüklenirken undefined. */
export function useAssets() {
  const ledger = useLedger();
  const today = useToday();
  return useMemo(() => (ledger ? assetsView(ledger, PROFIT_ACCOUNT_ID, today) : undefined), [ledger, today]);
}

/** ₺ önekli tutar alanı. Değer ham metindir; kaydederken parseTL ile çevrilir. */
export function AmountField({
  label,
  value,
  onChange,
  big = false,
  placeholder = "0",
  autoFocus,
  suffix,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  big?: boolean;
  placeholder?: string;
  autoFocus?: boolean;
  suffix?: string;
}) {
  const id = useId();
  const inputClass = cx("min-w-0 flex-1 bg-transparent outline-none", big ? "text-[30px] font-extrabold" : "text-[16px] font-semibold");
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-label font-semibold text-muted">
        {label}
      </label>
      <span
        className={cx(
          "flex items-center gap-1.5 rounded-[20px] border px-[18px] focus-within:border-accent",
          big ? "h-16 border-[1.5px] border-accent" : "h-12 border-line",
        )}
      >
        {!suffix && <span className={cx("font-bold text-[#9A97AE]", big ? "text-[22px]" : "text-[17px]")}>₺</span>}
        {suffix ? (
          <input
            id={id}
            inputMode="decimal"
            autoComplete="off"
            placeholder={placeholder}
            value={value}
            autoFocus={autoFocus}
            onChange={(e) => onChange(e.target.value)}
            className={inputClass}
          />
        ) : (
          <MoneyInput id={id} placeholder={placeholder} value={value} autoFocus={autoFocus} onChange={onChange} className={inputClass} />
        )}
        {suffix && <span className="text-[15px] font-bold text-muted">{suffix}</span>}
      </span>
    </div>
  );
}

export function parseGrams(text: string): number | null {
  const s = text.replace(/\s|g/gi, "").replace(/\./g, "").replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const g = Number(s);
  return g > 0 ? Math.round(g * 10_000) / 10_000 : null;
}

export type ChangeRow = { label: string; from: Kurus; to: Kurus };

/** İşlem kaydedilmeden önce etkilenen tutarların önce → sonra hali. */
export function ChangePreview({ rows }: { rows: ChangeRow[] }) {
  const money = useMoney();
  if (rows.length === 0) return null;
  return (
    <dl className="flex flex-col gap-1.5 rounded-[18px] bg-bg px-3.5 py-3" aria-label="İşlemden sonra">
      {rows.map((r) => (
        <div key={r.label} className="flex items-baseline justify-between gap-3 text-label">
          <dt className="min-w-0 truncate font-medium text-muted">{r.label}</dt>
          <dd className="flex flex-none items-baseline gap-1.5 font-semibold text-muted">
            {r.from !== r.to && (
              <>
                <span>{money.tl(r.from)}</span>
                <span aria-hidden="true">→</span>
                <span className="sr-only">yeni tutar</span>
              </>
            )}
            <span className="text-[13px] font-bold text-ink">{money.tl(r.to)}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Açığı büyükten küçüğe kumbaralardan karşılayan öneri. */
export function suggestDraws(shortfall: Kurus, pots: PotView[]): PotDraw[] {
  let left = shortfall;
  const out: PotDraw[] = [];
  for (const p of [...pots].sort((a, b) => b.balance - a.balance)) {
    if (left <= 0) break;
    const take = Math.min(left, p.balance);
    if (take > 0) out.push({ potId: p.id, amount: take });
    left -= take;
  }
  return out;
}

/** Eksik kalan tutarın kumbaralara dağıtımı. */
export function PotDrawPicker({
  shortfall,
  pots,
  draws,
  onChange,
}: {
  shortfall: Kurus;
  pots: PotView[];
  draws: PotDraw[];
  onChange: (d: PotDraw[]) => void;
}) {
  const money = useMoney();
  const sum = draws.reduce((s, d) => s + d.amount, 0);
  const left = shortfall - sum;
  const set = (potId: string, text: string) => {
    const k = parseTL(text) ?? 0;
    const rest = draws.filter((d) => d.potId !== potId);
    onChange(k > 0 ? [...rest, { potId, amount: k }] : rest);
  };
  return (
    <fieldset className="flex flex-col gap-2 rounded-[18px] border border-line p-3.5">
      <legend className="px-1 text-label font-semibold text-muted">Kumbaralardan düşülecek: {money.tl(shortfall)}</legend>
      {pots
        .filter((p) => p.balance > 0)
        .map((p) => {
          const current = draws.find((d) => d.potId === p.id)?.amount ?? 0;
          return (
            <label key={p.id} className="flex items-center gap-3">
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-body">{p.name}</span>
                <span className="text-label text-muted">içinde {money.tl(p.balance)}</span>
              </span>
              <span className="flex h-11 w-32 items-center gap-1 rounded-[14px] border border-line px-3 focus-within:border-accent">
                <span className="font-bold text-[#9A97AE]">₺</span>
                <DrawInput
                  label={`${p.name} kumbarasından düşülecek tutar`}
                  initial={current ? formatTL(current).slice(1) : ""}
                  onChange={(t) => set(p.id, t)}
                />
              </span>
            </label>
          );
        })}
      <p className={cx("text-label font-semibold", left === 0 ? "text-accent-ink" : "text-ink")} aria-live="polite">
        {left === 0 ? "Tutar tamam." : left > 0 ? `${money.tl(left)} daha seçmelisin.` : `${money.tl(-left)} fazla seçildi.`}
      </p>
    </fieldset>
  );
}

function DrawInput({ label, initial, onChange }: { label: string; initial: string; onChange: (t: string) => void }) {
  const [text, setText] = useState(initial);
  return (
    <MoneyInput
      aria-label={label}
      value={text}
      onChange={(t) => {
        setText(t);
        onChange(t);
      }}
      className="min-w-0 flex-1 bg-transparent text-[16px] font-semibold outline-none"
    />
  );
}

/** Küçük çizgi/alan grafiği. Değer etiketi aria-label'da; üzerine gelince değer görünür. */
export function Sparkline({
  values,
  labels,
  label,
  tone = "accent",
  height = 38,
  area = false,
  dots = false,
  format,
}: {
  values: number[];
  labels: string[];
  label: string;
  tone?: "accent" | "white";
  height?: number;
  area?: boolean;
  dots?: boolean;
  format: (v: number) => string;
}) {
  const gid = useId().replace(/:/g, "");
  const color = tone === "white" ? "#FFFFFF" : "#6C4CF5";
  const data = values.map((v, i) => ({ v, l: labels[i] ?? "" }));
  if (data.length < 2)
    return (
      <div role="img" aria-label={label} style={{ height }} className="flex items-center">
        <div className="h-px w-full bg-current opacity-20" />
      </div>
    );
  const min = Math.min(...values);
  const max = Math.max(...values);
  const pad = (max - min) * 0.15 || Math.abs(max) * 0.02 || 1;
  const lastDot = (props: { cx?: number; cy?: number; index?: number }) =>
    props.index === data.length - 1 ? (
      <circle key="last" cx={props.cx} cy={props.cy} r={tone === "white" ? 5 : 3.5} fill={tone === "white" ? "#5726DA" : color} stroke={tone === "white" ? "#fff" : color} strokeWidth={2.5} />
    ) : dots ? (
      <circle key={props.index} cx={props.cx} cy={props.cy} r={3} fill="#fff" stroke={color} strokeWidth={2} />
    ) : (
      <g key={props.index} />
    );
  const tip = (
    <Tooltip
      cursor={{ stroke: color, strokeOpacity: 0.5 }}
      content={({ active, payload }) => {
        const p = payload?.[0]?.payload as { v: number; l: string } | undefined;
        if (!active || !p) return null;
        return (
          <div className="rounded-[10px] bg-ink px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap text-white">
            {p.l} · {format(p.v)}
          </div>
        );
      }}
    />
  );
  return (
    <div role="img" aria-label={label} style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        {area ? (
          <AreaChart data={data} margin={{ top: 6, right: 6, bottom: 2, left: 4 }}>
            <defs>
              <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor={color} stopOpacity={0.32} />
                <stop offset="1" stopColor={color} stopOpacity={0} />
              </linearGradient>
            </defs>
            <YAxis hide domain={[min - pad, max + pad]} />
            {tip}
            <Area dataKey="v" type="monotone" stroke={color} strokeWidth={2.5} fill={`url(#${gid})`} dot={lastDot} activeDot={false} isAnimationActive={false} />
          </AreaChart>
        ) : (
          <LineChart data={data} margin={{ top: 6, right: 6, bottom: 4, left: 4 }}>
            <YAxis hide domain={[min - pad, max + pad]} />
            {tip}
            <Line dataKey="v" type={dots ? "linear" : "monotone"} stroke={color} strokeWidth={2.2} dot={lastDot} activeDot={false} isAnimationActive={false} />
          </LineChart>
        )}
      </ResponsiveContainer>
    </div>
  );
}
