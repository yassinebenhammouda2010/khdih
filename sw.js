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

/* =====================================================================
   MODE HORS LIGNE
   En ligne : tout vient du réseau, comme avant (et une copie est gardée).
   Hors ligne : on sert la copie.
   Après modification du site, rien à changer : le réseau reste prioritaire.
   ===================================================================== */

const APP_CACHE = "kihdih-app-v1";
const DATA_CACHE = "kihdih-data-v1";

const APP_FILES = [
    "index.html", "adhkar.html", "aya.html", "bukhari.html", "bukhari-book.html",
    "competition.html", "habits.html", "prayer.html", "qibla.html", "quran.html",
    "surah.html", "tilawat.html",
    ...["adhkar", "aya", "bukhari", "home", "prayer", "qibla", "quran", "style",
        "surah", "tilawat"].map((n) => `css/${n}.css`),
    ...["adhkar", "aya", "bukhari", "habits", "home", "menu", "notifications",
        "prayer", "qibla", "quran", "script", "surah", "tilawat"].map((n) => `js/${n}.js`),
    "assets/audio/adhan.mp3",
    ...["9ol liman al ardhou", "aladhi khala9ani fhowa yahdin", "kala inaha kalimat howa",
        "la2in ata3tom", "notfata ala9a", "ya laytaha kanit al 9adhia",
        "afa hasibtom inama 5ala9nakom 3abatha"].map((n) => `assets/audio/${n}.wav`),
    "assets/notif/icon.png", "assets/notif/badge.png",
    ...["fajr", "dhuhr", "asr", "maghrib", "isha"].map((n) => `assets/notif/banner-${n}.png`)
];

const QURAN = "https://api.alquran.cloud/v1";

// Texte complet du Coran + liste des sourates, téléchargés dès la première visite
const DATA_FILES = [
    `${QURAN}/surah`,
    `${QURAN}/quran/quran-uthmani`,
    `${QURAN}/quran/quran-uthmani-quran-academy`
];

const API_HOSTS = [
    "api.alquran.cloud", "api.aladhan.com", "api.quran.com",
    "mp3quran.net", "raw.githubusercontent.com"
];

// Une réponse redirigée ne peut pas servir à ouvrir une page : on la "nettoie"
async function store(cacheName, key, response) {
    const cache = await caches.open(cacheName);
    const clean = response.redirected
        ? new Response(await response.blob(), { status: 200, headers: response.headers })
        : response;
    await cache.put(key, clean);
}

async function download(cacheName, url) {
    try {
        const cache = await caches.open(cacheName);
        if (await cache.match(url)) return;
        const response = await fetch(url);
        if (response.status === 200) await store(cacheName, url, response);
    } catch (e) { /* un fichier manquant ne bloque pas le reste */ }
}

// Installation rapide : seulement les pages, styles et scripts
const absolute = (f) => new URL(f, self.registration.scope).href;
const isHeavy = (f) => f.startsWith("assets/");

self.addEventListener("install", (event) => {
    event.waitUntil(Promise.all(
        APP_FILES.filter((f) => !isHeavy(f)).map((f) => download(APP_CACHE, absolute(f)))
    ));
});

// Les gros fichiers (sons, images, Coran) viennent ensuite, sans bloquer le mode hors ligne
self.addEventListener("message", (event) => {
    if (!event.data || event.data.type !== "download") return;
    event.waitUntil(Promise.all([
        ...APP_FILES.filter(isHeavy).map((f) => download(APP_CACHE, absolute(f))),
        ...DATA_FILES.map((u) => download(DATA_CACHE, u))
    ]));
});

function json(data) {
    return new Response(JSON.stringify({ code: 200, status: "OK", data }), {
        headers: { "Content-Type": "application/json" }
    });
}

// Reconstruit hors ligne une réponse à partir de données déjà téléchargées
async function rebuild(url) {
    const cache = await caches.open(DATA_CACHE);
    const read = async (u) => {
        const r = await cache.match(u);
        return r ? (await r.json()).data : null;
    };

    // Une sourate, tirée du Coran complet
    let m = url.href.match(/\/v1\/surah\/(\d+)\/quran-uthmani$/);
    if (m) {
        const quran = await read(`${QURAN}/quran/quran-uthmani`);
        const surah = quran && quran.surahs[m[1] - 1];
        return surah ? json({ ...surah, numberOfAyahs: surah.ayahs.length }) : null;
    }

    // Une ayah ("2:255" ou numéro global)
    m = decodeURIComponent(url.href).match(/\/v1\/ayah\/([\d:]+)\/(quran-uthmani-quran-academy)$/);
    if (m) {
        const quran = await read(`${QURAN}/quran/${m[2]}`);
        if (!quran) return null;
        const [s, a] = m[1].split(":").map(Number);
        for (const surah of quran.surahs) {
            const ayah = surah.ayahs.find((x) => a
                ? surah.number === s && x.numberInSurah === a
                : x.number === s);
            if (ayah) {
                const { ayahs, ...info } = surah;
                return json({ ...ayah, surah: { ...info, numberOfAyahs: ayahs.length }, edition: quran.edition });
            }
        }
        return null;
    }

    // Horaires d'un jour, tirés du calendrier du mois
    m = url.pathname.match(/\/v1\/timings\/(\d{2})-(\d{2})-(\d{4})$/);
    if (m) {
        const [, day, month, year] = m;
        const near = (a, b, name) => Math.abs(a.searchParams.get(name) - b.searchParams.get(name)) < 0.1;
        for (const request of await cache.keys()) {
            const saved = new URL(request.url);
            if (saved.pathname !== `/v1/calendar/${year}/${Number(month)}`) continue;
            if (!near(saved, url, "latitude") || !near(saved, url, "longitude")) continue;
            const days = await read(request.url);
            const found = days && days[day - 1];
            if (!found) continue;
            for (const k in found.timings) found.timings[k] = found.timings[k].split(" ")[0];
            return json(found);
        }
    }
    return null;
}

// Garde les horaires du mois en cours et du mois suivant
async function saveCalendar(url) {
    const m = url.pathname.match(/\/v1\/timings\/\d{2}-(\d{2})-(\d{4})$/);
    if (!m) return;
    const month = Number(m[1]);
    const year = Number(m[2]);
    await Promise.all([[year, month], month === 12 ? [year + 1, 1] : [year, month + 1]]
        .map(([y, mo]) => download(DATA_CACHE, `https://api.aladhan.com/v1/calendar/${y}/${mo}${url.search}`)));
}

async function apiResponse(event, url) {
    try {
        const response = await fetch(event.request);
        if (response.status === 200) {
            const copy = response.clone();
            event.waitUntil(store(DATA_CACHE, event.request.url, copy)
                .then(() => saveCalendar(url)).catch(() => {}));
        }
        return response;
    } catch (error) {
        const saved = await caches.match(event.request.url, { cacheName: DATA_CACHE });
        const response = saved || await rebuild(url);
        if (response) return response;
        throw error;
    }
}

// Les lecteurs audio demandent des morceaux de fichier : on les découpe dans la copie
async function slice(request, saved) {
    const m = /bytes=(\d+)-(\d*)/.exec(request.headers.get("range") || "");
    if (!m) return saved;
    const blob = await saved.blob();
    const start = Number(m[1]);
    const end = m[2] ? Math.min(Number(m[2]), blob.size - 1) : blob.size - 1;
    return new Response(blob.slice(start, end + 1), {
        status: 206,
        headers: {
            "Content-Type": saved.headers.get("Content-Type") || "audio/mpeg",
            "Content-Range": `bytes ${start}-${end}/${blob.size}`,
            "Content-Length": String(end - start + 1)
        }
    });
}

async function appResponse(event, url) {
    const key = url.origin + url.pathname;
    try {
        const response = await fetch(event.request);
        if (response.status === 200) {
            event.waitUntil(store(APP_CACHE, key, response.clone()).catch(() => {}));
        }
        return response;
    } catch (error) {
        const names = url.pathname.endsWith("/")
            ? [key + "index.html", key]
            : [key, key + ".html"];
        for (const name of names) {
            const saved = await caches.match(name, { cacheName: APP_CACHE });
            if (saved) return slice(event.request, saved);
        }
        throw error;
    }
}

self.addEventListener("fetch", (event) => {
    if (event.request.method !== "GET") return;
    const url = new URL(event.request.url);

    if (url.origin === self.location.origin) {
        event.respondWith(appResponse(event, url));
    } else if (API_HOSTS.includes(url.hostname)) {
        event.respondWith(apiResponse(event, url));
    }
});

const KIHDiH_CACHE = "kihdih-offline-v1";

const KIHDiH_FILES = [
  "./",
  "./index.html",
  "./quran.html",
  "./surah.html",
  "./aya.html",
  "./prayer.html",
  "./qibla.html",
  "./adhkar.html",
  "./tilawat.html",
  "./bukhari.html",
  "./bukhari-book.html",
  "./habits.html",
  "./competition.html",

  "./manifest.json",

  "./css/style.css",
  "./css/qibla.css",
  "./css/bukhari.css",
  "./css/prayer.css",
  "./css/tilawat.css",
  "./css/adhkar.css",
  "./css/quran.css",
  "./css/aya.css",
  "./css/home.css",
  "./css/surah.css",

  "./js/qibla.js",
  "./js/bukhari.js",
  "./js/notifications.js",
  "./js/aya.js",
  "./js/tilawat.js",
  "./js/menu.js",
  "./js/script.js",
  "./js/adhkar.js",
  "./js/habits.js",
  "./js/surah.js",
  "./js/home.js",
  "./js/quran.js",
  "./js/prayer.js"
];

// Installation : mise en cache des fichiers principaux
self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(KIHDiH_CACHE).then(cache =>
      cache.addAll(KIHDiH_FILES)
    )
  );
});

// Activation : nettoyage des anciens caches Kihdih
self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(key =>
            key.startsWith("kihdih-offline-") &&
            key !== KIHDiH_CACHE
          )
          .map(key => caches.delete(key))
      )
    )
  );
});

// Chargement : cache des fichiers du site
self.addEventListener("fetch", event => {
  const request = event.request;

  if (
    request.method !== "GET" ||
    new URL(request.url).origin !== self.location.origin
  ) {
    return;
  }

  event.respondWith(
    caches.match(request).then(cached => {
      if (cached) return cached;

      return fetch(request).then(response => {
        if (response && response.ok) {
          const copy = response.clone();

          caches.open(KIHDiH_CACHE).then(cache => {
            cache.put(request, copy);
          });
        }

        return response;
      }).catch(() => {
        if (request.mode === "navigate") {
          return caches.match("./index.html");
        }

        return new Response("", {
          status: 503,
          statusText: "Hors ligne"
        });
      });
    })
  );
});

