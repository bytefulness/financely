import { monthShort } from "../../domain/format";
import { monthOf, type Day } from "../../domain/dates";
import type { MonthStatus } from "../../domain/recurring";
import type { Category } from "../../domain/schemas";
import { cx } from "../../ui/primitives";

/** Boş listede ve listenin altında sunulan hazır adlar; kategori adla eşleşirse seçili gelir. */
export const SUGGESTIONS: ReadonlyArray<{ name: string; category: string }> = [
  { name: "Kira", category: "Faturalar" },
  { name: "Elektrik", category: "Faturalar" },
  { name: "Su", category: "Faturalar" },
  { name: "Doğalgaz", category: "Faturalar" },
  { name: "İnternet", category: "Faturalar" },
  { name: "Telefon", category: "Faturalar" },
  { name: "Aidat", category: "Faturalar" },
  { name: "Netflix", category: "Abonelikler" },
  { name: "Spotify", category: "Abonelikler" },
  { name: "YouTube Premium", category: "Abonelikler" },
  { name: "Spor salonu", category: "Abonelikler" },
];

export type Preset = { name: string; categoryId?: string };

export function presetFor(name: string, categories: readonly Category[]): Preset {
  const want = SUGGESTIONS.find((s) => s.name === name)?.category;
  return { name, categoryId: categories.find((c) => !c.archived && c.name === want)?.id };
}

/** Durumun kısa adı: "Ödendi", "Onay bekliyor", "3 gün kaldı"… */
export function statusText(s: MonthStatus): string {
  switch (s.kind) {
    case "paid":
      return "Ödendi";
    case "skipped":
      return "Bu ay atlandı";
    case "pending":
      return s.count > 1 ? `${s.count} ay bekliyor` : "Onay bekliyor";
    case "upcoming":
      return s.daysLeft <= 1 ? "Yarın" : `${s.daysLeft} gün kaldı`;
  }
}

const TONE: Record<MonthStatus["kind"], string> = {
  paid: "bg-[#E5F6EC] text-[#146C3D]",
  skipped: "bg-line-soft text-muted",
  pending: "bg-[#FFF1D6] text-[#7A4B00]",
  upcoming: "bg-accent-soft text-accent-ink",
};

export function StatusChip({ status }: { status: MonthStatus }) {
  return (
    <span className={cx("inline-flex h-6 items-center gap-1 rounded-full px-2.5 text-[11.5px] font-bold whitespace-nowrap", TONE[status.kind])}>
      {status.kind === "paid" && (
        <svg width={11} height={11} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3.2} aria-hidden="true">
          <path d="M5 12.5l4.5 4.5L19 7.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
      {statusText(status)}
    </span>
  );
}

/** Takvim yaprağı: üstte ay, altta gün. Durum rengini taşır. */
export function DateBadge({ date, kind }: { date: Day; kind: MonthStatus["kind"] }) {
  const tone =
    kind === "pending"
      ? "bg-[#FFF1D6] text-[#7A4B00]"
      : kind === "paid"
        ? "bg-[#E5F6EC] text-[#146C3D]"
        : kind === "skipped"
          ? "bg-line-soft text-muted"
          : "bg-accent-soft text-accent-ink";
  return (
    <span aria-hidden="true" className={cx("flex h-[46px] w-[44px] flex-none flex-col items-center justify-center rounded-[14px]", tone)}>
      <span className="text-[10px] leading-none font-bold uppercase">{monthShort(monthOf(date))}</span>
      <span className="text-[19px] leading-tight font-extrabold tracking-[-0.02em]">{Number(date.slice(8))}</span>
    </span>
  );
}
