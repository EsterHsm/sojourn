/* =========================================================================
   SOJOURN — "Get the app": install Sojourn like an app
   -------------------------------------------------------------------------
   - Registers the service worker (sw.js), which makes Sojourn installable.
   - Remembers Chrome's and Edge's install offer, so our own button can
     open it ("Install now").
   - Opens a window that explains how to install Sojourn on this browser,
     with the steps for other computers and phones too.
   - Hides the buttons when Sojourn is already open as an installed app.

   Any button with  data-install  on the page opens the window.
   Other scripts can call  SojournInstall.open().
   ========================================================================= */

(function () {
  "use strict";

  /* ---------- 1. SERVICE WORKER ---------- */

  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("sw.js").catch(function (error) {
        console.warn("Sojourn: offline support is off (" + error.message + ")");
      });
    });
  }


  /* ---------- 2. WHERE ARE WE? ---------- */

  const ua = navigator.userAgent;
  const isIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/.test(ua);
  const isEdge = /Edg\//.test(ua);
  const isSamsung = /SamsungBrowser/.test(ua);
  const isFirefox = /Firefox|FxiOS/.test(ua);
  const isChrome = /Chrome|CriOS/.test(ua) && !isEdge && !isSamsung && !/OPR\//.test(ua);
  const isSafari = /Safari/.test(ua) && !/Chrome|CriOS|FxiOS|Edg|OPR|SamsungBrowser/.test(ua);
  const isMac = /Macintosh/.test(ua) && !isIOS;
  const isPhone = isIOS || isAndroid;

  function runningAsApp() {
    return window.matchMedia("(display-mode: standalone)").matches ||
      window.matchMedia("(display-mode: window-controls-overlay)").matches ||
      window.navigator.standalone === true;
  }

  // The install offer from Chrome and Edge (not sent by Safari or Firefox)
  let offer = null;

  window.addEventListener("beforeinstallprompt", function (event) {
    event.preventDefault();
    offer = event;
    refreshButtons();
  });

  window.addEventListener("appinstalled", function () {
    offer = null;
    try { localStorage.setItem("sojournInstalled", "yes"); } catch (error) {}
    if (dialog && dialog.open) { renderDialog(); }
    refreshButtons();
  });


  /* ---------- 3. STYLES ---------- */

  const css = `
  .install-dialog { margin: auto; width: min(520px, calc(100vw - 24px)); max-height: calc(100svh - 32px); padding: 0; border: 0;
    border-radius: 26px; background: #FFFCF8; color: #2A1B10; font-family: 'Manrope', system-ui, sans-serif;
    box-shadow: 0 30px 80px rgba(42, 27, 16, 0.35); }
  .install-dialog::backdrop { background: rgba(42, 27, 16, 0.45); backdrop-filter: blur(3px); }
  .install-dialog[open] { animation: install-in 0.25s ease-out; }
  @keyframes install-in { from { opacity: 0; transform: translateY(12px) scale(0.98); } to { opacity: 1; transform: none; } }
  .install-head { position: relative; display: flex; align-items: center; gap: 16px; padding: 24px 24px 20px;
    background: radial-gradient(circle at 90% 0%, rgba(255, 201, 143, 0.6), transparent 60%), linear-gradient(180deg, #FFF0E2, #FFF8F1); }
  .install-head img { width: 64px; height: 64px; flex: none; border-radius: 16px; box-shadow: 0 10px 22px rgba(232, 96, 20, 0.3); }
  .install-head h2 { font-family: 'Sora', system-ui, sans-serif; font-weight: 600; font-size: 1.25rem; line-height: 1.25; }
  .install-head p { margin-top: 3px; font-size: 0.88rem; color: #7A6657; }
  .install-close { position: absolute; top: 12px; right: 12px; width: 36px; height: 36px; display: grid; place-items: center;
    border: 0; border-radius: 50%; background: transparent; color: #5A4636; cursor: pointer; }
  .install-close:hover { background: rgba(255, 138, 61, 0.15); color: #F2701D; }
  .install-body { padding: 18px 24px 24px; overflow-y: auto; max-height: calc(100svh - 160px); }
  .install-perks { list-style: none; display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-bottom: 18px; }
  .install-perks li { padding: 12px 10px; border-radius: 14px; background: #fff; border: 1px solid #F3E2D2; text-align: center;
    font-size: 0.78rem; font-weight: 700; color: #4A3A2D; }
  .install-perks svg { display: block; width: 22px; height: 22px; margin: 0 auto 6px; fill: none; stroke: #F2701D;
    stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
  .install-now { display: flex; align-items: center; justify-content: center; gap: 8px; width: 100%; padding: 14px 18px; border: 0;
    border-radius: 999px; background: linear-gradient(135deg, #FF9A52, #F2701D); color: #fff; font: 700 1rem 'Manrope', system-ui, sans-serif;
    cursor: pointer; box-shadow: 0 12px 26px rgba(242, 112, 29, 0.32); }
  .install-now:hover { background: #F2701D; }
  .install-now svg, .install-btn svg, .install-link svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 2;
    stroke-linecap: round; stroke-linejoin: round; }
  .install-label { margin: 18px 0 8px; font-weight: 800; font-size: 0.8rem; color: #7A6657; }
  .install-steps { list-style: none; counter-reset: step; display: flex; flex-direction: column; gap: 8px; }
  .install-steps li { position: relative; counter-increment: step; padding: 12px 14px 12px 50px; border-radius: 14px; background: #fff;
    border: 1px solid #F3E2D2; font-size: 0.9rem; line-height: 1.45; }
  .install-steps li::before { content: counter(step); position: absolute; left: 14px; top: 11px; width: 24px; height: 24px; display: grid;
    place-items: center; border-radius: 50%; background: #FF8A3D; color: #fff; font-weight: 800; font-size: 0.78rem; }
  .install-steps b { font-weight: 800; }
  .install-key { display: inline-flex; align-items: center; gap: 4px; padding: 1px 7px; border-radius: 7px; background: #FFF0E2;
    border: 1px solid #F3D2B5; font-weight: 700; font-size: 0.84rem; white-space: nowrap; }
  .install-key svg { width: 15px; height: 15px; fill: none; stroke: #2A1B10; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
  .install-note { margin-top: 10px; padding: 10px 12px; border-radius: 12px; background: #FFF6E8; font-size: 0.84rem; color: #5A4636; }
  .install-tabs { display: flex; flex-wrap: wrap; gap: 6px; }
  .install-tabs button { padding: 7px 12px; border: 1.5px solid #F0DFCF; border-radius: 999px; background: #fff;
    font: 700 0.8rem 'Manrope', system-ui, sans-serif; color: #5A4636; cursor: pointer; }
  .install-tabs button[aria-pressed="true"] { border-color: #2A1B10; background: #2A1B10; color: #fff; }
  .install-done { display: flex; align-items: center; gap: 12px; padding: 14px; border-radius: 16px; background: #E6F5EC; color: #1F6B40;
    font-weight: 700; font-size: 0.92rem; }
  .install-done svg { width: 26px; height: 26px; flex: none; fill: none; stroke: currentColor; stroke-width: 2.5; stroke-linecap: round; stroke-linejoin: round; }
  .install-link { display: inline-flex; align-items: center; gap: 6px; padding: 8px 14px; border: 1.5px solid rgba(255,255,255,0.7);
    border-radius: 999px; background: transparent; color: inherit; font: 700 0.86rem 'Manrope', system-ui, sans-serif; cursor: pointer; }
  .install-link:hover { background: rgba(255, 255, 255, 0.18); }
  .install-hidden { display: none !important; }
  @media (max-width: 520px) {
    .install-head { padding: 20px 18px 16px; }
    .install-body { padding: 16px 18px 20px; }
    .install-perks { grid-template-columns: 1fr; }
    .install-perks li { display: flex; align-items: center; gap: 10px; text-align: left; }
    .install-perks svg { margin: 0; }
  }
  @media (prefers-reduced-motion: reduce) { .install-dialog[open] { animation: none; } }
  `;
  const style = document.createElement("style");
  style.textContent = css;
  document.head.appendChild(style);


  /* ---------- 4. LITTLE PICTURES FOR THE STEPS ---------- */

  const PIC = {
    install: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="13" rx="2"/><path d="M12 8v6M9 11l3 3 3-3M8 21h8"/></svg>',
    dots: '<svg viewBox="0 0 24 24"><circle cx="12" cy="5" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="19" r="1"/></svg>',
    dotsH: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></svg>',
    share: '<svg viewBox="0 0 24 24"><path d="M12 3v12M8 7l4-4 4 4"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>',
    plus: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="4"/><path d="M12 8v8M8 12h8"/></svg>',
    window: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M7 6.5h.01M10 6.5h.01"/></svg>',
    bolt: '<svg viewBox="0 0 24 24"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg>',
    pin: '<svg viewBox="0 0 24 24"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>',
    check: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="m8 12 3 3 5-6"/></svg>',
    close: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>',
    download: '<svg viewBox="0 0 24 24"><path d="M12 3v12M7 10l5 5 5-5M5 21h14"/></svg>'
  };

  function key(text, pic) {
    return '<span class="install-key">' + (pic ? PIC[pic] : "") + text + "</span>";
  }

  // Steps for each browser. Menu names change a little between versions,
  // so the steps name what to look for.
  const GUIDES = {
    chrome: {
      label: "Chrome",
      steps: [
        "Look at the right end of the address bar for the install icon " + key("", "install") + " and click it.",
        "No icon? Open the " + key("menu", "dots") + " at the top right, then <b>Cast, save and share</b>, then <b>Install page as app</b>.",
        "Click <b>Install</b>. Sojourn opens in its own window, and you'll find it in your Start menu, Dock or Launchpad."
      ]
    },
    edge: {
      label: "Edge",
      steps: [
        "Click the <b>App available</b> icon " + key("", "install") + " in the address bar.",
        "No icon? Open the " + key("menu", "dotsH") + " at the top right, then <b>Apps</b>, then <b>Install this site as an app</b>.",
        "Click <b>Install</b>. You can pin Sojourn to the taskbar or Start menu."
      ]
    },
    safariMac: {
      label: "Safari on Mac",
      steps: [
        "Open the <b>File</b> menu at the top of the screen (or the " + key("Share", "share") + " button).",
        "Choose <b>Add to Dock</b>.",
        "Click <b>Add</b>. Sojourn appears in your Dock and opens in its own window."
      ],
      note: "This needs macOS Sonoma or newer. On an older Mac, use Chrome or Edge."
    },
    iphone: {
      label: "iPhone and iPad",
      steps: [
        "Open Sojourn in <b>Safari</b>.",
        "Tap the " + key("Share", "share") + " button. On newer iPhones it's inside the " + key("", "dotsH") + " menu next to the address bar.",
        "Scroll down and tap " + key("Add to Home Screen", "plus") + ", then <b>Add</b>."
      ]
    },
    android: {
      label: "Android",
      steps: [
        "Open Sojourn in <b>Chrome</b>.",
        "Tap the " + key("menu", "dots") + " at the top right.",
        "Tap <b>Add to Home screen</b> (or <b>Install app</b>), then <b>Install</b>."
      ]
    }
  };

  function bestGuide() {
    if (isIOS) { return "iphone"; }
    if (isAndroid) { return "android"; }
    if (isEdge) { return "edge"; }
    if (isSafari && isMac) { return "safariMac"; }
    return "chrome";
  }


  /* ---------- 5. THE WINDOW ---------- */

  let dialog = null;
  let chosen = null;

  function buildDialog() {
    dialog = document.createElement("dialog");
    dialog.className = "install-dialog";
    dialog.setAttribute("aria-labelledby", "installTitle");
    dialog.addEventListener("click", function (event) {
      if (event.target === dialog) { dialog.close(); }   // click outside closes
    });
    document.body.appendChild(dialog);
  }

  function renderDialog() {
    const where = isPhone ? "phone" : "computer";
    chosen = chosen || bestGuide();

    let html =
      '<div class="install-head">' +
        '<img src="icons/icon-192.png" alt="">' +
        "<div>" +
          '<h2 id="installTitle">Get Sojourn on your ' + where + "</h2>" +
          "<p>Free, no app store needed. It takes about 10 seconds.</p>" +
        "</div>" +
        '<button type="button" class="install-close" aria-label="Close">' + PIC.close + "</button>" +
      "</div>" +
      '<div class="install-body">';

    let installedBefore = false;
    try { installedBefore = localStorage.getItem("sojournInstalled") === "yes"; } catch (error) {}
    if (runningAsApp() || (installedBefore && !offer)) {
      html += '<div class="install-done">' + PIC.check +
        "<span>" + (runningAsApp() ? "You're using the Sojourn app right now." : "Sojourn is installed. Look for it with your other apps.") + "</span></div>";
    }

    html += '<ul class="install-perks">' +
      "<li>" + PIC.window + (isPhone ? "Full screen, no browser bars" : "Its own window, no tabs") + "</li>" +
      "<li>" + PIC.pin + (isPhone ? "An icon on your home screen" : "An icon in your Dock or taskbar") + "</li>" +
      "<li>" + PIC.bolt + "Opens fast, even offline" + "</li>" +
      "</ul>";

    if (offer && !runningAsApp()) {
      html += '<button type="button" class="install-now" data-act="install">' + PIC.download + "Install Sojourn now</button>";
      html += '<p class="install-label">Or do it yourself</p>';
    } else {
      html += '<p class="install-label">How to install on ' + GUIDES[chosen].label + "</p>";
    }

    html += '<ol class="install-steps">' + GUIDES[chosen].steps.map(function (s) { return "<li>" + s + "</li>"; }).join("") + "</ol>";
    if (isFirefox && !isPhone) {
      html += '<p class="install-note">Firefox on a computer cannot install apps. Open Sojourn in Chrome or Edge (or Safari on a Mac) to install it.</p>';
    }
    if (GUIDES[chosen].note) {
      html += '<p class="install-note">' + GUIDES[chosen].note + "</p>";
    }
    if (location.protocol === "file:") {
      html += '<p class="install-note">Installing works only when Sojourn is opened from its website (for example http://localhost:3000), not from a file on your computer.</p>';
    }

    html += '<p class="install-label">Other devices and browsers</p><div class="install-tabs">' +
      Object.keys(GUIDES).map(function (id) {
        return '<button type="button" data-guide="' + id + '" aria-pressed="' + (id === chosen) + '">' + GUIDES[id].label + "</button>";
      }).join("") + "</div>";

    html += "</div>";
    dialog.innerHTML = html;

    dialog.querySelector(".install-close").addEventListener("click", function () { dialog.close(); });
    Array.from(dialog.querySelectorAll("[data-guide]")).forEach(function (button) {
      button.addEventListener("click", function () {
        chosen = button.dataset.guide;
        renderDialog();
      });
    });
    const now = dialog.querySelector('[data-act="install"]');
    if (now) {
      now.addEventListener("click", async function () {
        const prompt = offer;
        offer = null;
        prompt.prompt();
        try {
          const choice = await prompt.userChoice;
          if (choice.outcome === "accepted") {
            try { localStorage.setItem("sojournInstalled", "yes"); } catch (error) {}
          }
        } catch (error) {}
        renderDialog();
        refreshButtons();
      });
    }
  }

  function open() {
    if (!dialog) { buildDialog(); }
    chosen = null;
    renderDialog();
    if (typeof dialog.showModal === "function") {
      dialog.showModal();
    } else {
      dialog.setAttribute("open", "");
    }
  }


  /* ---------- 6. BUTTONS ON THE PAGE ---------- */

  // Hidden inside the installed app, where there is nothing to install
  function refreshButtons() {
    const hide = runningAsApp();
    Array.from(document.querySelectorAll("[data-install]")).forEach(function (button) {
      button.classList.toggle("install-hidden", hide);
    });
  }

  document.addEventListener("click", function (event) {
    const button = event.target.closest && event.target.closest("[data-install]");
    if (button) {
      event.preventDefault();
      open();
    }
  });

  document.addEventListener("DOMContentLoaded", refreshButtons);
  window.matchMedia("(display-mode: standalone)").addEventListener("change", refreshButtons);

  window.SojournInstall = {
    open: open,
    runningAsApp: runningAsApp,
    canInstallNow: function () { return Boolean(offer); },
    refresh: refreshButtons
  };
})();
