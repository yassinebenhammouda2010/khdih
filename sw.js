// Kihdih - Service worker : affichage des notifications (locales et Web Push)

const API = new URL(self.location.href).searchParams.get("api") || "";

// Dossier des images de notification (à côté de sw.js, à la racine du site)
const NOTIF_ASSETS = "assets/notif/";

function visuals(tag) {
    const match = /(Fajr|Dhuhr|Asr|Maghrib|Isha)/.exec(tag || "");
    const key = (match ? match[1] : "Dhuhr").toLowerCase();
    const base = self.registration.scope + NOTIF_ASSETS;
    return {
        icon: base + "icon.png",
        badge: base + "badge.png",
        image: base + `banner-${key}.png`
    };
}

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));


async function subscriptionId(endpoint) {
    const data = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(endpoint));
    return [...new Uint8Array(data)]
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("")
        .slice(0, 32);
}


// Une notification arrive du serveur (même écran éteint / navigateur fermé)
self.addEventListener("push", (event) => {

    event.waitUntil((async () => {

        let title = "🕌 تنبيه الصلاة";
        let body = "";
        let tag = "kihdih-push";
        let mode = "simple";

        try {
            const sub = await self.registration.pushManager.getSubscription();

            if (sub && API) {
                const id = await subscriptionId(sub.endpoint);
                const response = await fetch(`${API}/message?id=${id}`);

                if (response.ok) {
                    const m = await response.json();
                    title = m.title || title;
                    body = m.body || body;
                    tag = m.tag || tag;
                    mode = m.mode || mode;
                }
            }
        } catch (e) { /* on affiche quand même une notification */ }

        const options = { body, tag, lang: "ar", dir: "rtl", ...visuals(tag) };

        if (mode === "vibrate") {
            // Vibration longue (environ 10 secondes) - Android
            options.vibrate = [2000, 700, 2000, 700, 2000, 700, 2000];
        }

        if (mode === "takbir") {
            options.vibrate = [400, 200, 400];
            options.actions = [{ action: "stop", title: "⏹ إيقاف الصوت" }];

            // Si le site est ouvert à l'écran, on lui demande de jouer le takbir
            const clients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
            for (const client of clients) {
                client.postMessage({ type: "takbir" });
            }
        }

        await self.registration.showNotification(title, options);

    })());
});


async function tellClients(message) {
    const clients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of clients) client.postMessage(message);
    return clients;
}


// Clic sur la notification ou sur son bouton "إيقاف" : on arrête le son
self.addEventListener("notificationclick", (event) => {

    event.notification.close();

    event.waitUntil((async () => {

        const clients = await tellClients({ type: "stop-takbir" });

        // Bouton "إيقاف" : on arrête seulement le son, sans ouvrir le site
        if (event.action === "stop") return;

        if (clients.length > 0) return clients[0].focus();
        return self.clients.openWindow("prayer.html");

    })());
});


// Notification fermée (croix, balayage) : on arrête aussi le son
self.addEventListener("notificationclose", (event) => {
    event.waitUntil(tellClients({ type: "stop-takbir" }));
});