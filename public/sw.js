/* PWA mínimo: responde à rede (requisito para instalação em vários navegadores). */
self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  event.respondWith(fetch(event.request));
});

/* Clique numa notificação: foca uma aba do app (ou abre uma) na rota indicada. */
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const href = (event.notification.data && event.notification.data.href) || "/";
  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clients) => {
        for (const client of clients) {
          if ("focus" in client) {
            if (href !== "/" && "navigate" in client) client.navigate(href);
            return client.focus();
          }
        }
        return self.clients.openWindow ? self.clients.openWindow(href) : undefined;
      })
  );
});
