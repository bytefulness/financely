import { Link, createFileRoute } from "@tanstack/react-router";
import { PageStub } from "../../ui/PageStub";

export const Route = createFileRoute("/harcamalar/")({
  component: () => (
    <PageStub title="Harcamalar" step={4}>
      <div className="mt-3 flex flex-col gap-2 text-body">
        <Link to="/harcamalar/kategoriler" className="text-accent-ink">Kategoriler</Link>
        <Link to="/harcamalar/rapor/$ay" params={{ ay: "2026-11" }} className="text-accent-ink">
          Kasım 2026 raporu
        </Link>
      </div>
    </PageStub>
  ),
});
