import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { ZodError } from "zod";
import { RepoError, repo } from "../../db";
import { formatGrams, formatTL, parseTL } from "../../domain/money";
import { reachesTarget, type PotDraw } from "../../domain/pots";
import { ChevronRightIcon, GoldIcon } from "../../ui/icons";
import { DateChip } from "../../ui/DateChip";
import { shortDate } from "../../domain/format";
import { useMoney } from "../../ui/privacy";
import { ChoiceChip, ErrorText, IconTile, PrimaryButton, Segmented, cx, flowTone } from "../../ui/primitives";
import { ConfirmSheet } from "../../ui/ConfirmSheet";
import type { CashEntry } from "../../domain/cash";
import { MOVEMENT_NOTE_MAX } from "../../domain/schemas";
import { Sheet } from "../../ui/Sheet";
import { undoable } from "../../ui/undoable";
import { useToday } from "../../ui/useToday";
import { AmountField, ChangePreview, PotDrawPicker, parseGrams, suggestDraws, useAssets, type ChangeRow } from "./parts";

type MovementType = "deposit" | "withdraw" | "transfer";
type GoldTab = "price" | "buy" | "sell";
type Open =
  | { kind: "movement"; type: MovementType; potId?: string }
  | { kind: "balance" }
  | { kind: "gold"; tab: GoldTab }
  | { kind: "cash" }
  | null;

type Api = {
  openMovement: (type: MovementType, potId?: string) => void;
  openBalance: () => void;
  openGold: (tab?: GoldTab) => void;
  /** Cüzdan: nakit bakiyesi ve sayım. */
  openCash: () => void;
};
const Ctx = createContext<Api | null>(null);

export function useAssetSheets(): Api {
  const api = useContext(Ctx);
  if (!api) throw new Error("AssetSheetsProvider eksik");
  return api;
}

export function errorText(e: unknown): string {
  if (e instanceof RepoError) return e.message;
  if (e instanceof ZodError) return "Girdiğin bilgileri kontrol et.";
  if (e instanceof Error && e.name === "PotInvariantError") return e.message;
  return "Kaydedilemedi.";
}

export function AssetSheetsProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState<Open>(null);
  const [key, setKey] = useState(0);
  const show = useCallback((o: Open) => {
    setKey((k) => k + 1);
    setOpen(o);
  }, []);
  const api = useMemo<Api>(
    () => ({
      openMovement: (type, potId) => show({ kind: "movement", type, potId }),
      openBalance: () => show({ kind: "balance" }),
      openGold: (tab = "price") => show({ kind: "gold", tab }),
      openCash: () => show({ kind: "cash" }),
    }),
    [show],
  );
  const close = () => setOpen(null);
  return (
    <Ctx.Provider value={api}>
      {children}
      <Sheet open={open?.kind === "movement"} onClose={close} title="Kâr payı hesabı">
        {open?.kind === "movement" && <MovementForm key={key} initial={open.type} initialPotId={open.potId} onDone={close} />}
      </Sheet>
      <Sheet open={open?.kind === "balance"} onClose={close} title="Bakiye gir">
        {open?.kind === "balance" && <BalanceForm key={key} onDone={close} />}
      </Sheet>
      <Sheet open={open?.kind === "gold"} onClose={close} title="Altın">
        {open?.kind === "gold" && <GoldForm key={key} initial={open.tab} onDone={close} />}
      </Sheet>
      <Sheet open={open?.kind === "cash"} onClose={close} title="Cüzdan">
        {open?.kind === "cash" && <CashForm key={key} onDone={close} onWithdraw={() => api.openMovement("withdraw")} />}
      </Sheet>
    </Ctx.Provider>
  );
}

const SAVE_LABEL: Record<MovementType, string> = {
  deposit: "Yatırmayı kaydet",
  withdraw: "Çekimi kaydet",
  transfer: "Aktarımı kaydet",
};

function MovementForm({ initial, initialPotId, onDone }: { initial: MovementType; initialPotId?: string; onDone: () => void }) {
  const today = useToday();
  const money = useMoney();
  const view = useAssets();
  const [type, setType] = useState<MovementType>(initial);
  const [amountText, setAmountText] = useState("");
  const [date, setDate] = useState(today);
  const [potId, setPotId] = useState<string | null>(initialPotId ?? null);
  const [source, setSource] = useState<"unallocated" | "pot">(initialPotId && initial === "withdraw" ? "pot" : "unallocated");
  const [direction, setDirection] = useState<"toGold" | "fromGold">("toGold");
  // Çekilen para varsayılan olarak cüzdana geçer (nakit harcamalar oradan düşer).
  const [toCash, setToCash] = useState(true);
  // Yatırılan para dışarıdan mı (maaş, havale) yoksa cüzdandaki nakitten mi geliyor.
  const [fromCash, setFromCash] = useState(false);
  const walletHasCash = (view?.cash.balance ?? 0) > 0;
  const [gramsText, setGramsText] = useState("");
  const [priceText, setPriceText] = useState("");
  const [shortfall, setShortfall] = useState(0);
  const [draws, setDraws] = useState<PotDraw[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const pots = useMemo(() => view?.pots ?? [], [view]);
  const latestPrice = view?.gold.price?.pricePerGram;
  useEffect(() => {
    if (latestPrice && !priceText) setPriceText(formatTL(latestPrice).slice(1));
  }, [latestPrice, priceText]);

  // Seçilen günde ya da sonrasında bakiye girişi varsa hareket güncel bakiyeyi değiştirmez (gün sonu kuralı).
  const last = view?.account.lastSnapshot;
  const coveredBy = last && last.date >= date ? last.date : null;

  const grams = parseGrams(gramsText);
  const price = parseTL(priceText);
  const amount = type === "transfer" ? (grams && price ? Math.round(grams * price) : null) : parseTL(amountText);

  // Çıkışlarda (çekim, altına aktarım) kumbaralardan düşülecek açık var mı?
  const outflow = (type === "withdraw" && source === "unallocated") || (type === "transfer" && direction === "toGold");
  useEffect(() => {
    let live = true;
    if (!outflow || !amount || amount <= 0) {
      setShortfall(0);
      return;
    }
    repo.previewWithdrawal({ date, amount }).then((p) => {
      if (!live) return;
      setShortfall(p.shortfall);
      setDraws((d) => (d.reduce((s, x) => s + x.amount, 0) === p.shortfall ? d : suggestDraws(p.shortfall, pots)));
    });
    return () => {
      live = false;
    };
  }, [outflow, amount, date, pots]);

  // Kaydetmeden önce hesap bakiyesinin ve serbest/kumbara tutarının ne olacağı. Seçilen günü bir bakiye
  // girişi kapsıyorsa güncel bakiye değişmez; o durumda önizleme yanıltacağından gösterilmez.
  const preview: ChangeRow[] = [];
  if (view && amount && amount > 0 && !coveredBy) {
    const balance = view.account.balance;
    const free = Math.max(0, view.unallocated);
    const pot = potId ? pots.find((p) => p.id === potId) : undefined;
    const inflow = type === "deposit" || (type === "transfer" && direction === "fromGold");
    preview.push({ label: "Hesap bakiyesi", from: balance, to: balance + (inflow ? amount : -amount) });
    if (type === "withdraw" && toCash) preview.push({ label: "Cüzdan", from: view.cash.balance, to: view.cash.balance + amount });
    if (type === "deposit" && fromCash) preview.push({ label: "Cüzdan", from: view.cash.balance, to: view.cash.balance - amount });
    if (type === "deposit" && pot) preview.push({ label: pot.name, from: pot.balance, to: pot.balance + amount });
    else if (type === "withdraw" && source === "pot") {
      if (pot) preview.push({ label: pot.name, from: pot.balance, to: pot.balance - amount });
    } else preview.push({ label: "Serbest bakiye", from: free, to: inflow ? free + amount : free - (amount - shortfall) });
  }

  async function save() {
    setError(null);
    if (!amount || amount <= 0) return setError(type === "transfer" ? "Gram ve gram fiyatını gir." : "Tutarı gir.");
    setBusy(true);
    try {
      const potDraws = shortfall > 0 ? draws : [];
      if (type === "withdraw" && source === "pot" && !potId) throw new RepoError("invalidPotSplit", "Bir kumbara seç.");
      const pot = type === "deposit" && potId ? pots.find((p) => p.id === potId) : undefined;
      const goal = !!pot && reachesTarget(pot.balance, pot.balance + amount, pot.target);
      await undoable(
        async () => {
          if (type === "deposit") await repo.deposit({ date, amount, potId, fromCash: fromCash && walletHasCash });
          else if (type === "withdraw") {
            if (source === "pot") await repo.withdraw({ date, amount, fromPotId: potId!, toCash });
            else await repo.withdraw({ date, amount, potDraws, toCash });
          } else if (direction === "toGold") await repo.transferToGold({ date, grams: grams!, pricePerGram: price!, potDraws });
          else await repo.transferFromGold({ date, grams: grams!, pricePerGram: price! });
        },
        goal ? `Yatırma kaydedildi · ${pot!.name} hedefine ulaştı!` : type === "deposit" ? "Yatırma kaydedildi" : type === "withdraw" ? (toCash ? "Çekim kaydedildi · cüzdana geçti" : "Çekim kaydedildi") : "Aktarım kaydedildi",
        goal ? "celebrate" : "success",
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
      <Segmented
        label="Hareket türü"
        value={type}
        onChange={setType}
        options={[
          { value: "deposit", label: "Yatır" },
          { value: "withdraw", label: "Çek" },
          { value: "transfer", label: "Altın" },
        ]}
      />

      {type !== "transfer" && <AmountField big label="Tutar" value={amountText} onChange={setAmountText} autoFocus />}

      {type === "deposit" && walletHasCash && (
        <div className="flex flex-col gap-2">
          <span className="text-label font-semibold text-muted">Nereden?</span>
          <div className="flex gap-2">
            <ChoiceChip selected={!fromCash} onClick={() => setFromCash(false)}>
              Dışarıdan
            </ChoiceChip>
            <ChoiceChip selected={fromCash} onClick={() => setFromCash(true)}>
              Cüzdandan
            </ChoiceChip>
          </div>
          {fromCash && (
            <span className="text-label leading-snug font-medium text-muted">Nakit cüzdandan hesaba geçer, net varlık değişmez.</span>
          )}
        </div>
      )}

      {type === "deposit" && pots.length > 0 && (
        <div className="flex flex-col gap-2">
          <span className="text-label font-semibold text-muted">Bir kumbaraya ayır (isteğe bağlı)</span>
          <div className="flex flex-wrap gap-2">
            <ChoiceChip selected={potId === null} onClick={() => setPotId(null)}>
              Ayırma
            </ChoiceChip>
            {pots.map((p) => (
              <ChoiceChip key={p.id} selected={potId === p.id} onClick={() => setPotId(p.id)}>
                {p.name}
              </ChoiceChip>
            ))}
          </div>
        </div>
      )}

      {type === "withdraw" && (
        <div className="flex flex-col gap-2">
          <span className="text-label font-semibold text-muted">Nereye?</span>
          <div className="flex gap-2">
            <ChoiceChip selected={toCash} onClick={() => setToCash(true)}>
              Cüzdana
            </ChoiceChip>
            <ChoiceChip selected={!toCash} onClick={() => setToCash(false)}>
              Başka yere
            </ChoiceChip>
          </div>
        </div>
      )}

      {type === "withdraw" && (
        <div className="flex flex-col gap-2">
          <span className="text-label font-semibold text-muted">Nereden düşülsün?</span>
          <div role="radiogroup" aria-label="Nereden düşülsün?" className="flex flex-col rounded-[18px] border border-line">
            {(
              [
                ["unallocated", "Serbest bakiye", view ? money.tl(Math.max(0, view.unallocated)) : ""],
                ["pot", "Bir kumbaradan", ""],
              ] as const
            ).map(([v, label, right], i) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={source === v}
                disabled={v === "pot" && pots.length === 0}
                onClick={() => setSource(v)}
                className={cx("flex h-[54px] items-center gap-3 px-3.5 text-left disabled:opacity-40", i === 0 && "border-b border-line-soft")}
              >
                <span className={cx("size-5 flex-none rounded-full border-solid", source === v ? "border-[6px] border-accent" : "border-2 border-[#C4C1D4]")} />
                <span className="flex-1 text-body">{label}</span>
                <span className="text-[13px] font-medium text-muted">{right}</span>
                {v === "pot" && <ChevronRightIcon size={15} className="text-muted" />}
              </button>
            ))}
          </div>
          {source === "pot" && (
            <div className="flex flex-wrap gap-2">
              {pots.map((p) => (
                <ChoiceChip key={p.id} selected={potId === p.id} onClick={() => setPotId(p.id)}>
                  {p.name} · {money.tl(p.balance)}
                </ChoiceChip>
              ))}
            </div>
          )}
          <span className="text-label leading-snug font-medium text-muted">
            {toCash
              ? "Para cüzdanına geçer, net varlık değişmez. Nakit harcadıkça cüzdandan düşer."
              : "Çekilen para harcama sayılmaz, getiri hesabından da düşülür."}
          </span>
        </div>
      )}

      {type === "transfer" && (
        <div className="flex flex-col gap-3">
          <div className="flex gap-2">
            <ChoiceChip selected={direction === "toGold"} onClick={() => setDirection("toGold")}>
              Hesaptan altına
            </ChoiceChip>
            <ChoiceChip selected={direction === "fromGold"} onClick={() => setDirection("fromGold")}>
              Altından hesaba
            </ChoiceChip>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <AmountField label="Gram" value={gramsText} onChange={setGramsText} suffix="g" autoFocus />
            <AmountField label="Gram fiyatı" value={priceText} onChange={setPriceText} />
          </div>
          <div className="flex h-[58px] items-center gap-3 rounded-[18px] border border-line px-3.5">
            <IconTile size={36}>
              <GoldIcon size={17} />
            </IconTile>
            <span className="flex-1 text-body">{direction === "toGold" ? "Altına" : "Hesaba"}</span>
            <span className="text-[15px] font-bold">{amount ? money.tl(amount) : "—"}</span>
          </div>
          <span className="text-label leading-snug font-medium text-muted">
            Net varlık değişmez; para {direction === "toGold" ? "hesaptan çıkar, altın olarak girer" : "altından çıkar, hesaba girer"}.
            {direction === "fromGold" && view && ` Eldeki altın: ${formatGrams(view.gold.position.grams)}.`}
          </span>
        </div>
      )}

      {shortfall > 0 && outflow && (
        <>
          <p className="text-label font-semibold text-ink">
            Serbest bakiye yetmiyor; {money.tl(shortfall)} kumbaralardan düşülecek.
          </p>
          <PotDrawPicker key={shortfall} shortfall={shortfall} pots={pots} draws={draws} onChange={setDraws} />
        </>
      )}

      <ChangePreview rows={preview} />

      <div className="flex gap-2">
        <DateChip value={date} onChange={setDate} />
      </div>
      {coveredBy && (
        <p className="text-label leading-snug font-medium text-muted">
          {coveredBy === today ? "Bugün" : shortDate(coveredBy, today)} girdiğin bakiye bu hareketi içeriyor sayılır: güncel bakiye
          değişmez, yalnızca getiri hesabı düzelir.
        </p>
      )}
      <ErrorText>{error}</ErrorText>
      <PrimaryButton onClick={save} disabled={busy}>
        {SAVE_LABEL[type]}
      </PrimaryButton>
    </>
  );
}

function BalanceForm({ onDone }: { onDone: () => void }) {
  const today = useToday();
  const money = useMoney();
  const view = useAssets();
  const [text, setText] = useState("");
  const [date, setDate] = useState(today);
  const [shortfall, setShortfall] = useState(0);
  const [draws, setDraws] = useState<PotDraw[]>([]);
  const [error, setError] = useState<string | null>(null);
  const balance = parseTL(text);
  const pots = useMemo(() => view?.pots ?? [], [view]);
  const last = view?.account.lastSnapshot;

  useEffect(() => {
    let live = true;
    if (balance === null || balance < 0) return setShortfall(0);
    repo.previewBalance({ date, balance }).then((p) => {
      if (!live) return;
      setShortfall(p.shortfall);
      setDraws(suggestDraws(p.shortfall, pots));
    });
    return () => {
      live = false;
    };
  }, [balance, date, pots]);

  async function save() {
    setError(null);
    if (balance === null || balance < 0) return setError("Bakiyeyi gir.");
    try {
      await undoable(() => repo.setBalance({ date, balance, potDraws: shortfall > 0 ? draws : [] }), "Bakiye kaydedildi", "success");
      onDone();
    } catch (e) {
      setError(errorText(e));
    }
  }

  return (
    <>
      <AmountField big label="Hesaptaki bakiye" value={text} onChange={setText} autoFocus />
      <p className="text-label leading-snug font-medium text-muted">
        {last ? `Son giriş: ${last.date.split("-").reverse().join(".")} · ${money.tl(last.balance)}. ` : ""}
        Seçtiğin günün hareketleri bu bakiyeye dahil sayılır. Oran, iki bakiye girişi arasındaki gerçek büyümeden hesaplanır.
      </p>
      {shortfall > 0 && (
        <>
          <p className="text-label font-semibold text-ink">Bu bakiye kumbaraların toplamından az; {money.tl(shortfall)} kumbaralardan düşülecek.</p>
          <PotDrawPicker key={shortfall} shortfall={shortfall} pots={pots} draws={draws} onChange={setDraws} />
        </>
      )}
      <div className="flex gap-2">
        <DateChip value={date} onChange={setDate} label="Bakiye tarihi" />
      </div>
      <ErrorText>{error}</ErrorText>
      <PrimaryButton onClick={save}>Bakiyeyi kaydet</PrimaryButton>
    </>
  );
}

/**
 * Cüzdan: kayıtlara göre nakit, elden gelen nakdi ekleme ve sayım. Sayım, kaydedilmemiş küçük
 * harcamaları düzeltir (bakiye girişi gibi, o günün sonundaki tutar). Altta son kayıtlar;
 * yanlış girilen dokunarak silinir.
 */
function CashForm({ onDone, onWithdraw }: { onDone: () => void; onWithdraw: () => void }) {
  const today = useToday();
  const money = useMoney();
  const view = useAssets();
  const [tab, setTab] = useState<"add" | "count">("add");
  const [text, setText] = useState("");
  const [note, setNote] = useState("");
  const [date, setDate] = useState(today);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<CashEntry | null>(null);
  const cash = view?.cash;
  const amount = parseTL(text);

  async function save() {
    setError(null);
    try {
      if (tab === "add") {
        if (!amount || amount <= 0) return setError("Eklenen tutarı gir.");
        await undoable(() => repo.addCash({ date, amount, note }), "Nakit cüzdana eklendi", "success");
      } else {
        if (amount === null || amount < 0) return setError("Cüzdandaki tutarı gir.");
        await undoable(() => repo.countCash({ date, balance: amount }), "Cüzdan sayımı kaydedildi", "success");
      }
      onDone();
    } catch (e) {
      setError(errorText(e));
    }
  }

  async function remove() {
    const e = deleting;
    setDeleting(null);
    if (!e) return;
    try {
      await undoable(() => (e.kind === "count" ? repo.deleteSnapshot(e.id) : repo.deleteMovement(e.id)), "Cüzdan kaydı silindi", "remove");
    } catch (err) {
      setError(errorText(err));
    }
  }

  return (
    <>
      <div className="flex flex-col items-center gap-1 pt-1 text-center">
        <span className="text-label font-semibold text-muted">Kayıtlara göre cüzdanda</span>
        <span className="text-[34px] leading-none font-extrabold tracking-[-0.03em]">{cash ? money.tl(cash.balance) : "—"}</span>
        <span className="text-label text-muted">
          {cash && (cash.monthIn > 0 || cash.monthSpent > 0)
            ? `Bu ay +${money.tl(cash.monthIn)} girdi · ${money.tl(cash.monthSpent)} nakit harcandı`
            : cash?.lastCount
              ? `Son sayım ${shortDate(cash.lastCount.date, today)}`
              : "Henüz kayıt yok"}
        </span>
      </div>
      {cash && cash.balance < 0 && (
        <p className="rounded-[14px] bg-[#FFF3DC] px-3.5 py-2.5 text-label leading-snug font-semibold text-[#7A4B00]">
          Kayıtlardan fazla nakit harcanmış görünüyor. Cüzdandaki parayı sayıp gir, düzelsin.
        </p>
      )}

      <Segmented
        label="Cüzdan işlemi"
        value={tab}
        onChange={(t) => {
          setTab(t);
          setText("");
          setError(null);
        }}
        options={[
          { value: "add", label: "Nakit ekle" },
          { value: "count", label: "Cüzdanı say" },
        ]}
      />
      {tab === "add" ? (
        <>
          <AmountField big label="Eklenen tutar" value={text} onChange={setText} />
          <input
            aria-label="Nereden geldi (isteğe bağlı)"
            placeholder="Nereden? (isteğe bağlı: maaş, hediye…)"
            maxLength={MOVEMENT_NOTE_MAX}
            value={note}
            autoCapitalize="sentences"
            onChange={(e) => setNote(e.target.value)}
            className="h-12 rounded-[18px] border border-line px-4 text-[16px] font-semibold outline-none placeholder:font-medium placeholder:text-[#9A97AE] focus:border-accent"
          />
        </>
      ) : (
        <>
          <AmountField big label="Cüzdandaki tutar" value={text} onChange={setText} placeholder={cash ? formatTL(Math.max(0, cash.balance)).slice(1) : "0"} />
          <p className="-mt-2 text-label leading-snug font-medium text-muted">Saydığın tutarı gir; kayıtlarla arasındaki fark düzelir.</p>
        </>
      )}
      <div className="flex gap-2">
        <DateChip value={date} onChange={setDate} label={tab === "add" ? "Tarih" : "Sayım tarihi"} />
      </div>
      <ErrorText>{error}</ErrorText>
      <PrimaryButton onClick={save}>{tab === "add" ? "Nakdi ekle" : "Sayımı kaydet"}</PrimaryButton>
      <button type="button" onClick={onWithdraw} className="-mt-1 h-11 text-[14px] font-bold text-accent-ink">
        Hesaptan cüzdana para çek
      </button>

      {cash && cash.entries.length > 0 && (
        <section aria-label="Son cüzdan kayıtları" className="flex flex-col border-t border-line-soft pt-3">
          <h3 className="pb-1 text-label font-bold text-muted">Son kayıtlar</h3>
          {cash.entries.map((e) => (
            <button
              key={e.id}
              type="button"
              onClick={() => setDeleting(e)}
              aria-label={`${entryTitle(e)}, ${shortDate(e.date, today)}. Silmek için dokun.`}
              className="flex min-h-[52px] items-center justify-between gap-3 border-b border-line-soft text-left last:border-0"
            >
              <span className="flex min-w-0 flex-col">
                <span className="truncate text-body">{entryTitle(e)}</span>
                <span className="text-label text-muted">{shortDate(e.date, today)}</span>
              </span>
              <span className={cx("flex-none text-body font-bold", e.kind === "count" ? "text-muted" : flowTone(e.kind === "toAccount" ? -1 : 1))}>
                {e.kind === "count" || money.hidden ? money.tl(e.amount) : money.delta(e.kind === "toAccount" ? -e.amount : e.amount)}
              </span>
            </button>
          ))}
        </section>
      )}

      <ConfirmSheet open={deleting !== null} title="Cüzdan kaydı silinsin mi?" confirmLabel="Sil" onConfirm={remove} onClose={() => setDeleting(null)}>
        {deleting?.kind === "count"
          ? "Sayım silinince cüzdan bakiyesi kayıtlardan yeniden hesaplanır."
          : deleting?.kind === "add"
            ? "Eklenen nakit cüzdandan düşer."
            : "Bu hareket kâr payı hesabından da silinir; iki taraf birlikte düzelir."}
      </ConfirmSheet>
    </>
  );
}

function entryTitle(e: CashEntry): string {
  switch (e.kind) {
    case "add":
      return e.note ? `Nakit eklendi · ${e.note}` : "Nakit eklendi";
    case "fromAccount":
      return "Hesaptan çekildi";
    case "toAccount":
      return "Hesaba yatırıldı";
    case "count":
      return "Sayım";
  }
}

function GoldForm({ initial, onDone }: { initial: GoldTab; onDone: () => void }) {
  const today = useToday();
  const view = useAssets();
  const [tab, setTab] = useState<GoldTab>(initial);
  const [date, setDate] = useState(today);
  const [priceText, setPriceText] = useState(view?.gold.price ? formatTL(view.gold.price.pricePerGram).slice(1) : "");
  const [gramsText, setGramsText] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setError(null);
    const price = parseTL(priceText);
    if (!price || price <= 0) return setError("Gram fiyatını gir.");
    try {
      const g = tab === "price" ? null : parseGrams(gramsText);
      if (tab !== "price" && !g) return setError("Gramı gir.");
      await undoable(
        () => (tab === "price" ? repo.setGoldPrice({ date, pricePerGram: price }) : repo.addGoldTrade({ date, grams: tab === "buy" ? g! : -g!, pricePerGram: price })),
        tab === "price" ? "Fiyat kaydedildi" : "Altın işlemi kaydedildi",
        "success",
      );
      onDone();
    } catch (e) {
      setError(errorText(e));
    }
  }

  return (
    <>
      <Segmented
        label="Altın işlemi"
        value={tab}
        onChange={setTab}
        options={[
          { value: "price", label: "Fiyat gir" },
          { value: "buy", label: "Alış" },
          { value: "sell", label: "Satış" },
        ]}
      />
      {tab !== "price" && <AmountField label="Gram" value={gramsText} onChange={setGramsText} suffix="g" autoFocus />}
      <AmountField big={tab === "price"} label="Gram fiyatı" value={priceText} onChange={setPriceText} autoFocus={tab === "price"} />
      <p className="text-label leading-snug font-medium text-muted">
        {tab === "price"
          ? "Bütün hesaplarda son girilen fiyat kullanılır."
          : "Hesaptan bağımsız alım/satım (ör. elden altın). Hesaptaki parayla altın almak için hesap kartındaki Altın düğmesini kullan."}
      </p>
      <div className="flex gap-2">
        <DateChip value={date} onChange={setDate} />
      </div>
      <ErrorText>{error}</ErrorText>
      <PrimaryButton onClick={save}>Kaydet</PrimaryButton>
    </>
  );
}
