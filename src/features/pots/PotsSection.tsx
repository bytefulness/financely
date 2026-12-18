import { useState } from "react";
import { repo } from "../../db";
import type { AssetsView, PotView } from "../../domain/assets";
import { monthShort, shortDate } from "../../domain/format";
import { parseTL } from "../../domain/money";
import { reachesTarget } from "../../domain/pots";
import type { Movement, Pot, PotAllocation } from "../../domain/schemas";
import { ConfirmSheet } from "../../ui/ConfirmSheet";
import { ChevronDownIcon, MountainIcon, PlusIcon, ShieldIcon, TrashIcon, TvIcon } from "../../ui/icons";
import { useMoney } from "../../ui/privacy";
import { ErrorText, FieldLabel, PrimaryButton, Segmented, cx, flowTone } from "../../ui/primitives";
import { Sheet } from "../../ui/Sheet";
import { toast } from "../../ui/Toast";
import { undoable } from "../../ui/undoable";
import { useToday } from "../../ui/useToday";
import { useLedger } from "../../db/queries";
import { errorText, useAssetSheets } from "../assets/AssetSheets";
import { AmountField, ChangePreview } from "../assets/parts";

type PotStyle = Pot["style"];
const STYLE_CLASS: Record<PotStyle, string> = { dark: "pot-dark", violet: "pot-violet", indigo: "pot-indigo" };
const STYLE_LABEL: Record<PotStyle, string> = { dark: "Gece", violet: "Mor", indigo: "Lacivert" };
const KIND_LABEL: Record<Pot["kind"], string> = { saving: "Kumbara", purchase: "Alınacak" };

export function PotIcon({ pot, size = 18 }: { pot: Pick<Pot, "kind" | "style">; size?: number }) {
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

type Open =
  | { kind: "new" }
  | { kind: "edit"; id: string }
  | { kind: "detail"; id: string }
  | { kind: "archive"; id: string }
  | { kind: "delete"; id: string }
  | null;

export function PotsSection({ view }: { view: AssetsView }) {
  const money = useMoney();
  const ledger = useLedger();
  const today = useToday();
  const archived = (ledger?.pots ?? []).filter((p) => p.archived);
  const [open, setOpen] = useState<Open>(null);
  const close = () => setOpen(null);
  const pot = open && open.kind !== "new" ? view.pots.find((p) => p.id === open.id) : undefined;
  // Silinecek kumbara arşivde de olabilir (view.pots yalnızca etkinleri içerir).
  const toDelete = open?.kind === "delete" ? (ledger?.pots ?? []).find((p) => p.id === open.id) : undefined;
  const deleteInfo = toDelete
    ? (() => {
        const own = (ledger?.potAllocations ?? []).filter((a) => a.potId === toDelete.id && a.date <= today);
        return { balance: own.reduce((sum, a) => sum + a.amount, 0), records: own.length };
      })()
    : null;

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

  async function remove() {
    if (!toDelete) return;
    try {
      const p = toDelete;
      await undoable(() => repo.deletePot(p.id), `${p.name} silindi`, "remove");
    } catch (e) {
      toast(errorText(e) === "Kaydedilemedi." ? "Silinemedi." : errorText(e), "error");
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

      {archived.length > 0 && (
        <details className="group rounded-card bg-surface px-4 shadow-soft">
          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between text-[13px] font-semibold text-muted [&::-webkit-details-marker]:hidden">
            Arşivdeki kumbaralar ({archived.length})
            <ChevronDownIcon size={16} className="transition-transform group-open:rotate-180" />
          </summary>
          <ul className="pb-1.5">
            {archived.map((p) => (
              <li key={p.id} className="flex min-h-12 items-center justify-between gap-3 border-t border-line-soft">
                <span className="truncate text-body">{p.name}</span>
                <span className="flex flex-none items-center">
                  <button
                    type="button"
                    onClick={() => void undoable(() => repo.unarchivePot(p.id), `${p.name} geri getirildi`, "success")}
                    className="flex h-11 items-center rounded-full px-3 text-[13px] font-bold text-accent-ink"
                  >
                    Geri getir
                  </button>
                  <button
                    type="button"
                    onClick={() => setOpen({ kind: "delete", id: p.id })}
                    aria-label={`${p.name} kumbarasını sil`}
                    className="-mr-2 flex size-11 items-center justify-center rounded-[14px] text-faint"
                  >
                    <TrashIcon size={16} />
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}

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
            onDelete={() => setOpen({ kind: "delete", id: pot.id })}
            onDone={close}
          />
        )}
      </Sheet>

      <ConfirmSheet open={open?.kind === "archive"} title={`${pot?.name ?? "Kumbara"} arşivlensin mi?`} confirmLabel="Arşivle" onConfirm={archive} onClose={close}>
        İçindeki {money.tl(pot?.balance ?? 0)} serbest bakiyene döner. Kumbara listeden kalkar; “Arşivdeki kumbaralar”dan geri getirebilirsin.
      </ConfirmSheet>

      <ConfirmSheet open={open?.kind === "delete" && !!toDelete} title={`${toDelete?.name ?? "Kumbara"} silinsin mi?`} confirmLabel="Kumbarayı sil" onConfirm={remove} onClose={close}>
        {deleteInfo && deleteInfo.balance > 0 ? `İçindeki ${money.tl(deleteInfo.balance)} serbest bakiyene döner. ` : ""}
        Kumbara ve {deleteInfo?.records ?? 0} kaydı tamamen silinir. Hesaptaki yatırma ve çekimler silinmez, yalnızca bu kumbarayla bağları kalkar.
        {toDelete && !toDelete.archived && " Geçmişini saklamak istersen silmek yerine arşivle."}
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

const RECORDS_SHOWN = 6;

function PotDetail({
  pot,
  unallocated,
  onEdit,
  onArchive,
  onDelete,
  onDone,
}: {
  pot: PotView;
  unallocated: number;
  onEdit: () => void;
  onArchive: () => void;
  onDelete: () => void;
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
  const [showAll, setShowAll] = useState(false);
  const [linked, setLinked] = useState<{ record: PotAllocation; movement: Movement } | null>(null);

  const free = Math.max(0, unallocated);
  const amount = parseTL(text);
  const limit = dir === "add" ? free : pot.balance;
  const over = amount !== null && amount > limit;
  const movementById = new Map((ledger?.movements ?? []).map((m) => [m.id, m]));
  const records = (ledger?.potAllocations ?? [])
    .filter((a) => a.potId === pot.id)
    .sort((a, b) => (a.date === b.date ? 0 : a.date < b.date ? 1 : -1));
  const shown = showAll ? records : records.slice(0, RECORDS_SHOWN);

  function recordLabel(a: PotAllocation): string {
    const m = a.movementId ? movementById.get(a.movementId) : undefined;
    if (!m) return a.amount > 0 ? "Eklendi" : "Çıkarıldı";
    return m.type === "deposit" ? "Hesaba yatırma" : m.type === "withdraw" ? "Hesaptan çekim" : "Altına aktarım";
  }

  async function save() {
    if (amount === null || amount <= 0) return setError("Tutarı gir.");
    if (over) return setError(dir === "add" ? "Serbest bakiyede bu kadar para yok." : "Kumbarada bu kadar para yok.");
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

  async function removeRecord(a: PotAllocation) {
    const m = a.movementId ? movementById.get(a.movementId) : undefined;
    if (m) return setLinked({ record: a, movement: m });
    try {
      await undoable(() => repo.deleteAllocation(a.id), "Kumbara kaydı silindi", "remove");
    } catch (e) {
      toast(errorText(e) === "Kaydedilemedi." ? "Silinemedi." : errorText(e), "error");
    }
  }

  async function removeLinked() {
    if (!linked) return;
    const { movement } = linked;
    setLinked(null);
    try {
      await undoable(() => repo.deleteMovement(movement.id), `${MOVEMENT_LABEL[movement.type]} silindi`, "remove");
    } catch (e) {
      toast(errorText(e) === "Kaydedilemedi." ? "Silinemedi." : errorText(e), "error");
    }
  }

  return (
    <>
      <PotCard pot={pot} wide />
      <p className="-mt-1 text-label leading-snug font-medium text-muted">
        Kumbara, hesaptaki paranın bir kısmını bu hedef için ayırır. Para hesapta kalır ve kâr payı kazanmaya devam eder; eklediğin tutar
        yalnızca serbest bakiyenden düşer.
      </p>
      <Segmented
        label="Kumbara işlemi"
        value={dir}
        onChange={(v) => {
          setDir(v);
          setError(null);
        }}
        options={[
          { value: "add", label: "Para ekle" },
          { value: "remove", label: "Para çıkar" },
        ]}
      />

      {dir === "add" && free === 0 ? (
        <div className="flex flex-col gap-3 rounded-[20px] bg-accent-soft p-4">
          <span className="flex flex-col gap-1">
            <span className="text-body font-bold">Serbest bakiye yok</span>
            <span className="text-label leading-snug text-muted">
              Hesaptaki paranın hepsi kumbaralarda ya da henüz bakiye girilmedi. Kumbaraya eklemek için hesaba para yatır ya da güncel bakiyeni gir.
            </span>
          </span>
          <PrimaryButton
            onClick={() => {
              onDone();
              sheets.openMovement("deposit", pot.id);
            }}
          >
            Para yatır ve bu kumbaraya ekle
          </PrimaryButton>
          <button
            type="button"
            onClick={() => {
              onDone();
              sheets.openBalance();
            }}
            className="-mt-1 h-11 text-[14px] font-bold text-accent-ink"
          >
            Bakiye gir
          </button>
        </div>
      ) : dir === "remove" && pot.balance === 0 ? (
        <p className="rounded-[20px] bg-bg p-4 text-label leading-snug font-medium text-muted">Kumbarada para yok; çıkarılacak bir şey yok.</p>
      ) : (
        <>
          <AmountField big label={dir === "add" ? "Eklenecek tutar" : "Çıkarılacak tutar"} value={text} onChange={setText} />
          {over ? (
            <p className="-mt-1 text-label leading-snug font-semibold text-negative">
              {dir === "add" ? `Serbest bakiyende ${money.tl(free)} var; en fazla bu kadar eklenebilir.` : `Kumbarada ${money.tl(pot.balance)} var.`}
            </p>
          ) : (
            <ChangePreview
              rows={(() => {
                const k = amount !== null && amount > 0 ? amount : 0;
                const potRow = { label: pot.name, from: pot.balance, to: pot.balance + (dir === "add" ? k : -k) };
                const freeRow = { label: "Serbest bakiye", from: free, to: free + (dir === "add" ? -k : k) };
                return dir === "add" ? [freeRow, potRow] : [potRow, freeRow];
              })()}
            />
          )}
          {error && <ErrorText>{error}</ErrorText>}
          <PrimaryButton onClick={save} disabled={busy}>
            {dir === "add" ? "Kumbaraya ekle" : "Kumbaradan çıkar"}
          </PrimaryButton>
          {dir === "add" && (
            <button
              type="button"
              onClick={() => {
                onDone();
                sheets.openMovement("deposit", pot.id);
              }}
              className="-mt-1 h-11 rounded-full text-[14px] font-bold text-accent-ink"
            >
              Hesaba yeni para yatırarak ekle
            </button>
          )}
        </>
      )}

      {records.length > 0 && (
        <section className="flex flex-col" aria-labelledby="pot-records">
          <h3 id="pot-records" className="pb-1 text-label font-bold text-muted">
            Kayıtlar
          </h3>
          <ul>
            {shown.map((a) => (
              <li key={a.id} className="flex min-h-12 items-center gap-2 border-b border-line-soft last:border-0">
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-body">{recordLabel(a)}</span>
                  <span className="text-label text-muted">{shortDate(a.date, today)}</span>
                </span>
                <span className={cx("text-body font-bold", flowTone(a.amount))}>{money.delta(a.amount)}</span>
                <button
                  type="button"
                  onClick={() => void removeRecord(a)}
                  aria-label={`${shortDate(a.date, today)} ${recordLabel(a)} kaydını sil`}
                  className="-mr-2 flex size-11 flex-none items-center justify-center rounded-[14px] text-faint"
                >
                  <TrashIcon size={16} />
                </button>
              </li>
            ))}
          </ul>
          {records.length > RECORDS_SHOWN && (
            <button type="button" onClick={() => setShowAll((v) => !v)} className="h-11 text-[13px] font-bold text-accent-ink">
              {showAll ? "Daha az göster" : `Tümünü göster (${records.length})`}
            </button>
          )}
        </section>
      )}

      <div className="grid grid-cols-3 gap-2">
        <button type="button" onClick={onEdit} className="h-12 rounded-full border border-line text-[14px] font-bold">
          Düzenle
        </button>
        <button type="button" onClick={onArchive} className="h-12 rounded-full border border-line text-[14px] font-bold text-muted">
          Arşivle
        </button>
        <button type="button" onClick={onDelete} className="h-12 rounded-full border border-line text-[14px] font-bold text-negative">
          Sil
        </button>
      </div>

      <ConfirmSheet
        open={linked !== null}
        title={`${linked ? MOVEMENT_LABEL[linked.movement.type] : ""} silinsin mi?`}
        confirmLabel="Sil"
        onConfirm={removeLinked}
        onClose={() => setLinked(null)}
      >
        Bu kayıt {linked ? shortDate(linked.movement.date, today) : ""} tarihli {linked ? money.tl(linked.movement.amount) : ""} tutarındaki{" "}
        {linked ? MOVEMENT_LABEL[linked.movement.type].toLocaleLowerCase("tr") : ""} hareketine bağlı. Hesaptaki hareket ve kumbara kaydı birlikte
        silinir.
      </ConfirmSheet>
    </>
  );
}

const MOVEMENT_LABEL: Record<Movement["type"], string> = { deposit: "Yatırma", withdraw: "Çekim", transfer: "Aktarım" };
