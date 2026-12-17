import { useEffect, useState } from "react";
import { localToday, type Day } from "../domain/dates";

/** Cihaz saatine göre bugün; gece yarısı ve sekmeye dönüşte yenilenir. */
export function useToday(): Day {
  const [today, setToday] = useState(localToday);
  useEffect(() => {
    const refresh = () => setToday(localToday());
    const now = new Date();
    const msToMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime() + 500;
    const t = window.setTimeout(refresh, msToMidnight);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearTimeout(t);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [today]);
  return today;
}
