"use strict";

const prefix = "table-tennis-league-";
const cacheName = prefix + "mobile-v5";
const appPage = new URL("index.html", self.registration.scope).href;
const files = [
  appPage, "style.css?v=5", "league.js?v=4", "app.js?v=10", "install.js",
  "manifest.webmanifest", "icons/icon-180.png", "icons/icon-192.png", "icons/icon-512.png"
].map(path => new URL(path, self.registration.scope).href);

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll(files.map(url => new Request(url, {cache: "reload"})));
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith(prefix) && name !== cacheName)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const {request} = event;
  if (request.method !== "GET" || !request.url.startsWith(self.registration.scope)) return;
  const url = new URL(request.url);
  const root = new URL(self.registration.scope);
  if (request.mode === "navigate" && (url.pathname === root.pathname || url.pathname === new URL(appPage).pathname)) {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response.ok) return response;
      } catch {
        // Use the installed page when the network is unavailable.
      }
      const cache = await caches.open(cacheName);
      return (await cache.match(appPage)) || Response.error();
    })());
  } else if (files.includes(request.url)) {
    event.respondWith((async () => {
      const cache = await caches.open(cacheName);
      return (await cache.match(request)) || fetch(request);
    })());
  }
});
