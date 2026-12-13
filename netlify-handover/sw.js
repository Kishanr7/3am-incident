// Retire the game worker on the old origin. Keep localStorage for repeat visits.
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith('tai-')).map(key => caches.delete(key)));
    await self.registration.unregister();
    const tabs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    await Promise.all(tabs.map(tab => tab.navigate(tab.url).catch(() => {})));
  })());
});
