import { Link, createFileRoute } from "@tanstack/react-router";
import { PageStub } from "../../ui/PageStub";

export const Route = createFileRoute("/varliklar/")({
  component: () => (
    <PageStub title="Varlıklar" step={5}>
      <div className="mt-3 flex flex-col gap-2 text-body">
        <Link to="/varliklar/hesap" className="text-accent-ink">Hesap hareketleri</Link>
        <Link to="/varliklar/ozet" className="text-accent-ink">Varlık detayı</Link>
      </div>
    </PageStub>
  ),
});
