// Shows notifications and opens the page they are about. It caches nothing and never handles a page load,
// so a new version of the site is seen at once. Registered only when a player turns notifications on.
self.addEventListener("push", event => {
    let shown = {};
    try { shown = event.data ? event.data.json() : {}; } catch { /* Shown without details: browsers require something. */ }
    event.waitUntil(self.registration.showNotification(shown.title || "Kartarena", {
        body: shown.body || "",
        tag: shown.tag || undefined,
        // A newer one with the same tag replaces the older, and should still be noticed.
        renotify: !!shown.tag,
        icon: "/icon-192.png",
        badge: "/badge-96.png",
        lang: shown.lang || "bg",
        data: { url: shown.url }
    }));
});

self.addEventListener("notificationclick", event => {
    event.notification.close();
    const url = event.notification.data?.url;
    // Only this site's own pages.
    event.waitUntil(self.clients.openWindow(typeof url === "string" && /^\/(en\/)?#\//.test(url) ? url : "/"));
});
