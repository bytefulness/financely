import { createFileRoute, notFound } from "@tanstack/react-router";
import { isMonthKey } from "../../../domain/dates";
import { PageStub } from "../../../ui/PageStub";

export const Route = createFileRoute("/harcamalar/rapor/$ay")({
  beforeLoad: ({ params }) => {
    if (!isMonthKey(params.ay)) throw notFound();
  },
  component: Report,
});

function Report() {
  const { ay } = Route.useParams();
  return <PageStub title={`Ay sonu raporu · ${ay}`} step={7} />;
}
