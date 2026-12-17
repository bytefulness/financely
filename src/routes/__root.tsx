import { Link, Outlet, createRootRoute } from "@tanstack/react-router";
import { useState } from "react";
import { PillNav } from "../ui/PillNav";
import { Sheet } from "../ui/Sheet";

export const Route = createRootRoute({
  component: RootLayout,
  notFoundComponent: NotFound,
});

function RootLayout() {
  const [quickAddOpen, setQuickAddOpen] = useState(false);

  return (
    <div className="mx-auto min-h-dvh w-full max-w-[430px] px-5 pt-[max(24px,env(safe-area-inset-top))] pb-[calc(112px+env(safe-area-inset-bottom))]">
      <main>
        <Outlet />
      </main>
      <PillNav onQuickAdd={() => setQuickAddOpen(true)} />
      <Sheet open={quickAddOpen} onClose={() => setQuickAddOpen(false)} title="Hızlı ekle">
        <p className="text-body text-muted">Hızlı ekleme 4. adımda yapılacak.</p>
      </Sheet>
    </div>
  );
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
