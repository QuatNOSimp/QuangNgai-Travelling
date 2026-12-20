"use strict";

const VERSION = "20261220-2";
const CACHE_PREFIX = "qnt-pwa-";
const SHELL_CACHE = CACHE_PREFIX + "shell-" + VERSION;
const RUNTIME_CACHE = CACHE_PREFIX + "runtime-" + VERSION;
const IMAGE_CACHE = CACHE_PREFIX + "images-" + VERSION;
const DATA_CACHE = CACHE_PREFIX + "data-" + VERSION;
const CURRENT_CACHES = [SHELL_CACHE, RUNTIME_CACHE, IMAGE_CACHE, DATA_CACHE];

const APP_SHELL = [
  "./",
  "./index.html",
  "./offline.html",
  "./manifest.webmanifest",
  "./favicon.ico",
  "./images/logo.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png",
  "./icons/apple-touch-icon.png",
  "./icons/favicon-32.png",
  "./icons/favicon.ico",
  "./css/variables.css",
  "./css/reset.css",
  "./css/components.css",
  "./css/loader.css",
  "./css/intro.css",
  "./css/navbar.css",
  "./css/mobile-menu.css",
  "./css/layout.css",
  "./css/home.css",
  "./css/itineraries.css",
  "./css/shop.css",
  "./css/cta.css",
  "./css/footer.css",
  "./css/toolbar.css",
  "./css/map-legacy.css",
  "./css/about.css",
  "./css/modal.css",
  "./css/cart.css",
  "./css/toast.css",
  "./css/gtranslate.css",
  "./css/responsive-base.css",
  "./css/explore.css",
  "./css/destination.css",
  "./css/lightbox.css",
  "./css/itinerary-detail.css",
  "./css/about-culture.css",
  "./css/responsive-pages.css",
  "./css/map.css",
  "./css/motion-overrides.css",
  "./css/checkout.css",
  "./css/account.css",
  "./css/assistant-ui.css",
  "./css/pwa.css",
  "./css/mobile-app.css",
  "./js/app-config.js",
  "./js/utils.js",
  "./js/store.js",
  "./js/ui.js",
  "./js/pwa.js",
  "./js/mobile-app.js",
  "./js/templates.js",
  "./js/translator.js",
  "./js/cart.js",
  "./js/favorites.js",
  "./js/lightbox.js",
  "./js/home.js",
  "./js/explore.js",
  "./js/map-style.js",
  "./js/map-markers.js",
  "./js/map-locator.js",
  "./js/map-directions.js",
  "./js/map-page.js",
  "./js/map-chain.js",
  "./js/itineraries.js",
  "./js/shop.js",
  "./js/about.js",
  "./js/destination.js",
  "./js/auth.js",
  "./js/auth-ui.js",
  "./js/account.js",
  "./js/contact.js",
  "./js/checkout.js",
  "./js/navigation.js",
  "./js/events.js",
  "./js/ai-config.js",
  "./js/ai-state.js",
  "./js/ai-brain.js",
  "./js/ai-api.js",
  "./js/ai-map.js",
  "./js/assistant.js",
  "./js/app.js",
  "./js/intro.js",
  "./js/assistant-patch.js",
  "./data/core.json",
  "./data/destinations.json",
  "./data/itineraries.json",
  "./data/culture.json",
  "./data/products.json",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then(async (cache) => {
      const results = await Promise.allSettled(
        APP_SHELL.map((url) => cache.add(url)),
      );
      const failed = results
        .map((r, i) => (r.status === "rejected" ? APP_SHELL[i] : null))
        .filter(Boolean);
      if (failed.length) console.warn("[SW] Không cache được:", failed);
      console.log("[SW] App shell cached:", VERSION);
    }),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (key) =>
                key.startsWith(CACHE_PREFIX) && !CURRENT_CACHES.includes(key),
            )
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

async function networkFirst(request, cacheName, fallback) {
  try {
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(cacheName);
      await cache.put(request, response.clone());
    }
    return response;
  } catch (error) {
    const cached = await caches.match(request);
    if (cached) return cached;
    if (fallback) {
      const fallbackResponse = await caches.match(fallback);
      if (fallbackResponse) return fallbackResponse;
    }
    console.warn("[SW] Network and cache both unavailable:", request.url);
    throw error;
  }
}

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  const fetched = fetch(request)
    .then((response) => {
      if (response.ok) cache.put(request, response.clone());
      return response;
    })
    .catch((error) => {
      console.warn("[SW] Refresh failed:", request.url);
      throw error;
    });
  if (cached) {
    fetched.catch(() => {});
    return cached;
  }
  return fetched;
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone());
  return response;
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (
    request.method !== "GET" ||
    url.origin !== self.location.origin ||
    url.pathname.startsWith("/api/")
  ) {
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(
      networkFirst(request, RUNTIME_CACHE, "./offline.html").catch(() =>
        caches
          .match("./index.html")
          .then((r) => r || caches.match("./offline.html")),
      ),
    );
    return;
  }

  if (url.pathname.startsWith("/data/") && url.pathname.endsWith(".json")) {
    event.respondWith(networkFirst(request, DATA_CACHE));
    return;
  }

  if (
    url.pathname.endsWith(".css") ||
    url.pathname.endsWith(".js") ||
    url.pathname.endsWith(".webmanifest")
  ) {
    event.respondWith(staleWhileRevalidate(request, RUNTIME_CACHE));
    return;
  }

  if (
    url.pathname.startsWith("/images/") ||
    url.pathname.startsWith("/icons/")
  ) {
    event.respondWith(cacheFirst(request, IMAGE_CACHE));
    return;
  }

  event.respondWith(networkFirst(request, RUNTIME_CACHE));
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});
