/* =========================================================
   SOJOURN – Main page behaviour
   1 Rotating welcome | 2 Moving skyline | 3 App bar and tabs
   4 How it works     | 5 Service worker (PWA)
   ========================================================= */


/* ---------- 1. ROTATING WELCOME IN MANY LANGUAGES ---------- */

(function welcomeRotator() {
  const words = [
    "Welcome",
    "Mirë se vini",
    "Karibu",
    "Bienvenido",
    "Willkommen",
    "欢迎",
    "Bem-vindo",
    "مرحباً",
    "Benvenuto",
    "ようこそ",
    "환영합니다"
  ];

  const box = document.getElementById("greeting");

  // Create one <span> per word. The first one is visible.
  words.forEach(function (word, index) {
    const span = document.createElement("span");
    span.textContent = word;
    span.className = index === 0 ? "in" : "wait";
    box.appendChild(span);
  });

  const items = Array.from(box.children);
  let current = 0;

  setInterval(function () {
    const next = (current + 1) % items.length;
    const old = items[current];

    old.className = "out";
    items[next].className = "wait";

    // Force the browser to apply "wait" before sliding in
    void items[next].offsetWidth;

    items[next].className = "in";

    // Reset the old word so it can slide in again later
    setTimeout(function () {
      if (old !== items[next]) {
        old.className = "wait";
      }
    }, 750);

    current = next;
  }, 2200);
})();


/* ---------- 2. MOVING CITY SKYLINE (drawn in code) ---------- */

(function skyline() {

  // Each building is [x position, width, height]
  const backBuildings = [
    [0, 40, 70],
    [50, 30, 110],
    [90, 50, 90],
    [150, 35, 130],
    [195, 45, 80],
    [250, 30, 100],
    [290, 55, 140],
    [355, 40, 85],
    [405, 35, 115],
    [450, 50, 75],
    [510, 30, 105],
    [550, 40, 90]
  ];

  const frontBuildings = [
    [0, 30, 60],
    [40, 40, 95],
    [90, 25, 70],
    [125, 45, 110],
    [180, 30, 80],
    [220, 40, 100],
    [270, 35, 65],
    [315, 45, 90],
    [370, 30, 75]
  ];

  // Turns a list of buildings into a CSS background image
  function makeSkyline(buildings, width) {
    let rects = "";

    buildings.forEach(function (b) {
      const x = b[0];
      const w = b[1];
      const h = b[2];
      rects += "<rect x='" + x + "' y='" + (160 - h) + "' width='" + w +
               "' height='" + h + "' rx='3' fill='white'/>";
    });

    const svg =
      "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 " + width +
      " 160' preserveAspectRatio='none'>" + rects + "</svg>";

    return 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")';
  }

  document.querySelector(".skyline-back").style.backgroundImage =
    makeSkyline(backBuildings, 600);

  document.querySelector(".skyline-front").style.backgroundImage =
    makeSkyline(frontBuildings, 420);
})();


/* ---------- 3. APP BAR STYLE ON SCROLL + MOBILE TAB HIGHLIGHT ---------- */

(function appBarAndTabs() {
  const appbar = document.getElementById("appbar");

  function updateAppBar() {
    appbar.classList.toggle("scrolled", window.scrollY > 40);
  }

  updateAppBar();
  window.addEventListener("scroll", updateAppBar, { passive: true });

  // Highlight the tab of the section currently on screen
  const tabs = Array.from(document.querySelectorAll("#tabbar a"));

  const observer = new IntersectionObserver(
    function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) {
          return;
        }

        tabs.forEach(function (tab) {
          const isActive = tab.getAttribute("href") === "#" + entry.target.id;
          tab.classList.toggle("on", isActive);
        });
      });
    },
    { rootMargin: "-45% 0px -50% 0px" }
  );

  ["home", "about", "uses", "how"].forEach(function (id) {
    observer.observe(document.getElementById(id));
  });

  // Footer year
  document.getElementById("year").textContent = new Date().getFullYear();
})();


/* ---------- 4. HOW IT WORKS: STEPS CONTROL THE PHONE SCREEN ---------- */

(function howItWorks() {

  const screens = [

    // Step 1 – Choose your city
    `
      <h4>Where to?</h4>
      <div class="s-search">Search a city…</div>
      <div class="s-row sel">Lisbon<em>Portugal</em></div>
      <div class="s-row">Nairobi<em>Kenya</em></div>
      <div class="s-row">Kyoto<em>Japan</em></div>
      <div class="s-row">Toronto<em>Canada</em></div>
    `,

    // Step 2 – Tell us what you like
    `
      <h4>What do you enjoy?</h4>
      <div class="s-tags">
        <span class="on">Food</span>
        <span>Nightlife</span>
        <span class="on">Nature</span>
        <span>Shopping</span>
        <span class="on">Art</span>
        <span>History</span>
        <span>Music</span>
        <span class="on">Coffee</span>
      </div>
      <div class="s-map spaced"></div>
    `,

    // Step 3 – Get your day plan
    `
      <h4>Your day</h4>
      <div class="s-time"><b>09:00</b><div>Morning coffee<small>4 min walk</small></div></div>
      <div class="s-time"><b>11:00</b><div>Old town walk<small>Local guide tips</small></div></div>
      <div class="s-time"><b>13:30</b><div>Lunch at the market<small>Open now</small></div></div>
      <div class="s-time"><b>16:00</b><div>Riverside park<small>Bus 12, 8 min</small></div></div>
    `,

    // Step 4 – Explore and save
    `
      <h4>Saved places</h4>
      <div class="s-map"></div>
      <div class="s-row">Market Hall<em>Saved</em></div>
      <div class="s-row">Riverside park<em>Saved</em></div>
      <div class="s-row sel">Morning coffee<em>Favourite</em></div>
    `
  ];

  const screen = document.getElementById("screen");
  const buttons = Array.from(document.querySelectorAll(".step"));
  let index = 0;
  let timer;

  function showStep(n) {
    index = n;

    // Mark the active step
    buttons.forEach(function (button, k) {
      button.classList.toggle("active", k === n);
      button.setAttribute("aria-selected", k === n);
    });

    // Swap the phone screen and replay its entrance animation
    screen.style.animation = "none";
    void screen.offsetWidth;
    screen.style.animation = "";
    screen.innerHTML = screens[n];

    // Restart the progress bar of the active step
    const bar = buttons[n].querySelector(".bar");
    bar.style.animation = "none";
    void bar.offsetWidth;
    bar.style.animation = "";
  }

  function startAutoPlay() {
    clearInterval(timer);
    timer = setInterval(function () {
      showStep((index + 1) % screens.length);
    }, 4500);
  }

  buttons.forEach(function (button, k) {
    button.addEventListener("click", function () {
      showStep(k);
      startAutoPlay();
    });
  });

  showStep(0);
  startAutoPlay();
})();


/* ---------- 5. PWA: SERVICE WORKER ---------- */
/* Add sw.js in the next step. Until then this fails quietly. */

if ("serviceWorker" in navigator) {
  window.addEventListener("load", function () {
    navigator.serviceWorker.register("sw.js").catch(function () {});
  });
}


/* ---------- 6. ALREADY LOGGED IN: GO STRAIGHT TO THE HOME FEED ---------- */

(function loggedInLinks() {
  let user = null;

  try {
    user = JSON.parse(localStorage.getItem("sojournUser"));
  } catch (error) {}

  if (!user || !user.name) {
    return;
  }

  document.querySelectorAll('a[href="signup.html"]').forEach(function (link) {
    link.href = "home.html";
  });

  const topButton = document.querySelector(".appbar .btn");
  if (topButton) {
    topButton.textContent = "Open Sojourn";
  }
})();
