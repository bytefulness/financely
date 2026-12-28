import { createFileRoute } from "@tanstack/react-router";
import { periodOf } from "../../domain/cycle";
import { isMonthKey } from "../../domain/dates";
import { useCutoff } from "../../ui/cycle";
import { useToday } from "../../ui/useToday";
import { ExpensesPage } from "../../features/expenses/ExpensesPage";

export const Route = createFileRoute("/harcamalar/")({
  validateSearch: (search: Record<string, unknown>): { ay?: string } =>
    typeof search.ay === "string" && isMonthKey(search.ay) ? { ay: search.ay } : {},
  component: ExpensesRoute,
});

function ExpensesRoute() {
  const { ay } = Route.useSearch();
  const navigate = Route.useNavigate();
  const cutoff = useCutoff();
  // Gün değişince (uygulama açık kalmışken kesim günü geçince) bu dönem de değişsin.
  const today = useToday();
  const month = ay ?? periodOf(today, cutoff);
  return <ExpensesPage month={month} onMonthChange={(m) => navigate({ search: { ay: m }, replace: true })} />;
}
