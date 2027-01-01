/* Notificaciones de Clover. No guarda páginas ni archivos: solo pinta el aviso y abre su pantalla. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (e) => {
  let d = {};
  try {
    d = e.data ? e.data.json() : {};
  } catch {
    /* El navegador exige mostrar algo siempre que llega un aviso. */
  }
  e.waitUntil(
    self.registration.showNotification(d.titulo || 'Clover', {
      body: d.cuerpo || 'Tienes un aviso nuevo.',
      tag: d.clave,
      icon: '/apple-icon.png',
      lang: 'es-CO',
      data: { enlace: d.enlace },
    }),
  );
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const inicio = new URL('/', self.location.origin);
  let destino = inicio;
  try {
    const pedido = new URL(e.notification.data?.enlace || '/', self.location.origin);
    if (pedido.origin === self.location.origin) destino = pedido;
  } catch {
    /* se abre el inicio */
  }
  e.waitUntil(
    (async () => {
      const abiertas = await self.clients.matchAll({ type: 'window' });
      const una = abiertas.find((v) => v.visibilityState === 'visible') ?? abiertas[0];
      if (una) {
        try {
          await una.focus();
          await una.navigate(destino.href);
          return;
        } catch {
          /* esa pestaña no se deja mover: se abre otra */
        }
      }
      await self.clients.openWindow(destino.href);
    })(),
  );
});
