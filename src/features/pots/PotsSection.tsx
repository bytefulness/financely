import { useState } from "react";
import { repo } from "../../db";
import type { AssetsView, PotView } from "../../domain/assets";
import { monthShort, shortDate } from "../../domain/format";
import { parseTL } from "../../domain/money";
import { reachesTarget } from "../../domain/pots";
import type { Pot } from "../../domain/schemas";
import { ConfirmSheet } from "../../ui/ConfirmSheet";
import { MountainIcon, PlusIcon, ShieldIcon, TvIcon } from "../../ui/icons";
import { useMoney } from "../../ui/privacy";
import { ErrorText, FieldLabel, PrimaryButton, Segmented, cx } from "../../ui/primitives";
import { Sheet } from "../../ui/Sheet";
import { toast } from "../../ui/Toast";
import { undoable } from "../../ui/undoable";
import { useToday } from "../../ui/useToday";
import { useLedger } from "../../db/queries";
import { errorText, useAssetSheets } from "../assets/AssetSheets";
import { AmountField } from "../assets/parts";

type PotStyle = Pot["style"];
const STYLE_CLASS: Record<PotStyle, string> = { dark: "pot-dark", violet: "pot-violet", indigo: "pot-indigo" };
const STYLE_LABEL: Record<PotStyle, string> = { dark: "Gece", violet: "Mor", indigo: "Lacivert" };
const KIND_LABEL: Record<Pot["kind"], string> = { saving: "Kumbara", purchase: "Alınacak" };

function PotIcon({ pot, size = 18 }: { pot: Pick<Pot, "kind" | "style">; size?: number }) {
  if (pot.kind === "purchase") return <TvIcon size={size} />;
  return pot.style === "dark" ? <ShieldIcon size={size} /> : <MountainIcon size={size} />;
}

export function forecastText(p: Pick<PotView, "forecastMonths" | "forecastMonth">): string {
  if (p.forecastMonths === 0) return "Hedefe ulaşıldı";
  if (p.forecastMonth === null) return "Tahmin için birikim yok";
  return `Tahmini ${monthShort(p.forecastMonth)} ${p.forecastMonth.slice(0, 4)}`;
}

function PotCard({ pot, onOpen, wide = false }: { pot: PotView; onOpen?: () => void; wide?: boolean }) {
  const money = useMoney();
  const pct = Math.round(pot.progress * 100);
  const body = (
    <>
      <span className="flex items-start justify-between gap-3">
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="truncate text-[15px] font-bold">{pot.name}</span>
          <span className="text-label opacity-80">{KIND_LABEL[pot.kind]}</span>
        </span>
        <span className="glass flex size-[38px] flex-none items-center justify-center rounded-icon">
          <PotIcon pot={pot} />
        </span>
      </span>
      <span className="mt-auto flex flex-col gap-2">
        <span className="flex items-baseline gap-1.5">
          <span className="text-[22px] font-extrabold tracking-[-0.02em]">{money.tl(pot.balance)}</span>
          <span className="text-label opacity-80">/ {money.tl(pot.target)}</span>
        </span>
        <span className="h-[5px] overflow-hidden rounded-full bg-white/25" aria-hidden="true">
          <span className="block h-full rounded-full bg-white" style={{ width: `${pct}%` }} />
        </span>
        <span className="flex justify-between text-label font-semibold opacity-90">
          <span>{forecastText(pot)}</span>
          <span>%{pct}</span>
        </span>
      </span>
    </>
  );
  const cls = cx(STYLE_CLASS[pot.style], "flex h-[189px] flex-col rounded-pot p-[18px] text-left", wide ? "w-full" : "w-[300px] flex-none snap-start");
  if (!onOpen) return <div className={cls}>{body}</div>;
  return (
    <button type="button" onClick={onOpen} className={cls}>
      {body}
    </button>
  );
}

type Open = { kind: "new" } | { kind: "edit"; id: string } | { kind: "detail"; id: string } | { kind: "archive"; id: string } | null;

export function PotsSection({ view }: { view: AssetsView }) {
  const money = useMoney();
  const [open, setOpen] = useState<Open>(null);
  const close = () => setOpen(null);
  const pot = open && open.kind !== "new" ? view.pots.find((p) => p.id === open.id) : undefined;

  async function archive() {
    if (!pot) return;
    try {
      const p = pot;
      await undoable(() => repo.archivePot(p.id), `${p.name} arşivlendi`, "remove");
    } catch (e) {
      toast(errorText(e), "error");
    }
    close();
  }

  return (
    <section className="flex flex-col gap-3" aria-labelledby="pots-title">
      <div className="flex items-center justify-between">
        <h2 id="pots-title" className="text-[16px] font-bold">
          Kumbaralar
        </h2>
        <button
          type="button"
          onClick={() => setOpen({ kind: "new" })}
          className="flex h-9 items-center gap-1 rounded-full bg-surface px-3.5 text-[13px] font-bold text-accent-ink shadow-[0_2px_8px_rgba(23,18,58,0.06)]"
        >
          <PlusIcon size={14} />
          Yeni
        </button>
      </div>

      {view.pots.length === 0 ? (
        <button
          type="button"
          onClick={() => setOpen({ kind: "new" })}
          className="flex h-[120px] flex-col items-center justify-center gap-1 rounded-pot border-[1.5px] border-dashed border-line bg-surface text-center"
        >
          <span className="text-body font-bold text-accent-ink">İlk kumbaranı oluştur</span>
          <span className="max-w-[260px] text-label text-muted">Hesaptaki paranın bir kısmını acil durum fonu ya da bir alışveriş için ayır.</span>
        </button>
      ) : (
        <div className="-mx-5 flex snap-x snap-mandatory scroll-px-5 -mb-4 gap-3 overflow-x-auto px-5 pt-1 pb-8 [scrollbar-width:none]">
          {view.pots.map((p) => (
            <PotCard key={p.id} pot={p} onOpen={() => setOpen({ kind: "detail", id: p.id })} />
          ))}
        </div>
      )}
      <p className="-mt-1 flex items-baseline justify-between gap-3 text-label font-medium text-muted">
        <span>Kumbaralara ayrılmamış bakiye</span>
        <span className="font-bold text-ink">{money.tl(view.unallocated)}</span>
      </p>

      <Sheet open={open?.kind === "new" || open?.kind === "edit"} onClose={close} title={open?.kind === "edit" ? "Kumbarayı düzenle" : "Yeni kumbara"}>
        {(open?.kind === "new" || (open?.kind === "edit" && pot)) && <PotForm key={open.kind === "edit" ? open.id : "new"} pot={open.kind === "edit" ? pot : undefined} onDone={close} />}
      </Sheet>

      <Sheet open={open?.kind === "detail" && !!pot} onClose={close} title={pot?.name ?? ""}>
        {pot && (
          <PotDetail
            key={pot.id}
            pot={pot}
            unallocated={view.unallocated}
            onEdit={() => setOpen({ kind: "edit", id: pot.id })}
            onArchive={() => setOpen({ kind: "archive", id: pot.id })}
            onDone={close}
          />
        )}
      </Sheet>

      <ConfirmSheet open={open?.kind === "archive"} title={`${pot?.name ?? "Kumbara"} arşivlensin mi?`} confirmLabel="Arşivle" onConfirm={archive} onClose={close}>
        İçindeki {money.tl(pot?.balance ?? 0)} ayrılmamış bakiyeye döner. Geçmiş kayıtlar silinmez.
      </ConfirmSheet>
    </section>
  );
}

function PotForm({ pot, onDone }: { pot?: PotView; onDone: () => void }) {
  const [name, setName] = useState(pot?.name ?? "");
  const [kind, setKind] = useState<Pot["kind"]>(pot?.kind ?? "saving");
  const [style, setStyle] = useState<PotStyle>(pot?.style ?? "violet");
  const [targetText, setTargetText] = useState(pot ? String(pot.target / 100).replace(".", ",") : "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    const target = parseTL(targetText);
    if (!name.trim()) return setError("Kumbaraya bir ad ver.");
    if (name.trim().length > 32) return setError("Ad en fazla 32 karakter olabilir.");
    if (target === null || target <= 0) return setError("Hedef tutarı gir.");
    setBusy(true);
    try {
      const input = { name: name.trim(), kind, style, target };
      await undoable(() => (pot ? repo.updatePot(pot.id, input) : repo.addPot(input)), pot ? "Kumbara güncellendi" : "Kumbara oluşturuldu", "success");
      onDone();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="flex flex-col gap-1.5">
        <FieldLabel htmlFor="pot-name">Ad</FieldLabel>
        <input
          id="pot-name"
          value={name}
          maxLength={32}
          autoFocus={!pot}
          autoComplete="off"
          placeholder="ör. Acil durum fonu"
          onChange={(e) => setName(e.target.value)}
          className="h-12 rounded-[18px] border border-line px-4 text-[16px] font-semibold outline-none focus:border-accent"
        />
      </div>
      <Segmented
        label="Kumbara türü"
        value={kind}
        onChange={setKind}
        options={[
          { value: "saving", label: "Birikim" },
          { value: "purchase", label: "Alınacak" },
        ]}
      />
      <AmountField label="Hedef" value={targetText} onChange={setTargetText} />
      <div className="flex flex-col gap-2">
        <span className="text-label font-semibold text-muted">Kart rengi</span>
        <div role="radiogroup" aria-label="Kart rengi" className="grid grid-cols-3 gap-2">
          {(Object.keys(STYLE_CLASS) as PotStyle[]).map((s) => (
            <button
              key={s}
              type="button"
              role="radio"
              aria-checked={style === s}
              aria-label={STYLE_LABEL[s]}
              onClick={() => setStyle(s)}
              className={cx(
                STYLE_CLASS[s],
                "flex h-14 items-end rounded-[16px] p-2.5 text-label font-bold outline-offset-2",
                style === s ? "outline-[2.5px] outline-accent outline-solid" : "opacity-80",
              )}
            >
              {STYLE_LABEL[s]}
            </button>
          ))}
        </div>
      </div>
      {error && <ErrorText>{error}</ErrorText>}
      <PrimaryButton onClick={save} disabled={busy}>
        {pot ? "Kaydet" : "Kumbarayı oluştur"}
      </PrimaryButton>
    </>
  );
}

function PotDetail({
  pot,
  unallocated,
  onEdit,
  onArchive,
  onDone,
}: {
  pot: PotView;
  unallocated: number;
  onEdit: () => void;
  onArchive: () => void;
  onDone: () => void;
}) {
  const money = useMoney();
  const today = useToday();
  const ledger = useLedger();
  const sheets = useAssetSheets();
  const [dir, setDir] = useState<"add" | "remove">("add");
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const amount = parseTL(text);
  const limit = dir === "add" ? Math.max(0, unallocated) : pot.balance;
  const over = amount !== null && amount > limit;
  const history = (ledger?.potAllocations ?? [])
    .filter((a) => a.potId === pot.id)
    .sort((a, b) => (a.date === b.date ? 0 : a.date < b.date ? 1 : -1))
    .slice(0, 4);

  async function save() {
    if (amount === null || amount <= 0) return setError("Tutarı gir.");
    if (over) return setError(dir === "add" ? "Ayrılmamış bakiye yetmiyor." : "Kumbarada bu kadar para yok.");
    setBusy(true);
    try {
      const goal = dir === "add" && reachesTarget(pot.balance, pot.balance + amount, pot.target);
      await undoable(
        () => repo.allocate({ potId: pot.id, date: today, amount: dir === "add" ? amount : -amount }),
        goal ? `${pot.name} hedefine ulaştı!` : dir === "add" ? `${pot.name} kumbarasına eklendi` : `${pot.name} kumbarasından çıkarıldı`,
        goal ? "celebrate" : dir === "add" ? "success" : "remove",
      );
      onDone();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PotCard pot={pot} wide />
      <Segmented
        label="Kumbara işlemi"
        value={dir}
        onChange={(v) => {
          setDir(v);
          setError(null);
        }}
        options={[
          { value: "add", label: "Ayır" },
          { value: "remove", label: "Geri al" },
        ]}
      />
      <AmountField big label={dir === "add" ? "Kumbaraya ayrılacak tutar" : "Ayrılmamışa dönecek tutar"} value={text} onChange={setText} />
      <p className={cx("-mt-1 text-label font-medium", over ? "text-[#c2364b]" : "text-muted")}>
        {dir === "add" ? `Ayrılmamış bakiye ${money.tl(Math.max(0, unallocated))}` : `Kumbarada ${money.tl(pot.balance)}`} · hesapta para hareketi olmaz.
      </p>
      {error && <ErrorText>{error}</ErrorText>}
      <PrimaryButton onClick={save} disabled={busy}>
        {dir === "add" ? "Kumbaraya ayır" : "Ayrılmamışa geri al"}
      </PrimaryButton>
      <button
        type="button"
        onClick={() => {
          onDone();
          sheets.openMovement("deposit", pot.id);
        }}
        className="-mt-1 h-11 rounded-full text-[14px] font-bold text-accent-ink"
      >
        Hesaba yeni para yatır ve bu kumbaraya ayır
      </button>

      {history.length > 0 && (
        <div className="flex flex-col">
          <h3 className="pb-1 text-label font-bold text-muted">Son kayıtlar</h3>
          {history.map((a) => (
            <div key={a.id} className="flex h-11 items-center justify-between border-b border-line-soft text-body last:border-0">
              <span className="text-muted">
                {shortDate(a.date, today)} · {a.movementId ? (a.amount > 0 ? "yatırma" : "çekim") : a.amount > 0 ? "ayrıldı" : "geri alındı"}
              </span>
              <span className={cx("font-bold", a.amount > 0 ? "text-accent-ink" : "text-ink")}>{money.delta(a.amount)}</span>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={onEdit} className="h-12 rounded-full border border-line text-[14px] font-bold">
          Düzenle
        </button>
        <button type="button" onClick={onArchive} className="h-12 rounded-full border border-line text-[14px] font-bold text-muted">
          Arşivle
        </button>
      </div>
    </>
  );
}
