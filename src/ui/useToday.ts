import { useEffect, useState } from "react";
import { localToday, type Day } from "../domain/dates";

/**
 * Cihaz saatine göre bugün. Gece yarısı, uygulamaya dönüşte (görünürlük, odak, sayfanın
 * önbellekten dönmesi) ve dakikada bir yenilenir: telefonda arka plandaki uygulamanın
 * zamanlayıcısı askıya alınır, dönüş olayı da her zaman gelmez; gün eskide kalmasın.
 */
export function useToday(): Day {
  const [today, setToday] = useState(localToday);
  useEffect(() => {
    const refresh = () => setToday(localToday());
    const now = new Date();
    const msToMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime() + 500;
    const t = window.setTimeout(refresh, msToMidnight);
    const tick = window.setInterval(refresh, 60_000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    window.addEventListener("pageshow", refresh);
    return () => {
      window.clearTimeout(t);
      window.clearInterval(tick);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pageshow", refresh);
    };
  }, [today]);
  return today;
}
