import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider, createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";
import "./styles.css";
import { LockScreen } from "./features/lock/LockScreen";
import { installFeedback } from "./ui/feedback";
import { installAutoLock, useLock } from "./ui/lock";
import { RouteError } from "./ui/RouteError";
import { reloadOnce } from "./ui/staleBuild";

const router = createRouter({ routeTree, defaultPreload: "intent", scrollRestoration: true, defaultErrorComponent: RouteError });

// Vite, dinamik içe aktarma (ya da ön yüklemesi) başarısız olunca bu olayı atar: yeni sürüm
// yayınlanmış ve eski parça sunucudan kalkmıştır. Bir kez yenilemek yeni sürümü getirir.
window.addEventListener("vite:preloadError", (event) => {
  if (reloadOnce()) event.preventDefault();
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

installFeedback();
installAutoLock();

/**
 * Kilit açıksa uygulamanın yerine kilit ekranı çizilir: sayfalar, açık sheet'ler ve fiş hiç
 * çizilmez (içerik DOM'da da yok). Kilit açılınca yönlendirici kaldığı adresten devam eder.
 */
function App() {
  const { locked } = useLock();
  return locked ? <LockScreen /> : <RouterProvider router={router} />;
}

const root = document.getElementById("root");
if (!root) throw new Error("#root bulunamadı");

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
