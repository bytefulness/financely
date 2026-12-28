import { useCallback, useLayoutEffect, useRef, type PointerEvent } from "react";
import type { UndoToken } from "../../db";
import type { Day, MonthKey } from "../../domain/dates";
import { monthLabel, shortDate } from "../../domain/format";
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
  /** `last`: son taksitin ekstre dönemi. */
  installments: { count: number; first: Kurus; rest: Kurus; last: MonthKey } | null;
  payment: "card" | "cash";
  crossing: "over" | "near" | null;
  token: UndoToken | null;
};

/** Basma: kâğıt bu kadar adımda, adım aralarında kısa duraklamayla iner. */
const PRINT_STEPS = 5;
const PRINT_MS = 1150;
const PRINT_DELAY = 140;
const LEAVE_MS = 340;
/** Bu kadar yukarı sürüklenirse fiş kalkar. */
const SWIPE_PX = 56;

const upper = (s: string) => s.toLocaleUpperCase("tr");
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Yeni harcamadan sonraki fiş. Telefonun üst kenarı yazıcı ağzıdır: fiş ekranın en
 * üstünden kesik kesik basılarak iner, arkada sayfa bulanık ve koyu mor. Kendiliğinden
 * kalkar (fare fişin üstündeyken ya da Geri al klavyeyle seçiliyken süre durur); ekrana
 * dokunmak, fişi yukarı kaydırmak ya da Esc de kaldırır: fiş geldiği yere geri çekilir.
 * "Geri al" fişin altında. Hareket azaltma açıksa yalnızca belirip kaybolur.
 */
export function Receipt({ data, onClose }: { data: ReceiptData; onClose: () => void }) {
  const money = useMoney();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const paperRef = useRef<HTMLDivElement>(null);
  const hintRef = useRef<HTMLParagraphElement>(null);
  const leaving = useRef(false);
  const printed = useRef(false);
  const drag = useRef<{ y: number; dy: number; moved: boolean } | null>(null);
  /** Sürükleme bitince gelen click fişi kapatmasın. */
  const swallowClick = useRef(false);

  useLayoutEffect(() => {
    const dialog = dialogRef.current!;
    const paper = paperRef.current!;
    // Üst katmanda açılır: sayfa inert olur, Esc kapatır. Odak düğmeye değil fişe gider;
    // yoksa süre çubuğu odak yüzünden durur ve düğme halkayla açılır.
    if (!dialog.open) dialog.showModal();
    paper.focus({ preventScroll: true });
    const final = data.crossing ? "warn" : "success";
    const timers: number[] = [];
    const anims: Animation[] = [];
    anims.push(backdropRef.current!.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240, easing: "ease-out" }));
    if (reducedMotion()) {
      anims.push(paper.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: "ease-out" }));
      printed.current = true;
      feedback(final);
    } else {
      // Her adımda kâğıt bir parça iner ve bekler: termal yazıcının kesik kesik çıkışı.
      // Son adımda hafifçe aşağı esner ve yerine oturur.
      const frames: Keyframe[] = [];
      for (let i = 0; i < PRINT_STEPS; i++) {
        const from = -100 + (100 * i) / PRINT_STEPS;
        const to = -100 + (100 * (i + 1)) / PRINT_STEPS;
        frames.push({ transform: `translateY(${from}%)`, offset: (i / PRINT_STEPS) * 0.9, easing: "cubic-bezier(.3,.7,.4,1)" });
        frames.push({ transform: `translateY(${to}%)`, offset: ((i + 0.7) / PRINT_STEPS) * 0.9 });
      }
      frames.push({ transform: "translateY(0)", offset: 0.9, easing: "ease-out" });
      frames.push({ transform: "translateY(6px)", offset: 0.95, easing: "ease-in-out" });
      frames.push({ transform: "translateY(0)", offset: 1 });
      anims.push(paper.animate(frames, { duration: PRINT_MS, delay: PRINT_DELAY, fill: "backwards" }));
      anims.push(hintRef.current!.animate([{ opacity: 0 }, { opacity: 0, offset: 0.75 }, { opacity: 1 }], { duration: PRINT_DELAY + PRINT_MS + 350 }));
      for (let i = 0; i < PRINT_STEPS; i++) {
        timers.push(window.setTimeout(() => feedback("print"), PRINT_DELAY + ((PRINT_MS * 0.9) * i) / PRINT_STEPS));
      }
      timers.push(
        // Kâğıt yerine oturunca kesici "çıt" eder, ardından kısık onay sesi.
        window.setTimeout(() => feedback("cut"), PRINT_DELAY + PRINT_MS * 0.9),
        window.setTimeout(() => {
          printed.current = true;
          feedback(final, 0.7);
        }, PRINT_DELAY + PRINT_MS + 60),
      );
    }
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      anims.forEach((a) => a.cancel());
    };
  }, [data]);

  /** `byUser`: dokunma, kaydırma ya da Esc; süre dolunca ses çıkmaz, geri alırken de. */
  const leave = useCallback((byUser = false) => {
    if (leaving.current) return;
    leaving.current = true;
    const reduce = reducedMotion();
    if (byUser && !reduce) feedback("whoosh");
    const paper = paperRef.current;
    const finish = () => {
      dialogRef.current?.close();
      onClose();
    };
    if (!paper) return finish();
    // Fiş geldiği yere, ekranın üstüne geri çekilir (sürükleniyorsa bulunduğu yerden).
    const out = reduce
      ? paper.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: "forwards" })
      : paper.animate([{ transform: "translateY(-108%)" }], { duration: LEAVE_MS, easing: "cubic-bezier(.55,0,.8,.2)", fill: "forwards" });
    const fade = { duration: LEAVE_MS - 60, delay: reduce ? 0 : 60, fill: "forwards" } as const;
    hintRef.current?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, fill: "forwards" });
    backdropRef.current?.animate([{ opacity: 1 }, { opacity: 0 }], fade);
    out.onfinish = finish;
  }, [onClose]);

  const undo = () => {
    const token = data.token;
    leave();
    if (token) void undoToken(token);
  };

  // Yukarı kaydırarak kapatma. Aşağı çekince lastik gibi az iner.
  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (!printed.current || leaving.current || (e.target as HTMLElement).closest("button")) return;
    drag.current = { y: e.clientY, dy: 0, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
    e.currentTarget.classList.add("receipt-dragging");
  }
  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d) return;
    const raw = e.clientY - d.y;
    d.dy = raw < 0 ? raw : raw * 0.25;
    if (Math.abs(raw) > 6) d.moved = true;
    e.currentTarget.style.transform = `translateY(${d.dy}px)`;
  }
  function onPointerUp(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    const paper = e.currentTarget;
    paper.classList.remove("receipt-dragging");
    swallowClick.current = d.moved;
    if (d.dy < -SWIPE_PX) return leave(true);
    paper.animate([{ transform: "translateY(0)" }], { duration: 220, easing: "cubic-bezier(.2,.9,.3,1.3)" }).onfinish = () => {
      paper.style.transform = "";
    };
  }

  const when = `${shortDate(data.date)} ${data.date.slice(0, 4)}${data.date === data.today ? ` · ${clock()}` : ""}`;
  const status = data.crossing === "over" ? "Aylık bütçe aşıldı" : data.crossing === "near" ? "Bütçenin %90'ı doldu" : null;

  return (
    <dialog
      ref={dialogRef}
      aria-label="Harcama kaydedildi"
      onCancel={(e) => {
        e.preventDefault();
        leave(true);
      }}
      onClick={() => {
        if (swallowClick.current) swallowClick.current = false;
        else leave(true);
      }}
      className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-hidden bg-transparent p-0 backdrop:bg-transparent"
    >
      {/* Arka plan: sayfa bulanık ve koyu mor; üstte, fişin arkasında hafif bir mor ışık. */}
      <div
        ref={backdropRef}
        aria-hidden="true"
        className="absolute inset-0 bg-[radial-gradient(70%_45%_at_50%_20%,rgba(132,69,247,.5),transparent_75%),linear-gradient(rgba(20,12,54,.62),rgba(14,8,38,.82))] backdrop-blur-[14px] backdrop-saturate-150"
      />
      <div className="relative mx-auto flex w-full max-w-[430px] flex-col items-center px-4">
        <div className="w-full drop-shadow-[0_22px_34px_rgba(0,0,0,.4)]">
          <div
            ref={paperRef}
            role="status"
            tabIndex={-1}
            aria-label={`Harcama kaydedildi: ${data.title}, ${money.tl(data.amount)}${data.payment === "cash" ? ", nakit" : ""}${
              data.installments ? `, ${data.installments.count} taksit, son taksit ${monthLabel(data.installments.last)}` : ""
            }${status ? `. ${status}` : ""}`}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            className="receipt-paper receipt flex cursor-pointer touch-none flex-col bg-[#FFFEFA] px-6 pt-[calc(env(safe-area-inset-top)+30px)] pb-8 text-ink outline-none select-none"
          >
            <div aria-hidden="true" className="flex flex-col items-center gap-1.5 text-center">
              <span className="flex items-center gap-1.5">
                <span className="text-[22px] font-extrabold tracking-[-0.02em] italic">Finans</span>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <path d="M8.5 8.5a5 5 0 0 1 0 7M12 6a8.5 8.5 0 0 1 0 12M15.5 3.5a12 12 0 0 1 0 17" />
                </svg>
              </span>
              <span className="font-mono text-[12px] tracking-[0.1em] text-muted">{upper(when)}</span>
            </div>

            <Rule />

            <div aria-hidden="true" className="flex items-center gap-3">
              <span className="flex size-11 flex-none items-center justify-center rounded-[14px] bg-accent-soft text-accent">
                <CategoryIcon icon={data.icon} size={20} />
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate text-[19px] leading-[1.25] font-bold tracking-[-0.01em]">{data.title}</span>
                {data.category && <span className="truncate font-mono text-[12px] tracking-[0.08em] text-muted">{upper(data.category)}</span>}
              </span>
            </div>
            {data.note && (
              <p aria-hidden="true" className="mt-3.5 line-clamp-3 font-mono text-[13px] leading-[1.5] whitespace-pre-line text-ink/70 [overflow-wrap:anywhere]">
                {data.note}
              </p>
            )}

            <Rule />

            <div aria-hidden="true" className="flex flex-col gap-1.5 font-mono">
              <Line label="ÖDEME" value={data.payment === "cash" ? "NAKİT" : "KART"} />
              {data.installments && (
                <Line label={`${data.installments.count} TAKSİT`} value={`${data.installments.count} × ${money.tl(data.installments.rest)}`} />
              )}
              {data.installments && data.installments.first !== data.installments.rest && (
                <Line label="İLK TAKSİT" value={money.tl(data.installments.first)} />
              )}
              {data.installments && <Line label="SON TAKSİT" value={upper(monthLabel(data.installments.last))} />}
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-[13px] font-bold tracking-[0.12em]">TOPLAM</span>
                <span className="min-w-0 truncate text-[28px] font-extrabold tracking-[-0.03em] tabular-nums">{money.tl(data.amount)}</span>
              </div>
            </div>

            <Rule />

            <div aria-hidden="true" className="flex flex-col items-center gap-2 text-center">
              <span className="flex items-center gap-2 font-mono text-[13px] font-bold tracking-[0.14em]">
                <span className="flex size-5 items-center justify-center rounded-full bg-ink text-white">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5 12.5 10 17 19 7.5" />
                  </svg>
                </span>
                KAYDEDİLDİ
              </span>
              {status && (
                <span
                  className={cx(
                    "rounded-full px-3 py-1 text-[13px] font-bold",
                    data.crossing === "over" ? "bg-[#FDECEC] text-negative" : "bg-[#FFF3DC] text-[#7A4B00]",
                  )}
                >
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
                className="relative mt-5 flex h-12 items-center justify-center overflow-hidden rounded-full bg-ink text-[15px] font-bold text-white"
              >
                {/* Kalan süre: bitince fiş kalkar. */}
                <span
                  aria-hidden="true"
                  onAnimationEnd={() => leave()}
                  style={{ animationDelay: `${PRINT_MS + PRINT_DELAY}ms` }}
                  className="receipt-timer absolute inset-y-0 left-0 w-full bg-white/12"
                />
                <span className="relative">Geri al</span>
              </button>
            )}
            {!data.token && (
              <span aria-hidden="true" onAnimationEnd={() => leave()} style={{ animationDelay: `${PRINT_MS + PRINT_DELAY}ms` }} className="receipt-timer h-0" />
            )}
          </div>
        </div>
        <p ref={hintRef} aria-hidden="true" className="mt-3 text-[13px] font-semibold text-white/70">
          Kapatmak için dokun ya da yukarı kaydır
        </p>
      </div>
    </dialog>
  );
}

function Rule() {
  return <div aria-hidden="true" className="my-4 border-t-[1.5px] border-dashed border-ink/20" />;
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 text-[13px] text-muted">
      <span className="tracking-[0.08em]">{label}</span>
      <span className="min-w-0 truncate tabular-nums">{value}</span>
    </div>
  );
}

function clock(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}
