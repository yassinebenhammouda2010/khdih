const menuToggle =
    document.getElementById("menu-toggle");

const navbar =
    document.getElementById("navbar");


menuToggle.addEventListener(
    "click",
    () => {

        navbar.classList.toggle("open");


        if (
            navbar.classList.contains("open")
        ) {

            menuToggle.textContent = "✕";

        } else {

            menuToggle.textContent = "☰";

        }

    }
);


// Fermer le menu après avoir
// cliqué sur un lien

const navLinks =
    navbar.querySelectorAll("a");


navLinks.forEach((link) => {

    link.addEventListener(
        "click",
        () => {

            navbar.classList.remove("open");

            menuToggle.textContent = "☰";

        }
    );

});


// Mode hors ligne (même adresse que dans notifications.js)

if ("serviceWorker" in navigator && window.isSecureContext) {

    navigator.serviceWorker
        .register(
            "sw.js?api=" +
            encodeURIComponent("https://kihdih-push.kihdih.workers.dev")
        )
        .catch((e) => console.warn(e));

    navigator.serviceWorker.ready.then((registration) => {
        registration.active.postMessage({ type: "download" });
    });


}
