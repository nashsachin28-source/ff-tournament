self.addEventListener('push', function(e) {
  let data = { title: '🔥 NASH SCRIMS — NEW MATCH!', body: 'Naya Tournament Live ho gaya hai! Jaldi join karein.' };
  try { if (e.data) data = e.data.json(); } catch (err) {}
  e.waitUntil(self.registration.showNotification(data.title, {
    body: data.body,
    icon: '/logo.png',
    badge: '/logo.png',
    vibrate: [200, 100, 200],
    tag: 'nash-match-' + Date.now(),
    data: { url: '/' }
  }));
});
self.addEventListener('notificationclick', function(e) {
  e.notification.close();
  e.waitUntil(clients.openWindow('/'));
});