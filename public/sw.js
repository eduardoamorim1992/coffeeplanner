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

/*
 * Clique numa notificação. Com o sistema aberto, quem age é a página (ela tem a
 * sessão da pessoa): abre a rota, conclui ou adia. Com ele fechado, abre a rota.
 */
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const action = event.action || "open";
  const href = typeof data.href === "string" && data.href.startsWith("/") ? data.href : "/app";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      const client = clients.find((c) => c.focused) || clients.find((c) => c.visibilityState === "visible") || clients[0];
      if (!client) return self.clients.openWindow(href);
      client.postMessage({ type: "notification-click", action, href, task: data.task });
      // Concluir ou adiar resolve ali mesmo, sem tirar a pessoa do que está fazendo.
      return action === "open" ? client.focus() : undefined;
    })
  );
});
