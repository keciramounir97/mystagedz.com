self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      if ('caches' in self) {
        const cacheNames = await caches.keys();
        await Promise.all(cacheNames.map((cacheName) => caches.delete(cacheName)));
      }

      const clientsList = await self.clients.matchAll({ type: 'window' });
      await self.registration.unregister();

      clientsList.forEach((client) => {
        client.navigate(client.url);
      });
    })(),
  );
});
