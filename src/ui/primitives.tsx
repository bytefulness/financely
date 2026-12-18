import { Link, type LinkProps } from "@tanstack/react-router";
import { useEffect, type ButtonHTMLAttributes, type HTMLAttributes, type ReactNode } from "react";
import { feedback } from "./feedback";
import { ChevronLeftIcon } from "./icons";

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

/** Beyaz içerik kartı. */
export function Card({
  className,
  children,
  as: As = "section",
  ...rest
}: HTMLAttributes<HTMLElement> & { as?: "section" | "div" | "article" | "figure" }) {
  return (
    <As className={cx("rounded-card bg-surface shadow-soft", className)} {...rest}>
      {children}
    </As>
  );
}

/** Açık mor kutuda mor ikon. */
export function IconTile({ children, size = 40, className }: { children: ReactNode; size?: number; className?: string }) {
  return (
    <div
      className={cx("flex flex-none items-center justify-center bg-accent-soft text-accent", className)}
      style={{ width: size, height: size, borderRadius: size >= 42 ? 15 : size >= 38 ? 13 : 12 }}
    >
      {children}
    </div>
  );
}

/** Geri butonu + başlık. */
export function BackHeader({ title, back, right }: { title: string; back: LinkProps["to"]; right?: ReactNode }) {
  return (
    <header className="flex h-11 items-center gap-3">
      <Link
        to={back}
        aria-label="Geri"
        className="flex size-11 flex-none items-center justify-center rounded-full bg-surface text-ink shadow-[0_2px_8px_rgba(23,18,58,0.06)]"
      >
        <ChevronLeftIcon size={18} />
      </Link>
      <h1 className="min-w-0 truncate text-[22px] font-bold tracking-[-0.02em]">{title}</h1>
      {right && <div className="ml-auto flex-none">{right}</div>}
    </header>
  );
}

export function PrimaryButton({ className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={cx(
        "flex h-[52px] w-full flex-none items-center justify-center gap-2 rounded-full bg-ink text-[15px] font-bold text-white transition-opacity disabled:opacity-40",
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

/** Kenarlıklı beyaz hap (tarih, not, ay seçici). */
export function PillButton({ className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={cx(
        "flex h-11 items-center gap-1.5 rounded-full border border-line bg-surface px-3.5 text-[13px] font-semibold text-ink",
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

/** Seçilebilir hap: seçiliyken lacivert. */
export function ChoiceChip({ selected, className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { selected: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={cx(
        "flex min-h-11 items-center rounded-full px-3.5 text-[13px] font-semibold",
        selected ? "bg-ink text-white" : "border border-line bg-surface text-ink",
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

/**
 * Para hareketi tutarının rengi (banka uygulamalarındaki gibi): hesaba/cebe giren mor, çıkan kırmızı.
 * Yalnızca gerçekleşmiş hareket satırlarında kullanılır; toplamlar, bütçe ve planlanan ödemeler renksizdir.
 */
export function flowTone(amount: number): string {
  return amount > 0 ? "text-accent-ink" : amount < 0 ? "text-negative" : "text-ink";
}

/** Segment seçici (Yatır / Çek / Altın). */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: ReadonlyArray<{ value: T; label: string }>;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="grid rounded-[18px] bg-bg p-1" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={cx(
            "h-11 rounded-[14px] text-body font-bold transition-colors",
            o.value === value ? "bg-surface text-ink shadow-[0_2px_8px_rgba(23,18,58,0.08)]" : "text-muted",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** İnce ilerleme çubuğu. */
export function ProgressBar({ ratio, tone = "accent", label }: { ratio: number; tone?: "accent" | "white"; label?: string }) {
  const pct = Math.round(Math.min(1, Math.max(0, ratio)) * 100);
  return (
    <div
      role={label ? "progressbar" : undefined}
      aria-label={label}
      aria-valuenow={label ? pct : undefined}
      aria-valuemin={label ? 0 : undefined}
      aria-valuemax={label ? 100 : undefined}
      className={cx("h-1.5 rounded-full", tone === "white" ? "bg-white/20" : "bg-[#EFEDF5]")}
    >
      <div
        className={cx("h-full rounded-full", tone === "white" ? "bg-white shadow-[0_0_10px_rgba(255,255,255,0.5)]" : "bg-accent")}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

/** Ekran okuyucuya özel metin. */
export function SrOnly({ children }: { children: ReactNode }) {
  return <span className="sr-only">{children}</span>;
}

export function EmptyNote({ children }: { children: ReactNode }) {
  return <p className="py-3 text-center text-[13px] leading-relaxed text-muted">{children}</p>;
}

export function FieldLabel({ children, htmlFor }: { children: ReactNode; htmlFor?: string }) {
  return (
    <label htmlFor={htmlFor} className="text-label font-semibold text-muted">
      {children}
    </label>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  // Yeni bir hata göründüğünde kısık, alçak bir ton ve kısa titreşim.
  const key = typeof children === "string" ? children : children ? "x" : "";
  useEffect(() => {
    if (key) feedback("error");
  }, [key]);
  if (!children) return null;
  return (
    <p role="alert" className="text-[13px] font-semibold text-ink">
      {children}
    </p>
  );
}

/** Aç/kapa anahtarı. */
export function Switch({ on, onChange, label }: { on: boolean; onChange: (on: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={cx("relative h-8 w-[52px] flex-none rounded-full transition-colors", on ? "bg-accent" : "bg-line")}
    >
      <span className={cx("absolute top-1 left-1 size-6 rounded-full bg-white shadow transition-transform", on && "translate-x-5")} />
    </button>
  );
}
