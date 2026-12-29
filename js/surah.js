/* ========================================
   Kihdih - صفحة السورة
======================================== */


/* =========================
   VARIABLES
================================ */

const params = new URLSearchParams(window.location.search);

const surahNumber = Number(params.get("surah") || params.get("id") || 1);

const surahNameElement = document.getElementById("surah-name");
const surahInfoElement = document.getElementById("surah-info");
const ayahsContainer = document.getElementById("ayahs-container");

const audio = new Audio();

let currentAyah = null;

// وضع التشغيل الحالي: "single" (آية واحدة) | "range" (نطاق آيات) | "full" (السورة كاملة)
let playbackMode = "idle";
let timingData = [];
let timingLoadedFor = null;
let timingReadId = null;


/* =========================
   RECITERS
   -------------------------
   كل رابط هنا تم التحقق منه يدويًا (يعمل فعليًا):
   - السورة كاملة (ملف واحد متواصل): mp3quran.net
   - الآية الواحدة: everyayah.com
================================ */

const RECITERS = [

    {
        id: "afs",
        name: "مشاري راشد العفاسي",
        everyayahFolder: "Alafasy_128kbps",
        fullServer: "https://server8.mp3quran.net/download/afs",
        // معرف القارئ في خدمة توقيتات الآيات (mp3quran.net)، يسمح بتشغيل النطاق
        // من ملف السورة الكاملة مباشرة بدون أي توقف بين الآيات
        timingReadId: 123
    },

    {
        id: "basit",
        name: "عبد الباسط عبد الصمد",
        everyayahFolder: "Abdul_Basit_Murattal_64kbps",
        fullServer: "https://server7.mp3quran.net/download/basit",
        timingReadId: 53
    },

    {
        id: "husr",
        name: "محمود خليل الحصري",
        everyayahFolder: "Husary_128kbps",
        fullServer: "https://server13.mp3quran.net/download/husr",
        timingReadId: 118
    },

    {
        id: "minsh",
        name: "محمد صديق المنشاوي",
        everyayahFolder: "Minshawy_Murattal_128kbps",
        fullServer: "https://server10.mp3quran.net/download/minsh",
        timingReadId: 112
    },

    {
        id: "sds",
        name: "عبد الرحمن السديس",
        everyayahFolder: "Abdurrahmaan_As-Sudais_192kbps",
        fullServer: "https://server11.mp3quran.net/download/sds",
        timingReadId: 54
    },

    {
        id: "maher",
        name: "ماهر المعيقلي",
        everyayahFolder: "MaherAlMuaiqly128kbps",
        fullServer: "https://server12.mp3quran.net/download/maher",
        // لا يوجد توقيت متاح لهذا القارئ حاليًا في خدمة mp3quran
        timingReadId: null
    },

    {
        id: "hthfi",
        name: "علي الحذيفي",
        everyayahFolder: "Hudhaify_128kbps",
        fullServer: "https://server9.mp3quran.net/download/hthfi",
        timingReadId: 74
    },

    {
        id: "yasser",
        name: "ياسر الدوسري",
        everyayahFolder: "Yasser_Ad-Dussary_128kbps",
        fullServer: "https://server11.mp3quran.net/download/yasser",
        timingReadId: 92
    },

    {
        id: "lhdan",
        name: "محمد اللحيدان",
        everyayahFolder: null,
        fullServer: "https://server8.mp3quran.net/download/lhdan",
        timingReadId: null
    }

];


/* =========================
   RECITER (SÉLECTION)
================================ */

const DEFAULT_RECITER = "afs";

function getSelectedReciter() {

    return (
        localStorage.getItem("kihdih_reciter")
        || DEFAULT_RECITER
    );
}

function setSelectedReciter(id) {

    try {
        localStorage.setItem("kihdih_reciter", id);
    } catch (e) {
        // تجاهل
    }
}

function getReciterObject() {

    return (
        RECITERS.find(item => item.id === getSelectedReciter())
        || RECITERS[0]
    );
}


/* =========================
   بعض القراء (مثل محمد اللحيدان) لا يتوفر لهم لا ملفات آيات
   منفصلة (everyayah) ولا توقيتات (mp3quran)، فلا يمكن تقنيًا
   تحديد بداية/نهاية دقيقة لآية واحدة أو نطاق آيات معهم —
   فقط السورة كاملة متاحة.
================================ */

function reciterSupportsAyahSelection(reciter) {

    return Boolean(
        reciter
        && (reciter.everyayahFolder || reciter.timingReadId)
    );

}


/* =========================
   RECITER SELECT (UI)
================================ */

const reciterSelectEl = document.getElementById("reciter-select");

function populateReciterSelect() {

    if (!reciterSelectEl) return;

    reciterSelectEl.innerHTML = RECITERS
        .map(r => `<option value="${r.id}">${r.name}</option>`)
        .join("");

    // توافق مع القيم القديمة المخزنة (مثل "ar.alafasy") قبل هذا التحديث
    const stored = getSelectedReciter();
    const exists = RECITERS.some(r => r.id === stored);

    reciterSelectEl.value = exists ? stored : DEFAULT_RECITER;

    if (!exists) {
        setSelectedReciter(DEFAULT_RECITER);
    }

}

if (reciterSelectEl) {

    reciterSelectEl.addEventListener("change", () => {

        setSelectedReciter(reciterSelectEl.value);

        // نوقف أي تشغيل جارٍ لتفادي خلط قارئين مختلفين
        stopPlayback();
        timingLoadedFor = null;
        timingData = [];
        timingReadId = null;

    });

}


/* =========================
   SURAH DATA
================================ */

let currentSurahAyahs = [];
/* ========================================
   SAUVEGARDE DE LA POSITION DE LECTURE
======================================== */

const QURAN_PROGRESS_KEY = "kihdih_quran_progress";

// L'avancement n'est enregistré que si la page est ouverte
// par "ابدأ / أكمل قراءة القرآن" (suivi=1 dans l'adresse)
const isReadingMode = params.get("suivi") === "1";

function saveQuranProgress(ayahNumber) {
    if (!isReadingMode) return;

    try {
        const progress = {
            surah: Number(surahNumber),
            ayah: Number(ayahNumber),
            surahName: surahNameElement?.textContent || "",
            updatedAt: Date.now()
        };

        localStorage.setItem(
            QURAN_PROGRESS_KEY,
            JSON.stringify(progress)
        );
    } catch (error) {
        console.warn("Impossible de sauvegarder la lecture :", error);
    }
}

function getQuranProgress() {
    try {
        const progress = JSON.parse(
            localStorage.getItem(QURAN_PROGRESS_KEY)
        );

        if (
            !progress ||
            Number(progress.surah) !== surahNumber ||
            !Number.isInteger(Number(progress.ayah)) ||
            Number(progress.ayah) < 1
        ) {
            return null;
        }

        return progress;

    } catch (error) {
        return null;
    }
}

/* ========================================
   REPRENDRE LA LECTURE
======================================== */

function restoreReadingProgress() {
    const requestedAyah = Number(params.get("ayah"));

    const savedProgress = getQuranProgress();

    let ayahNumber =
        Number.isInteger(requestedAyah) && requestedAyah > 0
            ? requestedAyah
            : savedProgress?.ayah;

    // En mode lecture, la position enregistrée est plus récente que
    // l'adresse (par exemple après avoir actualisé la page)
    if (isReadingMode && savedProgress) {
        ayahNumber = savedProgress.ayah;
    }

    // Nouvelle sourate en mode lecture : on commence au verset 1
    if (isReadingMode && !ayahNumber) {
        saveQuranProgress(1);
    }

    if (!ayahNumber) return;

    const ayahElement = document.querySelector(
        `.ayah-item[data-ayah="${ayahNumber}"]`
    );

    if (!ayahElement) return;

    ayahElement.scrollIntoView({
        behavior: "instant",
        block: "center"
    });

    saveQuranProgress(ayahNumber);
}

/* ========================================
   SUIVRE LA POSITION DE LECTURE
======================================== */

function setupReadingProgressTracking() {
    if (!ayahsContainer) return;

    let ticking = false;

    function updateProgress() {
        ticking = false;

        const ayahElements = document.querySelectorAll(
            ".ayah-item"
        );

        if (!ayahElements.length) return;

        const screenCenter = window.innerHeight / 2;

        let closestAyah = null;
        let smallestDistance = Infinity;

        ayahElements.forEach(element => {
            const rect = element.getBoundingClientRect();

            if (
                rect.bottom <= 0 ||
                rect.top >= window.innerHeight
            ) {
                return;
            }

            const elementCenter = (rect.top + rect.bottom) / 2;
            const distance = Math.abs(elementCenter - screenCenter);

            if (distance < smallestDistance) {
                smallestDistance = distance;
                closestAyah = element;
            }
        });

        if (closestAyah) {
            saveQuranProgress(
                Number(closestAyah.dataset.ayah)
            );
        }
    }

    window.addEventListener("scroll", () => {
        if (ticking) return;

        ticking = true;
        requestAnimationFrame(updateProgress);

    }, { passive: true });

    window.addEventListener("resize", updateProgress);

}


/* =========================
   LOAD SURAH
================================ */

async function loadSurah() {

    if (
        !Number.isInteger(surahNumber)
        || surahNumber < 1
        || surahNumber > 114
    ) {

        showError(
            "رقم السورة غير صحيح."
        );

        return;
    }


    try {

        const response = await fetch(
            `https://api.alquran.cloud/v1/surah/${surahNumber}/quran-uthmani`
        );


        if (!response.ok) {
            throw new Error(
                "فشل الاتصال بالخادم"
            );
        }


        const data = await response.json();


        if (
            data.code !== 200
            || !data.data
        ) {

            throw new Error(
                "بيانات السورة غير متوفرة"
            );
        }


        const surah = data.data;
        currentSurahAyahs = surah.ayahs || [];


        updateSurahHeader(surah);
        renderAyahs(surah.ayahs);


    } catch (error) {

        console.error(error);
        showError(
            "تعذر تحميل السورة. حاول مرة أخرى."
        );

    }

}


/* =========================
   HEADER
================================ */

function updateSurahHeader(surah) {

    if (surahNameElement) {

        surahNameElement.textContent =
            surah.name || "السورة";

    }


    if (surahInfoElement) {

        const revelation =
            surah.revelationType === "Meccan"
                ? "مكية"
                : "مدنية";


        surahInfoElement.textContent =
            `${surah.numberOfAyahs} آية • ${revelation}`;

    }


    document.title =
        `${surah.name || "السورة"} | Kihdih`;

}


/* =========================
   RENDER AYAHS
================================ */

function renderAyahs(ayahs) {

    if (!ayahsContainer) return;


    ayahsContainer.innerHTML = "";


    if (!ayahs || !ayahs.length) {

        showError(
            "لم يتم العثور على آيات هذه السورة."
        );

        return;
    }


    ayahs.forEach(ayah => {

        const ayahElement =
            document.createElement("article");


        ayahElement.className =
            "ayah-item";


        ayahElement.dataset.ayah =
            ayah.numberInSurah;


        ayahElement.innerHTML = `
            <p class="ayah-text">

                <button
                    class="ayah-number"
                    type="button"
                    aria-label="الاستماع إلى الآية ${ayah.numberInSurah}"
                    title="اضغط للاستماع، أو لتحديد بداية/نهاية نطاق"
                >
                    ${ayah.numberInSurah}
                </button>

                ${ayah.text}

            </p>
        `;


        ayahsContainer.appendChild(
            ayahElement
        );

    });
    // زر السورة التالية في نهاية السورة (ماعدا سورة الناس)
    if (surahNumber < 114) {

        const endNavigation =
            document.createElement("div");

        endNavigation.className =
            "surah-navigation";

        endNavigation.style.justifyContent =
            "center";


        const endNextButton =
            document.createElement("button");

        endNextButton.type = "button";

        endNextButton.textContent =
            "السورة التالية ←";

        endNextButton.addEventListener(
            "click",
            () => goToSurah(surahNumber + 1)
        );


        endNavigation.appendChild(endNextButton);
        ayahsContainer.appendChild(endNavigation);

    }

    setupReadingProgressTracking();

setTimeout(() => {
    restoreReadingProgress();
}, 300);

}


/* =========================
   روابط الصوت (متزامنة — بدون أي طلب شبكة مسبق)
================================ */

function getAyahAudioUrl(ayahNumber) {

    const reciter = getReciterObject();

    if (!reciter || !reciter.everyayahFolder) return null;


    const paddedSurah = String(surahNumber).padStart(3, "0");
    const paddedAyah = String(ayahNumber).padStart(3, "0");


    return `https://everyayah.com/data/${reciter.everyayahFolder}/${paddedSurah}${paddedAyah}.mp3`;
}

function getFullSurahAudioUrl() {

    const reciter = getReciterObject();

    if (!reciter) return null;


    const paddedSurah = String(surahNumber).padStart(3, "0");


    return `${reciter.fullServer}/${paddedSurah}.mp3`;
}


/* =========================
   إيقاف كل تشغيل وإعادة الضبط
================================ */

function stopPlayback() {

    audio.pause();
    audio.currentTime = 0;
    audio.ontimeupdate = null;

    audio.removeAttribute("src");
    audio.load();

    playbackMode = "idle";

    currentAyah = null;

    rangeQueue = [];
    rangeQueueIndex = 0;

    if (typeof rangePreloadAudio !== "undefined") {
        rangePreloadAudio.src = "";
    }

    clearAllAyahHighlights();

    hidePlayer();

}


/* =========================
   تشغيل آية واحدة (بدون انتقال تلقائي)
================================ */

async function playSingleAyah(ayahNumber) {

    if (!ayahNumber) return;


    stopPlayback();


    if (!reciterSupportsAyahSelection(getReciterObject())) {

        updatePlayer(
            "هذا القارئ متاح للسورة كاملة فقط"
        );

        setTimeout(
            hidePlayer,
            2000
        );

        return;
    }


    playbackMode = "single";
    currentAyah = ayahNumber;

    setActiveAyah(ayahNumber);
    updatePlayer(`الآية ${ayahNumber}`);


    const timings = await loadTimingData();
    const timing = getTimingForAyah(ayahNumber);


    if (timings.length && timing) {

        const url = getFullSurahAudioUrl();

        if (!url) return;


        audio.src = url;

        audio.currentTime =
            timing.start;


        const stopAt =
            timing.end;


        audio.ontimeupdate = () => {

            if (
                playbackMode === "single"
                && audio.currentTime >= stopAt
            ) {

                audio.pause();
                audio.ontimeupdate = null;

                playbackMode = "idle";

                setActiveAyah(
                    ayahNumber,
                    false
                );

                if (playerPause)
                    playerPause.textContent = "▶";

            }

        };


        try {

            await audio.play();

        } catch (error) {

            console.error(
                "Impossible de lire l'audio :",
                error
            );

        }

        return;
    }


    const audioUrl =
        getAyahAudioUrl(ayahNumber);


    if (!audioUrl) {

        console.error(
            "Impossible de déterminer l'URL audio pour l'ayah",
            ayahNumber
        );

        return;
    }


    audio.src = audioUrl;
    audio.ontimeupdate = null;


    audio.play().catch(
        error =>
            console.error(
                "Impossible de lire l'audio :",
                error
            )
    );

}


/* =========================
   تشغيل السورة كاملة بدون أي توقف بين الآيات
================================ */

function playFullSurah() {

    audio.pause();
    audio.currentTime = 0;

    playbackMode = "full";
    currentAyah = null;

    clearAllAyahHighlights();

    updatePlayer("السورة كاملة");


    const url =
        getFullSurahAudioUrl();


    if (!url) {

        console.error(
            "تعذر تحديد رابط السورة الكاملة"
        );

        return;
    }


    audio.src = url;


    audio.play().catch(error => {

        console.error(
            "Impossible de lire la sourate complète :",
            error
        );

    });

}


/* =========================
   وضع تحديد النطاق (من آية إلى آية)
================================ */

let rangeSelectionActive = false;
let rangeStart = null;
let rangeQueue = [];
let rangeQueueIndex = 0;

const toggleRangeBtn =
    document.getElementById("toggle-range-mode");

const cancelRangeBtn =
    document.getElementById("cancel-range-mode");

const rangeModeHint =
    document.getElementById("range-mode-hint");

const playFullSurahBtn =
    document.getElementById("play-full-surah");

function clearAllAyahHighlights() {

    document.querySelectorAll(".ayah-item").forEach(item => {

        item.classList.remove(
            "is-playing",
            "is-range-start",
            "is-range-queued"
        );

    });

}


function resetRangeSelection() {

    rangeStart = null;


    document.querySelectorAll(".ayah-item.is-range-start")
        .forEach(item =>
            item.classList.remove("is-range-start")
        );


    if (rangeModeHint) {

        rangeModeHint.textContent =
            "اضغط على رقم آية البداية، ثم رقم آية النهاية";

    }

}


function setRangeModeActive(active) {

    rangeSelectionActive = active;


    if (toggleRangeBtn) {

        toggleRangeBtn.classList.toggle(
            "active",
            active
        );

    }


    if (cancelRangeBtn) {

        cancelRangeBtn.classList.toggle(
            "hidden",
            !active
        );

    }


    if (rangeModeHint) {

        rangeModeHint.classList.toggle(
            "hidden",
            !active
        );

    }


    resetRangeSelection();

}


if (toggleRangeBtn) {

    toggleRangeBtn.addEventListener(
        "click",
        () => {

            setRangeModeActive(
                !rangeSelectionActive
            );

        }
    );

}


if (cancelRangeBtn) {

    cancelRangeBtn.addEventListener(
        "click",
        () => {

            setRangeModeActive(false);

        }
    );

}


if (playFullSurahBtn) {

    playFullSurahBtn.addEventListener(
        "click",
        () => {

            setRangeModeActive(false);
            playFullSurah();

        }
    );

}
/* =========================
   تحميل توقيتات الآيات
================================ */
async function loadTimingData() {

    const reciter = getReciterObject();

    // تجنّب إعادة التحميل إن كانت البيانات محمّلة مسبقًا لنفس السورة ونفس القارئ
    if (
        timingLoadedFor === surahNumber
        && timingReadId === (reciter ? reciter.timingReadId : null)
        && timingData.length
    ) {
        return timingData;
    }

    if (!reciter || !reciter.timingReadId) {
        // لا يوجد توقيت متاح لهذا القارئ: سنستخدم ملفات الآيات المنفصلة
        timingData = [];
        timingLoadedFor = surahNumber;
        timingReadId = reciter ? reciter.timingReadId : null;
        return timingData;
    }

    try {
        const response = await fetch(
            `https://mp3quran.net/api/v3/ayat_timing?surah=${surahNumber}&read=${reciter.timingReadId}`
        );

        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }

        const data = await response.json();

        timingData = Array.isArray(data)
            ? data
            : Array.isArray(data.ayat)
                ? data.ayat
                : Array.isArray(data.data)
                    ? data.data
                    : [];

        timingLoadedFor = surahNumber;
        timingReadId = reciter.timingReadId;

        return timingData;

    } catch (error) {
        console.error("Erreur chargement des timings :", error);

        timingData = [];
        timingLoadedFor = surahNumber;
        timingReadId = reciter.timingReadId;

        return timingData;
    }
}


/* =========================
   توقيت آية واحدة
================================ */
function getTimingForAyah(ayahNumber) {
    if (!Array.isArray(timingData) || !timingData.length) {
        return null;
    }

    const item = timingData.find(timing => {
        const number = Number(
            timing.ayah ??
            timing.ayah_number ??
            timing.verse ??
            timing.id
        );

        return number === Number(ayahNumber);
    });

    if (!item) {
        return null;
    }

    const start = Number(
        item.start_time ??
        item.start ??
        item.startTime
    );

    const end = Number(
        item.end_time ??
        item.end ??
        item.endTime
    );

    if (!Number.isFinite(start) || !Number.isFinite(end)) {
        return null;
    }

    return {
        start: start / 1000,
        end: end / 1000
    };
}


/* =========================
   توقيت نطاق الآيات
================================ */
function getTimingRange(startAyah, endAyah) {
    const from = Math.min(startAyah, endAyah);
    const to = Math.max(startAyah, endAyah);

    const startTiming = getTimingForAyah(from);
    const endTiming = getTimingForAyah(to);

    if (!startTiming || !endTiming) {
        return null;
    }

    return {
        start: startTiming.start,
        end: endTiming.end
    };
}
/* =========================
   بدء تشغيل نطاق الآيات المحدد (تسلسل تلقائي بدون توقف)
================================ */

async function startRangePlayback(startAyah, endAyah) {

    const from = Math.min(startAyah, endAyah);
    const to = Math.max(startAyah, endAyah);

    setRangeModeActive(false);
    stopPlayback();


    if (!reciterSupportsAyahSelection(getReciterObject())) {

        updatePlayer(
            "هذا القارئ متاح للسورة كاملة فقط يتوفر قريبا"
        );

        setTimeout(
            hidePlayer,
            2000
        );

        return;
    }


    playbackMode = "range";
    currentAyah = from;

    updatePlayer(`الآيات ${from}–${to}`);

    const timings = await loadTimingData();
    const range = getTimingRange(from, to);

    if (!timings.length || !range) {

        console.warn(
            "لا توجد توقيتات متاحة لهذا القارئ، سيتم استخدام ملفات الآيات."
        );

        rangeQueue = [];

        for (let i = from; i <= to; i++)
            rangeQueue.push(i);

        rangeQueueIndex = 0;

        playCurrentRangeItem();

        return;
    }

    const url = getFullSurahAudioUrl();

    if (!url) return;

    audio.src = url;

    const stopAt = range.end;

    const startAudio = () => {

        if (playbackMode !== "range") return;

        audio.currentTime = range.start;

        audio.ontimeupdate = () => {

            if (
                playbackMode === "range"
                && audio.currentTime >= stopAt
            ) {

                audio.pause();
                audio.ontimeupdate = null;

                playbackMode = "idle";

                clearAllAyahHighlights();

                updatePlayer("اكتملت التلاوة");

                setTimeout(
                    hidePlayer,
                    1500
                );
            }
        };

        setActiveAyah(from);

        audio.play().catch(error => {

            console.error(
                "Impossible de lire la plage :",
                error
            );

        });
    };

    if (audio.readyState >= 1) {

        startAudio();

    } else {

        audio.addEventListener(
            "loadedmetadata",
            startAudio,
            { once: true }
        );

    }
}

// عنصر صوت مخفي لتحميل الآية التالية مسبقًا في الخلفية أثناء تشغيل الآية
// الحالية، بحيث يكون ملفها جاهزًا في ذاكرة التخزين المؤقت للمتصفح فور
// الوصول إليها ويقلّ الانتظار/التوقف بين الآيات إلى أدنى حد ممكن.
const rangePreloadAudio = new Audio();
rangePreloadAudio.preload = "auto";

function preloadNextRangeItem() {

    const nextUrl =
        getAyahAudioUrl(
            rangeQueue[rangeQueueIndex + 1]
        );

    if (!nextUrl) return;

    if (rangePreloadAudio.src !== nextUrl) {
        rangePreloadAudio.src = nextUrl;
        rangePreloadAudio.load();
    }

}

function playCurrentRangeItem() {

    if (
        rangeQueueIndex >= rangeQueue.length
    ) {

        playbackMode = "idle";

        clearAllAyahHighlights();

        updatePlayer("اكتملت التلاوة");

        setTimeout(
            hidePlayer,
            1500
        );

        return;
    }


    const ayahNumber =
        rangeQueue[rangeQueueIndex];


    currentAyah = ayahNumber;

    setActiveAyah(ayahNumber);

    updatePlayer(
        `الآيات ${rangeQueue[0]}–${rangeQueue[rangeQueue.length - 1]} • الآية ${ayahNumber}`
    );


    const url =
        getAyahAudioUrl(ayahNumber);


    if (!url) {

        rangeQueueIndex++;

        playCurrentRangeItem();

        return;
    }


    audio.src = url;


    audio.play()
        .then(() => {
            // نبدأ تحميل الآية التالية فور انطلاق الآية الحالية
            preloadNextRangeItem();
        })
        .catch(
            error =>
                console.error(
                    "Impossible de lire l'audio :",
                    error
                )
        );

}


/* =========================
   CLICK AYAH NUMBER
================================ */

if (ayahsContainer) {

    ayahsContainer.addEventListener(
        "click",
        event => {

            const numberButton =
                event.target.closest(
                    ".ayah-number"
                );


            if (!numberButton) {
                return;
            }


            const ayahElement =
                numberButton.closest(
                    ".ayah-item"
                );


            if (!ayahElement) {
                return;
            }


            const ayahNumber =
                Number(
                    ayahElement.dataset.ayah
                );


            if (!ayahNumber) {
                return;
            }


            /* ==== وضع تحديد النطاق ==== */

            if (rangeSelectionActive) {

                if (rangeStart === null) {

                    rangeStart = ayahNumber;

                    ayahElement.classList.add(
                        "is-range-start"
                    );


                    if (rangeModeHint) {

                        rangeModeHint.textContent =
                            `بداية النطاق: الآية ${ayahNumber} — الآن اضغط على آية النهاية`;

                    }

                    return;
                }


                const startAyah = rangeStart;
                const endAyah = ayahNumber;


                setRangeModeActive(false);

                startRangePlayback(
                    startAyah,
                    endAyah
                );

                return;
            }


            /* ==== الوضع العادي: تشغيل آية واحدة فقط ==== */

            playSingleAyah(
                ayahNumber
            );

        }
    );

}


/* =========================
   AUDIO TERMINÉ
================================ */

audio.addEventListener(
    "ended",
    () => {


        if (
            playbackMode === "range"
            && rangeQueue.length
        ) {

            rangeQueueIndex++;

            playCurrentRangeItem();

            return;
        }


        if (
            playbackMode === "range"
        ) {

            playbackMode = "idle";

            clearAllAyahHighlights();

            updatePlayer(
                "اكتملت التلاوة"
            );

            setTimeout(
                hidePlayer,
                1500
            );

            return;
        }


        if (
            playbackMode === "full"
        ) {

            playbackMode = "idle";

            updatePlayer(
                "اكتملت السورة"
            );

            setTimeout(
                hidePlayer,
                1500
            );

            return;
        }


        // playbackMode === "single"

        if (currentAyah) {

            setActiveAyah(
                currentAyah,
                false
            );

        }


        if (playerPause) {

            playerPause.textContent =
                "▶";

        }


        playbackMode = "idle";

    }
);


/* =========================
   ACTIVE AYAH
================================ */

function setActiveAyah(
    ayahNumber,
    scroll = true
) {

    document
        .querySelectorAll(
            ".ayah-item"
        )
        .forEach(item => {

            item.classList.remove(
                "is-playing"
            );

        });


    const active =
        document.querySelector(
            `.ayah-item[data-ayah="${ayahNumber}"]`
        );


    if (!active) {
        return;
    }


    active.classList.add(
        "is-playing"
    );
    saveQuranProgress(Number(ayahNumber));


    if (scroll) {

        active.scrollIntoView({
            behavior: "smooth",
            block: "center"
        });

    }

}


/* =========================
   PLAYER
================================ */

const surahPlayer =
    document.getElementById(
        "surah-player"
    );


const playerAyah =
    document.getElementById(
        "player-ayah"
    );


const playerReciterLabel =
    document.getElementById(
        "player-reciter"
    );


const playerPause =
    document.getElementById(
        "player-pause"
    );


const playerStop =
    document.getElementById(
        "player-stop"
    );


const playerProgress =
    document.getElementById(
        "player-progress"
    );


function updatePlayer(label) {

    if (surahPlayer) {

        surahPlayer.classList.remove(
            "hidden"
        );

    }


    if (playerAyah) {

        playerAyah.textContent =
            label;

    }


    if (playerReciterLabel) {

        const reciter =
            getReciterObject();

        playerReciterLabel.textContent =
            reciter ? reciter.name : "";

    }


    if (playerPause) {

        playerPause.textContent =
            audio.paused
                ? "▶"
                : "⏸";

    }

}


function hidePlayer() {

    if (surahPlayer) {

        surahPlayer.classList.add(
            "hidden"
        );

    }

}


/* =========================
   PAUSE / RESUME
================================ */

if (playerPause) {

    playerPause.addEventListener(
        "click",
        () => {

            if (!audio.src) {
                return;
            }


            if (audio.paused) {

                audio.play()
                    .then(() => {

                        if (playerPause) {

                            playerPause.textContent =
                                "⏸";

                        }


                        if (currentAyah) {

                            setActiveAyah(
                                currentAyah,
                                false
                            );

                        }

                    })
                    .catch(error => {

                        console.error(
                            error
                        );

                    });

            } else {

                audio.pause();


                if (playerPause) {

                    playerPause.textContent =
                        "▶";

                }

            }

        }
    );

}


/* =========================
   STOP
================================ */

if (playerStop) {

    playerStop.addEventListener(
        "click",
        () => {

            stopPlayback();

        }
    );

}


/* =========================
   PROGRESS BAR
================================ */

audio.addEventListener(
    "timeupdate",
    () => {

        if (
            !playerProgress
            || !audio.duration
        ) {
            return;
        }


        const percent =
            (audio.currentTime / audio.duration) * 100;


        playerProgress.style.width =
            `${percent}%`;

    }
);


/* =========================
   AUDIO ERROR
   -------------------------
   في حال تعذر تحميل ملف (مثلاً اتصال ضعيف)،
   لا نُبقي المستخدم عالقًا: ننتقل تلقائيًا للآية التالية
   في وضع النطاق، أو نوقف بهدوء في باقي الأوضاع.
================================ */

audio.addEventListener(
    "error",
    () => {

        console.error(
            "Erreur lors du chargement de l'audio."
        );

        if (
            playbackMode === "range"
            && rangeQueue.length
        ) {

            rangeQueueIndex++;
            playCurrentRangeItem();

            return;
        }

        if (
            playbackMode === "range"
        ) {

            playbackMode = "idle";

            clearAllAyahHighlights();

            updatePlayer(
                "Impossible de lire la récitation"
            );

            setTimeout(
                hidePlayer,
                1500
            );

            return;
        }

        if (playerPause) {
            playerPause.textContent = "▶";
        }
    }
);


/* =========================
   ERROR MESSAGE
================================ */

function showError(
    message
) {

    if (!ayahsContainer) {
        return;
    }


    ayahsContainer.innerHTML = `

        <div class="error-message">
            ${message}
        </div>

    `;

}


/* =========================
   التنقل بين السور (السابقة / التالية)
================================ */

const previousSurahBtn =
    document.getElementById("previous-surah");

const nextSurahBtn =
    document.getElementById("next-surah");

function goToSurah(number) {

    if (number < 1 || number > 114) {
        return;
    }

    // Le suivi continue seulement vers la sourate suivante
    const keepReading =
        isReadingMode && number === surahNumber + 1;

    window.location.href =
        `surah.html?surah=${number}${keepReading ? "&suivi=1" : ""}`;
}

function updateSurahNavButtons() {

    if (previousSurahBtn) {
        previousSurahBtn.disabled = surahNumber <= 1;
    }

    if (nextSurahBtn) {
        nextSurahBtn.disabled = surahNumber >= 114;
    }

}

if (previousSurahBtn) {

    previousSurahBtn.addEventListener(
        "click",
        () => goToSurah(surahNumber - 1)
    );

}

if (nextSurahBtn) {

    nextSurahBtn.addEventListener(
        "click",
        () => goToSurah(surahNumber + 1)
    );

}

updateSurahNavButtons();


/* =========================
   START
================================ */

populateReciterSelect();
loadSurah();


/* =========================================================
   TAFSIR — double clic / double appui sur une ayah
   ---------------------------------------------------------
   Source : « التفسير الميسر » (arabe, simple), chargé depuis l'API
   officielle de Quran.com / Quran Foundation (api.quran.com).
   Aucun texte de tafsir n'est écrit à la main dans ce code :
   ce qui s'affiche est exactement le texte de la source.
   Si la source est introuvable, on affiche une erreur — on ne
   remplace JAMAIS par un autre tafsir.
   Rien de ce qui précède n'est modifié.
========================================================= */

const TAFSIR_API = "https://api.quran.com/api/v4";
const TAFSIR_SLUG = "ar-tafsir-muyassar";
const TAFSIR_LABEL = "التفسير الميسر";

// { "sourate:ayah": { html, covered } }
const tafsirCache = {};
let tafsirRequestId = 0;
let tafsirIdPromise = null;


/* ---------- styles (injectés par JS, aucun fichier CSS modifié) ---------- */

(function injectTafsirStyles() {

    const style = document.createElement("style");

    style.textContent = `
        .ayah-item { touch-action: manipulation; }

        .kihdih-tafsir-overlay {
            display: none;
            position: fixed;
            inset: 0;
            z-index: 9999;
            align-items: center;
            justify-content: center;
            padding: 16px;
            background: rgba(0, 0, 0, 0.55);
        }

        .kihdih-tafsir-overlay.is-open { display: flex; }

        .kihdih-tafsir-box {
            width: 100%;
            max-width: 680px;
            max-height: 85vh;
            display: flex;
            flex-direction: column;
            border-radius: 14px;
            background: #ffffff;
            color: #1c1c1c;
            box-shadow: 0 12px 40px rgba(0, 0, 0, 0.35);
            direction: rtl;
            text-align: right;
        }

        .kihdih-tafsir-head {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            padding: 14px 18px;
            border-bottom: 1px solid rgba(128, 128, 128, 0.3);
        }

        .kihdih-tafsir-title {
            margin: 0;
            font-size: 1.05rem;
            font-weight: 700;
        }

        .kihdih-tafsir-close {
            flex: none;
            width: 34px;
            height: 34px;
            border: 0;
            border-radius: 50%;
            background: rgba(128, 128, 128, 0.18);
            color: inherit;
            font-size: 1.3rem;
            line-height: 1;
            cursor: pointer;
        }

        .kihdih-tafsir-close:focus-visible {
            outline: 2px solid currentColor;
            outline-offset: 2px;
        }

        .kihdih-tafsir-range {
            display: none;
            padding: 8px 18px;
            font-size: 0.9rem;
            opacity: 0.75;
            border-bottom: 1px solid rgba(128, 128, 128, 0.3);
        }

        .kihdih-tafsir-range.is-visible { display: block; }

        .kihdih-tafsir-body {
            overflow-y: auto;
            padding: 18px;
            font-size: 1.15rem;
            line-height: 2.1;
        }

        .kihdih-tafsir-body p { margin: 0 0 1em; }

        .kihdih-tafsir-body h1,
        .kihdih-tafsir-body h2,
        .kihdih-tafsir-body h3,
        .kihdih-tafsir-body h4 {
            margin: 1.2em 0 0.5em;
            font-size: 1.2rem;
            line-height: 1.7;
        }

        .kihdih-tafsir-body ul,
        .kihdih-tafsir-body ol { padding-inline-start: 1.5em; }

        .kihdih-tafsir-body blockquote {
            margin: 0 0 1em;
            padding-inline-start: 1em;
            border-inline-start: 3px solid rgba(128, 128, 128, 0.4);
        }

        .kihdih-tafsir-source {
            padding: 10px 18px 14px;
            font-size: 0.85rem;
            opacity: 0.65;
            border-top: 1px solid rgba(128, 128, 128, 0.3);
        }

        @media (prefers-color-scheme: dark) {
            .kihdih-tafsir-box { background: #1f2124; color: #ececec; }
        }
    `;

    document.head.appendChild(style);

})();


/* ---------- fenêtre (créée une seule fois) ---------- */

let tafsirOverlay = null;
let tafsirTitleEl = null;
let tafsirRangeEl = null;
let tafsirBodyEl = null;

function ensureTafsirModal() {

    if (tafsirOverlay) return;

    tafsirOverlay = document.createElement("div");
    tafsirOverlay.className = "kihdih-tafsir-overlay";

    tafsirOverlay.innerHTML = `
        <div
            class="kihdih-tafsir-box"
            role="dialog"
            aria-modal="true"
            aria-labelledby="kihdih-tafsir-title"
        >
            <div class="kihdih-tafsir-head">
                <h2 class="kihdih-tafsir-title" id="kihdih-tafsir-title"></h2>
                <button
                    type="button"
                    class="kihdih-tafsir-close"
                    aria-label="إغلاق"
                >×</button>
            </div>
            <div class="kihdih-tafsir-range"></div>
            <div class="kihdih-tafsir-body"></div>
            <div class="kihdih-tafsir-source">${TAFSIR_LABEL}</div>
        </div>
    `;

    document.body.appendChild(tafsirOverlay);

    tafsirTitleEl = tafsirOverlay.querySelector(".kihdih-tafsir-title");
    tafsirRangeEl = tafsirOverlay.querySelector(".kihdih-tafsir-range");
    tafsirBodyEl = tafsirOverlay.querySelector(".kihdih-tafsir-body");

    tafsirOverlay
        .querySelector(".kihdih-tafsir-close")
        .addEventListener("click", closeTafsir);

    // clic en dehors de la boîte = fermer
    tafsirOverlay.addEventListener("click", event => {

        if (event.target === tafsirOverlay) {
            closeTafsir();
        }

    });

    document.addEventListener("keydown", event => {

        if (
            event.key === "Escape"
            && tafsirOverlay.classList.contains("is-open")
        ) {
            closeTafsir();
        }

    });

}

function closeTafsir() {

    tafsirRequestId++; // annule toute réponse en attente

    if (tafsirOverlay) {
        tafsirOverlay.classList.remove("is-open");
    }

}


/* ---------- identifiant du tafsir (retrouvé par son slug, jamais deviné) ---------- */

function resolveTafsirId() {

    if (!tafsirIdPromise) {

        tafsirIdPromise = (async () => {

            const response = await fetch(
                `${TAFSIR_API}/resources/tafsirs`
            );

            if (!response.ok) {
                throw new Error(`HTTP ${response.status}`);
            }

            const data = await response.json();

            const list = Array.isArray(data.tafsirs)
                ? data.tafsirs
                : [];

            let found = list.find(
                item => item.slug === TAFSIR_SLUG
            );

            if (!found) {

                found = list.find(item =>
                    String(item.language_name || "").toLowerCase() === "arabic"
                    && /^\s*tafsir\s+muyassar\s*$/i.test(
                        String(item.name || "")
                    )
                );

            }

            if (!found) {
                throw new Error("Tafsir Muyassar (arabe) introuvable");
            }

            return found.id;

        })().catch(error => {

            tafsirIdPromise = null; // permettre une nouvelle tentative
            throw error;

        });

    }

    return tafsirIdPromise;

}


/* ---------- chargement du tafsir d'une ayah (mis en cache) ---------- */

async function loadAyahTafsir(surah, ayah) {

    const key = `${surah}:${ayah}`;

    if (tafsirCache[key]) {
        return tafsirCache[key];
    }

    const tafsirId = await resolveTafsirId();

    const response = await fetch(
        `${TAFSIR_API}/tafsirs/${tafsirId}/by_ayah/${key}`
    );

    if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
    }

    const data = await response.json();
    const tafsir = data && data.tafsir;

    if (
        !tafsir
        || typeof tafsir.text !== "string"
        || Number(tafsir.resource_id) !== Number(tafsirId)
    ) {
        throw new Error("Réponse tafsir invalide");
    }

    // Le tafsir peut commenter un groupe d'ayahs d'un seul tenant :
    // `verses` liste toutes les ayahs couvertes par ce texte.
    const covered = tafsir.verses
        ? Object.keys(tafsir.verses)
        : [];

    const result = {
        html: tafsir.text,
        covered: covered
    };

    covered.forEach(coveredKey => {
        tafsirCache[coveredKey] = result;
    });

    tafsirCache[key] = result;

    return result;

}


/* ---------- affichage sûr du texte (le contenu n'est pas modifié) ---------- */

const TAFSIR_ALLOWED_TAGS = [
    "P", "BR", "H1", "H2", "H3", "H4", "H5", "H6",
    "B", "STRONG", "I", "EM", "U", "SUP", "SUB",
    "UL", "OL", "LI", "BLOCKQUOTE", "SPAN", "DIV"
];

const TAFSIR_DROPPED_TAGS = [
    "SCRIPT", "STYLE", "IFRAME", "OBJECT", "EMBED",
    "LINK", "META", "NOSCRIPT", "TEMPLATE"
];

function buildTafsirFragment(html) {

    const doc = new DOMParser().parseFromString(html, "text/html");
    const fragment = document.createDocumentFragment();

    const copyNodes = (source, target) => {

        source.childNodes.forEach(child => {

            if (child.nodeType === Node.TEXT_NODE) {

                target.appendChild(
                    document.createTextNode(child.textContent)
                );

                return;
            }

            if (child.nodeType !== Node.ELEMENT_NODE) return;

            const tag = child.tagName.toUpperCase();

            if (TAFSIR_DROPPED_TAGS.includes(tag)) return;

            if (TAFSIR_ALLOWED_TAGS.includes(tag)) {

                // balise de mise en forme conservée, sans aucun attribut
                const element = document.createElement(tag.toLowerCase());

                target.appendChild(element);
                copyNodes(child, element);

                return;
            }

            // balise inconnue : on garde son texte, on retire seulement la balise
            copyNodes(child, target);

        });

    };

    copyNodes(doc.body, fragment);

    return fragment;

}


/* ---------- ouverture du tafsir d'une ayah ---------- */

async function openTafsir(ayahNumber) {

    ensureTafsirModal();

    const requestId = ++tafsirRequestId;

    const surahLabel =
        (surahNameElement && surahNameElement.textContent.trim())
        || "";

    tafsirTitleEl.textContent =
        `${surahLabel} — الآية ${ayahNumber}`;

    tafsirRangeEl.classList.remove("is-visible");
    tafsirRangeEl.textContent = "";

    tafsirBodyEl.textContent = "جارٍ التحميل…";

    tafsirOverlay.classList.add("is-open");

    try {

        const result = await loadAyahTafsir(surahNumber, ayahNumber);

        if (requestId !== tafsirRequestId) return;

        const fragment = buildTafsirFragment(result.html);

        tafsirBodyEl.textContent = "";

        if (fragment.textContent.trim()) {

            tafsirBodyEl.appendChild(fragment);

        } else {

            tafsirBodyEl.textContent =
                "لا يوجد تفسير متاح لهذه الآية.";

        }

        tafsirBodyEl.scrollTop = 0;

        // si le texte commente plusieurs ayahs, on l'indique
        const numbers = result.covered
            .filter(k => k.split(":")[0] === String(surahNumber))
            .map(k => Number(k.split(":")[1]))
            .filter(Number.isFinite)
            .sort((a, b) => a - b);

        if (numbers.length > 1) {

            tafsirRangeEl.textContent =
                `هذا التفسير يشمل الآيات من ${numbers[0]} إلى ${numbers[numbers.length - 1]}`;

            tafsirRangeEl.classList.add("is-visible");

        }

    } catch (error) {

        console.error("Erreur chargement du tafsir :", error);

        if (requestId !== tafsirRequestId) return;

        tafsirBodyEl.textContent =
            "تعذر تحميل التفسير. تحقق من الاتصال وحاول مرة أخرى.";

    }

}


/* ---------- détection du double appui / double clic ---------- */

function getAyahNumberForTafsir(event) {

    const target = event.target;

    if (!target || !target.closest) return null;

    // le bouton du numéro sert à l'audio : on ne le touche pas
    if (target.closest(".ayah-number")) return null;

    const item = target.closest(".ayah-item");

    if (!item) return null;

    return Number(item.dataset.ayah) || null;

}

if (ayahsContainer) {

    // ordinateur (et la plupart des navigateurs mobiles)
    ayahsContainer.addEventListener("dblclick", event => {

        const ayahNumber = getAyahNumberForTafsir(event);

        if (!ayahNumber) return;

        // évite que le double clic sélectionne un mot
        const selection = window.getSelection && window.getSelection();

        if (selection) selection.removeAllRanges();

        openTafsir(ayahNumber);

    });

    // mobile : double appui détecté à la main (deux appuis < 350 ms sur la même ayah)
    let lastTapTime = 0;
    let lastTapAyah = null;
    let touchStartX = 0;
    let touchStartY = 0;

    ayahsContainer.addEventListener(
        "touchstart",
        event => {

            const touch = event.touches[0];

            if (!touch) return;

            touchStartX = touch.clientX;
            touchStartY = touch.clientY;

        },
        { passive: true }
    );

    ayahsContainer.addEventListener(
        "touchend",
        event => {

            const touch = event.changedTouches[0];

            // un glissement (scroll) n'est pas un appui
            if (
                !touch
                || Math.abs(touch.clientX - touchStartX) > 10
                || Math.abs(touch.clientY - touchStartY) > 10
            ) {
                lastTapTime = 0;
                return;
            }

            const ayahNumber = getAyahNumberForTafsir(event);

            if (!ayahNumber) {
                lastTapTime = 0;
                return;
            }

            const now = Date.now();

            if (
                lastTapAyah === ayahNumber
                && now - lastTapTime < 350
            ) {

                lastTapTime = 0;
                lastTapAyah = null;

                // empêche le navigateur de générer en plus un dblclick
                event.preventDefault();

                openTafsir(ayahNumber);

                return;
            }

            lastTapAyah = ayahNumber;
            lastTapTime = now;

        },
        { passive: false }
    );

}