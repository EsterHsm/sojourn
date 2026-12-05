/* =========================================================================
   SOJOURN — service worker
   Makes Sojourn installable and lets the pages open without internet.
   Always tries the network first, so new files show up right away;
   the saved copy is used only when there is no connection.
   When you change files, you do NOT need to edit this file.
   ========================================================================= */

const CACHE = "sojourn-v1";

// Pages and files saved for offline use
const CORE = [
  "index.html", "signup.html", "home.html", "app.html", "terms.html",
  "style.css", "about-photos.css", "auth.css", "home.css", "app.css", "shell.css", "planner.css", "terms.css",
  "script.js", "auth.js", "home.js", "app.js", "shell.js", "planner.js", "install.js", "config.js",
  "manifest.json", "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png"
];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      // One missing file must not stop the install, so add them one by one
      return Promise.all(CORE.map(function (url) {
        return cache.add(url).catch(function () {});
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (key) { return key !== CACHE; }).map(function (key) { return caches.delete(key); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (event) {
  const request = event.request;
  const url = new URL(request.url);

  // Only this website's own files. Google, weather and the server API
  // (/api/...) always go straight to the network.
  if (request.method !== "GET" || url.origin !== self.location.origin || url.pathname.indexOf("/api/") === 0) {
    return;
  }

  event.respondWith(
    fetch(request).then(function (response) {
      if (response.ok) {
        const copy = response.clone();
        caches.open(CACHE).then(function (cache) { cache.put(request, copy); });
      }
      return response;
    }).catch(function () {
      return caches.match(request, { ignoreSearch: true }).then(function (saved) {
        if (saved) { return saved; }
        // A page that was never saved: show the home page instead
        if (request.mode === "navigate") { return caches.match("home.html"); }
        return new Response("", { status: 504, statusText: "Offline" });
      });
    })
  );
});
