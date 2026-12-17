import { useEffect, useRef, useState, type ReactNode } from "react";
import { cx } from "../../ui/primitives";

export type Slide = { id: string; label: string; content: ReactNode };

/**
 * Yana kaydırılan kartlar. Kaydırma tarayıcının kendi yaslama (scroll-snap) ile
 * yapılır; kartlar kaydırma konumuna göre yumuşakça döner, geri çekilir ve
 * soluklaşır (3D). Stil, yeniden çizim olmadan requestAnimationFrame ile yazılır.
 * "Hareketi azalt" açıksa dönüş yapılmaz, yalnızca hafif soluklaşma kalır.
 */
export function CardCarousel({ slides, label }: { slides: Slide[]; label: string }) {
  const scroller = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;

    const update = () => {
      frame = 0;
      const items = Array.from(el.children) as HTMLElement[];
      if (items.length === 0) return;
      const pad = parseFloat(getComputedStyle(el).scrollPaddingLeft) || 0;
      const max = el.scrollWidth - el.clientWidth;
      const step = items.length > 1 ? items[1]!.offsetLeft - items[0]!.offsetLeft : el.clientWidth;
      let nearest = 0;
      let best = Infinity;
      items.forEach((item, i) => {
        // Kartın yaslandığı kaydırma konumu; son kart sağa dayanır.
        const target = Math.min(Math.max(0, item.offsetLeft - pad), max);
        const p = Math.max(-1, Math.min(1, (target - el.scrollLeft) / step));
        const a = Math.abs(p);
        if (a < best) [best, nearest] = [a, i];
        const card = item.firstElementChild as HTMLElement | null;
        if (!card) return;
        card.style.opacity = String(1 - a * 0.3);
        if (reduce) return;
        card.style.transformOrigin = p > 0 ? "0% 50%" : "100% 50%";
        card.style.transform = `perspective(1100px) rotateY(${(-p * 24).toFixed(2)}deg) translateZ(${(-a * 70).toFixed(1)}px) scale(${(1 - a * 0.05).toFixed(3)})`;
      });
      setIndex(nearest);
    };

    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    el.addEventListener("scroll", onScroll, { passive: true });
    const ro = new ResizeObserver(onScroll);
    ro.observe(el);
    return () => {
      el.removeEventListener("scroll", onScroll);
      ro.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [slides.length]);

  function go(i: number) {
    const el = scroller.current;
    const item = el?.children[i] as HTMLElement | undefined;
    if (!el || !item) return;
    const pad = parseFloat(getComputedStyle(el).scrollPaddingLeft) || 0;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ left: item.offsetLeft - pad, behavior: reduce ? "auto" : "smooth" });
  }

  return (
    <section aria-roledescription="carousel" aria-label={label} className="flex flex-col gap-2.5">
      <div
        ref={scroller}
        className="-mx-5 -my-12 flex snap-x snap-mandatory scroll-px-5 gap-3 overflow-x-auto overscroll-x-contain px-5 py-12 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {slides.map((s, i) => (
          <div
            key={s.id}
            role="group"
            aria-roledescription="kart"
            aria-label={`${i + 1} / ${slides.length}: ${s.label}`}
            className="w-[calc(100%-28px)] flex-none snap-start snap-always"
          >
            <div className="will-change-transform">{s.content}</div>
          </div>
        ))}
      </div>
      {slides.length > 1 && (
        <div className="flex justify-center gap-1">
          {slides.map((s, i) => (
            <button
              key={s.id}
              type="button"
              onClick={() => go(i)}
              aria-label={`${s.label} kartına geç`}
              aria-current={i === index}
              className="flex h-6 w-7 items-center justify-center"
            >
              <span
                className={cx(
                  "h-1.5 rounded-full transition-all duration-300",
                  i === index ? "w-5 bg-accent" : "w-1.5 bg-[#CFCBE0]",
                )}
              />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
