
(() => {
  "use strict";

  const KAABA = {
    lat: 21.422487,
    lon: 39.826206
  };

  const $ = (id) => document.getElementById(id);

  const compass = $("qibla-compass");
  const dial = $("compass-dial");
  const needle = $("qibla-needle");
  const status = $("qibla-status");
  const indicator = $("qibla-indicator");
  const indicatorText = $("qibla-indicator-text");
  const startButton = $("qibla-start");
  const calibrateButton = $("qibla-calibrate");

  const sensorState = $("qibla-sensor-state");
  const sensorText = $("qibla-sensor-text");
  const calibrationHint = $("qibla-calibration-hint");

  if (
    !compass || !dial || !needle || !status ||
    !indicator || !indicatorText || !startButton ||
    !calibrateButton || !sensorState || !sensorText
  ) {
    console.error("Qibla: un élément HTML nécessaire est manquant.");
    return;
  }

  if (calibrationHint) {
    calibrationHint.hidden = true;
  }

  const ALIGNMENT_TOLERANCE = 5;
  const STABILITY_TOLERANCE = 5;
  const SAMPLE_COUNT = 12;

  let qiblaBearing = null;
  let currentHeading = null;
  let targetHeading = null;
  let headingSamples = [];

  let sensorStarted = false;
  let sensorAvailable = false;
  let wasAligned = false;
  let lastVibration = 0;
  let lastEventTime = 0;
  let animationFrame = null;
  let locationRequestRunning = false;

  function radians(value) {
    return value * Math.PI / 180;
  }

  function degrees(value) {
    return value * 180 / Math.PI;
  }

  function normalize(value) {
    return (value % 360 + 360) % 360;
  }

  function angleDifference(a, b) {
    return ((a - b + 540) % 360) - 180;
  }

  function calculateQibla(lat, lon) {
    const lat1 = radians(lat);
    const lat2 = radians(KAABA.lat);
    const deltaLon = radians(KAABA.lon - lon);

    const y = Math.sin(deltaLon) * Math.cos(lat2);

    const x =
      Math.cos(lat1) * Math.sin(lat2) -
      Math.sin(lat1) * Math.cos(lat2) * Math.cos(deltaLon);

    return normalize(degrees(Math.atan2(y, x)));
  }

  function circularMean(values) {
    if (!values.length) return null;

    const sinSum = values.reduce(
      (sum, value) => sum + Math.sin(radians(value)),
      0
    );

    const cosSum = values.reduce(
      (sum, value) => sum + Math.cos(radians(value)),
      0
    );

    return normalize(degrees(Math.atan2(sinSum, cosSum)));
  }

  function isSensorStable() {
    if (headingSamples.length < SAMPLE_COUNT) {
      return false;
    }

    const average = circularMean(headingSamples);

    return headingSamples.every(
      value =>
        Math.abs(angleDifference(value, average)) <=
        STABILITY_TOLERANCE
    );
  }

  function setSensorState(state, message) {
    sensorState.classList.remove(
      "ready",
      "unstable",
      "unavailable"
    );

    if (state) {
      sensorState.classList.add(state);
    }

    sensorText.textContent = message;
  }

  function vibrateOnce() {
    const now = Date.now();

    // Évite les vibrations répétées.
    if (now - lastVibration < 2500) return;

    if (typeof navigator.vibrate === "function") {
      const result = navigator.vibrate([120, 60, 120]);

      if (result !== false) {
        lastVibration = now;
      }
    }
  }

  function updateAlignment() {
    if (qiblaBearing === null || currentHeading === null) {
      return;
    }

    const difference = Math.abs(
      angleDifference(qiblaBearing, currentHeading)
    );

    const stable = isSensorStable();

    const aligned =
      stable && difference <= ALIGNMENT_TOLERANCE;

    compass.classList.toggle("aligned", aligned);
    indicator.classList.toggle("aligned", aligned);

    if (aligned) {
      indicatorText.textContent =
        "أنت الآن في اتجاه القبلة";

      status.textContent =
        "ممتاز! الهاتف موجّه نحو القبلة.";

      if (!wasAligned) {
        vibrateOnce();
      }

    } else if (!stable) {
      indicatorText.textContent =
        "ثبّت الهاتف قليلاً";

      status.textContent =
        "انتظر قليلاً حتى تستقر البوصلة.";

    } else {
      indicatorText.textContent =
        "حرّك الهاتف للوصول إلى القبلة";

      status.textContent =
        "اتبع السهم حتى تصبح البوصلة خضراء.";
    }

    wasAligned = aligned;

    if (stable) {
      setSensorState("ready", "البوصلة مستقرة");
    } else {
      setSensorState("unstable", "البوصلة غير مستقرة");
    }

    if (calibrationHint) {
      calibrationHint.hidden = true;
    }
  }

  function animateCompass() {
    if (targetHeading === null) {
      animationFrame = null;
      return;
    }

    if (currentHeading === null) {
      currentHeading = targetHeading;
    } else {
      const difference = angleDifference(
        targetHeading,
        currentHeading
      );

      currentHeading = normalize(
        currentHeading + difference * 0.18
      );
    }

    if (qiblaBearing !== null) {
      dial.style.transform =
        `rotate(${-currentHeading}deg)`;

      const relativeDirection = normalize(
        qiblaBearing - currentHeading
      );

      needle.style.transform =
        `rotate(${relativeDirection}deg)`;

      updateAlignment();
    }

    if (
      Math.abs(angleDifference(targetHeading, currentHeading)) >
      0.1
    ) {
      animationFrame = requestAnimationFrame(animateCompass);
    } else {
      animationFrame = null;
    }
  }

  function onOrientation(event) {
    let heading = null;

    // iPhone / Safari : cap magnétique.
    if (
      typeof event.webkitCompassHeading === "number" &&
      Number.isFinite(event.webkitCompassHeading)
    ) {
      heading = event.webkitCompassHeading;
    }

    // Android : cap absolu.
    else if (
      (
        event.absolute === true ||
        event.type === "deviceorientationabsolute"
      ) &&
      typeof event.alpha === "number" &&
      Number.isFinite(event.alpha)
    ) {
      heading = 360 - event.alpha;
    }

    if (heading === null) return;

    const now = Date.now();

    // Évite les événements trop rapprochés.
    if (now - lastEventTime < 15) return;

    lastEventTime = now;
    heading = normalize(heading);

    sensorAvailable = true;

    headingSamples.push(heading);

    if (headingSamples.length > SAMPLE_COUNT) {
      headingSamples.shift();
    }

    targetHeading = heading;

    if (animationFrame === null) {
      animationFrame = requestAnimationFrame(animateCompass);
    }
  }

  async function requestCompassPermission() {
    if (typeof DeviceOrientationEvent === "undefined") {
      throw new Error("unsupported");
    }

    // La permission doit être demandée directement
    // après le clic de l'utilisateur.
    if (
      typeof DeviceOrientationEvent.requestPermission ===
      "function"
    ) {
      const permission =
        await DeviceOrientationEvent.requestPermission();

      if (permission !== "granted") {
        throw new Error("permission-denied");
      }
    }

    if (!sensorStarted) {
      window.addEventListener(
        "deviceorientation",
        onOrientation,
        true
      );

      window.addEventListener(
        "deviceorientationabsolute",
        onOrientation,
        true
      );

      sensorStarted = true;
    }

    setSensorState("", "جارٍ الاتصال بالبوصلة...");
  }

  function locateUser() {
    if (!navigator.geolocation) {
      status.textContent =
        "المتصفح لا يدعم تحديد الموقع.";
      return;
    }

    if (!window.isSecureContext) {
      status.textContent =
        "افتح الموقع عبر HTTPS حتى يعمل تحديد الموقع.";
      return;
    }

    if (locationRequestRunning) return;

    locationRequestRunning = true;
    startButton.disabled = true;
    startButton.textContent = "جارٍ تحديد الموقع...";

    status.textContent =
      "يرجى السماح بالوصول إلى موقعك.";

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = position.coords.latitude;
        const lon = position.coords.longitude;

        qiblaBearing = calculateQibla(lat, lon);

        locationRequestRunning = false;
        startButton.disabled = false;
        startButton.textContent = "تحديث موقعي";

        if (targetHeading !== null && animationFrame === null) {
          animationFrame = requestAnimationFrame(animateCompass);
        }

        if (!sensorAvailable) {
          status.textContent =
            "الموقع جاهز. جارٍ انتظار بيانات البوصلة...";
        } else {
          status.textContent =
            "اتبع السهم حتى تصبح البوصلة خضراء.";
        }
      },

      (error) => {
        locationRequestRunning = false;
        startButton.disabled = false;
        startButton.textContent = "إعادة المحاولة";

        const messages = {
          1: "لم تسمح بالوصول إلى الموقع. فعّل إذن الموقع.",
          2: "تعذر تحديد موقعك. تحقق من GPS.",
          3: "انتهت مهلة تحديد الموقع. حاول مرة أخرى."
        };

        status.textContent =
          messages[error.code] ||
          "حدث خطأ أثناء تحديد الموقع.";
      },

      {
        enableHighAccuracy: true,
        timeout: 20000,
        maximumAge: 0
      }
    );
  }

  async function startQibla() {
    if (locationRequestRunning) return;

    startButton.disabled = true;
    startButton.textContent = "جارٍ تشغيل البوصلة...";

    try {
      // Demander la permission avant le GPS.
      await requestCompassPermission();

      calibrateButton.hidden = false;

      startButton.disabled = false;
      startButton.textContent = "تحديث موقعي";

      locateUser();

      // Vérifier la réception des données du capteur.
      setTimeout(() => {
        if (!sensorAvailable) {
          setSensorState(
            "unavailable",
            "مستشعر البوصلة غير متاح"
          );

          status.textContent =
            "لم نتلقَّ بيانات البوصلة. تحقق من أذونات Safari.";
        }
      }, 5000);

    } catch (error) {
      startButton.disabled = false;
      startButton.textContent = "إعادة المحاولة";

      if (error.message === "unsupported") {
        setSensorState(
          "unavailable",
          "هذا الجهاز لا يدعم البوصلة"
        );

        status.textContent =
          "جهازك لا يوفر مستشعر اتجاه متوافقاً.";

      } else if (error.message === "permission-denied") {
        setSensorState(
          "unavailable",
          "إذن البوصلة مرفوض"
        );

        status.textContent =
          "يجب السماح باستخدام البوصلة من إعدادات Safari.";

      } else {
        setSensorState(
          "unavailable",
          "تعذر تشغيل البوصلة"
        );

        status.textContent =
          "تحقق من أذونات المتصفح وحاول مرة أخرى.";
      }
    }
  }

  startButton.addEventListener("click", startQibla);

  calibrateButton.addEventListener("click", () => {
    headingSamples = [];
    wasAligned = false;

    compass.classList.remove("aligned");
    indicator.classList.remove("aligned");

    if (calibrationHint) {
      calibrationHint.hidden = true;
    }

    setSensorState(
      "unstable",
      "جارٍ إعادة قياس استقرار البوصلة"
    );

    status.textContent =
      "انتظر قليلاً حتى تستقر البوصلة.";
  });

})();
