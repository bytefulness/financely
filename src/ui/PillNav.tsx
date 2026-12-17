import { Link } from "@tanstack/react-router";
import type { ComponentType } from "react";
import { ChartIcon, HomeIcon, PlusIcon, WalletIcon } from "./icons";

type NavItem = {
  to: "/" | "/harcamalar" | "/varliklar";
  label: string;
  Icon: ComponentType<{ size?: number; filled?: boolean }>;
  exact?: boolean;
};

const items: NavItem[] = [
  { to: "/", label: "Ana", Icon: HomeIcon, exact: true },
  { to: "/harcamalar", label: "Harcamalar", Icon: ChartIcon },
  { to: "/varliklar", label: "Varlıklar", Icon: WalletIcon },
];

/**
 * Alt menü: aktif sekme etiketli mor hap, diğerleri yalnızca ikon.
 * Sağda lacivert + (Hızlı ekle).
 */
export function PillNav({ onQuickAdd }: { onQuickAdd: () => void }) {
  return (
    <nav
      aria-label="Ana menü"
      className="fixed inset-x-0 bottom-0 z-20 mx-auto w-full max-w-[430px] px-5 pb-[max(24px,env(safe-area-inset-bottom))]"
    >
      <div className="flex h-16 items-center gap-1 rounded-full bg-surface px-2 shadow-nav">
        {items.map(({ to, label, Icon, exact }) => (
          <Link
            key={to}
            to={to}
            activeOptions={{ exact: exact ?? false }}
            aria-label={label}
            className="flex h-12 min-w-12 items-center justify-center gap-2 rounded-full text-faint transition-colors data-[status=active]:bg-accent-soft data-[status=active]:px-4 data-[status=active]:text-ink"
          >
            {({ isActive }) => (
              <>
                <span className={isActive ? "text-accent" : undefined}>
                  <Icon size={isActive ? 20 : 21} filled={isActive} />
                </span>
                {isActive && <span className="text-body font-bold">{label}</span>}
              </>
            )}
          </Link>
        ))}
        <button
          type="button"
          onClick={onQuickAdd}
          aria-label="Harcama ekle"
          className="ml-auto flex size-12 items-center justify-center rounded-full bg-ink text-white"
        >
          <PlusIcon size={20} />
        </button>
      </div>
    </nav>
  );
}
