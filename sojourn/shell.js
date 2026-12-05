/* =========================================================
   SOJOURN – App shell (shared by home.html and app.html)
   1 Side bar (bottom bar on phones) and the Saved count
   2 Settings: profile, interests, map and directions, your data
   3 Help: quick guide, questions and a guided tour of the page
   Load it before home.js / app.js.

   Settings are saved in this browser (localStorage) per user.
   Pages listen for the "sojourn:settings" event to apply them.
   ========================================================= */

(function () {

  let user = null;
  try {
    user = JSON.parse(localStorage.getItem("sojournUser"));
  } catch (error) {}

  // Not logged in: the page script sends the person to log in
  if (!user || !user.name) {
    return;
  }

  const userKey = user.name.toLowerCase();
  const favoritesKey = "sojournFavorites_" + userKey;
  const profileKey = "sojournProfile_" + userKey;
  const tripsKey = "sojournTrips_" + userKey;
  const settingsKey = "sojournSettings_" + userKey;
  const photoKey = "sojournPhoto_" + userKey;

  // Profile picture, kept small (a 192 px square) in this browser
  function getPhoto() {
    try { return localStorage.getItem(photoKey) || ""; } catch (error) { return ""; }
  }

  function setPhoto(dataUrl) {
    try {
      if (dataUrl) { localStorage.setItem(photoKey, dataUrl); } else { localStorage.removeItem(photoKey); }
      return true;
    } catch (error) {
      return false;
    }
  }

  // Shows the picture (or the first letter on the chosen colour) in a circle
  function paintAvatar(box, letter, color) {
    const photo = getPhoto();
    box.textContent = photo ? "" : letter;
    box.style.background = photo ? "center / cover no-repeat url(" + photo + ")" : color;
    box.classList.toggle("has-photo", Boolean(photo));
  }

  // Turns the chosen image file into a small square JPEG
  function shrinkImage(file) {
    return new Promise(function (resolve, reject) {
      const reader = new FileReader();
      reader.onerror = reject;
      reader.onload = function () {
        const img = new Image();
        img.onerror = reject;
        img.onload = function () {
          const size = 192;
          const side = Math.min(img.width, img.height);
          const canvas = document.createElement("canvas");
          canvas.width = size;
          canvas.height = size;
          canvas.getContext("2d").drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
          resolve(canvas.toDataURL("image/jpeg", 0.85));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  const ICONS = {
    home: '<path d="m3 10 9-7 9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/><path d="M9 22v-8h6v8"/>',
    map: '<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2ZM9 4v14M15 6v14"/>',
    foryou: '<circle cx="12" cy="12" r="10"/><path d="m16.2 7.8-2.1 6.3-6.3 2.1 2.1-6.3Z"/>',
    saved: '<path d="M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.9L12 17.8 5.8 21l1.2-6.9-5-4.9 6.9-1z"/>',
    trips: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18"/>',
    settings: '<path d="M12.2 2h-.4a2 2 0 0 0-2 2v.2a2 2 0 0 1-1 1.7l-.4.3a2 2 0 0 1-2 0l-.2-.1a2 2 0 0 0-2.7.7l-.2.4a2 2 0 0 0 .7 2.7l.2.1a2 2 0 0 1 1 1.7v.5a2 2 0 0 1-1 1.7l-.2.1a2 2 0 0 0-.7 2.7l.2.4a2 2 0 0 0 2.7.7l.2-.1a2 2 0 0 1 2 0l.4.3a2 2 0 0 1 1 1.7v.2a2 2 0 0 0 2 2h.4a2 2 0 0 0 2-2v-.2a2 2 0 0 1 1-1.7l.4-.3a2 2 0 0 1 2 0l.2.1a2 2 0 0 0 2.7-.7l.2-.4a2 2 0 0 0-.7-2.7l-.2-.1a2 2 0 0 1-1-1.7v-.5a2 2 0 0 1 1-1.7l.2-.1a2 2 0 0 0 .7-2.7l-.2-.4a2 2 0 0 0-2.7-.7l-.2.1a2 2 0 0 1-2 0l-.4-.3a2 2 0 0 1-1-1.7V4a2 2 0 0 0-2-2Z"/><circle cx="12" cy="12" r="3"/>',
    help: '<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01"/>',
    install: '<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M12 7.5v6M9 10.5l3 3 3-3M8 21h8"/>',
    close: '<path d="M18 6 6 18M6 6l12 12"/>'
  };

  function svg(name) {
    return '<svg viewBox="0 0 24 24" aria-hidden="true">' + ICONS[name] + "</svg>";
  }

  function el(tag, className, text) {
    const element = document.createElement(tag);
    if (className) { element.className = className; }
    if (text) { element.textContent = text; }
    return element;
  }

  function readJSON(key, fallback) {
    try {
      return JSON.parse(localStorage.getItem(key)) || fallback;
    } catch (error) {
      return fallback;
    }
  }

  function writeJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (error) {}
  }


  /* ---------- 1. SIDE BAR ---------- */

  const ITEMS = [
    { id: "home", label: "Home", href: "home.html" },
    { id: "map", label: "Map", href: "app.html" },
    { id: "foryou", label: "For you", href: "app.html?view=foryou" },
    { id: "saved", label: "Saved", href: "app.html?view=favorites", badge: true },
    { id: "trips", label: "Trips" }   // opens "My trips" on any page
  ];

  // Which item is "on" for the page that is open
  function currentId() {
    const page = window.location.pathname.split("/").pop() || "index.html";
    const view = new URLSearchParams(window.location.search).get("view");

    if (page.indexOf("app") === 0) {
      if (view === "foryou") { return "foryou"; }
      if (view === "favorites") { return "saved"; }
      return "map";
    }
    return "home";
  }

  function makeItem(item) {
    const link = el(item.href ? "a" : "button", "rail-item");
    if (item.href) {
      link.href = item.href;
    } else {
      link.type = "button";
    }
    link.dataset.id = item.id;
    link.innerHTML = svg(item.id);
    link.appendChild(document.createTextNode(item.label));

    if (item.badge) {
      const badge = el("span", "rail-badge");
      badge.id = "railSavedCount";
      link.appendChild(badge);
    }

    return link;
  }

  const rail = el("nav", "rail");
  rail.setAttribute("aria-label", "Sojourn");

  const main = el("div", "rail-group");
  ITEMS.forEach(function (item) {
    main.appendChild(makeItem(item));
  });

  const end = el("div", "rail-group rail-end");
  // "Get app" explains how to install Sojourn (install.js opens the window)
  const installButton = makeItem({ id: "install", label: "Get app" });
  installButton.setAttribute("data-install", "");
  installButton.title = "Install Sojourn on this device";
  end.appendChild(installButton);
  const settingsButton = makeItem({ id: "settings", label: "Settings" });
  const helpButton = makeItem({ id: "help", label: "Help" });
  end.appendChild(settingsButton);
  end.appendChild(helpButton);

  rail.appendChild(main);
  rail.appendChild(end);

  document.body.classList.add("has-rail");
  const topbar = document.querySelector(".topbar");
  if (topbar) {
    topbar.after(rail);
  } else {
    document.body.prepend(rail);
  }

  function setActive(id) {
    Array.from(main.querySelectorAll(".rail-item")).forEach(function (link) {
      const on = link.dataset.id === id;
      link.classList.toggle("on", on);
      if (on) {
        link.setAttribute("aria-current", "page");
      } else {
        link.removeAttribute("aria-current");
      }
    });
  }

  function updateSavedCount() {
    const count = Object.keys(readJSON(favoritesKey, {})).length;
    const badge = document.getElementById("railSavedCount");
    badge.textContent = count;
    badge.dataset.count = count;
  }

  setActive(currentId());
  updateSavedCount();

  window.addEventListener("hashchange", function () { setActive(currentId()); });
  window.addEventListener("storage", updateSavedCount);
  window.addEventListener("sojourn:favorites", updateSavedCount);


  /* ---------- 2. SETTINGS ---------- */

  const DEFAULT_SETTINGS = {
    displayName: "",
    avatarColor: "#FF8A3D",
    units: "mi",            // mi | km
    mapLook: "paper",       // paper | night
    startFrom: "auto",      // auto (your location when known) | times-square
    testSpot: ""            // "" = real location, or a TEST_SPOTS id
  };

  /* Test location: lets someone outside New York try Sojourn as if they
     were standing in one of these places. The browser's location is
     replaced on every page (Near me, For you, directions, Sojo). */
  const TEST_SPOTS = [
    { id: "times-square", label: "Times Square", lat: 40.7580, lng: -73.9855 },
    { id: "central-park", label: "Central Park", lat: 40.7740, lng: -73.9708 },
    { id: "soho", label: "SoHo", lat: 40.7233, lng: -74.0030 },
    { id: "greenwich-village", label: "Greenwich Village", lat: 40.7336, lng: -74.0027 },
    { id: "wall-street", label: "Wall Street", lat: 40.7060, lng: -74.0088 },
    { id: "hudson-yards", label: "Hudson Yards", lat: 40.7538, lng: -74.0021 },
    { id: "upper-west-side", label: "Upper West Side", lat: 40.7870, lng: -73.9754 },
    { id: "dumbo", label: "DUMBO, Brooklyn", lat: 40.7033, lng: -73.9893 },
    { id: "williamsburg", label: "Williamsburg, Brooklyn", lat: 40.7081, lng: -73.9571 },
    { id: "astoria", label: "Astoria, Queens", lat: 40.7644, lng: -73.9235 }
  ];

  const AVATAR_COLORS = ["#FF8A3D", "#E5484D", "#2FA866", "#2D7FF9", "#7B4DFF", "#2A1B10"];

  const INTERESTS = [
    { id: "food", label: "Food" }, { id: "coffee", label: "Coffee" },
    { id: "art", label: "Art and museums" }, { id: "nature", label: "Parks" },
    { id: "landmarks", label: "Landmarks" }, { id: "shopping", label: "Shopping" },
    { id: "nightlife", label: "Nightlife" }, { id: "shows", label: "Live shows" }
  ];

  function getSettings() {
    return Object.assign({}, DEFAULT_SETTINGS, readJSON(settingsKey, {}));
  }

  function testSpot() {
    const id = getSettings().testSpot;
    return TEST_SPOTS.filter(function (spot) { return spot.id === id; })[0] || null;
  }

  // Replace the browser's location while a test location is chosen
  if (navigator.geolocation) {
    const geo = navigator.geolocation;
    const realGet = geo.getCurrentPosition.bind(geo);
    const realWatch = geo.watchPosition.bind(geo);
    const fakePosition = function (spot) {
      return { coords: { latitude: spot.lat, longitude: spot.lng, accuracy: 15, altitude: null, altitudeAccuracy: null, heading: null, speed: null }, timestamp: Date.now() };
    };
    try {
      geo.getCurrentPosition = function (success, failure, options) {
        const spot = testSpot();
        if (!spot) { return realGet(success, failure, options); }
        setTimeout(function () { success(fakePosition(spot)); }, 250);
      };
      geo.watchPosition = function (success, failure, options) {
        const spot = testSpot();
        if (!spot) { return realWatch(success, failure, options); }
        setTimeout(function () { success(fakePosition(spot)); }, 250);
        return 0;
      };
    } catch (error) {}
  }

  function displayName() {
    return getSettings().displayName.trim() || user.name;
  }

  // Name and avatar colour in the top bar
  function applyProfile() {
    const settings = getSettings();
    const name = displayName();
    const nameBox = document.getElementById("userName");
    const avatar = document.getElementById("avatar");

    if (nameBox) { nameBox.textContent = name; }
    if (avatar) {
      paintAvatar(avatar, name.charAt(0).toUpperCase(), settings.avatarColor);
    }

    // A small reminder in the top bar while a test location is on
    const spot = testSpot();
    let badge = document.getElementById("testBadge");
    const chip = document.querySelector(".user-chip");
    if (spot && chip) {
      if (!badge) {
        badge = el("button", "test-badge");
        badge.id = "testBadge";
        badge.type = "button";
        badge.title = "Change or turn off the test location in Settings";
        badge.addEventListener("click", function () { openSettings(); });
        chip.parentNode.insertBefore(badge, chip);
      }
      badge.innerHTML = '<svg viewBox="0 0 24 24"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>';
      badge.appendChild(document.createTextNode("Testing in " + spot.label));
    } else if (badge) {
      badge.remove();
    }
  }

  function saveSettings(changes) {
    const settings = Object.assign(getSettings(), changes);
    writeJSON(settingsKey, settings);
    applyProfile();
    window.dispatchEvent(new CustomEvent("sojourn:settings", { detail: settings }));
  }

  // Page scripts set the name first, then this runs after them
  document.addEventListener("DOMContentLoaded", applyProfile);

  /* A small dialog builder used by Settings and Help */
  function makeDialog(id, title) {
    const dialog = el("dialog", "shell-dialog");
    dialog.id = id;
    dialog.setAttribute("aria-labelledby", id + "Title");

    const head = el("div", "shell-dialog-head");
    const h2 = el("h2", "", title);
    h2.id = id + "Title";
    const close = el("button", "shell-close");
    close.type = "button";
    close.setAttribute("aria-label", "Close");
    close.innerHTML = svg("close");
    close.addEventListener("click", function () { dialog.close(); });
    head.appendChild(h2);
    head.appendChild(close);

    const body = el("div", "shell-dialog-body");
    dialog.appendChild(head);
    dialog.appendChild(body);

    // Click on the dark background closes it
    dialog.addEventListener("click", function (event) {
      if (event.target === dialog) { dialog.close(); }
    });

    document.body.appendChild(dialog);
    return { dialog: dialog, body: body };
  }

  function section(body, title, note) {
    const box = el("section", "shell-section");
    box.appendChild(el("h3", "", title));
    if (note) { box.appendChild(el("p", "shell-note", note)); }
    body.appendChild(box);
    return box;
  }

  // A row of buttons where one is chosen (like Miles / Kilometres)
  function choice(options, current, onPick) {
    const row = el("div", "shell-choice");
    row.setAttribute("role", "radiogroup");
    options.forEach(function (option) {
      const button = el("button", "", option.label);
      button.type = "button";
      button.setAttribute("role", "radio");
      button.setAttribute("aria-checked", option.value === current);
      button.addEventListener("click", function () {
        Array.from(row.children).forEach(function (b) { b.setAttribute("aria-checked", b === button); });
        onPick(option.value);
      });
      row.appendChild(button);
    });
    return row;
  }

  function settingRow(label, control) {
    const row = el("div", "shell-row");
    row.appendChild(el("span", "shell-row-label", label));
    row.appendChild(control);
    return row;
  }

  // Asks a second time before deleting anything
  function confirmButton(text, confirmText, onConfirm) {
    const button = el("button", "shell-danger", text);
    button.type = "button";
    let armed = false;
    let timer;
    button.addEventListener("click", function () {
      if (!armed) {
        armed = true;
        button.textContent = confirmText;
        button.classList.add("armed");
        timer = setTimeout(function () {
          armed = false;
          button.textContent = text;
          button.classList.remove("armed");
        }, 4000);
        return;
      }
      clearTimeout(timer);
      onConfirm();
      armed = false;
      button.textContent = text;
      button.classList.remove("armed");
    });
    return button;
  }

  const settingsUI = makeDialog("settingsDialog", "Settings");

  function renderSettings() {
    const body = settingsUI.body;
    const settings = getSettings();
    const profile = readJSON(profileKey, {});
    body.innerHTML = "";

    /* Profile */
    const who = section(body, "Your profile");

    const card = el("div", "shell-profile");
    const bigAvatar = el("span", "shell-avatar");
    paintAvatar(bigAvatar, displayName().charAt(0).toUpperCase(), settings.avatarColor);
    const names = el("div");
    names.appendChild(el("strong", "", displayName()));
    names.appendChild(el("span", "", user.email ? "Signed in with " + user.email : "Signed in as " + user.name));
    if (!user.email) {
      names.appendChild(el("small", "shell-muted", "Log out and log in again to show your email here."));
    }
    card.appendChild(bigAvatar);
    card.appendChild(names);
    who.appendChild(card);

    // Profile picture: upload or remove
    const photoRow = el("div", "shell-photo-row");
    const fileInput = el("input");
    fileInput.type = "file";
    fileInput.accept = "image/*";
    fileInput.hidden = true;
    const upload = el("button", "shell-button", getPhoto() ? "Change picture" : "Add a profile picture");
    upload.type = "button";
    upload.addEventListener("click", function () { fileInput.click(); });
    fileInput.addEventListener("change", async function () {
      const file = fileInput.files && fileInput.files[0];
      if (!file) { return; }
      if (!/^image\//.test(file.type)) {
        alertNote("Please choose an image file (JPG or PNG).");
        return;
      }
      try {
        const small = await shrinkImage(file);
        if (!setPhoto(small)) { alertNote("This browser has no room left to save the picture."); return; }
        applyProfile();
        renderSettings();
      } catch (error) {
        alertNote("Sojourn could not read that image. Try another one.");
      }
    });
    photoRow.appendChild(upload);
    photoRow.appendChild(fileInput);
    if (getPhoto()) {
      const remove = el("button", "shell-button ghost", "Remove picture");
      remove.type = "button";
      remove.addEventListener("click", function () {
        setPhoto("");
        applyProfile();
        renderSettings();
      });
      photoRow.appendChild(remove);
    }
    const photoNote = el("p", "shell-muted", "");
    photoNote.hidden = true;
    function alertNote(text) { photoNote.textContent = text; photoNote.hidden = false; }
    who.appendChild(photoRow);
    who.appendChild(photoNote);

    const nameInput = el("input", "shell-input");
    nameInput.type = "text";
    nameInput.maxLength = 40;
    nameInput.placeholder = user.name;
    nameInput.value = settings.displayName;
    nameInput.setAttribute("aria-label", "Name shown in Sojourn");
    nameInput.addEventListener("change", function () {
      saveSettings({ displayName: nameInput.value.trim() });
      renderSettings();
    });
    who.appendChild(settingRow("Name shown in Sojourn", nameInput));

    const swatches = el("div", "shell-swatches");
    AVATAR_COLORS.forEach(function (color) {
      const swatch = el("button");
      swatch.type = "button";
      swatch.style.background = color;
      swatch.setAttribute("aria-label", "Avatar colour " + color);
      swatch.setAttribute("aria-pressed", color === settings.avatarColor);
      swatch.addEventListener("click", function () {
        saveSettings({ avatarColor: color });
        renderSettings();
      });
      swatches.appendChild(swatch);
    });
    who.appendChild(settingRow("Avatar colour", swatches));

    who.appendChild(settingRow("In New York I am",
      choice([{ value: "visitor", label: "Visiting" }, { value: "local", label: "A local" }],
        profile.traveler || "visitor",
        function (value) {
          const p = readJSON(profileKey, {});
          p.traveler = value;
          writeJSON(profileKey, p);
        })));

    /* Interests */
    const likes = section(body, "Your interests", "These shape your home page and the For you tab.");
    const chips = el("div", "shell-chips");
    const chosen = profile.interests || [];
    INTERESTS.forEach(function (interest) {
      const chip = el("button", "", interest.label);
      chip.type = "button";
      chip.setAttribute("aria-pressed", chosen.indexOf(interest.id) !== -1);
      chip.addEventListener("click", function () {
        const p = readJSON(profileKey, {});
        const list = p.interests || [];
        const at = list.indexOf(interest.id);
        if (at === -1) { list.push(interest.id); } else { list.splice(at, 1); }
        p.interests = INTERESTS.map(function (i) { return i.id; }).filter(function (id) { return list.indexOf(id) !== -1; });
        writeJSON(profileKey, p);
        chip.setAttribute("aria-pressed", at === -1);
        window.dispatchEvent(new CustomEvent("sojourn:settings", { detail: getSettings() }));
      });
      chips.appendChild(chip);
    });
    likes.appendChild(chips);

    /* Map and directions */
    const mapPart = section(body, "Map and directions");
    mapPart.appendChild(settingRow("Distances in",
      choice([{ value: "mi", label: "Miles" }, { value: "km", label: "Kilometres" }], settings.units,
        function (value) { saveSettings({ units: value }); })));
    mapPart.appendChild(settingRow("Map look",
      choice([{ value: "paper", label: "Day" }, { value: "night", label: "Night" }], settings.mapLook,
        function (value) { saveSettings({ mapLook: value }); })));
    mapPart.appendChild(settingRow("Directions start from",
      choice([{ value: "auto", label: "My location" }, { value: "times-square", label: "Times Square" }], settings.startFrom,
        function (value) { saveSettings({ startFrom: value }); })));
    mapPart.appendChild(el("p", "shell-note", "“My location” is used after you press Near me. Until then directions start at Times Square."));

    /* Try Sojourn as if you were in New York */
    const testPart = section(body, "Test location", "Not in New York? Pick a place and Sojourn acts as if you were standing there: Near me, For you, directions and Sojo all use it.");
    const testSelect = el("select", "shell-input");
    testSelect.setAttribute("aria-label", "Test location");
    [{ id: "", label: "Off (use my real location)" }].concat(TEST_SPOTS).forEach(function (spot) {
      const option = el("option", "", spot.label);
      option.value = spot.id;
      option.selected = spot.id === (settings.testSpot || "");
      testSelect.appendChild(option);
    });
    testSelect.addEventListener("change", function () {
      saveSettings({ testSpot: testSelect.value });
      // On the map page, jump there right away
      const near = document.getElementById("nearBtnMap");
      if (testSelect.value && near) {
        settingsUI.dialog.close();
        near.click();
      }
    });
    testPart.appendChild(testSelect);

    /* Your data */
    const data = section(body, "Your data", "Saved places, trips and settings are kept in this browser.");
    const favorites = readJSON(favoritesKey, {});
    const trips = readJSON(tripsKey, []);

    const stats = el("div", "shell-stats");
    [[Object.keys(favorites).length, "saved places"], [trips.length, "trips"], [(profile.interests || []).length, "interests"]].forEach(function (s) {
      const box = el("div");
      box.appendChild(el("b", "", String(s[0])));
      box.appendChild(el("span", "", s[1]));
      stats.appendChild(box);
    });
    data.appendChild(stats);

    const actions = el("div", "shell-actions");

    const download = el("button", "shell-button", "Download my data");
    download.type = "button";
    download.addEventListener("click", function () {
      const file = new Blob([JSON.stringify({
        user: user.name,
        settings: getSettings(),
        profile: readJSON(profileKey, {}),
        savedPlaces: readJSON(favoritesKey, {}),
        trips: readJSON(tripsKey, [])
      }, null, 2)], { type: "application/json" });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(file);
      link.download = "sojourn-my-data.json";
      link.click();
      setTimeout(function () { URL.revokeObjectURL(link.href); }, 1000);
    });
    actions.appendChild(download);

    actions.appendChild(confirmButton("Clear saved places", "Tap again to clear", function () {
      writeJSON(favoritesKey, {});
      window.dispatchEvent(new Event("sojourn:favorites"));
      window.dispatchEvent(new CustomEvent("sojourn:settings", { detail: getSettings() }));
      renderSettings();
    }));

    actions.appendChild(confirmButton("Reset settings", "Tap again to reset", function () {
      writeJSON(settingsKey, {});
      saveSettings({});
      renderSettings();
    }));

    data.appendChild(actions);

    const out = el("div", "shell-footer");
    const logout = el("button", "shell-button dark", "Log out");
    logout.type = "button";
    logout.addEventListener("click", function () {
      try { localStorage.removeItem("sojournUser"); } catch (error) {}
      window.location.href = "index.html";
    });
    const help = el("button", "shell-link", "Help and tips");
    help.type = "button";
    help.addEventListener("click", function () {
      settingsUI.dialog.close();
      openHelp();
    });
    out.appendChild(help);
    out.appendChild(logout);
    body.appendChild(out);
  }

  function openSettings() {
    renderSettings();
    settingsUI.dialog.showModal();
  }

  settingsButton.addEventListener("click", openSettings);

  // The name and avatar in the top bar also open settings (handy on phones)
  const chip = document.querySelector(".user-chip");
  if (chip) {
    chip.setAttribute("role", "button");
    chip.setAttribute("tabindex", "0");
    chip.setAttribute("title", "Settings");
    chip.addEventListener("click", openSettings);
    chip.addEventListener("keydown", function (event) {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        openSettings();
      }
    });
  }


  /* ---------- 3. HELP ---------- */

  const GUIDE = [
    { title: "Explore", text: "Use the tabs on the Map: Transit for stations, Places for things to do, For you for picks that match your interests." },
    { title: "Get there", text: "Open any place and press Walk, Transit or Taxi. The route is drawn on Sojourn's map with every step." },
    { title: "Footprints", text: "Routes shared by other people. Open one to see its stops, then press Start this route to be guided stop by stop." },
    { title: "Save and share", text: "Tap the star to save a place. Build your own route from any places in New York and share it in Footprints." }
  ];

  const FAQ = [
    { q: "Why do directions start at Times Square?", a: "Until you press Near me, Sojourn uses Times Square as an example start. Press Near me and allow location, or change the start in Settings." },
    { q: "How do I share a route?", a: "Open the Footprints tab, press Share your route, then add stops by searching, tapping the map or picking saved places. For each stop choose how you got there: walk, subway or bus." },
    { q: "Why does a place show 'Closed'?", a: "Opening hours come from Google and can be wrong on holidays. Check the place's own website before you go." },
    { q: "Where are my saved places kept?", a: "In this browser. Clearing your browser data removes them. You can download a copy in Settings, under Your data." },
    { q: "Can I install Sojourn like an app?", a: "Yes. Press Get app in the menu on the left (or Show me how above) for the steps on your computer or phone. It is free and needs no app store." },
    { q: "How do I change my interests?", a: "Open Settings and tap the interests you like. Your home page and the For you tab follow them." },
    { q: "The map or directions do not load", a: "Check your internet connection and refresh the page. If it keeps happening, the Google key in config.js may need the Maps, Places or Routes API turned on." }
  ];

  /* ---------- 4b. MY TRIPS (opens on any page) ---------- */

  const tripsUI = makeDialog("tripsDialog", "My trips");
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const STYLE_NAMES = { budget: "Budget", comfort: "Standard", luxury: "Luxury" };

  // Today's date in New York, as "2026-12-01"
  function nyToday() {
    const parts = {};
    new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" })
      .formatToParts(new Date()).forEach(function (p) { parts[p.type] = p.value; });
    return parts.year + "-" + parts.month + "-" + parts.day;
  }

  function dayDate(text) {
    const p = text.split("-");
    return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]));
  }

  function daysApart(a, b) {
    return Math.round((dayDate(b) - dayDate(a)) / 86400000);
  }

  function shortDay(text) {
    const d = dayDate(text);
    return MONTHS[d.getUTCMonth()] + " " + d.getUTCDate();
  }

  function tripState(trip, today) {
    const untilStart = daysApart(today, trip.start);
    const untilEnd = daysApart(today, trip.end);
    if (untilEnd < 0) { return { kind: "past", text: "Done" }; }
    if (untilStart > 1) { return { kind: "soon", text: "In " + untilStart + " days" }; }
    if (untilStart === 1) { return { kind: "soon", text: "Tomorrow" }; }
    const day = -untilStart + 1;
    const total = daysApart(trip.start, trip.end) + 1;
    return { kind: "now", text: "Day " + day + " of " + total };
  }

  // Opens Sojo with a first message ready (on the map page right away)
  function planWithSojo(message) {
    tripsUI.dialog.close();
    if (window.SojoPlanner && window.SojoPlanner.openWith) {
      window.SojoPlanner.openWith(message);
    } else {
      window.location.href = "app.html?plan=1&ask=" + encodeURIComponent(message);
    }
  }

  function renderTripsPanel() {
    const body = tripsUI.body;
    body.innerHTML = "";
    const today = nyToday();
    const all = readJSON(tripsKey, []);

    const upcoming = all.filter(function (t) { return daysApart(today, t.end) >= 0; })
      .sort(function (a, b) { return a.start < b.start ? -1 : 1; });
    const past = all.filter(function (t) { return daysApart(today, t.end) < 0; })
      .sort(function (a, b) { return a.start > b.start ? -1 : 1; });

    if (upcoming.length === 0) {
      const empty = el("div", "trip-panel-empty");
      empty.innerHTML = svg("trips");
      empty.appendChild(el("strong", "", "No upcoming trips yet"));
      empty.appendChild(el("p", "", "Choose your dates on Home and Sojourn keeps them here, with a budget and a plan for each day."));
      body.appendChild(empty);
    }

    upcoming.forEach(function (trip) { body.appendChild(tripCard(trip, today, all)); });

    if (past.length) {
      const pastPart = section(body, "Past trips");
      past.slice(0, 5).forEach(function (trip) { pastPart.appendChild(tripCard(trip, today, all)); });
    }

    const add = el("a", "shell-button orange trip-add", "Add a trip");
    add.href = "home.html#dates";
    add.addEventListener("click", function () { tripsUI.dialog.close(); });
    const footer = el("div", "shell-actions");
    footer.appendChild(add);
    const budget = el("a", "shell-button", "Budget planner");
    budget.href = "home.html#budget";
    budget.addEventListener("click", function () { tripsUI.dialog.close(); });
    footer.appendChild(budget);
    body.appendChild(footer);
  }

  function tripCard(trip, today, all) {
    const state = tripState(trip, today);
    const nights = Math.max(1, daysApart(trip.start, trip.end));
    const card = el("article", "trip-panel-card " + state.kind);

    // A small calendar page with the first day
    const tile = el("div", "trip-tile");
    const first = dayDate(trip.start);
    tile.appendChild(el("span", "", MONTHS[first.getUTCMonth()]));
    tile.appendChild(el("b", "", String(first.getUTCDate())));
    card.appendChild(tile);

    const info = el("div", "trip-panel-info");
    const top = el("div", "trip-panel-top");
    top.appendChild(el("strong", "", shortDay(trip.start) + " to " + shortDay(trip.end) + ", " + dayDate(trip.end).getUTCFullYear()));
    top.appendChild(el("span", "trip-state", state.text));
    info.appendChild(top);
    info.appendChild(el("small", "", nights + (nights === 1 ? " night, " : " nights, ") + trip.travelers + (trip.travelers === 1 ? " traveler" : " travelers") +
      (trip.style && STYLE_NAMES[trip.style] ? ", " + STYLE_NAMES[trip.style] : "")));

    if (state.kind !== "past") {
      // One button per day; today is marked
      const days = el("div", "trip-days");
      for (let i = 0; i <= nights && i < 14; i++) {
        const d = new Date(dayDate(trip.start).getTime() + i * 86400000);
        const iso = d.toISOString().slice(0, 10);
        const offset = daysApart(today, iso);
        const chip = el("span", "trip-day" + (offset === 0 ? " today" : offset < 0 ? " gone" : ""));
        chip.appendChild(el("small", "", WEEKDAYS[d.getUTCDay()]));
        chip.appendChild(el("b", "", String(d.getUTCDate())));
        chip.title = offset === 0 ? "Today" : offset === 1 ? "Tomorrow" : "";
        days.appendChild(chip);
      }
      info.appendChild(days);

      const actions = el("div", "trip-panel-actions");
      const untilStart = daysApart(today, trip.start);
      if (untilStart <= 1) {
        // Sojo plans today and tomorrow
        const sojo = el("button", "shell-button orange");
        sojo.type = "button";
        sojo.textContent = untilStart === 1 ? "Plan day 1 with Sojo" : "Plan today with Sojo";
        sojo.addEventListener("click", function () {
          planWithSojo(untilStart === 1 ? "Tomorrow from 10 am to 6 pm: " : "Today until 9 pm: ");
        });
        actions.appendChild(sojo);
      } else {
        info.appendChild(el("p", "trip-hint", "Sojo can plan each day from the day before. Until then, save places you'd like to see."));
      }
      const saved = el("a", "shell-button", "Saved places");
      saved.href = "app.html?view=favorites";
      actions.appendChild(saved);
      info.appendChild(actions);
    }

    const remove = el("button", "trip-remove");
    remove.type = "button";
    remove.setAttribute("aria-label", "Remove this trip");
    remove.innerHTML = svg("close");
    remove.addEventListener("click", function () {
      if (!remove.classList.contains("armed")) {
        remove.classList.add("armed");
        remove.setAttribute("aria-label", "Press again to remove this trip");
        remove.title = "Press again to remove";
        setTimeout(function () { remove.classList.remove("armed"); }, 3000);
        return;
      }
      writeJSON(tripsKey, all.filter(function (t) { return t.id !== trip.id; }));
      window.dispatchEvent(new CustomEvent("sojourn:trips"));
      renderTripsPanel();
    });
    card.appendChild(info);
    card.appendChild(remove);
    return card;
  }

  function openTrips() {
    renderTripsPanel();
    tripsUI.dialog.showModal();
  }

  const tripsButton = rail.querySelector('[data-id="trips"]');
  if (tripsButton) { tripsButton.addEventListener("click", openTrips); }
  // Old links to home.html#trips open the panel too
  if (window.location.hash === "#trips") {
    document.addEventListener("DOMContentLoaded", function () { setTimeout(openTrips, 300); });
  }

  const helpUI = makeDialog("helpDialog", "Help and tips");

  function renderHelp() {
    const body = helpUI.body;
    body.innerHTML = "";

    // Guided tour for everyone. It shows the map page, so on other
    // pages the button opens the map page and starts it there.
    const tourBox = el("div", "shell-tour-card");
    const text = el("div");
    text.appendChild(el("strong", "", "Show me around"));
    text.appendChild(el("span", "", "A 1 minute tour of the map page: search, places, transit, Footprints and Sojo."));
    const start = el("button", "shell-button orange", "Start the tour");
    start.type = "button";
    start.addEventListener("click", function () {
      helpUI.dialog.close();
      if (Array.isArray(window.SojournTour) && window.SojournTour.length) {
        if (window.SojournTourPrepare) { window.SojournTourPrepare(); }
        startTour(window.SojournTour);
      } else {
        window.location.href = "app.html?tour=1";
      }
    });
    tourBox.appendChild(text);
    tourBox.appendChild(start);
    body.appendChild(tourBox);

    // Install Sojourn as an app (hidden when it already is one)
    const appBox = el("div", "shell-tour-card shell-app-card");
    appBox.setAttribute("data-install-card", "");
    const appText = el("div");
    appText.appendChild(el("strong", "", "Get Sojourn as an app"));
    appText.appendChild(el("span", "", "Add it to your computer or phone. It opens in its own window, even offline."));
    const appButton = el("button", "shell-button", "Show me how");
    appButton.type = "button";
    appButton.setAttribute("data-install", "");
    appButton.addEventListener("click", function () { helpUI.dialog.close(); });
    appBox.appendChild(appText);
    appBox.appendChild(appButton);
    if (!(window.SojournInstall && window.SojournInstall.runningAsApp())) {
      body.appendChild(appBox);
    }

    const guide = section(body, "How Sojourn works");
    const grid = el("div", "shell-guide");
    GUIDE.forEach(function (item, i) {
      const box = el("div");
      box.appendChild(el("span", "shell-step", String(i + 1)));
      box.appendChild(el("strong", "", item.title));
      box.appendChild(el("p", "", item.text));
      grid.appendChild(box);
    });
    guide.appendChild(grid);

    const questions = section(body, "Common questions");
    FAQ.forEach(function (item) {
      const details = el("details", "shell-faq");
      details.appendChild(el("summary", "", item.q));
      details.appendChild(el("p", "", item.a));
      questions.appendChild(details);
    });

    const more = el("div", "shell-footer");
    const terms = el("a", "shell-link", "Terms and Privacy");
    terms.href = "terms.html";
    const contact = el("p", "shell-note shell-contact");
    contact.appendChild(document.createTextNode("Found a problem, or have a question or idea? Email us at "));
    const mail = el("a", "", "sojourn@gmail.com");
    mail.href = "mailto:sojourn@gmail.com?subject=" + encodeURIComponent("Sojourn help");
    contact.appendChild(mail);
    contact.appendChild(document.createTextNode(" and we will get back to you."));
    more.appendChild(contact);
    more.appendChild(terms);
    body.appendChild(more);
  }

  function openHelp() {
    renderHelp();
    helpUI.dialog.showModal();
  }

  helpButton.addEventListener("click", openHelp);

  /* Guided tour: a light ring around each part of the page with a
     short explanation. Steps come from the page (window.SojournTour). */

  let tour = null;

  function startTour(steps) {
    endTour();
    const usable = steps.filter(function (step) {
      const target = document.querySelector(step.el);
      return target && target.getBoundingClientRect().width > 0;
    });
    if (usable.length === 0) { return; }

    const shade = el("div", "tour-ring");
    const card = el("div", "tour-card");
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-live", "polite");
    document.body.appendChild(shade);
    document.body.appendChild(card);

    tour = { steps: usable, index: 0, shade: shade, card: card };
    window.addEventListener("resize", placeTour);
    document.addEventListener("keydown", tourKeys);
    showTourStep(0);
  }

  function tourKeys(event) {
    if (!tour) { return; }
    if (event.key === "Escape") { endTour(); }
    if (event.key === "ArrowRight") { showTourStep(tour.index + 1); }
    if (event.key === "ArrowLeft") { showTourStep(tour.index - 1); }
  }

  function showTourStep(index) {
    if (!tour) { return; }
    if (index >= tour.steps.length) { endTour(); return; }
    tour.index = Math.max(0, index);
    const step = tour.steps[tour.index];

    if (typeof step.before === "function") { step.before(); }

    const card = tour.card;
    card.innerHTML = "";
    card.appendChild(el("span", "tour-count", (tour.index + 1) + " of " + tour.steps.length));
    card.appendChild(el("strong", "", step.title));
    card.appendChild(el("p", "", step.text));

    const buttons = el("div", "tour-buttons");
    const skip = el("button", "shell-link", "Skip tour");
    skip.type = "button";
    skip.addEventListener("click", endTour);
    buttons.appendChild(skip);

    if (tour.index > 0) {
      const back = el("button", "shell-button", "Back");
      back.type = "button";
      back.addEventListener("click", function () { showTourStep(tour.index - 1); });
      buttons.appendChild(back);
    }

    const last = tour.index === tour.steps.length - 1;
    const next = el("button", "shell-button orange", last ? "Done" : "Next");
    next.type = "button";
    next.addEventListener("click", function () { showTourStep(tour.index + 1); });
    buttons.appendChild(next);
    card.appendChild(buttons);

    const target = document.querySelector(step.el);
    if (target) { target.scrollIntoView({ block: "nearest" }); }
    setTimeout(placeTour, 60);
    next.focus();
  }

  function placeTour() {
    if (!tour) { return; }
    const target = document.querySelector(tour.steps[tour.index].el);
    if (!target) { return; }

    const r = target.getBoundingClientRect();
    const pad = 8;
    Object.assign(tour.shade.style, {
      left: (r.left - pad) + "px",
      top: (r.top - pad) + "px",
      width: (r.width + pad * 2) + "px",
      height: (r.height + pad * 2) + "px"
    });

    // The explanation goes below the part if there is room, otherwise above
    const card = tour.card;
    const cardWidth = Math.min(340, window.innerWidth - 24);
    const left = Math.min(Math.max(12, r.left), window.innerWidth - cardWidth - 12);
    card.style.width = cardWidth + "px";
    card.style.left = left + "px";

    const below = r.bottom + pad + 12;
    const height = card.offsetHeight || 170;
    if (below + height < window.innerHeight) {
      card.style.top = below + "px";
    } else if (r.top - pad - 12 - height > 0) {
      card.style.top = (r.top - pad - 12 - height) + "px";
    } else {
      card.style.top = Math.max(12, window.innerHeight - height - 100) + "px";
    }
  }

  function endTour() {
    if (!tour) { return; }
    tour.shade.remove();
    tour.card.remove();
    window.removeEventListener("resize", placeTour);
    document.removeEventListener("keydown", tourKeys);
    tour = null;
  }


  /* ---------- FOR THE PAGE SCRIPTS ---------- */

  window.SojournShell = {
    setActive: setActive,
    setView: function (view) {
      setActive(view === "foryou" ? "foryou" : view === "favorites" ? "saved" : "map");
    },
    updateSavedCount: updateSavedCount,
    settings: getSettings,
    displayName: displayName,
    openSettings: openSettings,
    openTrips: openTrips,
    openHelp: openHelp,
    startTour: startTour
  };

})();
