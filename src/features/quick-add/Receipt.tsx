import { useCallback, useLayoutEffect, useRef } from "react";
import type { UndoToken } from "../../db";
import type { Day } from "../../domain/dates";
import { shortDate } from "../../domain/format";
import type { Kurus } from "../../domain/money";
import { CategoryIcon } from "../../ui/categoryIcons";
import { feedback } from "../../ui/feedback";
import { useMoney } from "../../ui/privacy";
import { cx } from "../../ui/primitives";
import { undoToken } from "../../ui/undoable";

export type ReceiptData = {
  /** Her kayıtta artar; yeni fiş eskisinin yerine baştan basılır. */
  id: number;
  title: string;
  /** Başlık girildiyse kategori adı; değilse başlık zaten kategori adıdır. */
  category: string | null;
  icon: string;
  note: string | undefined;
  date: Day;
  today: Day;
  /** Toplam (taksitlide planın toplamı). */
  amount: Kurus;
  installments: { count: number; first: Kurus; rest: Kurus } | null;
  crossing: "over" | "near" | null;
  token: UndoToken | null;
};

/** Basma: kâğıt bu kadar adımda, adım aralarında kısa duraklamayla çıkar. */
const PRINT_STEPS = 4;
const PRINT_MS = 1050;
const PRINT_DELAY = 120;
const LEAVE_MS = 380;

const upper = (s: string) => s.toLocaleUpperCase("tr");

/**
 * Yeni harcamadan sonra ekranın üstündeki yazıcı ağzından çıkan fiş. Sayfayı kapatmaz:
 * fişin dışı dokunmaya açık kalır. Kendiliğinden kalkar (fare üstündeyken ya da
 * odak içindeyken süre durur); fişe dokunmak da kaldırır. "Geri al" fişin altında.
 * Hareket azaltma açıksa yalnızca belirip kaybolur.
 */
export function Receipt({ data, onClose }: { data: ReceiptData; onClose: () => void }) {
  const money = useMoney();
  const slotRef = useRef<HTMLDivElement>(null);
  const paperRef = useRef<HTMLDivElement>(null);
  const leaving = useRef(false);
  const clipRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const paper = paperRef.current!;
    const slot = slotRef.current!;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const final = data.crossing ? "warn" : "success";
    const timers: number[] = [];
    const anims: Animation[] = [];
    if (reduce) {
      anims.push(paper.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: "ease-out" }));
      feedback(final);
    } else {
      anims.push(
        slot.animate([{ transform: "scaleX(0.2)", opacity: 0 }, { transform: "scaleX(1)", opacity: 1 }], {
          duration: 180,
          easing: "cubic-bezier(.2,.9,.3,1.2)",
        }),
      );
      // Her adımda kâğıt bir parça ilerler ve bekler: termal yazıcının kesik kesik çıkışı.
      const frames: Keyframe[] = [];
      for (let i = 0; i < PRINT_STEPS; i++) {
        const from = -100 + (100 * i) / PRINT_STEPS;
        const to = -100 + (100 * (i + 1)) / PRINT_STEPS;
        frames.push({ transform: `translateY(${from}%)`, offset: i / PRINT_STEPS, easing: "cubic-bezier(.3,.7,.4,1)" });
        frames.push({ transform: `translateY(${to}%)`, offset: (i + 0.72) / PRINT_STEPS });
      }
      frames.push({ transform: "translateY(0)", offset: 1 });
      anims.push(paper.animate(frames, { duration: PRINT_MS, delay: PRINT_DELAY, fill: "backwards" }));
      for (let i = 0; i < PRINT_STEPS; i++) timers.push(window.setTimeout(() => feedback("tick"), PRINT_DELAY + (PRINT_MS * i) / PRINT_STEPS));
      timers.push(window.setTimeout(() => feedback(final), PRINT_DELAY + PRINT_MS));
    }
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      anims.forEach((a) => a.cancel());
    };
  }, [data]);

  const leave = useCallback(() => {
    if (leaving.current) return;
    leaving.current = true;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const paper = paperRef.current;
    if (!paper) return onClose();
    // Düşerken kâğıt kutunun dışına çıkabilsin.
    if (clipRef.current) clipRef.current.style.overflow = "visible";
    // Yırtılıp düşer: önce küçük bir çekiş, sonra dönerek aşağı kayar.
    const out = reduce
      ? paper.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: "forwards" })
      : paper.animate(
          [
            { transform: "translateY(0) rotate(0)", opacity: 1 },
            { transform: "translateY(-6px) rotate(-1.5deg)", opacity: 1, offset: 0.2 },
            { transform: "translate(14px, 56px) rotate(5deg)", opacity: 0 },
          ],
          { duration: LEAVE_MS, easing: "cubic-bezier(.5,0,.75,0)", fill: "forwards" },
        );
    slotRef.current?.animate([{ opacity: 1 }, { opacity: 0, transform: "scaleX(0.3)" }], {
      duration: LEAVE_MS,
      delay: reduce ? 0 : 120,
      fill: "forwards",
    });
    out.onfinish = onClose;
  }, [onClose]);

  const undo = () => {
    const token = data.token;
    leave();
    if (token) void undoToken(token);
  };

  const when = `${shortDate(data.date)} ${data.date.slice(0, 4)}${data.date === data.today ? ` · ${clock()}` : ""}`;
  const status = data.crossing === "over" ? "Aylık bütçe aşıldı" : data.crossing === "near" ? "Bütçenin %90'ı doldu" : null;

  return (
    <div className="pointer-events-none fixed inset-x-0 top-[max(10px,env(safe-area-inset-top))] z-[60] mx-auto flex w-full max-w-[430px] flex-col items-center px-9">
      {/* Yazıcı ağzı: kâğıt bunun altından çıkar. */}
      <div ref={slotRef} aria-hidden="true" className="relative z-10 h-3.5 w-full rounded-full bg-ink shadow-nav">
        <div className="absolute inset-x-4 top-[5px] h-1 rounded-full bg-black/70" />
      </div>
      <div ref={clipRef} className="-mt-[7px] w-[calc(100%-20px)] overflow-hidden pb-6 drop-shadow-[0_14px_22px_rgba(26,15,69,.22)]">
        <div
          ref={paperRef}
          role="status"
          aria-label={`Harcama kaydedildi: ${data.title}, ${money.tl(data.amount)}${status ? `. ${status}` : ""}`}
          onClick={leave}
          className="receipt-paper receipt pointer-events-auto flex cursor-pointer flex-col bg-[#FFFEFA] px-5 pt-5 pb-6 text-ink"
        >
          <div aria-hidden="true" className="flex flex-col items-center gap-1 text-center">
            <span className="flex items-center gap-1.5">
              <span className="text-[16px] font-extrabold tracking-[-0.02em] italic">Finans</span>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <path d="M8.5 8.5a5 5 0 0 1 0 7M12 6a8.5 8.5 0 0 1 0 12M15.5 3.5a12 12 0 0 1 0 17" />
              </svg>
            </span>
            <span className="font-mono text-[11px] tracking-[0.08em] text-muted">{upper(when)}</span>
          </div>

          <Rule />

          <div aria-hidden="true" className="flex items-center gap-2.5">
            <span className="flex size-8 flex-none items-center justify-center rounded-[10px] bg-accent-soft text-accent">
              <CategoryIcon icon={data.icon} size={16} />
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-[15px] leading-[1.3] font-bold">{data.title}</span>
              {data.category && <span className="truncate font-mono text-[11px] tracking-[0.06em] text-muted">{upper(data.category)}</span>}
            </span>
          </div>
          {data.note && (
            <p aria-hidden="true" className="mt-2.5 line-clamp-3 font-mono text-[12px] leading-[1.45] whitespace-pre-line text-ink/70 [overflow-wrap:anywhere]">
              {data.note}
            </p>
          )}

          <Rule />

          <div aria-hidden="true" className="flex flex-col gap-1 font-mono">
            {data.installments && (
              <Line
                label={`${data.installments.count} TAKSİT`}
                value={`${data.installments.count} × ${money.tl(data.installments.rest)}`}
                muted
              />
            )}
            {data.installments && data.installments.first !== data.installments.rest && (
              <Line label="İLK TAKSİT" value={money.tl(data.installments.first)} muted />
            )}
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-[12px] font-bold tracking-[0.1em]">TOPLAM</span>
              <span className="min-w-0 truncate text-[20px] font-extrabold tracking-[-0.02em] tabular-nums">{money.tl(data.amount)}</span>
            </div>
          </div>

          <Rule />

          <div aria-hidden="true" className="flex flex-col items-center gap-1 text-center">
            <span className="flex items-center gap-1.5 font-mono text-[12px] font-bold tracking-[0.12em]">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 12.5 10 17 19 7.5" />
              </svg>
              KAYDEDİLDİ
            </span>
            {status && (
              <span className={cx("rounded-full px-2.5 py-0.5 text-[12px] font-bold", data.crossing === "over" ? "bg-[#FDECEC] text-negative" : "bg-[#FFF3DC] text-[#7A4B00]")}>
                {status}
              </span>
            )}
          </div>

          {data.token && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                undo();
              }}
              className="relative mt-4 flex h-11 items-center justify-center overflow-hidden rounded-full bg-ink text-[14px] font-bold text-white"
            >
              {/* Kalan süre: bitince fiş kalkar. Fare üstündeyken ya da odak fişteyken durur. */}
              <span
                aria-hidden="true"
                onAnimationEnd={leave}
                style={{ animationDelay: `${PRINT_MS + PRINT_DELAY}ms` }}
                className="receipt-timer absolute inset-y-0 left-0 w-full bg-white/12"
              />
              <span className="relative">Geri al</span>
            </button>
          )}
          {!data.token && <span aria-hidden="true" onAnimationEnd={leave} style={{ animationDelay: `${PRINT_MS + PRINT_DELAY}ms` }} className="receipt-timer h-0" />}
        </div>
      </div>
    </div>
  );
}

function Rule() {
  return <div aria-hidden="true" className="my-3.5 border-t-[1.5px] border-dashed border-ink/20" />;
}

function Line({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return (
    <div className={cx("flex items-baseline justify-between gap-3 text-[12px]", muted && "text-muted")}>
      <span className="tracking-[0.08em]">{label}</span>
      <span className="min-w-0 truncate tabular-nums">{value}</span>
    </div>
  );
}

function clock(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}
