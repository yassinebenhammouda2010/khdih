// ========================================
// Kihdih - Notifications (prière + wudhu)
// Web Push (écran éteint) + secours local
// ========================================

(function () {

    // ---------- CONFIGURATION (à remplir après le déploiement du serveur) ----------

    const PUSH_API = "https://kihdih-push.kihdih.workers.dev";      // ex : "https://kihdih-push.ton-compte.workers.dev"
    const VAPID_PUBLIC = "BBWs9EWK40HgYuChd9w5SwfNMp0IMwkpgg6OY2_hqHaWgWbrffF1srC9z5Ue_a_85ToccmDvJogwVbJlmFzBhsw";  // clé publique affichée par generate-keys.js

    const NOTIF_ASSETS = "assets/notif/";  // icône, badge et bannières des notifications

    const TAKBIR_URL = "assets/audio/adhan.mp3";  // chemin du fichier audio (respecte majuscules/minuscules)

    // -------------------------------------------------------------------------------

    const KEY = "kihdih_notif_v1";
    const FIRED_KEY = "kihdih_notif_fired_v1";

    const PRAYERS = [
        { key: "Fajr",    name: "الفجر" },
        { key: "Dhuhr",   name: "الظهر" },
        { key: "Asr",     name: "العصر" },
        { key: "Maghrib", name: "المغرب" },
        { key: "Isha",    name: "العشاء" }
    ];

    const supported = "Notification" in window;
    const pushCapable =
        Boolean(PUSH_API && VAPID_PUBLIC) &&
        "serviceWorker" in navigator &&
        "PushManager" in window &&
        window.isSecureContext;

    // ---------- Réglages ----------

    const defaults = { prayer: false, wudhu: false, wudhuMinutes: 15, mode: "simple", lat: null, lng: null };

    function loadSettings() {
        try { return { ...defaults, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; }
        catch { return { ...defaults }; }
    }

    function saveSettings() {
        try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch {}
    }

    function loadFired() {
        try { return JSON.parse(localStorage.getItem(FIRED_KEY) || "{}"); }
        catch { return {}; }
    }

    function saveFired(fired) {
        try { localStorage.setItem(FIRED_KEY, JSON.stringify(fired)); } catch {}
    }

    let settings = loadSettings();
    let events = [];
    let pushActive = false;


    // ---------- Cloche flottante 🔔 + panneau ----------

    const CSS = `
    .kn-wrap{position:fixed;left:16px;bottom:calc(16px + env(safe-area-inset-bottom,0px));z-index:900;direction:rtl;font-family:"Segoe UI",Tahoma,Arial,sans-serif}
    .kn-bell{position:relative;width:44px;height:44px;padding:0;border:1px solid var(--border,#e6e1d5);border-radius:50%;background:var(--white,#fff);color:var(--primary,#174c3b);font-size:19px;line-height:1;cursor:pointer;box-shadow:0 6px 18px rgba(23,76,59,.18);transition:transform .2s ease}
    .kn-bell:hover{transform:translateY(-2px)}
    .kn-dot{display:none;position:absolute;top:2px;right:2px;width:11px;height:11px;border-radius:50%;background:var(--secondary,#c6a15b);border:2px solid var(--white,#fff)}
    .kn-bell.on .kn-dot{display:block}
    .kn-panel{position:absolute;left:0;bottom:56px;width:min(310px,calc(100vw - 32px));padding:16px;background:var(--white,#fff);border:1px solid var(--border,#e6e1d5);border-radius:14px;box-shadow:0 10px 30px rgba(23,76,59,.18);color:var(--text,#1f2d27);line-height:1.6}
    .kn-panel[hidden]{display:none}
    .kn-title{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;color:var(--primary,#174c3b);font-size:15px}
    .kn-status{color:var(--primary-light,#236b54);font-size:12px;font-weight:700}
    .kn-row{display:flex;align-items:center;flex-wrap:wrap;gap:8px;padding:9px 0;border-top:1px solid var(--border,#e6e1d5);font-size:14px;cursor:pointer}
    .kn-row input[type=checkbox]{width:17px;height:17px;accent-color:var(--primary,#174c3b)}
    .kn-row select{padding:4px 8px;border:1px solid var(--border,#e6e1d5);border-radius:8px;background:var(--white,#fff);font-family:inherit;font-size:13px}
    .kn-test{margin-top:6px;padding:7px 14px;border:none;border-radius:9px;background:var(--primary,#174c3b);color:#fff;font-family:inherit;font-size:13px;font-weight:700;cursor:pointer}
    .kn-test:hover{background:var(--primary-light,#236b54)}
    .kn-note{margin-top:8px;color:var(--text-light,#68756f);font-size:12px}
    .kn-stop{position:absolute;left:52px;bottom:0;height:44px;padding:0 14px;border:none;border-radius:22px;background:var(--primary,#174c3b);color:#fff;font-family:inherit;font-size:14px;font-weight:700;white-space:nowrap;cursor:pointer;box-shadow:0 6px 18px rgba(23,76,59,.25)}
    .kn-stop[hidden]{display:none}
    `;

    function injectUI() {

        if (document.getElementById("notif-bell")) return;

        const style = document.createElement("style");
        style.textContent = CSS;
        document.head.appendChild(style);

        const note = pushCapable
            ? "تصلك التنبيهات حتى والشاشة مغلقة."
            : "تصلك التنبيهات ما دام الموقع مفتوحًا في المتصفح.";

        const wrapper = document.createElement("div");
        wrapper.className = "kn-wrap";

        wrapper.innerHTML = `
            <button type="button" id="notif-bell" class="kn-bell"
                    aria-label="التنبيهات" aria-expanded="false">
                🔔<span class="kn-dot"></span>
            </button>

            <button type="button" id="notif-stop" class="kn-stop" hidden>⏹ إيقاف الصوت</button>

            <div id="notif-panel" class="kn-panel" hidden>

                <div class="kn-title">
                    <strong>تنبيهات الصلاة والوضوء</strong>
                    <span id="notif-status" class="kn-status"></span>
                </div>

                <label class="kn-row">
                    <input type="checkbox" id="notif-prayer">
                    <span>تنبيه عند دخول وقت الصلاة</span>
                </label>

                <label class="kn-row">
                    <input type="checkbox" id="notif-wudhu">
                    <span>تذكير بالوضوء قبل الصلاة بـ</span>
                    <select id="notif-wudhu-minutes">
                        <option value="10">10 دقائق</option>
                        <option value="15">15 دقيقة</option>
                        <option value="20">20 دقيقة</option>
                        <option value="30">30 دقيقة</option>
                    </select>
                </label>

                <label class="kn-row">
                    <span>نوع التنبيه</span>
                    <select id="notif-mode">
                        <option value="simple">إشعار عادي</option>
                        <option value="vibrate">اهتزاز طويل</option>
                        <option value="takbir">تكبير</option>
                    </select>
                </label>

                <button type="button" id="notif-test" class="kn-test">تجربة تنبيه</button>

                <p class="kn-note">${note}</p>

            </div>
        `;

        document.body.appendChild(wrapper);

        const bell = wrapper.querySelector("#notif-bell");
        const panel = wrapper.querySelector("#notif-panel");

        function setOpen(open) {
            panel.hidden = !open;
            bell.setAttribute("aria-expanded", String(open));
        }

        bell.addEventListener("click", (e) => {
            e.stopPropagation();
            setOpen(panel.hidden);
        });

        document.addEventListener("click", (e) => {
            if (!wrapper.contains(e.target)) setOpen(false);
        });

        document.addEventListener("keydown", (e) => {
            if (e.key === "Escape") {
                setOpen(false);
                stopTakbir();
            }
        });
    }

    injectUI();

    const elPrayer  = document.getElementById("notif-prayer");
    const elWudhu   = document.getElementById("notif-wudhu");
    const elMinutes = document.getElementById("notif-wudhu-minutes");
    const elMode    = document.getElementById("notif-mode");
    const elTest    = document.getElementById("notif-test");
    const elStatus  = document.getElementById("notif-status");

    function setStatus(text) {
        if (elStatus) elStatus.textContent = text;
    }


    // ---------- Permission, position, service worker ----------

    async function ensurePermission() {
        if (!supported) {
            setStatus("المتصفح لا يدعم التنبيهات");
            return false;
        }
        if (Notification.permission === "granted") return true;
        if (Notification.permission === "denied") {
            setStatus("التنبيهات محظورة، فعّلها من إعدادات المتصفح");
            return false;
        }
        const result = await Notification.requestPermission();
        if (result !== "granted") {
            setStatus("لم يتم السماح بالتنبيهات");
            return false;
        }
        return true;
    }

    function ensureLocation() {
        return new Promise((resolve) => {
            if (settings.lat !== null && settings.lng !== null) return resolve(true);
            if (!navigator.geolocation) {
                setStatus("المتصفح لا يدعم تحديد الموقع");
                return resolve(false);
            }
            setStatus("جاري تحديد موقعك...");
            navigator.geolocation.getCurrentPosition(
                (pos) => {
                    settings.lat = pos.coords.latitude;
                    settings.lng = pos.coords.longitude;
                    saveSettings();
                    resolve(true);
                },
                () => {
                    setStatus("تعذر تحديد موقعك");
                    resolve(false);
                }
            );
        });
    }

    async function registerWorker() {
        if (!("serviceWorker" in navigator) || !window.isSecureContext) return null;
        try {
            const url = PUSH_API ? `sw.js?api=${encodeURIComponent(PUSH_API)}` : "sw.js";
            await navigator.serviceWorker.register(url);
            return await Promise.race([
                navigator.serviceWorker.ready,
                new Promise((resolve) => setTimeout(() => resolve(null), 4000))
            ]);
        } catch (e) {
            console.warn(e);
            return null;
        }
    }


    // ---------- Web Push (serveur) ----------

    function keyToBytes(base64url) {
        const padding = "=".repeat((4 - (base64url.length % 4)) % 4);
        const raw = atob((base64url + padding).replace(/-/g, "+").replace(/_/g, "/"));
        return Uint8Array.from(raw, (c) => c.charCodeAt(0));
    }

    async function postJSON(path, data) {
        const response = await fetch(PUSH_API + path, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(data)
        });
        return response.ok;
    }

    // Retourne true si le serveur gère les notifications pour cet appareil
    async function syncPush() {

        if (!pushCapable) return false;

        try {
            const reg = await registerWorker();
            if (!reg) return false;

            let sub = await reg.pushManager.getSubscription();

            if (!settings.prayer && !settings.wudhu) {
                if (sub) {
                    await postJSON("/unsubscribe", { endpoint: sub.endpoint });
                    await sub.unsubscribe();
                }
                return false;
            }

            if (!sub) {
                sub = await reg.pushManager.subscribe({
                    userVisibleOnly: true,
                    applicationServerKey: keyToBytes(VAPID_PUBLIC)
                });
            }

            return await postJSON("/subscribe", {
                endpoint: sub.endpoint,
                lat: settings.lat,
                lng: settings.lng,
                prayer: settings.prayer,
                wudhu: settings.wudhu,
                wudhuMinutes: settings.wudhuMinutes,
                mode: settings.mode
            });

        } catch (e) {
            console.warn("Push:", e);
            return false;
        }
    }


    // ---------- Secours local (si le serveur n'est pas disponible) ----------

    function dateKey(d) {
        return `${String(d.getDate()).padStart(2, "0")}-` +
               `${String(d.getMonth() + 1).padStart(2, "0")}-` +
               `${d.getFullYear()}`;
    }

    async function getTimings(day) {

        const dk = dateKey(day);
        const cacheKey = `kihdih_timings_${dk}`;

        try {
            const cached = JSON.parse(localStorage.getItem(cacheKey) || "null");
            if (
                cached &&
                Math.abs(cached.lat - settings.lat) < 0.1 &&
                Math.abs(cached.lng - settings.lng) < 0.1
            ) return cached.timings;
        } catch {}

        const url =
            `https://api.aladhan.com/v1/timings/${dk}` +
            `?latitude=${settings.lat}&longitude=${settings.lng}&method=18`;

        const response = await fetch(url);
        if (!response.ok) throw new Error("Erreur API");

        const timings = (await response.json()).data.timings;

        try {
            localStorage.setItem(cacheKey, JSON.stringify({
                lat: settings.lat, lng: settings.lng, timings
            }));
        } catch {}

        return timings;
    }

    async function refreshSchedule() {

        events = [];

        if (pushActive) return;
        if (!settings.prayer && !settings.wudhu) return;
        if (settings.lat === null) return;

        const today = new Date();
        const tomorrow = new Date();
        tomorrow.setDate(today.getDate() + 1);

        for (const day of [today, tomorrow]) {

            let timings;

            try {
                timings = await getTimings(day);
            } catch (e) {
                console.error(e);
                setStatus("تعذر تحميل المواقيت");
                continue;
            }

            const dk = dateKey(day);

            for (const prayer of PRAYERS) {

                const timeText = timings[prayer.key].split(" ")[0];
                const [h, m] = timeText.split(":").map(Number);
                const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m, 0, 0);

                if (settings.prayer) {
                    events.push({
                        id: `prayer-${dk}-${prayer.key}`,
                        at: at.getTime(),
                        label: `صلاة ${prayer.name}`,
                        title: `🕌 حان وقت صلاة ${prayer.name}`,
                        body: `🕐 ${timeText}\nحيّ على الصلاة، حيّ على الفلاح`
                    });
                }

                if (settings.wudhu) {
                    events.push({
                        id: `wudhu-${dk}-${prayer.key}-${settings.wudhuMinutes}`,
                        at: at.getTime() - settings.wudhuMinutes * 60000,
                        label: `وضوء ${prayer.name}`,
                        title: "💧 وقت الوضوء",
                        body: `تبقّى ${settings.wudhuMinutes} دقيقة على صلاة ${prayer.name} (${timeText})\nأسبغ الوضوء وتهيّأ للصلاة`
                    });
                }
            }
        }

        showNextEvent();
    }

    function showNextEvent() {

        const next = events
            .filter(e => e.at > Date.now())
            .sort((a, b) => a.at - b.at)[0];

        if (!next) {
            setStatus("");
            return;
        }

        const d = new Date(next.at);
        const hh = String(d.getHours()).padStart(2, "0");
        const mm = String(d.getMinutes()).padStart(2, "0");

        setStatus(`✓ التالي: ${next.label} ${hh}:${mm}`);
    }

    // ---------- Vibration longue et takbir ----------

    let takbirAudio = null;

    function showStop(visible) {
        const stop = document.getElementById("notif-stop");
        if (stop) stop.hidden = !visible;
    }

    function stopTakbir() {
        if (!takbirAudio) return;
        try {
            takbirAudio.pause();
            takbirAudio.currentTime = 0;
        } catch (e) { console.warn(e); }
        showStop(false);
    }

    function playTakbir() {
        try {
            if (!takbirAudio) {
                takbirAudio = new Audio(TAKBIR_URL);
                takbirAudio.addEventListener("error", () => setStatus("ملف الصوت غير موجود: " + TAKBIR_URL));
                takbirAudio.addEventListener("play", () => showStop(true));
                takbirAudio.addEventListener("pause", () => showStop(false));
                takbirAudio.addEventListener("ended", () => showStop(false));
            }
            takbirAudio.currentTime = 0;
            const result = takbirAudio.play();
            if (result && result.catch) result.catch(() => {});
        } catch (e) { console.warn(e); }
    }

    const elStop = document.getElementById("notif-stop");
    if (elStop) elStop.addEventListener("click", stopTakbir);

    if ("serviceWorker" in navigator) {
        navigator.serviceWorker.addEventListener("message", (event) => {
            if (!event.data) return;
            if (event.data.type === "takbir") playTakbir();
            if (event.data.type === "stop-takbir") stopTakbir();
        });
    }

    function vibrationFor(mode) {
        if (mode === "vibrate") return [2000, 700, 2000, 700, 2000, 700, 2000];
        if (mode === "takbir") return [400, 200, 400];
        return undefined;
    }

    async function notify(title, body, tag) {

        const match = /(Fajr|Dhuhr|Asr|Maghrib|Isha)/.exec(tag || "");
        const key = (match ? match[1] : "Dhuhr").toLowerCase();

        const options = {
            body, tag, lang: "ar", dir: "rtl",
            icon: new URL(NOTIF_ASSETS + "icon.png", location.href).href,
            badge: new URL(NOTIF_ASSETS + "badge.png", location.href).href,
            image: new URL(NOTIF_ASSETS + `banner-${key}.png`, location.href).href
        };

        const vibrate = vibrationFor(settings.mode);
        if (vibrate) options.vibrate = vibrate;

        if (settings.mode === "takbir") {
            options.actions = [{ action: "stop", title: "⏹ إيقاف الصوت" }];
            playTakbir();
        }

        try {
            if ("serviceWorker" in navigator && window.isSecureContext) {

                const reg = await Promise.race([
                    navigator.serviceWorker.ready,
                    new Promise((_, reject) =>
                        setTimeout(() => reject(new Error("sw timeout")), 3000)
                    )
                ]);

                await reg.showNotification(title, options);
                return true;
            }
        } catch (e) { console.warn("SW:", e); }

        try {
            const { actions, vibrate: v, image, badge, ...plain } = options;
            new Notification(title, plain);
            return true;
        } catch (e) {
            console.warn("Notification:", e);
            return false;
        }
    }

    function tick() {

        if (pushActive) return;
        if (!supported || Notification.permission !== "granted") return;

        const now = Date.now();
        const fired = loadFired();
        let changed = false;

        for (const ev of events) {
            if (now >= ev.at && now - ev.at < 600000 && !fired[ev.id]) {
                fired[ev.id] = now;
                changed = true;
                notify(ev.title, ev.body, ev.id);
            }
        }

        for (const id in fired) {
            if (now - fired[id] > 3 * 86400000) {
                delete fired[id];
                changed = true;
            }
        }

        if (changed) {
            saveFired(fired);
            showNextEvent();
        }
    }


    // ---------- Interface ----------

    function syncUI() {
        const bell = document.getElementById("notif-bell");
        if (bell) bell.classList.toggle("on", settings.prayer || settings.wudhu);
        if (elPrayer) elPrayer.checked = settings.prayer;
        if (elWudhu) elWudhu.checked = settings.wudhu;
        if (elMinutes) elMinutes.value = String(settings.wudhuMinutes);
        if (elMode) elMode.value = settings.mode;
    }

    async function applySettings() {

        saveSettings();
        syncUI();

        pushActive = await syncPush();

        if (pushActive) {
            events = [];
            setStatus("✓ مفعّلة (حتى والشاشة مغلقة)");
        } else if (settings.prayer || settings.wudhu) {
            if (!pushCapable) await registerWorker();
            await refreshSchedule();
        } else {
            events = [];
            setStatus("");
        }
    }

    async function onToggle() {

        settings.prayer = elPrayer ? elPrayer.checked : settings.prayer;
        settings.wudhu = elWudhu ? elWudhu.checked : settings.wudhu;

        if (settings.prayer || settings.wudhu) {

            const okPermission = await ensurePermission();
            const okLocation = okPermission && await ensureLocation();

            if (!okPermission || !okLocation) {
                settings.prayer = false;
                settings.wudhu = false;
                saveSettings();
                syncUI();
                return;
            }
        }

        await applySettings();
    }

    if (elPrayer) elPrayer.addEventListener("change", onToggle);
    if (elWudhu) elWudhu.addEventListener("change", onToggle);

    if (elMinutes) {
        elMinutes.addEventListener("change", async () => {
            settings.wudhuMinutes = Number(elMinutes.value);
            await applySettings();
        });
    }

    if (elMode) {
        elMode.addEventListener("change", async () => {
            settings.mode = elMode.value;
            await applySettings();
        });
    }

    if (elTest) {
        elTest.addEventListener("click", async () => {

            if (!supported) {
                setStatus("المتصفح لا يدعم التنبيهات");
                return;
            }

            if (!window.isSecureContext) {
                setStatus("يتطلب HTTPS أو localhost");
                return;
            }

            if (!(await ensurePermission())) return;

            await registerWorker();

            const ok = await notify(
                "🕌 تنبيه تجريبي",
                "🕐 هكذا ستظهر تنبيهاتك\nالتنبيهات تعمل بنجاح",
                "kihdih-test-Dhuhr-" + Date.now()
            );

            setStatus(ok ? "✓ تم الإرسال" : "تعذر الإرسال، تأكد من وجود sw.js في الجذر");
        });
    }


    // ---------- Démarrage ----------

    syncUI();

    if (supported && Notification.permission === "granted" && (settings.prayer || settings.wudhu)) {
        applySettings();
    }

    setInterval(tick, 10000);
    setInterval(refreshSchedule, 6 * 3600000);

    window.addEventListener("focus", tick);
    window.addEventListener("pageshow", tick);

    document.addEventListener("visibilitychange", () => {
        if (!document.hidden) refreshSchedule().then(tick);
    });

})();