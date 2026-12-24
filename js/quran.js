const container = document.getElementById("surahs-container");
const searchInput = document.getElementById("surah-search");
const ayahResultsContainer = document.getElementById("ayah-search-results");

let surahs = [];

// ========================================
// RÉCUPÉRER LES 114 SOURATES
// ========================================

async function loadSurahs() {

    container.innerHTML = `
        <p class="loading">
            جاري تحميل سور القرآن...
        </p>
    `;

    try {

        const response = await fetch(
            "https://api.alquran.cloud/v1/surah"
        );

        if (!response.ok) {
            throw new Error("Erreur lors du chargement");
        }

        const data = await response.json();

        surahs = data.data;

        displaySurahs(surahs);

    } catch (error) {

        console.error(error);

        container.innerHTML = `
            <p class="loading">
                تعذر تحميل سور القرآن
            </p>
        `;
    }
}


// ========================================
// AFFICHER LES SOURATES
// ========================================

function displaySurahs(list) {

    container.innerHTML = "";

    if (list.length === 0) {

        container.innerHTML = `
            <p class="loading">
                لم يتم العثور على السورة
            </p>
        `;

        return;
    }


    list.forEach((surah) => {

        const card =
            document.createElement("div");

        card.className = "surah-card";

        const revelationAr =
            surah.revelationType === "Meccan"
                ? "مكية"
                : "مدنية";

        card.innerHTML = `
            <div class="surah-number">
                ${surah.number}
            </div>

            <div class="surah-info">

                <div class="surah-name">
                    ${surah.name}
                </div>

                <div class="surah-english">
                    ${surah.englishName}
                </div>

                <div class="surah-meta">
                    <span>${revelationAr}</span>
                    <span>${surah.numberOfAyahs} آية</span>
                </div>

            </div>
        `;


        card.addEventListener("click", () => {

            openSurah(surah.number);

        });


        container.appendChild(card);

    });

}


// ========================================
// OUVRIR UNE SOURATE
// ========================================

function openSurah(surahNumber) {

    window.location.href =
        `surah.html?surah=${surahNumber}`;
}


// ========================================
// RECHERCHE AVANCÉE
// سورة + آية
// ========================================


// ----------------------------------------
// NORMALISATION ARABE
// ----------------------------------------

// Permet de rechercher :
//
// الْحَمْدُ لِلَّهِ
//
// ou :
//
// الحمد لله
//
// ou même avec différentes formes d'alif.

function normalizeArabic(text = "") {

    return String(text)

        // Décomposer les caractères Unicode
        .normalize("NFD")

        // Supprimer les harakāt
        .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, "")

        // Supprimer le tatweel
        .replace(/\u0640/g, "")

        // Normaliser les différentes formes d'alif
        .replace(/[أإآٱ]/g, "ا")

        // Normaliser ya / alif maqsura
        .replace(/ى/g, "ي")

        // Normaliser ta marbuta
        .replace(/ة/g, "ه")

        // Normaliser waw hamza
        .replace(/ؤ/g, "و")

        // Normaliser ya hamza
        .replace(/ئ/g, "ي")

        // Supprimer hamza seule
        .replace(/ء/g, "")

        // Espaces multiples
        .replace(/\s+/g, " ")

        .trim()

        .toLowerCase();
}


// ----------------------------------------
// NORMALISATION LATINE
// ----------------------------------------

function normalizeLatin(text = "") {

    return String(text)

        .normalize("NFD")

        // Supprimer accents
        .replace(/[\u0300-\u036f]/g, "")

        .toLowerCase()

        // Apostrophes
        .replace(/['’`]/g, "")

        // Garder lettres + chiffres
        .replace(/[^a-z0-9\s]/g, " ")

        // Espaces multiples
        .replace(/\s+/g, " ")

        .trim();
}


// ----------------------------------------
// TRANSLITTÉRATION LATIN → ARABE
// ----------------------------------------
//
// Permet par exemple :
//
// fatiha
// al fatiha
// baqara
// rahman
// yasin
//
// et également certaines recherches
// de texte d'ayah en lettres latines.

function latinToArabic(text = "") {

    let s = normalizeLatin(text);

    const replacements = [

        [/th/g, "ث"],
        [/sh/g, "ش"],
        [/kh/g, "خ"],
        [/dh/g, "ذ"],
        [/gh/g, "غ"],

        [/ch/g, "ش"],
        [/ph/g, "ف"],

        [/aa/g, "ا"],
        [/ee/g, "ي"],
        [/ii/g, "ي"],
        [/oo/g, "و"],
        [/uu/g, "و"],

        [/ou/g, "و"],
        [/aw/g, "و"],
        [/ay/g, "ي"],

        [/a/g, "ا"],
        [/b/g, "ب"],
        [/t/g, "ت"],
        [/j/g, "ج"],
        [/h/g, "ه"],
        [/d/g, "د"],
        [/r/g, "ر"],
        [/z/g, "ز"],
        [/s/g, "س"],
        [/f/g, "ف"],
        [/q/g, "ق"],
        [/k/g, "ك"],
        [/l/g, "ل"],
        [/m/g, "م"],
        [/n/g, "ن"],
        [/w/g, "و"],
        [/y/g, "ي"],

        [/e/g, ""],
        [/i/g, ""],
        [/o/g, ""],
        [/u/g, ""],

        [/v/g, "ف"],
        [/x/g, "كس"],
        [/c/g, "ك"],
        [/g/g, "ج"]
    ];

    replacements.forEach(([pattern, value]) => {

        s = s.replace(pattern, value);

    });

    return normalizeArabic(s);
}
// ========================================
// CLÉ PHONÉTIQUE (arabe ET lettres latines)
// ========================================
// On garde seulement les consonnes, dans une écriture commune.
// "al fatiha" et "الفاتحة" donnent la même clé : fth

function phoneticKey(text = "") {

    let s = normalizeArabic(text)
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/['’`]/g, "");

    // Groupes de lettres latines
    s = s
        .replace(/th/g, "s")
        .replace(/dh/g, "z")
        .replace(/sh|ch/g, "S")
        .replace(/kh/g, "K")
        .replace(/gh/g, "G");

    const map = {
        // latin
        b: "b", p: "b", t: "t", s: "s", j: "j", h: "h",
        d: "d", z: "z", r: "r", f: "f", v: "f",
        q: "k", k: "k", c: "k", m: "m", n: "n", g: "G",
        S: "S", K: "K", G: "G",

        // arabe
        "ب": "b", "ت": "t", "ط": "t",
        "ث": "s", "س": "s", "ص": "s",
        "ج": "j", "ح": "h", "ه": "h",
        "خ": "K", "د": "d", "ض": "d",
        "ذ": "z", "ز": "z", "ظ": "z",
        "ر": "r", "ش": "S", "غ": "G",
        "ف": "f", "ق": "k", "ك": "k",
        "م": "m", "ن": "n"
    };

    let out = "";

    for (const c of s) {
        out += map[c] || "";
    }

    // Lettres doublées (shadda, ll, rr...)
    return out.replace(/(.)\1+/g, "$1");
}


// ========================================
// ALIAS DES NOMS DES SOURATES
// ========================================
//
// Permet de trouver une sourate avec
// plusieurs écritures latines.

const surahAliases = {

    "الفاتحة": [
        "fatiha",
        "al fatiha",
        "alfatiha"
    ],

    "البقرة": [
        "baqara",
        "baqarah",
        "al baqara",
        "al baqarah"
    ],

    "آل عمران": [
        "ali imran",
        "aal imran",
        "al imran"
    ],

    "النساء": [
        "nisa",
        "nisaa",
        "an nisa",
        "an nisaa"
    ],

    "المائدة": [
        "maida",
        "maidah",
        "al maida"
    ],

    "الأنعام": [
        "anam",
        "al anam"
    ],

    "الأعراف": [
        "araf",
        "al araf",
        "al aaraf"
    ],

    "الأنفال": [
        "anfal",
        "al anfal"
    ],

    "التوبة": [
        "tawba",
        "tawbah",
        "at tawba"
    ],

    "يونس": [
        "yunus",
        "younes"
    ],

    "هود": [
        "hud",
        "houd"
    ],

    "يوسف": [
        "yusuf",
        "youssef"
    ],

    "الرعد": [
        "rad",
        "raad",
        "ar rad"
    ],

    "إبراهيم": [
        "ibrahim",
        "ibraheem"
    ],

    "الحجر": [
        "hijr",
        "al hijr"
    ],

    "النحل": [
        "nahl",
        "an nahl"
    ],

    "الإسراء": [
        "isra",
        "israa",
        "al isra"
    ],

    "الكهف": [
        "kahf",
        "al kahf"
    ],

    "مريم": [
        "maryam",
        "mariam"
    ],

    "طه": [
        "taha",
        "ta ha"
    ],

    "الأنبياء": [
        "anbiya",
        "al anbiya"
    ],

    "الحج": [
        "hajj",
        "haj",
        "al hajj"
    ],

    "المؤمنون": [
        "muminun",
        "muminoon",
        "al muminun"
    ],

    "النور": [
        "nur",
        "noor",
        "an nur"
    ],

    "الفرقان": [
        "furqan",
        "al furqan"
    ],

    "الشعراء": [
        "shuara",
        "ash shuara"
    ],

    "النمل": [
        "naml",
        "an naml"
    ],

    "القصص": [
        "qasas",
        "al qasas"
    ],

    "العنكبوت": [
        "ankabut",
        "al ankabut"
    ],

    "الروم": [
        "rum",
        "ar rum"
    ],

    "لقمان": [
        "luqman",
        "lokman"
    ],

    "السجدة": [
        "sajda",
        "sajdah",
        "as sajda"
    ],

    "الأحزاب": [
        "ahzab",
        "al ahzab"
    ],

    "سبأ": [
        "saba",
        "sabae"
    ],

    "فاطر": [
        "fatir"
    ],

    "يس": [
        "yasin",
        "yaseen",
        "ya sin"
    ],

    "الصافات": [
        "saffat",
        "as saffat"
    ],

    "ص": [
        "sad",
        "saad"
    ],

    "الزمر": [
        "zumar",
        "az zumar"
    ],

    "غافر": [
        "ghafir",
        "al ghafir"
    ],

    "فصلت": [
        "fussilat"
    ],

    "الشورى": [
        "shura",
        "ash shura"
    ],

    "الزخرف": [
        "zukhruf",
        "az zukhruf"
    ],

    "الدخان": [
        "dukhan",
        "ad dukhan"
    ],

    "الجاثية": [
        "jathiya",
        "al jathiya"
    ],

    "الأحقاف": [
        "ahqaf",
        "al ahqaf"
    ],

    "محمد": [
        "muhammad",
        "mohammed"
    ],

    "الفتح": [
        "fath",
        "al fath"
    ],

    "الحجرات": [
        "hujurat",
        "al hujurat"
    ],

    "ق": [
        "qaf",
        "qaaf"
    ],

    "الذاريات": [
        "dhariyat"
    ],

    "الطور": [
        "tur",
        "toor",
        "at tur"
    ],

    "النجم": [
        "najm",
        "an najm"
    ],

    "القمر": [
        "qamar",
        "al qamar"
    ],

    "الرحمن": [
        "rahman",
        "ar rahman"
    ],

    "الواقعة": [
        "waqia",
        "waqiah",
        "al waqia"
    ],

    "الحديد": [
        "hadid",
        "al hadid"
    ],

    "المجادلة": [
        "mujadila",
        "al mujadila"
    ],

    "الحشر": [
        "hashr",
        "al hashr"
    ],

    "الممتحنة": [
        "mumtahina",
        "al mumtahina"
    ],

    "الصف": [
        "saff",
        "as saff"
    ],

    "الجمعة": [
        "jumuah",
        "jumua",
        "al jumuah"
    ],

    "المنافقون": [
        "munafiqun",
        "al munafiqun"
    ],

    "التغابن": [
        "taghabun",
        "at taghabun"
    ],

    "الطلاق": [
        "talaq",
        "at talaq"
    ],

    "التحريم": [
        "tahrim",
        "at tahrim"
    ],

    "الملك": [
        "mulk",
        "al mulk"
    ],

    "القلم": [
        "qalam",
        "al qalam"
    ],

    "الحاقة": [
        "haqqa",
        "al haqqa"
    ],

    "المعارج": [
        "maarij",
        "al maarij"
    ],

    "نوح": [
        "nuh",
        "nooh"
    ],

    "الجن": [
        "jinn",
        "al jinn"
    ],

    "المزمل": [
        "muzzammil",
        "muzammil"
    ],

    "المدثر": [
        "muddaththir",
        "mudathir"
    ],

    "القيامة": [
        "qiyama",
        "qiyamah"
    ],

    "الإنسان": [
        "insan",
        "al insan"
    ],

    "المرسلات": [
        "mursalat",
        "al mursalat"
    ],

    "النبأ": [
        "naba",
        "an naba"
    ],

    "النازعات": [
        "naziat",
        "an naziat"
    ],

    "عبس": [
        "abasa"
    ],

    "التكوير": [
        "takwir",
        "at takwir"
    ],

    "الانفطار": [
        "infitar",
        "al infitar"
    ],

    "المطففين": [
        "mutaffifin",
        "al mutaffifin"
    ],

    "الانشقاق": [
        "inshiqaq",
        "al inshiqaq"
    ],

    "البروج": [
        "buruj",
        "al buruj"
    ],

    "الطارق": [
        "tariq",
        "at tariq"
    ],

    "الأعلى": [
        "ala",
        "al ala"
    ],

    "الغاشية": [
        "ghashiya",
        "al ghashiya"
    ],

    "الفجر": [
        "fajr",
        "al fajr"
    ],

    "البلد": [
        "balad",
        "al balad"
    ],

    "الشمس": [
        "shams",
        "ash shams"
    ],

    "الليل": [
        "layl",
        "lail",
        "al layl"
    ],

    "الضحى": [
        "duha",
        "dhuha",
        "ad duha"
    ],

    "الشرح": [
        "sharh",
        "ash sharh"
    ],

    "التين": [
        "tin",
        "at tin"
    ],

    "العلق": [
        "alaq",
        "al alaq"
    ],

    "القدر": [
        "qadr",
        "al qadr"
    ],

    "البينة": [
        "bayyina",
        "al bayyina"
    ],

    "الزلزلة": [
        "zalzala",
        "az zalzala"
    ],

    "العاديات": [
        "adiyat",
        "al adiyat"
    ],

    "القارعة": [
        "qaria",
        "al qaria"
    ],

    "التكاثر": [
        "takathur",
        "at takathur"
    ],

    "العصر": [
        "asr",
        "al asr"
    ],

    "الهمزة": [
        "humaza",
        "al humaza"
    ],

    "الفيل": [
        "fil",
        "al fil"
    ],

    "قريش": [
        "quraysh",
        "quraish"
    ],

    "الماعون": [
        "maun",
        "al maun"
    ],

    "الكوثر": [
        "kawthar",
        "al kawthar"
    ],

    "الكافرون": [
        "kafirun",
        "al kafirun"
    ],

    "النصر": [
        "nasr",
        "an nasr"
    ],

    "المسد": [
        "masad",
        "al masad"
    ],

    "الإخلاص": [
        "ikhlas",
        "al ikhlas"
    ],

    "الفلق": [
        "falaq",
        "al falaq"
    ],

    "الناس": [
        "nas",
        "an nas"
    ]
};


// ========================================
// VALEURS DE RECHERCHE D'UNE SOURATE
// ========================================

function getSurahSearchValues(surah) {

    const arabic =
        normalizeArabic(surah.name);

    const english =
        normalizeLatin(surah.englishName);

    const aliases = [];


    Object.keys(surahAliases).forEach((key) => {

        if (normalizeArabic(key) === arabic) {

            aliases.push(
                ...surahAliases[key]
            );

        }

    });


    return [

        arabic,

        english,

        ...aliases.map(
            normalizeLatin
        ),

        ...aliases.map(
            latinToArabic
        )

    ];
}


// ========================================
// VÉRIFIER UNE SOURATE
// ========================================

function matchesSurah(surah, query) {

    const qArabic = normalizeArabic(query);
    const qLatin  = normalizeLatin(query);
    const qFromLatin = latinToArabic(query);

    if (!qArabic && !qLatin) {
        return true;
    }

    const values = getSurahSearchValues(surah);

    // Recherche classique (comme avant)
    const classic = values.some((value) =>
    (qArabic && value.includes(qArabic)) ||
    (qLatin && value.includes(qLatin)) ||
    (qFromLatin && value.includes(qFromLatin))
);

    if (classic) return true;

    // Recherche phonétique (nouvelle)
    const qKey = phoneticKey(query);

    if (!qKey) return false;

    return [surah.name, surah.englishName, ...values]
        .map(phoneticKey)
        .some((key) =>
            qKey.length >= 2
                ? key.includes(qKey)
                : key === qKey
        );
}


// ========================================
// CHARGER LE TEXTE COMPLET DU CORAN
// ========================================
//
// Le texte est téléchargé une seule fois.
// Ensuite les recherches sont faites localement.
//
// Cela permet de rechercher sans harakāt.

let quranAyahs = null;

let quranLoadPromise = null;

let ayahSearchTimeout = null;

let ayahSearchToken = 0;


async function loadQuranAyahs() {

    if (quranAyahs) {
        return quranAyahs;
    }


    if (quranLoadPromise) {
        return quranLoadPromise;
    }


    quranLoadPromise = fetch(
        "https://api.alquran.cloud/v1/quran/quran-uthmani"
    )

        .then((response) => {

            if (!response.ok) {

                throw new Error(
                    "Impossible de charger le texte du Coran"
                );

            }

            return response.json();

        })

        .then((data) => {

            quranAyahs = [];


            (data.data.surahs || [])
                .forEach((surah) => {

                    (surah.ayahs || [])
                        .forEach((ayah) => {

                            quranAyahs.push({

                                ...ayah,

                                surah: {

                                    number:
                                        surah.number,

                                    name:
                                        surah.name,

                                    englishName:
                                        surah.englishName

                                },

                                normalizedText:
    normalizeArabic(ayah.text),

phoneticText:
    phoneticKey(ayah.text)
                                

                            });

                        });

                });


            return quranAyahs;

        });


    return quranLoadPromise;
}


// ========================================
// CACHER LES RÉSULTATS
// ========================================

function hideAyahResults() {

    ayahResultsContainer
        .classList
        .add("hidden");

    ayahResultsContainer.innerHTML = "";
}


// ========================================
// AFFICHER LES SOURATES
// ========================================

function showSurahsGrid() {

    container
        .classList
        .remove("hidden");
}


// ========================================
// CACHER LES SOURATES
// ========================================

function hideSurahsGrid() {

    container
        .classList
        .add("hidden");
}


// ========================================
// RECHERCHE DANS LES AYĀT
// ========================================

async function searchAyahs(query) {

    const thisSearchToken =
        ++ayahSearchToken;


    ayahResultsContainer
        .classList
        .remove("hidden");


    ayahResultsContainer.innerHTML = `

        <p class="ayah-search-loading">
            🔎 جاري البحث في الآيات...
        </p>

    `;


    try {

        const ayahs =
            await loadQuranAyahs();


        if (
            thisSearchToken !==
            ayahSearchToken
        ) {
            return;
        }


        const arabicQuery =
            normalizeArabic(query);


        const latinQuery =
            normalizeLatin(query);


        const transliteratedQuery =
            latinToArabic(query);


        let matches =
            ayahs.filter((ayah) => {


                // Recherche arabe normale
                if (
                    arabicQuery &&
                    ayah.normalizedText
                        .includes(arabicQuery)
                ) {

                    return true;

                }


                // Recherche en lettres latines
                if (
                    latinQuery &&
                    transliteratedQuery &&
                    ayah.normalizedText
                        .includes(
                            transliteratedQuery
                        )
                ) {

                    return true;

                }


                return false;

            });


        // ====================================
        // RECHERCHE MOT PAR MOT
        // ====================================

        if (
            matches.length === 0 &&
            arabicQuery
        ) {

            const words =
                arabicQuery
                    .split(" ")
                    .filter(
                        word =>
                            word.length >= 2
                    );


            if (words.length > 1) {

                matches =
                    ayahs.filter((ayah) =>

                        words.every(
                            word =>
                                ayah.normalizedText
                                    .includes(word)
                        )

                    );

            }

        }
        // ====================================
// RECHERCHE PHONÉTIQUE (lettres latines)
// ====================================

if (/[a-z]/i.test(query)) {

    const qKey = phoneticKey(query);

    if (qKey.length >= 3) {

        const extra = ayahs.filter((ayah) =>
            !matches.includes(ayah) &&
            ayah.phoneticText.includes(qKey)
        );

        matches = [...matches, ...extra];
    }
}


        displayAyahResults(
            matches,
            query
        );


    } catch (error) {

        if (
            thisSearchToken !==
            ayahSearchToken
        ) {
            return;
        }


        console.error(error);


        ayahResultsContainer.innerHTML = `

            <p class="ayah-search-empty">

                تعذر البحث في الآيات،
                حاول مرة أخرى

            </p>

        `;

    }

}


// ========================================
// PROTECTION HTML
// ========================================

function escapeHtml(text = "") {

    return String(text)

        .replace(
            /&/g,
            "&amp;"
        )

        .replace(
            /</g,
            "&lt;"
        )

        .replace(
            />/g,
            "&gt;"
        )

        .replace(
            /"/g,
            "&quot;"
        )

        .replace(
            /'/g,
            "&#039;"
        );
}


// ========================================
// AFFICHER LES RÉSULTATS DES AYĀT
// ========================================

function displayAyahResults(
    matches,
    query
) {

    if (matches.length === 0) {

        ayahResultsContainer.innerHTML = `

            <p class="ayah-search-empty">

                لا توجد آيات تحتوي على
                «${escapeHtml(query)}»

            </p>

        `;

        return;
    }


    const heading = `

        <p class="ayah-search-heading">

            📖 ${matches.length}
            نتيجة في الآيات

        </p>

    `;


    const cards =
        matches
            .slice(0, 30)
            .map((match) => `

                <div
                    class="ayah-result-card"
                    data-surah="${match.surah.number}"
                >

                    <p class="ayah-result-text">

                        ${escapeHtml(
                            match.text
                        )}

                    </p>

                    <p class="ayah-result-ref">

                        سورة
                        ${escapeHtml(
                            match.surah.name
                        )}

                        —
                        الآية
                        ${match.numberInSurah}

                    </p>

                </div>

            `)
            .join("");


    ayahResultsContainer.innerHTML =
        heading + cards;


    ayahResultsContainer
        .querySelectorAll(
            ".ayah-result-card"
        )
        .forEach((card) => {


            card.addEventListener(
                "click",
                () => {

                    openSurah(
                        parseInt(
                            card.dataset.surah,
                            10
                        )
                    );

                }
            );


        });

}


// ========================================
// ÉCOUTER LA RECHERCHE
// ========================================

searchInput.addEventListener(
    "input",
    () => {

        const rawSearch =
            searchInput.value.trim();


        // ====================================
        // RECHERCHE DES SOURATES
        // ====================================

        const filtered =
            surahs.filter(
                (surah) =>
                    matchesSurah(
                        surah,
                        rawSearch
                    )
            );


        displaySurahs(
            filtered
        );


        clearTimeout(
            ayahSearchTimeout
        );


        // Petite recherche
        if (
            rawSearch.length < 2
        ) {

            hideAyahResults();

            showSurahsGrid();

            return;

        }


        // ====================================
        // RECHERCHE DES AYĀT
        // ====================================

        ayahSearchTimeout =
            setTimeout(
                () => {

                    searchAyahs(
                        rawSearch
                    );

                },
                350
            );


        if (
            filtered.length === 0
        ) {

            hideSurahsGrid();

        } else {

            showSurahsGrid();

        }

    }
);


// ========================================
// LANCER
// ========================================
// ========================================
// ORDRE D'AFFICHAGE : sourates puis ayāt
// ========================================

container.after(ayahResultsContainer);
// ========================================
// LANCER
// ========================================
loadSurahs();