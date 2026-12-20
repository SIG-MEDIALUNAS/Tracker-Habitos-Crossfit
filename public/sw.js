// Service worker de la app: notificaciones (locales y push). No cachea páginas,
// así cada apertura trae la última versión desplegada.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

// Push desde el servidor (si se configura): { titulo, cuerpo, tag }
self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { titulo: e.data && e.data.text() }; }
  e.waitUntil(
    self.registration.showNotification(d.titulo || "Avisos de tu plan", {
      body: d.cuerpo || "", tag: d.tag || "aviso", icon: d.icono || "/av/1f514.png", badge: "/badge-96.png",
    })
  );
});

// Al tocar la notificación, abre la app (o trae al frente la que ya está abierta)
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((lista) => {
      for (const c of lista) { if ("focus" in c) return c.focus(); }
      return self.clients.openWindow("/");
    })
  );
});
