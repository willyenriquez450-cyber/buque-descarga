/* sw.js · Descarga de buque TAGSA
   Solo sirve para mostrar las alertas como notificación del cel (y abrir la página al tocarla).
   No guarda copias de la página: siempre se carga la versión más nueva del link. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("notificationclick", e => {
  e.notification.close();
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(cs => {
      const c = cs.find(x => "focus" in x);
      return c ? c.focus() : self.clients.openWindow("./");
    })
  );
});
