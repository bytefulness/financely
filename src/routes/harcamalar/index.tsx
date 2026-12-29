import { createFileRoute } from "@tanstack/react-router";
import { isMonthKey, monthOf } from "../../domain/dates";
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
  // Gün değişince (uygulama açık kalmışken ay dönünce) bu ay da değişsin.
  const today = useToday();
  const month = ay ?? monthOf(today);
  return <ExpensesPage month={month} onMonthChange={(m) => navigate({ search: { ay: m }, replace: true })} />;
}
