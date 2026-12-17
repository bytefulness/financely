import { Link, Outlet, createRootRoute, useRouterState } from "@tanstack/react-router";
import { AssetSheetsProvider } from "../features/assets/AssetSheets";
import { QuickAddProvider, useQuickAdd } from "../features/quick-add/QuickAdd";
import { useAutoRecurring } from "../features/recurring/useAutoRecurring";
import { useShortcut } from "../features/shortcuts/useShortcut";
import { PillNav } from "../ui/PillNav";
import { Toaster } from "../ui/Toast";

export const Route = createRootRoute({
  component: RootLayout,
  notFoundComponent: NotFound,
});

/** Alt menü yalnızca dört sekme ekranında; geri başlıklı alt sayfalarda gizli (tasarımdaki gibi). */
const TAB_PATHS = new Set(["/", "/harcamalar", "/varliklar", "/ayarlar"]);

function RootLayout() {
  const path = useRouterState({ select: (s) => s.location.pathname.replace(/\/+$/, "") || "/" });
  const tabs = TAB_PATHS.has(path);
  useAutoRecurring();
  return (
    <QuickAddProvider>
      <AssetSheetsProvider>
        <div
          className={`mx-auto min-h-dvh w-full max-w-[430px] px-5 pt-[max(24px,calc(env(safe-area-inset-top)+12px))] ${
            tabs ? "pb-[calc(128px+env(safe-area-inset-bottom))]" : "pb-[calc(28px+env(safe-area-inset-bottom))]"
          }`}
        >
          <main>
            <Outlet />
          </main>
          {tabs && <Nav />}
          <Startup />
          <Toaster />
        </div>
      </AssetSheetsProvider>
    </QuickAddProvider>
  );
}

/** Sağlayıcıların içinde olması gereken açılış işleri. */
function Startup() {
  useShortcut();
  return null;
}

function Nav() {
  const { openNew } = useQuickAdd();
  return <PillNav onQuickAdd={openNew} />;
}

function NotFound() {
  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-title">Sayfa bulunamadı</h1>
      <Link to="/" className="text-body text-accent-ink">
        Ana ekrana dön
      </Link>
    </section>
  );
}
