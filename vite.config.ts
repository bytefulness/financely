import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import { VitePWA } from "vite-plugin-pwa";
import { manifestShortcuts } from "./src/ui/shortcuts";

export default defineConfig({
  plugins: [
    // Router eklentisi React eklentisinden önce gelmeli.
    // Rotalar ayrı parçalara bölünmez: açık kalan eski sürüm, yeni yayından sonra sunucudan
    // kalkmış bir parçayı istemeye kalkıp "modül yüklenemedi" hatası vermesin. Her şey zaten
    // service worker önbelleğinde; bölmenin kazancı yok.
    tanstackRouter({ target: "react", autoCodeSplitting: false }),
    react(),
    tailwindcss(),
    VitePWA({
      // Yeni sürüm sessizce devreye girer; veri IndexedDB'de olduğu için kayıp olmaz.
      registerType: "autoUpdate",
      injectRegister: "auto",
      includeAssets: ["favicon.svg", "apple-touch-icon.png"],
      manifest: {
        name: "Finans",
        short_name: "Finans",
        description: "Kişisel harcama ve birikim takibi. Veriler yalnızca bu cihazda tutulur.",
        lang: "tr",
        dir: "ltr",
        start_url: "/",
        scope: "/",
        display: "standalone",
        orientation: "portrait",
        background_color: "#F3F2F8",
        theme_color: "#F3F2F8",
        icons: [
          { src: "pwa-192.png", sizes: "192x192", type: "image/png" },
          { src: "pwa-512.png", sizes: "512x512", type: "image/png" },
          { src: "maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
        shortcuts: manifestShortcuts(),
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,woff2}"],
        navigateFallback: "/index.html",
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        cleanupOutdatedCaches: true,
      },
    }),
  ],
});
