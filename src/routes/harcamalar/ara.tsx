import { createFileRoute } from "@tanstack/react-router";
import { DATE_PRESETS, type DatePreset } from "../../domain/search";
import { SearchPage, type SearchParams } from "../../features/search/SearchPage";

const ID = /^[0-9a-f-]{36}$/i;
const kurus = (v: unknown) => (typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : undefined);

export const Route = createFileRoute("/harcamalar/ara")({
  // Filtre adreste tutulur: başka sekmeye gidip dönünce ya da yenileyince kaybolmaz.
  validateSearch: (s: Record<string, unknown>): SearchParams => {
    const out: SearchParams = {};
    if (typeof s.q === "string" && s.q) out.q = s.q.slice(0, 60);
    if (typeof s.k === "string") {
      const ids = s.k.split(",").filter((id) => ID.test(id));
      if (ids.length) out.k = ids.join(",");
    }
    const min = kurus(s.min);
    const max = kurus(s.max);
    if (min !== undefined) out.min = min;
    if (max !== undefined) out.max = max;
    if (s.o === "nakit" || s.o === "kart") out.o = s.o;
    if (typeof s.d === "string" && (DATE_PRESETS as readonly string[]).includes(s.d) && s.d !== "all") out.d = s.d as DatePreset;
    return out;
  },
  component: SearchRoute,
});

function SearchRoute() {
  const params = Route.useSearch();
  const navigate = Route.useNavigate();
  return <SearchPage params={params} onChange={(next) => navigate({ search: next, replace: true })} />;
}
