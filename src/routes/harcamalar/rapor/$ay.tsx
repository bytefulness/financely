import { createFileRoute, notFound } from "@tanstack/react-router";
import { isMonthKey } from "../../../domain/dates";
import { ReportPage } from "../../../features/report/ReportPage";

export const Route = createFileRoute("/harcamalar/rapor/$ay")({
  beforeLoad: ({ params }) => {
    if (!isMonthKey(params.ay)) throw notFound();
  },
  component: Report,
});

function Report() {
  const { ay } = Route.useParams();
  return <ReportPage month={ay} />;
}
