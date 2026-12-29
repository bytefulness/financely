import { createFileRoute } from "@tanstack/react-router";
import { isMonthKey } from "../../domain/dates";
import { StatementPage } from "../../features/card/StatementPage";

export const Route = createFileRoute("/harcamalar/ekstre")({
  validateSearch: (search: Record<string, unknown>): { d?: string } =>
    typeof search.d === "string" && isMonthKey(search.d) ? { d: search.d } : {},
  component: StatementRoute,
});

function StatementRoute() {
  const { d } = Route.useSearch();
  const navigate = Route.useNavigate();
  return <StatementPage period={d} onPeriodChange={(p) => navigate({ search: { d: p }, replace: true })} />;
}
