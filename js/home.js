// ========================================
// Kihdih - ACCUEIL
// ========================================

const nextPrayerName =
    document.getElementById("home-next-prayer");

const nextPrayerTime =
    document.getElementById("home-next-time");

const countdownElement =
    document.getElementById("home-countdown");


let homeCountdownInterval = null;


// ========================================
// RÉCUPÉRER LES HORAIRES
// ========================================

async function loadHomePrayerTimes(
    latitude,
    longitude
) {

    const today = new Date();

    const day =
        String(today.getDate()).padStart(2, "0");

    const month =
        String(today.getMonth() + 1).padStart(2, "0");

    const year =
        today.getFullYear();


    const date =
        `${day}-${month}-${year}`;


    const url =
        `https://api.aladhan.com/v1/timings/${date}` +
        `?latitude=${latitude}` +
        `&longitude=${longitude}` +
        `&method=18`;


    try {

        const response =
            await fetch(url);


        if (!response.ok) {
            throw new Error("Erreur API");
        }


        const data =
            await response.json();


        findHomeNextPrayer(
            data.data.timings
        );


    } catch (error) {

        console.error(error);

        if (nextPrayerName) {
            nextPrayerName.textContent =
                "تعذر تحميل المواقيت";
        }

    }

}


// ========================================
// PROCHAINE PRIÈRE
// ========================================

function findHomeNextPrayer(
    timings
) {

    const prayers = [

        {
            name: "الفجر",
            time: timings.Fajr
        },

        {
            name: "الظهر",
            time: timings.Dhuhr
        },

        {
            name: "العصر",
            time: timings.Asr
        },

        {
            name: "المغرب",
            time: timings.Maghrib
        },

        {
            name: "العشاء",
            time: timings.Isha
        }

    ];


    const now = new Date();


    const currentMinutes =
        now.getHours() * 60 +
        now.getMinutes();


    let next = null;


    for (const prayer of prayers) {

        const time =
            prayer.time.split(" ")[0];


        const [
            hours,
            minutes
        ] =
            time.split(":").map(Number);


        const prayerMinutes =
            hours * 60 + minutes;


        if (
            prayerMinutes >
            currentMinutes
        ) {

            next = {
                name: prayer.name,
                time
            };

            break;

        }

    }


    let tomorrow = false;


    if (!next) {

        const time =
            prayers[0].time.split(" ")[0];

        next = {
            name: prayers[0].name,
            time
        };

        tomorrow = true;

    }


    if (nextPrayerName) {
        nextPrayerName.textContent =
            next.name;
    }

    if (nextPrayerTime) {
        nextPrayerTime.textContent =
            next.time;
    }


    startHomeCountdown(
        next,
        tomorrow
    );

}


// ========================================
// COMPTE À REBOURS
// ========================================

function startHomeCountdown(
    prayer,
    tomorrow
) {

    if (homeCountdownInterval) {

        clearInterval(
            homeCountdownInterval
        );

    }


    function update() {

        const now = new Date();


        const [
            hours,
            minutes
        ] =
            prayer.time
                .split(":")
                .map(Number);


        const target = new Date();


        target.setHours(
            hours,
            minutes,
            0,
            0
        );


        if (tomorrow) {

            target.setDate(
                target.getDate() + 1
            );

        }


        const difference =
            target.getTime() -
            now.getTime();


        if (difference <= 0) {

            if (countdownElement) {
                countdownElement.textContent =
                    "حان وقت الصلاة";
            }

            clearInterval(
                homeCountdownInterval
            );

            return;

        }


        const totalSeconds =
            Math.floor(
                difference / 1000
            );


        const hoursLeft =
            Math.floor(
                totalSeconds / 3600
            );


        const minutesLeft =
            Math.floor(
                (totalSeconds % 3600) / 60
            );


        const secondsLeft =
            totalSeconds % 60;


        if (countdownElement) {

            countdownElement.textContent =
                `متبقي ` +
                `${String(hoursLeft).padStart(2, "0")}:` +
                `${String(minutesLeft).padStart(2, "0")}:` +
                `${String(secondsLeft).padStart(2, "0")}`;

        }

    }


    update();


    homeCountdownInterval =
        setInterval(
            update,
            1000
        );

}


// ========================================
// LOCALISATION
// ========================================

function requestHomeLocation() {

    if (!navigator.geolocation) {

        if (nextPrayerName) {
            nextPrayerName.textContent =
                "الموقع غير مدعوم";
        }

        return;

    }


    navigator.geolocation.getCurrentPosition(

        (position) => {

            loadHomePrayerTimes(
                position.coords.latitude,
                position.coords.longitude
            );

        },

        () => {

            if (nextPrayerName) {
                nextPrayerName.textContent =
                    "فعّل الموقع لمعرفة الصلاة القادمة";
            }

        }

    );

}


requestHomeLocation();


// ========================================
// CHOISIR LE POINT DE DÉPART (première fois)
// ========================================

const SURAH_NAMES =
    "الفاتحة,البقرة,آل عمران,النساء,المائدة,الأنعام,الأعراف,الأنفال,التوبة,يونس,هود,يوسف,الرعد,إبراهيم,الحجر,النحل,الإسراء,الكهف,مريم,طه,الأنبياء,الحج,المؤمنون,النور,الفرقان,الشعراء,النمل,القصص,العنكبوت,الروم,لقمان,السجدة,الأحزاب,سبأ,فاطر,يس,الصافات,ص,الزمر,غافر,فصلت,الشورى,الزخرف,الدخان,الجاثية,الأحقاف,محمد,الفتح,الحجرات,ق,الذاريات,الطور,النجم,القمر,الرحمن,الواقعة,الحديد,المجادلة,الحشر,الممتحنة,الصف,الجمعة,المنافقون,التغابن,الطلاق,التحريم,الملك,القلم,الحاقة,المعارج,نوح,الجن,المزمل,المدثر,القيامة,الإنسان,المرسلات,النبأ,النازعات,عبس,التكوير,الانفطار,المطففين,الانشقاق,البروج,الطارق,الأعلى,الغاشية,الفجر,البلد,الشمس,الليل,الضحى,الشرح,التين,العلق,القدر,البينة,الزلزلة,العاديات,القارعة,التكاثر,العصر,الهمزة,الفيل,قريش,الماعون,الكوثر,الكافرون,النصر,المسد,الإخلاص,الفلق,الناس".split(",");

const SURAH_AYAH_COUNTS = [7,286,200,176,120,165,206,75,129,109,123,111,43,52,99,128,111,110,98,135,112,78,118,64,77,227,93,88,69,60,34,30,73,54,45,83,182,88,75,85,54,53,89,59,37,35,38,29,18,45,60,49,62,55,78,96,29,22,24,13,14,11,11,18,12,12,30,52,52,44,28,28,20,56,40,31,50,40,46,42,29,19,36,25,22,17,19,26,30,20,15,21,11,8,8,19,5,8,8,11,11,8,3,9,5,4,7,3,6,3,5,4,5,6];


function openStartDialog() {

    let dialog = document.getElementById("start-reading-dialog");

    if (!dialog) {

        dialog = document.createElement("dialog");
        dialog.id = "start-reading-dialog";
        dialog.dir = "rtl";
        dialog.className = "start-dialog";
        dialog.setAttribute("aria-labelledby", "start-dialog-title");

        const options = SURAH_NAMES
            .map((name, i) => `<option value="${i + 1}">${i + 1}. ${name}</option>`)
            .join("");

        dialog.innerHTML = `
            <header class="start-dialog-header">
                <h3 id="start-dialog-title">من أين تبدأ ختمتك؟</h3>
                <button type="button" class="start-dialog-close" data-action="cancel" aria-label="إلغاء">×</button>
            </header>

            <div class="start-dialog-body">
                <button type="button" class="start-dialog-beginning" data-action="beginning">
                    <strong>من البداية</strong>
                    <span>سورة الفاتحة، الآية 1</span>
                </button>

                <p class="start-dialog-divider">أو أكمل من حيث وصلت</p>

                <div class="start-dialog-fields">
                    <label>السورة
                        <select>${options}</select>
                    </label>
                    <label>الآية
                        <input type="number" inputmode="numeric" min="1" value="1">
                    </label>
                </div>

                <p class="start-dialog-error" data-role="error" role="alert"></p>

                <button type="button" class="start-dialog-submit" data-action="custom">ابدأ من هذا الموضع</button>
            </div>
        `;

        document.body.appendChild(dialog);

        const select = dialog.querySelector("select");
        const input = dialog.querySelector("input");
        const error = dialog.querySelector('[data-role="error"]');

        const start = (surah, ayah) => {
            dialog.close();
            window.location.href =
                `surah.html?surah=${surah}&ayah=${ayah}&suivi=1`;
        };

        select.addEventListener("change", () => {
            input.value = 1;
            error.textContent = "";
        });

        dialog.addEventListener("click", event => {

            const action = event.target.dataset.action;

            if (action === "cancel") dialog.close();

            if (action === "beginning") start(1, 1);

            if (action === "custom") {

                const surah = Number(select.value);
                const ayah = Number(input.value);
                const max = SURAH_AYAH_COUNTS[surah - 1];

                if (!Number.isInteger(ayah) || ayah < 1 || ayah > max) {
                    error.textContent = `أدخل رقم آية بين 1 و ${max}`;
                    return;
                }

                start(surah, ayah);
            }

        });

    }

    dialog.showModal();

}


function showContinueReading() {

    const section = document.getElementById("continue-reading-section");
    const button = document.getElementById("continue-reading-button");
    const title = document.getElementById("continue-reading-title");
    const description = document.getElementById("continue-reading-description");
    const details = document.getElementById("continue-reading-details");
    const info = document.getElementById("continue-reading-info");
    const ayah = document.getElementById("continue-reading-ayah");
    const icon = document.getElementById("continue-reading-icon");

    if (!section || !button) return;

    let progress = null;

    try {
        progress = JSON.parse(
            localStorage.getItem("kihdih_quran_progress")
        );
    } catch (error) {
        progress = null;
    }

    const surah = Number(progress?.surah);
    const ayahNumber = Number(progress?.ayah);

    const hasProgress =
        Number.isInteger(surah) &&
        surah >= 1 &&
        surah <= 114 &&
        Number.isInteger(ayahNumber) &&
        ayahNumber >= 1;

    section.style.display = "";

    if (hasProgress) {

        title.textContent = "أكمل قراءة القرآن";
        description.style.display = "none";
        details.style.display = "block";
        info.textContent = progress.surahName || `السورة ${surah}`;
        ayah.textContent = ayahNumber;
        icon.textContent = "📍";

        button.href = `surah.html?surah=${surah}&ayah=${ayahNumber}&suivi=1`;
        button.onclick = null;

    } else {

        title.textContent = "ابدأ قراءة القرآن";
        description.textContent = "ابدأ رحلتك مع كتاب الله";
        description.style.display = "block";
        details.style.display = "none";
        icon.textContent = "📖";

        button.href = "surah.html?surah=1&suivi=1";
        button.onclick = event => {
            event.preventDefault();
            openStartDialog();
        };

    }
}

document.addEventListener("DOMContentLoaded", showContinueReading);
window.addEventListener("pageshow", showContinueReading);


// "pageshow" met aussi la carte à jour après le bouton "retour"
window.addEventListener(
    "pageshow",
    showContinueReading
);