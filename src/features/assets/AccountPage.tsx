import { useState } from "react";
import { CASH_ACCOUNT_ID, PROFIT_ACCOUNT_ID, RepoError, repo } from "../../db";
import { useLedger } from "../../db/queries";
import { addMonths, monthOf } from "../../domain/dates";
import type { PeriodReturn } from "../../domain/returns";
import { monthLabel, monthName, shortDate } from "../../domain/format";
import { formatGrams } from "../../domain/money";
import { ArrowDownIcon, ArrowUpIcon, PencilIcon, TransferIcon } from "../../ui/icons";
import { ConfirmSheet } from "../../ui/ConfirmSheet";
import { useMoney } from "../../ui/privacy";
import { BackHeader, ChoiceChip, EmptyNote, cx, flowTone } from "../../ui/primitives";
import { toast } from "../../ui/Toast";
import { undoable } from "../../ui/undoable";
import { useToday } from "../../ui/useToday";
import { PotIcon } from "../pots/PotsSection";
import { useAssets } from "./parts";

/** Tam bir ayı kapsayan dönem "Kasım getirisi", diğerleri "dönem getirisi". */
function periodTitle(p: PeriodReturn): string {
  const whole = p.start.endsWith("-01") && p.end.endsWith("-01") && addMonths(monthOf(p.start), 1) === monthOf(p.end);
  return whole ? `${monthName(monthOf(p.start))} getirisi` : "dönem getirisi";
}

type Filter = "all" | "dep" | "out" | "pot" | "snap";
type Row = {
  id: string;
  kind: "dep" | "wd" | "tr" | "snap" | "pot";
  date: string;
  title: string;
  sub: string;
  /** Hesaba giren +, çıkan −. Bakiye girişinde bakiye; kumbara kaydında ayrılan (+) / geri alınan (−) tutar. */
  amount: number;
  isSnapshot: boolean;
  /** Kumbara kaydı için kumbara; arşivdeki kumbaranın kaydı buradan silinmez. */
  pot?: { kind: "saving" | "purchase"; style: "dark" | "violet" | "indigo"; archived: boolean };
};

const ICON = { dep: ArrowUpIcon, wd: ArrowDownIcon, tr: TransferIcon, snap: PencilIcon };

export function AccountPage() {
  const ledger = useLedger();
  const view = useAssets();
  const money = useMoney();
  const today = useToday();
  const [filter, setFilter] = useState<Filter>("all");
  const [deleting, setDeleting] = useState<Row | null>(null);
  if (!ledger || !view) return null;
  const { account } = view;

  const potName = new Map(ledger.pots.map((p) => [p.id, p.name]));
  const potById = new Map(ledger.pots.map((p) => [p.id, p]));
  const drawnByMovement = new Set(ledger.potAllocations.filter((a) => a.movementId && a.amount < 0).map((a) => a.movementId));
  const periodByEnd = new Map(account.periods.map((p) => [p.end, p]));

  const rows: Row[] = [];
  for (const m of ledger.movements) {
    if (m.type === "deposit" && m.accountId === PROFIT_ACCOUNT_ID) {
      rows.push({ id: m.id, kind: "dep", date: m.date, title: "Yatırma", sub: m.potId ? `${potName.get(m.potId) ?? "—"} kumbarasına` : "", amount: m.amount, isSnapshot: false });
    } else if (m.type === "withdraw" && m.accountId === PROFIT_ACCOUNT_ID) {
      rows.push({ id: m.id, kind: "wd", date: m.date, title: "Çekme", sub: drawnByMovement.has(m.id) ? "kumbaradan" : "serbest bakiyeden", amount: -m.amount, isSnapshot: false });
    } else if (m.type === "transfer" && m.fromAccountId === PROFIT_ACCOUNT_ID && m.toAccountId === CASH_ACCOUNT_ID) {
      // Cüzdana çekim: kullanıcı için bir çekim; para cüzdana geçer.
      rows.push({ id: m.id, kind: "wd", date: m.date, title: "Çekme", sub: drawnByMovement.has(m.id) ? "kumbaradan · cüzdana" : "cüzdana", amount: -m.amount, isSnapshot: false });
    } else if (m.type === "transfer" && m.fromAccountId === CASH_ACCOUNT_ID && m.toAccountId === PROFIT_ACCOUNT_ID) {
      // Cüzdandaki nakdin hesaba yatırılması: kullanıcı için bir yatırma.
      const pot = ledger.potAllocations.find((a) => a.movementId === m.id && a.amount > 0);
      const sub = pot ? `cüzdandan · ${potName.get(pot.potId) ?? "—"} kumbarasına` : "cüzdandan";
      rows.push({ id: m.id, kind: "dep", date: m.date, title: "Yatırma", sub, amount: m.amount, isSnapshot: false });
    } else if (m.type === "transfer" && (m.fromAccountId === PROFIT_ACCOUNT_ID || m.toAccountId === PROFIT_ACCOUNT_ID)) {
      const out = m.fromAccountId === PROFIT_ACCOUNT_ID;
      const detail = m.goldGrams && m.pricePerGram ? `${formatGrams(m.goldGrams)} × ${money.tl(m.pricePerGram)}` : "";
      rows.push({ id: m.id, kind: "tr", date: m.date, title: out ? "Aktarım → Altın" : "Aktarım ← Altın", sub: detail, amount: out ? -m.amount : m.amount, isSnapshot: false });
    }
  }
  for (const s of ledger.snapshots.filter((x) => x.accountId === PROFIT_ACCOUNT_ID)) {
    const p = periodByEnd.get(s.date);
    rows.push({ id: s.id, kind: "snap", date: s.date, title: "Bakiye girişi", sub: p ? `${periodTitle(p)} ${p.profit < 0 ? money.delta(p.profit, { decimals: 0 }) : money.tl(p.profit)}` : "", amount: s.balance, isSnapshot: true });
  }
  // Elle yapılan kumbara ekle/çıkar kayıtları. Hesapta para hareketi değildir (tutar gri); yatırma/çekime
  // bağlı olanlar zaten o hareketin satırında görünür.
  for (const a of ledger.potAllocations) {
    const pot = potById.get(a.potId);
    if (a.movementId || !pot || pot.accountId !== PROFIT_ACCOUNT_ID || a.date > today) continue;
    rows.push({
      id: a.id,
      kind: "pot",
      date: a.date,
      title: a.amount > 0 ? "Kumbaraya ayrıldı" : "Kumbaradan serbest bırakıldı",
      sub: pot.archived ? `${pot.name} · arşivde` : pot.name,
      amount: a.amount,
      isSnapshot: false,
      pot: { kind: pot.kind, style: pot.style, archived: pot.archived },
    });
  }
  rows.sort((a, b) => (a.date === b.date ? (a.isSnapshot ? -1 : 1) : a.date < b.date ? 1 : -1));

  const shown = rows.filter((r) =>
    filter === "all"
      ? true
      : filter === "dep"
        ? r.kind === "dep"
        : filter === "out"
          ? r.kind === "wd" || r.kind === "tr"
          : r.kind === filter,
  );

  const month = account.month;
  async function remove() {
    if (!deleting) return;
    try {
      const row = deleting;
      await undoable(
        () => (row.isSnapshot ? repo.deleteSnapshot(row.id) : row.kind === "pot" ? repo.deleteAllocation(row.id) : repo.deleteMovement(row.id)),
        row.kind === "pot" ? "Kumbara kaydı silindi" : `${row.title} silindi`,
        "remove",
      );
    } catch (e) {
      toast(e instanceof RepoError || (e instanceof Error && e.name === "PotInvariantError") ? e.message : "Silinemedi", "error");
    }
    setDeleting(null);
  }

  let lastMonth = "";
  return (
    <div className="flex flex-col gap-4">
      <BackHeader title="Kâr payı hesabı" back="/varliklar" />

      <section className="card-dark flex flex-col gap-3.5 rounded-[26px] p-[18px]">
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <span className="text-[13px] opacity-85">{account.estimate.status === "estimated" ? "≈ Bugünkü bakiye" : "Bugünkü bakiye"}</span>
            <span className="text-[30px] leading-[1.05] font-extrabold tracking-[-0.02em]">{money.tl(account.balance)}</span>
          </div>
          {account.annualRate !== null && <span className="glass rounded-full px-2.5 py-1.5 text-label font-bold">yıllık {money.pct(account.annualRate)}</span>}
        </div>
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              ["Yatırılan", month ? money.tl(month.deposited) : "—"],
              ["Çekilen", month ? money.tl(-month.withdrawn) : "—"],
              ["Kâr payı", month && account.annualRate !== null ? money.delta(month.profit, { decimals: 0 }) : "—"],
            ] as const
          ).map(([k, v]) => (
            <div key={k} className="flex flex-col gap-0.5 rounded-[16px] border border-white/15 bg-white/10 px-3 py-2.5">
              <span className="text-[11px] opacity-80">{k}</span>
              <span className="text-body font-bold">{v}</span>
            </div>
          ))}
        </div>
        <span className="-mt-1.5 text-[11px] opacity-75">{monthName(monthOf(today))} · çekim getiriden ayrı tutulur</span>
      </section>

      <div className="flex gap-2 overflow-x-auto">
        {(
          [
            ["all", "Tümü"],
            ["dep", "Yatırma"],
            ["out", "Çıkış"],
            ["pot", "Kumbara"],
            ["snap", "Bakiye"],
          ] as const
        ).map(([v, l]) => (
          <ChoiceChip key={v} selected={filter === v} onClick={() => setFilter(v)}>
            {l}
          </ChoiceChip>
        ))}
      </div>

      <section className="flex flex-col rounded-card bg-surface px-4 pt-1.5 pb-2.5 shadow-soft" aria-label="Hesap hareketleri">
        {shown.length === 0 && <EmptyNote>Henüz kayıt yok. Varlıklar ekranından bakiye gir ya da para yatır.</EmptyNote>}
        {shown.map((r) => {
          const m = monthOf(r.date);
          const head = m !== lastMonth;
          lastMonth = m;
          const Icon = r.kind === "pot" ? null : ICON[r.kind];
          const neutral = r.isSnapshot || r.kind === "pot";
          const locked = r.pot?.archived === true;
          return (
            <div key={r.id} className="flex flex-col">
              {head && <h2 className="pt-3 pb-1 text-label font-bold text-muted">{monthLabel(m)}</h2>}
              <button
                type="button"
                onClick={() => (locked ? toast("Arşivdeki kumbaranın kayıtları silinemez.", "error") : setDeleting(r))}
                aria-label={`${r.title}, ${r.sub ? `${r.sub}, ` : ""}${shortDate(r.date, today)}.${locked ? "" : " Silmek için dokun."}`}
                className="flex min-h-[60px] items-center gap-3 border-b border-line-soft text-left last:border-0"
              >
                <span className={cx("flex size-[38px] flex-none items-center justify-center rounded-[13px]", neutral ? "bg-bg text-muted" : "bg-accent-soft text-accent")}>
                  {r.pot ? <PotIcon pot={r.pot} size={17} /> : Icon && <Icon size={17} strokeWidth={2} />}
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="text-body">{r.title}</span>
                  <span className="truncate text-label text-muted">
                    {shortDate(r.date, today)}
                    {r.sub && ` · ${r.sub}`}
                  </span>
                </span>
                <span className={cx("flex-none text-body font-bold", neutral ? "text-muted" : flowTone(r.amount))}>
                  {r.isSnapshot || r.kind === "pot" || money.hidden ? money.tl(Math.abs(r.amount)) : money.delta(r.amount)}
                </span>
              </button>
            </div>
          );
        })}
      </section>

      <ConfirmSheet open={deleting !== null} title={deleting?.kind === "pot" ? "Kumbara kaydı silinsin mi?" : `${deleting?.title ?? ""} silinsin mi?`} confirmLabel="Sil" onConfirm={remove} onClose={() => setDeleting(null)}>
        {deleting?.isSnapshot
          ? "Bakiye girişi silinince oranlar ve tahmini bakiye yeniden hesaplanır."
          : deleting?.kind === "pot"
            ? deleting.amount > 0
              ? `${money.tl(deleting.amount)} ${deleting.sub} kumbarasından çıkar, serbest bakiyene döner. Hesap bakiyesi değişmez.`
              : `${money.tl(-deleting.amount)} yeniden ${deleting.sub} kumbarasına ayrılır. Hesap bakiyesi değişmez.`
            : deleting?.sub.endsWith("cüzdana") || deleting?.sub.startsWith("cüzdandan")
              ? "Cüzdan da birlikte düzelir; oranlar yeniden hesaplanır."
              : "Bağlı altın işlemi ve kumbara ayırmaları da silinir; oranlar yeniden hesaplanır."}
      </ConfirmSheet>
    </div>
  );
}
