/* PWA mínimo: responde à rede (requisito para instalação em vários navegadores) e recebe os avisos. */
self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  event.respondWith(fetch(event.request));
});

const BUTTONS = [
  { action: "complete", title: "Concluir" },
  { action: "snooze", title: "Lembrar em 10 min" },
];

function openPages() {
  return self.clients.matchAll({ type: "window", includeUncontrolled: true });
}

async function tellPages(message) {
  for (const page of await openPages()) page.postMessage(message);
}

/*
 * Aviso enviado pelo servidor (api/_lib/pushEngine.ts), com o sistema fechado ou
 * em segundo plano. Precisa sempre mostrar algo: o navegador tira a permissão de
 * quem recebe calado.
 */
self.addEventListener("push", (event) => {
  let n = {};
  try {
    n = event.data.json();
  } catch {
    /* conteúdo ilegível: avisa do mesmo jeito */
  }
  const show = self.registration.showNotification(n.title || "Coffe Planner", {
    body: n.title ? n.body : "Você tem um aviso novo.",
    tag: n.tag,
    // Sem isto, o segundo teste só trocaria o primeiro na lista de avisos, sem aparecer.
    renotify: n.tag === "teste",
    icon: "/icon-192.png",
    badge: "/badge-96.png",
    lang: "pt-BR",
    silent: Boolean(n.silent),
    actions: n.task ? BUTTONS : [],
    data: { href: n.href, task: n.task, token: n.token },
  });
  // As telas abertas põem o aviso no sino.
  event.waitUntil(show.then(() => tellPages({ type: "push" })));
});

/* "Concluir" e "Lembrar em 10 min" num aviso do servidor: resolve sem abrir nada. */
async function answer(action, data) {
  try {
    const res = await fetch("/api/touch?acao=aviso", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: data.token, fazer: action === "complete" ? "concluir" : "adiar" }),
    });
    const result = await res.json();
    if (!res.ok) throw new Error(result.error);
    await tellPages({ type: "notice-answered", action, task: data.task, at: result.at });
  } catch {
    await self.registration.showNotification(
      action === "complete" ? "A atividade não foi concluída" : "O lembrete não foi adiado",
      {
        body: `${data.task?.title || "Atividade"}. Toque para abrir o Coffe Planner.`,
        tag: `falhou:${data.task?.id}`,
        renotify: true,
        icon: "/icon-192.png",
        badge: "/badge-96.png",
        lang: "pt-BR",
        data: { href: data.href },
      }
    );
  }
}

/*
 * Clique numa notificação. As que vêm da página não têm token: com o sistema
 * aberto, quem conclui ou adia é ela, que tem a sessão da pessoa.
 */
async function click(action, data) {
  if (action !== "open" && data.token) return answer(action, data);
  const href = typeof data.href === "string" && data.href.startsWith("/") ? data.href : "/app";
  const pages = await openPages();
  const page = pages.find((c) => c.focused) || pages.find((c) => c.visibilityState === "visible") || pages[0];
  if (!page) return self.clients.openWindow(href);
  page.postMessage({ type: "notification-click", action, href, task: data.task });
  // Concluir ou adiar resolve ali mesmo, sem tirar a pessoa do que está fazendo.
  return action === "open" ? page.focus() : undefined;
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(click(event.action || "open", event.notification.data || {}));
});
