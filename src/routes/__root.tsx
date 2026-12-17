import { Link, Outlet, createRootRoute } from "@tanstack/react-router";
import { AssetSheetsProvider } from "../features/assets/AssetSheets";
import { QuickAddProvider, useQuickAdd } from "../features/quick-add/QuickAdd";
import { PillNav } from "../ui/PillNav";
import { Toaster } from "../ui/Toast";

export const Route = createRootRoute({
  component: RootLayout,
  notFoundComponent: NotFound,
});

function RootLayout() {
  return (
    <QuickAddProvider>
      <AssetSheetsProvider>
        <div className="mx-auto min-h-dvh w-full max-w-[430px] px-5 pt-[max(24px,env(safe-area-inset-top))] pb-[calc(112px+env(safe-area-inset-bottom))]">
          <main>
            <Outlet />
          </main>
          <Nav />
          <Toaster />
        </div>
      </AssetSheetsProvider>
    </QuickAddProvider>
  );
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
