import { Link } from "@tanstack/react-router";
import type { ComponentType } from "react";
import { ChartIcon, HomeIcon, PlusIcon, SettingsIcon, WalletIcon } from "./icons";

type NavItem = {
  to: "/" | "/harcamalar" | "/varliklar" | "/ayarlar";
  label: string;
  Icon: ComponentType<{ size?: number; filled?: boolean }>;
  exact?: boolean;
};

const left: NavItem[] = [
  { to: "/", label: "Ana", Icon: HomeIcon, exact: true },
  { to: "/harcamalar", label: "Harcamalar", Icon: ChartIcon },
];
const right: NavItem[] = [
  { to: "/varliklar", label: "Varlıklar", Icon: WalletIcon },
  { to: "/ayarlar", label: "Ayarlar", Icon: SettingsIcon },
];

function Tab({ to, label, Icon, exact }: NavItem) {
  return (
    <Link
      to={to}
      activeOptions={{ exact: exact ?? false }}
      aria-label={label}
      title={label}
      className="group flex h-full flex-1 items-center justify-center text-faint transition-colors data-[status=active]:text-accent"
    >
      {({ isActive }) => (
        <span className="flex size-12 items-center justify-center rounded-full transition-colors group-data-[status=active]:bg-accent-soft">
          <Icon size={22} filled={isActive} />
        </span>
      )}
    </Link>
  );
}

/**
 * Alt menü: dört sekme yalnızca ikon, eşit aralıklı; ortada büyük + (Hızlı ekle)
 * çubuğun üstüne taşar. Sekme adları ekran okuyucuya aria-label ile söylenir.
 */
export function PillNav({ onQuickAdd }: { onQuickAdd: () => void }) {
  return (
    <nav
      aria-label="Ana menü"
      className="fixed inset-x-0 bottom-0 z-20 mx-auto w-full max-w-[430px] px-5 pb-[max(24px,env(safe-area-inset-bottom))]"
    >
      <div className="flex h-16 items-center rounded-full bg-surface px-2 shadow-nav">
        {left.map((it) => (
          <Tab key={it.to} {...it} />
        ))}
        <div className="flex h-full w-[76px] flex-none items-center justify-center">
          <button
            type="button"
            onClick={onQuickAdd}
            aria-label="Harcama ekle"
            className="flex size-[62px] -translate-y-5 items-center justify-center rounded-full bg-ink text-white shadow-[0_10px_24px_rgba(23,18,58,0.28)] ring-[6px] ring-bg transition-transform active:scale-95"
          >
            <PlusIcon size={28} />
          </button>
        </div>
        {right.map((it) => (
          <Tab key={it.to} {...it} />
        ))}
      </div>
    </nav>
  );
}
