/* =========================================================
   SOJOURN – App page behaviour
   1 Who is logged in    | 2 Settings and state | 3 Helpers
   4 Favorites           | 5 List               | 6 Google Map
   7 Google Places (search, details, recommendations)
   8 Place details panel | 9 Views and buttons  | 10 Near me
   11 Start

   - Subway stations come from the free MTA dataset on NY Open Data.
   - Bus, train, taxi stands and places come from the Google Places API (New).
   - Directions come from the Google Routes API and are drawn on
     Sojourn's own map (walk, transit with subway lines, taxi).
   - Footprints (community routes) come from the Node.js server
     (/api/routes), with sample routes built in.
   - Favorites are saved in this browser (localStorage).
   ========================================================= */

(function () {


  /* ---------- 1. WHO IS LOGGED IN ---------- */

  function readUser() {
    try {
      return JSON.parse(localStorage.getItem("sojournUser"));
    } catch (error) {
      return null;
    }
  }

  const user = readUser();

  // Not logged in: send the person to the sign up / log in page
  if (!user || !user.name) {
    window.location.replace("signup.html#login");
    return;
  }

  // The name chosen in Settings, if any (shell.js loads first)
  function shownName() {
    return (window.SojournShell && window.SojournShell.displayName()) || user.name;
  }

  const firstName = shownName().split(" ")[0];
  const hour = new Date().getHours();
  const timeGreeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  document.getElementById("greeting").textContent = timeGreeting + ", " + firstName;
  document.getElementById("userName").textContent = user.name;
  document.getElementById("avatar").textContent = firstName.charAt(0).toUpperCase();

  document.getElementById("logoutBtn").addEventListener("click", function () {
    try {
      localStorage.removeItem("sojournUser");
    } catch (error) {}
    window.location.href = "index.html";
  });


  /* ---------- 2. SETTINGS AND STATE ---------- */

  const STATIONS_URL = "https://data.ny.gov/resource/39hk-dx4f.json?$limit=2000";
  const PLACES_BASE = "https://places.googleapis.com/v1/";

  // Used when the person is not in New York (this is a New York demo)
  const TIMES_SQUARE = { lat: 40.758, lng: -73.9855 };

  const BOROUGHS = {
    M: "Manhattan",
    Bk: "Brooklyn",
    Q: "Queens",
    Bx: "Bronx",
    SI: "Staten Island"
  };

  // Official MTA line colours
  const LINE_COLORS = {
    "1": "#EE352E", "2": "#EE352E", "3": "#EE352E",
    "4": "#00933C", "5": "#00933C", "6": "#00933C",
    "7": "#B933AD",
    "A": "#0039A6", "C": "#0039A6", "E": "#0039A6",
    "B": "#FF6319", "D": "#FF6319", "F": "#FF6319", "M": "#FF6319",
    "G": "#6CBE45",
    "J": "#996633", "Z": "#996633",
    "L": "#A7A9AC",
    "N": "#FCCC0A", "Q": "#FCCC0A", "R": "#FCCC0A", "W": "#FCCC0A",
    "S": "#808183",
    "SIR": "#0039A6"
  };

  // Yellow lines need dark text to be readable
  const DARK_TEXT_LINES = ["N", "Q", "R", "W"];

  // Transport modes: what Google place types to search for
  const MODE_TYPES = {
    bus: ["bus_station", "bus_stop"],
    train: ["train_station"],
    taxi: ["taxi_stand"]
  };

  // Walking: interesting places within a few minutes on foot
  const WALK_TYPES = ["tourist_attraction", "park", "museum", "art_gallery", "cafe"];
  const WALK_METERS_PER_MINUTE = 80;

  // Colour and drawn icon for every kind of pin
  const PIN_STYLES = {
    subway: { color: "#2A1B10", icon: "subway", label: "Subway" },
    bus: { color: "#2D7FF9", icon: "bus", label: "Bus" },
    train: { color: "#0E8A8A", icon: "train", label: "Train" },
    taxi: { color: "#E0A200", icon: "taxi", label: "Taxi" },
    restaurants: { color: "#E5484D", icon: "food", label: "Food" },
    cafes: { color: "#9A5B34", icon: "coffee", label: "Café" },
    attractions: { color: "#F2701D", icon: "camera", label: "Landmark" },
    parks: { color: "#2FA866", icon: "park", label: "Park" },
    museums: { color: "#7B4DFF", icon: "museum", label: "Museum" },
    shopping: { color: "#E8478B", icon: "bag", label: "Shopping" },
    nightlife: { color: "#3F51B5", icon: "glass", label: "Nightlife" },
    shows: { color: "#B0306A", icon: "ticket", label: "Show" },
    saved: { color: "#F5B400", icon: "star", label: "Saved" },
    route: { color: "#F2701D", icon: "flag", label: "Route start" },
    place: { color: "#F2701D", icon: "pin", label: "Place" }
  };

  // Google's main type of a place -> our category
  const TYPE_TO_CATEGORY = {
    restaurant: "restaurants", cafe: "cafes", coffee_shop: "cafes", bakery: "cafes",
    tourist_attraction: "attractions", park: "parks", museum: "museums", art_gallery: "museums",
    shopping_mall: "shopping", clothing_store: "shopping", bar: "nightlife", night_club: "nightlife",
    performing_arts_theater: "shows"
  };

  const MODE_NAMES = {
    subway: "stations",
    bus: "bus stops",
    train: "train stations",
    taxi: "taxi stands",
    walking: "places within walking distance",
    place: "places",
    foryou: "picks",
    favorites: "saved",
    routes: "routes"
  };

  // Place categories for "see places around"
  const PLACE_CATEGORIES = [
    { id: "restaurants", label: "Restaurants", emoji: "🍽️", types: ["restaurant"] },
    { id: "attractions", label: "Attractions", emoji: "🎡", types: ["tourist_attraction"] },
    { id: "parks", label: "Parks", emoji: "🌳", types: ["park"] },
    { id: "museums", label: "Museums", emoji: "🏛️", types: ["museum", "art_gallery"] },
    { id: "cafes", label: "Cafés", emoji: "☕", types: ["cafe"] },
    { id: "shopping", label: "Shopping", emoji: "🛍️", types: ["shopping_mall", "clothing_store"] },
    { id: "nightlife", label: "Nightlife", emoji: "🍸", types: ["bar", "night_club"] },
    { id: "shows", label: "Live shows", emoji: "🎭", types: ["performing_arts_theater"] }
  ];

  // Interests chosen on the home page (home.js) and the Places category each one matches
  const INTEREST_CATEGORIES = {
    food: "restaurants", coffee: "cafes", art: "museums", nature: "parks",
    landmarks: "attractions", shopping: "shopping", nightlife: "nightlife", shows: "shows"
  };

  // A link from the home page can open a tab, an area and a place:
  // app.html?view=places&cat=cafes&lat=40.75&lng=-73.98&place=PLACE_ID
  const startLink = (function () {
    const params = new URLSearchParams(window.location.search);
    const lat = parseFloat(params.get("lat"));
    const lng = parseFloat(params.get("lng"));

    return {
      view: params.get("view"),
      cat: params.get("cat"),
      place: params.get("place"),
      center: !isNaN(lat) && !isNaN(lng) ? { lat: lat, lng: lng } : null
    };
  })();

  const PRICE_LABELS = {
    PRICE_LEVEL_FREE: "Free",
    PRICE_LEVEL_INEXPENSIVE: "$",
    PRICE_LEVEL_MODERATE: "$$",
    PRICE_LEVEL_EXPENSIVE: "$$$",
    PRICE_LEVEL_VERY_EXPENSIVE: "$$$$"
  };

  // What we ask Google for in a search (opening hours and ratings included)
  const NEARBY_FIELDS = [
    "places.id",
    "places.displayName",
    "places.location",
    "places.formattedAddress",
    "places.rating",
    "places.userRatingCount",
    "places.priceLevel",
    "places.currentOpeningHours",
    "places.primaryTypeDisplayName",
    "places.primaryType"
  ].join(",");

  // What we ask Google for on the details panel
  const DETAIL_FIELDS = [
    "id",
    "displayName",
    "formattedAddress",
    "location",
    "rating",
    "userRatingCount",
    "priceLevel",
    "regularOpeningHours",
    "currentOpeningHours",
    "websiteUri",
    "nationalPhoneNumber",
    "editorialSummary",
    "photos",
    "primaryTypeDisplayName"
  ].join(",");

  const STAR_SVG =
    '<svg viewBox="0 0 24 24"><path d="M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.9L12 17.8 5.8 21l1.2-6.9-5-4.9 6.9-1z"/></svg>';

  // What the person is looking at right now
  let view = "transit";        // transit | places | foryou | favorites | routes
  let mode = "subway";         // subway | bus | train | taxi | walking
  let walkMinutes = 10;
  let walkCircle = null;
  let category = PLACE_CATEGORIES[0];

  let subwayStations = [];     // all MTA stations
  let baseItems = [];          // last Google results, before "Open now" / "Top rated"
  let items = [];              // what is shown in the list and on the map right now

  let map = null;
  let infoWindow = null;
  let youMarker = null;
  let markerCache = {};
  let shownMarkers = [];
  let detailsCache = {};
  let currentDetailsId = null;

  let activeId = null;
  let boroughFilter = "all";
  let searchText = "";
  let onlyOpen = false;
  let topRatedFirst = false;
  let userPosition = null;
  let emptyMessage = "";
  let requestCounter = 0;


  /* ---------- 3. HELPERS ---------- */

  const listElement = document.getElementById("stationList");
  const countElement = document.getElementById("count");
  const toastElement = document.getElementById("toast");
  const searchAreaButton = document.getElementById("searchArea");
  let toastTimer;

  function toast(message) {
    toastElement.textContent = message;
    toastElement.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastElement.classList.remove("show");
    }, 4500);
  }

  // Short way to build an element: el("div", "class-name", "text")
  function el(tag, className, text) {
    const element = document.createElement(tag);
    if (className) {
      element.className = className;
    }
    if (text) {
      element.textContent = text;
    }
    return element;
  }

  // Distance between two points in miles
  function distanceMiles(lat1, lng1, lat2, lng2) {
    const toRad = function (deg) { return deg * Math.PI / 180; };
    const earthMiles = 3958.8;

    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);

    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
              Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
              Math.sin(dLng / 2) * Math.sin(dLng / 2);

    return earthMiles * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  // Settings chosen in the Settings panel (shell.js)
  function appSettings() {
    return window.SojournShell ? window.SojournShell.settings() : { units: "mi", mapLook: "paper", startFrom: "auto" };
  }

  function formatDistance(miles) {
    if (appSettings().units === "km") {
      const km = miles * 1.60934;
      return km < 0.1 ? Math.round(km * 1000 / 10) * 10 + " m" : km.toFixed(1) + " km";
    }
    if (miles < 0.1) {
      return Math.round(miles * 5280 / 10) * 10 + " ft";
    }
    return miles.toFixed(1) + " mi";
  }

  // Distance shown on a row: from the person if known, else from the search centre
  function displayDistance(item) {
    if (userPosition) {
      return distanceMiles(userPosition.lat, userPosition.lng, item.lat, item.lng);
    }
    if (typeof item.searchDistance === "number") {
      return item.searchDistance;
    }
    return null;
  }

  // Which key to use for Google Places
  function placesKey() {
    const placesKeyValue = SOJOURN_CONFIG.GOOGLE_PLACES_API_KEY;

    if (placesKeyValue && placesKeyValue !== "PASTE_YOUR_PLACES_KEY_HERE") {
      return placesKeyValue;
    }

    return SOJOURN_CONFIG.GOOGLE_MAPS_API_KEY;
  }

  function hasPlacesKey() {
    const key = placesKey();
    return Boolean(key) && key !== "PASTE_YOUR_KEY_HERE";
  }

  // Round subway line badges (1, A, L ...)
  function makeBullets(routes) {
    const wrap = el("div", "routes");

    routes.forEach(function (route) {
      const bullet = el("span", "bullet", route);
      bullet.style.background = LINE_COLORS[route] || "#808183";

      if (DARK_TEXT_LINES.indexOf(route) !== -1) {
        bullet.style.color = "#2A1B10";
      }

      wrap.appendChild(bullet);
    });

    return wrap;
  }

  /* ----- Drawn icons (no emojis) ----- */

  const ICONS = {
    subway: '<rect x="4" y="3" width="16" height="16" rx="3"/><path d="M4 11h16M12 3v8M8 19l-2 3M16 19l2 3"/>',
    bus: '<path d="M8 6v6M16 6v6M2 12h19.6M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2s-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3"/><circle cx="7" cy="18" r="2"/><circle cx="16" cy="18" r="2"/>',
    train: '<rect x="5" y="2" width="14" height="16" rx="3"/><path d="M5 10h14M9 22l1.5-4M15 22l-1.5-4"/>',
    taxi: '<path d="M10 2h4M5 17h14M6 17v3M18 17v3M4 17v-4l2-5h12l2 5v4"/>',
    walk: '<circle cx="13" cy="4" r="2"/><path d="m9 20 3-6 3 3v4M6 12l3-4 4 1 3 4M9 8l-2 6"/>',
    food: '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2M7 2v20M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>',
    coffee: '<path d="M17 8h1a4 4 0 0 1 0 8h-1M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4ZM6 2v2M10 2v2M14 2v2"/>',
    camera: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3Z"/><circle cx="12" cy="13" r="3"/>',
    park: '<path d="m17 14 3 3.3a1 1 0 0 1-.7 1.7H4.7a1 1 0 0 1-.7-1.7L7 14h-.3a1 1 0 0 1-.7-1.7L9 9h-.2A1 1 0 0 1 8 7.3L12 3l4 4.3a1 1 0 0 1-.8 1.7H15l3 3.3a1 1 0 0 1-.7 1.7ZM12 22v-3"/>',
    museum: '<path d="M3 22h18M5 18h14M6 18v-7M10 18v-7M14 18v-7M18 18v-7M12 2l9 6H3Z"/>',
    bag: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4ZM3 6h18M16 10a4 4 0 0 1-8 0"/>',
    glass: '<path d="M8 22h8M12 11v11M4 3h16l-8 8Z"/>',
    ticket: '<path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2ZM13 5v2M13 17v2M13 11v2"/>',
    star: '<path d="M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.9L12 17.8 5.8 21l1.2-6.9-5-4.9 6.9-1z"/>',
    pin: '<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
    flag: '<path d="M4 22V4M4 4h13l-2 4 2 4H4"/>',
    sparkle: '<path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8ZM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8Z"/>',
    clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    route: '<circle cx="6" cy="19" r="3"/><path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15"/><circle cx="18" cy="5" r="3"/>',
    heart: '<path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7Z"/>',
    check: '<path d="M20 6 9 17l-5-5"/>'
  };

  function icon(name) {
    return '<svg class="i" viewBox="0 0 24 24" aria-hidden="true">' + (ICONS[name] || ICONS.pin) + "</svg>";
  }

  // Which pin style an item uses
  function styleKey(item) {
    if (item.kind && item.kind !== "place" && PIN_STYLES[item.kind]) {
      return item.kind;
    }
    if (item.categoryId && PIN_STYLES[item.categoryId]) {
      return item.categoryId;
    }
    return "place";
  }

  // Small coloured square with a drawn icon (bus, taxi, park, café ...)
  function makeIconBadge(item) {
    const wrap = el("div", "routes");
    const style = PIN_STYLES[styleKey(item)];
    const badge = el("span", "bullet emoji");
    badge.innerHTML = icon(style.icon);
    badge.style.background = style.color;
    badge.title = style.label;

    wrap.appendChild(badge);
    return wrap;
  }

  function makeBadge(item) {
    if (item.kind === "subway" && item.routes.length > 0) {
      return makeBullets(item.routes);
    }
    return makeIconBadge(item);
  }

  /* Map pins: a teardrop in the category colour with the icon inside */

  const pinCache = {};

  function pinImage(key, big) {
    const cacheKey = key + (big ? "-big" : "");
    if (pinCache[cacheKey]) {
      return pinCache[cacheKey];
    }

    const style = PIN_STYLES[key] || PIN_STYLES.place;
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="50" viewBox="0 0 40 50">' +
        '<ellipse cx="20" cy="47" rx="7" ry="2.5" fill="rgba(42,27,16,0.25)"/>' +
        '<path d="M20 46s-15-14.6-15-27a15 15 0 0 1 30 0c0 12.4-15 27-15 27Z" fill="' + style.color + '" stroke="#fff" stroke-width="2.5"/>' +
        '<circle cx="20" cy="19" r="10.5" fill="#fff"/>' +
        '<g transform="translate(12.5 11.5) scale(0.625)" fill="none" stroke="' + style.color + '" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">' +
          (ICONS[style.icon] || ICONS.pin) +
        "</g>" +
      "</svg>";

    const size = big ? 46 : 34;
    const image = {
      url: "data:image/svg+xml;charset=UTF-8," + encodeURIComponent(svg),
      scaledSize: new google.maps.Size(size, size * 1.25),
      anchor: new google.maps.Point(size / 2, size * 1.25 * 0.93)
    };

    pinCache[cacheKey] = image;
    return image;
  }

  // Subway stations are many, so they get a small round dot
  function stationDot(active) {
    const key = active ? "dot-active" : "dot";
    if (pinCache[key]) {
      return pinCache[key];
    }
    const r = active ? 9 : 6;
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + (r * 2 + 4) + '" height="' + (r * 2 + 4) + '">' +
      '<circle cx="' + (r + 2) + '" cy="' + (r + 2) + '" r="' + r + '" fill="' + (active ? "#F2701D" : "#2A1B10") + '" stroke="#fff" stroke-width="2.5"/></svg>';
    pinCache[key] = {
      url: "data:image/svg+xml;charset=UTF-8," + encodeURIComponent(svg),
      anchor: new google.maps.Point(r + 2, r + 2)
    };
    return pinCache[key];
  }

  function adaText(item) {
    if (item.ada === "1") { return "Accessible"; }
    if (item.ada === "2") { return "Partly accessible"; }
    return "";
  }

  // The small grey line under the name
  function metaText(item) {
    const parts = [];

    if (item.typeLabel) {
      parts.push(item.typeLabel);
    }
    if (item.borough) {
      parts.push(BOROUGHS[item.borough] || "");
    }
    if (typeof item.rating === "number") {
      let rating = "★ " + item.rating.toFixed(1);
      if (item.ratingCount) {
        rating += " (" + item.ratingCount.toLocaleString() + ")";
      }
      parts.push(rating);
    }
    if (typeof item.openNow === "boolean") {
      parts.push(item.openNow ? "Open now" : "Closed");
    }
    if (adaText(item)) {
      parts.push(adaText(item));
    }
    if (item.address) {
      // Only the first part of the address, to keep the row short
      parts.push(item.address.split(",").slice(0, 2).join(","));
    }

    return parts.filter(Boolean).join(" · ");
  }


  /* ---------- 4. FAVORITES (saved in this browser) ---------- */

  const favoritesKey = "sojournFavorites_" + user.name.toLowerCase();
  const favCountElement = document.getElementById("favCount");

  function loadFavorites() {
    try {
      return JSON.parse(localStorage.getItem(favoritesKey)) || {};
    } catch (error) {
      return {};
    }
  }

  let favorites = loadFavorites();

  function persistFavorites() {
    try {
      localStorage.setItem(favoritesKey, JSON.stringify(favorites));
    } catch (error) {}

    // Lets the side bar update its "Saved" count
    window.dispatchEvent(new Event("sojourn:favorites"));
  }

  function isFavorite(id) {
    return Boolean(favorites[id]);
  }

  function updateFavoriteCount() {
    favCountElement.textContent = Object.keys(favorites).length;
  }

  function favoritesList() {
    return Object.keys(favorites)
      .map(function (id) { return favorites[id]; })
      .sort(function (a, b) { return a.name.localeCompare(b.name); });
  }

  function toggleFavorite(item) {
    if (favorites[item.id]) {
      delete favorites[item.id];
      toast("Removed from favorites");
    } else {
      favorites[item.id] = {
        id: item.id,
        placeId: item.placeId,
        categoryId: item.categoryId,
        kind: item.kind,
        emoji: item.emoji,
        name: item.name,
        typeLabel: item.typeLabel,
        lat: item.lat,
        lng: item.lng,
        routes: item.routes,
        borough: item.borough,
        ada: item.ada,
        address: item.address,
        rating: item.rating,
        ratingCount: item.ratingCount
      };
      toast("Saved to favorites");
    }

    persistFavorites();
    updateFavoriteCount();

    if (view === "favorites") {
      refreshView(false);
    } else {
      syncStars();
    }
  }

  // Makes every star and save button match the saved list
  function syncStars() {
    Array.from(document.querySelectorAll(".star-btn, .save-btn")).forEach(function (button) {
      const saved = isFavorite(button.dataset.id);
      button.classList.toggle("on", saved);
      button.setAttribute("aria-pressed", saved);

      if (button.classList.contains("save-btn")) {
        button.textContent = saved ? "★ Saved" : "☆ Save to favorites";
      }
    });
  }


  /* ---------- 5. LIST ---------- */

  // Turns one row from the MTA dataset into a simple item
  function normalizeStation(row, index) {
    let lat = parseFloat(row.gtfs_latitude);
    let lng = parseFloat(row.gtfs_longitude);

    // Some versions of the dataset only have a combined location field
    if ((isNaN(lat) || isNaN(lng)) && row.georeference && row.georeference.coordinates) {
      lng = parseFloat(row.georeference.coordinates[0]);
      lat = parseFloat(row.georeference.coordinates[1]);
    }

    return {
      id: "subway:" + (row.gtfs_stop_id || index),
      kind: "subway",
      name: row.stop_name || "Station",
      routes: String(row.daytime_routes || "").trim().split(/\s+/).filter(Boolean),
      borough: row.borough || "",
      ada: String(row.ada || ""),
      address: "",
      lat: lat,
      lng: lng
    };
  }

  function matchesSubway(station) {
    if (boroughFilter !== "all" && station.borough !== boroughFilter) {
      return false;
    }

    if (searchText === "") {
      return true;
    }

    // A search that is exactly a subway line ("L", "A", "7") shows only that line,
    // not every station that has the letter in its name
    const lineQuery = searchText.toUpperCase();

    if (searchText.length <= 3 && LINE_COLORS[lineQuery]) {
      return station.routes.indexOf(lineQuery) !== -1;
    }

    return station.name.toLowerCase().indexOf(searchText.toLowerCase()) !== -1;
  }

  function countLabel(number) {
    let noun;

    if (view === "favorites") {
      noun = MODE_NAMES.favorites;
      return number + " " + noun;
    }

    if (view === "routes") {
      noun = MODE_NAMES.routes;
    } else if (view === "places" || view === "search") {
      noun = MODE_NAMES.place;
    } else if (view === "foryou") {
      noun = MODE_NAMES.foryou;
    } else {
      noun = MODE_NAMES[mode];
    }

    // "1 stations" -> "1 station"
    if (number === 1) {
      noun = noun.replace(/s$/, "");
    }

    return number + " " + noun;
  }

  function renderList() {
    listElement.innerHTML = "";

    if (items.length === 0) {
      listElement.appendChild(el("li", "empty", emptyMessage));
    }

    const fragment = document.createDocumentFragment();

    items.forEach(function (item) {
      const row = el("li", "row" + (item.id === activeId ? " active" : ""));
      row.dataset.id = item.id;

      // Main clickable area
      const main = el("button", "station");
      main.type = "button";

      const text = el("div", "s-text");
      text.appendChild(el("div", "s-name", item.name));
      text.appendChild(el("div", "s-meta", metaText(item)));

      main.appendChild(makeBadge(item));
      main.appendChild(text);

      const distance = displayDistance(item);
      if (distance !== null) {
        const walking = view === "transit" && mode === "walking";
        main.appendChild(el("span", "s-dist", walking ? Math.max(1, Math.round(distance * 1609 / WALK_METERS_PER_MINUTE)) + " min" : formatDistance(distance)));
      }

      main.addEventListener("click", function () {
        selectItem(item, true);

        // Google places have a details panel
        if (item.placeId) {
          openDetails(item);
        }
      });

      // Star button
      const star = el("button", "star-btn" + (isFavorite(item.id) ? " on" : ""));
      star.type = "button";
      star.dataset.id = item.id;
      star.setAttribute("aria-label", "Save " + item.name + " to favorites");
      star.setAttribute("aria-pressed", isFavorite(item.id));
      star.innerHTML = STAR_SVG;

      star.addEventListener("click", function () {
        toggleFavorite(item);
      });

      row.appendChild(main);
      row.appendChild(star);
      fragment.appendChild(row);
    });

    listElement.appendChild(fragment);
    countElement.textContent = countLabel(items.length);
  }

  function selectItem(item, fromList) {
    activeId = item.id;
    clearOtherDirections(item);

    Array.from(listElement.querySelectorAll(".row")).forEach(function (row) {
      row.classList.toggle("active", row.dataset.id === item.id);
    });

    if (!map) {
      return;
    }

    const marker = getMarker(item);
    shownMarkers.forEach(function (other) { other.setZIndex(null); });
    Object.keys(markerCache).forEach(function (id) {
      const cached = items.filter(function (x) { return x.id === id; })[0];
      if (cached && markerCache[id].getMap()) { markerCache[id].setIcon(iconFor(cached)); }
    });
    marker.setIcon(iconFor(item));
    marker.setZIndex(900);

    map.panTo({ lat: item.lat, lng: item.lng });
    if (fromList) {
      map.setZoom(15);
    }

    infoWindow.setContent(buildInfo(item));
    infoWindow.open(map, marker);

    // On phones the map is above the list, so go back up to see it
    if (window.innerWidth <= 860) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  // The small card that opens on the map. Kept short so it never
  // needs scrolling: name, one line of facts, two buttons.
  function buildInfo(item) {
    const box = el("div", "info");

    const head = el("div", "info-head");
    head.appendChild(makeBadge(item));
    const text = el("div", "info-text");
    text.appendChild(el("b", "", item.name));
    const line = metaText(item);
    if (line) {
      text.appendChild(el("small", "", line));
    }
    head.appendChild(text);
    box.appendChild(head);

    const buttons = el("div", "info-buttons");

    const details = el("button", "info-btn", "View details");
    details.type = "button";
    details.addEventListener("click", function () {
      openDetails(item);
    });

    const save = el("button", "info-btn save" + (isFavorite(item.id) ? " on" : ""));
    save.type = "button";
    save.dataset.id = item.id;
    save.innerHTML = STAR_SVG;
    save.appendChild(document.createTextNode(isFavorite(item.id) ? "Saved" : "Save"));
    save.addEventListener("click", function () {
      toggleFavorite(item);
      save.classList.toggle("on", isFavorite(item.id));
      save.lastChild.textContent = isFavorite(item.id) ? "Saved" : "Save";
    });

    buttons.appendChild(details);
    buttons.appendChild(save);
    box.appendChild(buttons);

    return box;
  }


  /* ---------- 6. GOOGLE MAP ---------- */

  const mapMessage = document.getElementById("mapMessage");
  const mapMessageText = document.getElementById("mapMessageText");

  function showMapMessage(text) {
    mapMessageText.textContent = text;
    mapMessage.hidden = false;
  }

  /* Sojourn's own map look: a warm paper city map. No shops, no
     Google place icons, no transit lines, quiet labels. Only the pins
     Sojourn adds are shown, so it does not look like Google Maps. */
  const MAP_STYLE = [
    { elementType: "geometry", stylers: [{ color: "#FBF3EA" }] },
    { elementType: "labels.text.fill", stylers: [{ color: "#9A8576" }] },
    { elementType: "labels.text.stroke", stylers: [{ color: "#FBF3EA" }, { weight: 3 }] },
    { elementType: "labels.icon", stylers: [{ visibility: "off" }] },
    { featureType: "administrative", elementType: "geometry", stylers: [{ visibility: "off" }] },
    { featureType: "administrative.neighborhood", elementType: "labels.text.fill", stylers: [{ color: "#C08A62" }] },
    { featureType: "landscape.man_made", elementType: "geometry", stylers: [{ color: "#F5EADF" }] },
    { featureType: "poi", stylers: [{ visibility: "off" }] },
    { featureType: "poi.park", elementType: "geometry", stylers: [{ visibility: "on" }, { color: "#E3EDD5" }] },
    { featureType: "road", elementType: "geometry", stylers: [{ color: "#FFFFFF" }] },
    { featureType: "road", elementType: "geometry.stroke", stylers: [{ color: "#F0E2D3" }] },
    { featureType: "road.highway", elementType: "geometry", stylers: [{ color: "#FFE1C4" }] },
    { featureType: "road.highway", elementType: "labels", stylers: [{ visibility: "off" }] },
    { featureType: "road.local", elementType: "labels", stylers: [{ visibility: "off" }] },
    { featureType: "transit", stylers: [{ visibility: "off" }] },
    { featureType: "water", elementType: "geometry", stylers: [{ color: "#CDE2EA" }] },
    { featureType: "water", elementType: "labels.text.fill", stylers: [{ color: "#86A3AE" }] }
  ];

  // The same map at night (Settings > Map look > Night)
  const MAP_STYLE_NIGHT = [
    { elementType: "geometry", stylers: [{ color: "#2B2420" }] },
    { elementType: "labels.text.fill", stylers: [{ color: "#BFA896" }] },
    { elementType: "labels.text.stroke", stylers: [{ color: "#2B2420" }, { weight: 3 }] },
    { elementType: "labels.icon", stylers: [{ visibility: "off" }] },
    { featureType: "administrative", elementType: "geometry", stylers: [{ visibility: "off" }] },
    { featureType: "landscape.man_made", elementType: "geometry", stylers: [{ color: "#332A24" }] },
    { featureType: "poi", stylers: [{ visibility: "off" }] },
    { featureType: "poi.park", elementType: "geometry", stylers: [{ visibility: "on" }, { color: "#2F3A2C" }] },
    { featureType: "road", elementType: "geometry", stylers: [{ color: "#4A3D34" }] },
    { featureType: "road", elementType: "geometry.stroke", stylers: [{ color: "#3A2F28" }] },
    { featureType: "road.highway", elementType: "geometry", stylers: [{ color: "#6B4A33" }] },
    { featureType: "road.highway", elementType: "labels", stylers: [{ visibility: "off" }] },
    { featureType: "road.local", elementType: "labels", stylers: [{ visibility: "off" }] },
    { featureType: "transit", stylers: [{ visibility: "off" }] },
    { featureType: "water", elementType: "geometry", stylers: [{ color: "#1E2B33" }] },
    { featureType: "water", elementType: "labels.text.fill", stylers: [{ color: "#6C8794" }] }
  ];

  function currentMapStyle() {
    return appSettings().mapLook === "night" ? MAP_STYLE_NIGHT : MAP_STYLE;
  }

  // Google calls this function when its code has loaded
  window.initSojournMap = function () {
    document.querySelector(".map-card").classList.toggle("night", appSettings().mapLook === "night");

    map = new google.maps.Map(document.getElementById("map"), {
      center: { lat: 40.73, lng: -73.97 },
      zoom: 11,
      styles: currentMapStyle(),
      disableDefaultUI: true,
      zoomControl: true,
      zoomControlOptions: { position: google.maps.ControlPosition.RIGHT_CENTER },
      clickableIcons: false,
      keyboardShortcuts: false,
      gestureHandling: "greedy"
    });

    infoWindow = new google.maps.InfoWindow({ maxWidth: 300 });

    // Closing the little card with X also removes the directions to that place
    infoWindow.addListener && infoWindow.addListener("closeclick", function () {
      if (directionsFor) {
        clearRoute();
        closeDetails();
      }
    });

    // After the person drags the map, offer to search the new area
    map.addListener("dragend", function () {
      if (needsNearbySearch()) {
        searchAreaButton.hidden = false;
      }
    });

    // Tapping the map adds a stop while someone builds a route to share
    map.addListener("click", function (event) {
      if (pickOnMap && event.latLng) {
        addPickedStop(event.latLng.lat(), event.latLng.lng());
      }
    });

    startFromLink();
  };

  // Google calls this when the key is wrong, restricted or billing is off
  window.gm_authFailure = function () {
    showMapMessage("Google did not accept the map key. Check the key in config.js, that the Maps JavaScript API is enabled, and that billing is on.");
  };

  function loadGoogleMaps() {
    const key = SOJOURN_CONFIG.GOOGLE_MAPS_API_KEY;

    if (!key || key === "PASTE_YOUR_KEY_HERE") {
      showMapMessage("Add your Google Maps key in config.js to see the map. The station list still works.");
      return;
    }

    const script = document.createElement("script");
    script.src = "https://maps.googleapis.com/maps/api/js?key=" + encodeURIComponent(key) +
                 "&callback=initSojournMap&v=weekly";
    script.async = true;
    script.onerror = function () {
      showMapMessage("The map could not be loaded. Check your internet connection.");
    };
    document.head.appendChild(script);
  }

  function iconFor(item) {
    const active = item.id === activeId;

    // Saved places are gold star pins on the Saved tab
    if (view === "favorites") {
      return pinImage("saved", active);
    }
    if (item.kind === "subway") {
      return stationDot(active);
    }
    return pinImage(styleKey(item), active);
  }

  // The small key in the corner of the map, for the pins on screen now
  function renderLegend(list) {
    const legend = document.getElementById("legend");
    legend.innerHTML = "";

    const keys = [];
    list.forEach(function (item) {
      const key = view === "favorites" ? "saved" : styleKey(item);
      if (keys.indexOf(key) === -1) { keys.push(key); }
    });

    keys.slice(0, 6).forEach(function (key) {
      const style = PIN_STYLES[key];
      const chip = el("span", "legend-item");
      const dot = el("i");
      dot.style.background = style.color;
      dot.innerHTML = icon(style.icon);
      chip.appendChild(dot);
      chip.appendChild(document.createTextNode(style.label));
      legend.appendChild(chip);
    });

    legend.hidden = keys.length === 0;
  }

  function getMarker(item) {
    let marker = markerCache[item.id];

    if (!marker) {
      marker = new google.maps.Marker({
        position: { lat: item.lat, lng: item.lng },
        title: item.name,
        icon: iconFor(item)
      });

      marker.addListener("click", function () {
        if (item.route) {
          openRoute(item.route);
        } else {
          selectItem(item, false);
        }
      });

      markerCache[item.id] = marker;
    }

    return marker;
  }

  // Shows only the markers for what is in the list
  function showOnMap(list) {
    if (!map) {
      return;
    }

    shownMarkers.forEach(function (marker) {
      marker.setMap(null);
    });
    shownMarkers = [];

    list.forEach(function (item) {
      const marker = getMarker(item);
      marker.setIcon(iconFor(item));
      marker.setZIndex(item.id === activeId ? 900 : null);
      marker.setMap(map);
      shownMarkers.push(marker);
    });

    renderLegend(list);
  }

  // Zooms the map so everything in the list is in view
  function fitMapToItems(list) {
    if (!map || list.length === 0) {
      return;
    }

    if (list.length === 1) {
      map.setCenter({ lat: list[0].lat, lng: list[0].lng });
      map.setZoom(15);
      return;
    }

    const bounds = new google.maps.LatLngBounds();
    list.forEach(function (item) {
      bounds.extend({ lat: item.lat, lng: item.lng });
    });

    map.fitBounds(bounds, 40);
  }


  /* ---------- 7. GOOGLE PLACES (SEARCH, RECOMMENDATIONS) ---------- */

  // Bus, train, tram, the Places tab and For you need a Google search
  function needsNearbySearch() {
    return view === "places" || view === "foryou" || (view === "transit" && mode !== "subway");
  }

  // How far to search, based on how much of the map is visible
  function searchRadius(center) {
    const bounds = map.getBounds();

    if (!bounds) {
      return 1500;
    }

    const corner = bounds.getNorthEast();
    const miles = distanceMiles(center.lat, center.lng, corner.lat(), corner.lng());
    const meters = miles * 1609 * 0.7;

    return Math.min(Math.max(meters, 400), 5000);
  }

  // Where to search: the spot given, or the middle of the map
  function searchCenter(centerOverride) {
    if (centerOverride) {
      return centerOverride;
    }

    const mapCenter = map.getCenter();
    return { lat: mapCenter.lat(), lng: mapCenter.lng() };
  }

  // Reads the error Google sends back, so the message is useful
  async function readGoogleError(response) {
    let text = "Google answered with error " + response.status + ".";

    try {
      const body = await response.json();
      if (body.error && body.error.message) {
        text = body.error.message;
      }
    } catch (error) {}

    return text;
  }

  // One request to the Places API (New): nearby search
  async function placesNearby(types, center, radius, maxResults, rank) {
    const response = await fetch(PLACES_BASE + "places:searchNearby", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": placesKey(),
        "X-Goog-FieldMask": NEARBY_FIELDS
      },
      body: JSON.stringify({
        includedTypes: types,
        maxResultCount: maxResults,
        rankPreference: rank || "DISTANCE",
        locationRestriction: {
          circle: {
            center: { latitude: center.lat, longitude: center.lng },
            radius: radius
          }
        }
      })
    });

    if (!response.ok) {
      throw new Error(await readGoogleError(response));
    }

    const data = await response.json();
    return data.places || [];
  }

  /* Search any place in New York by name: a restaurant, a museum,
     a street or a whole neighbourhood like SoHo */
  let searchQuery = "";
  let viewBeforeSearch = "places";

  async function searchAnyPlace(query) {
    const c = map.getCenter();
    const center = { lat: c.lat(), lng: c.lng() };
    const response = await fetch(PLACES_BASE + "places:searchText", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Goog-Api-Key": placesKey(), "X-Goog-FieldMask": NEARBY_FIELDS },
      body: JSON.stringify({
        textQuery: query,
        maxResultCount: 20,
        locationBias: { circle: { center: { latitude: center.lat, longitude: center.lng }, radius: 30000 } }
      })
    });
    if (!response.ok) {
      throw new Error(await readGoogleError(response));
    }
    const places = ((await response.json()).places || []).filter(function (p) {
      return p.location && inNewYork(p.location.latitude, p.location.longitude);
    });
    return places.map(function (place) { return normalizePlace(place, "place", "", undefined, center); });
  }

  const placeSearchInput = document.getElementById("placeSearch");

  document.getElementById("placeSearchForm").addEventListener("submit", function (event) {
    event.preventDefault();
    const query = placeSearchInput.value.trim();
    if (query.length < 2) {
      placeSearchInput.focus();
      return;
    }
    searchQuery = query;
    if (view !== "search") { viewBeforeSearch = view; }
    document.getElementById("searchSummary").textContent = "Searching for \u201c" + query + "\u201d…";
    setView("search");
    placeSearchInput.blur();
  });

  document.getElementById("clearSearch").addEventListener("click", function () {
    placeSearchInput.value = "";
    searchQuery = "";
    setView(viewBeforeSearch);
  });

  // Turns a Google place into the simple item the list uses
  function normalizePlace(place, kind, emoji, categoryId, center) {
    const lat = place.location.latitude;
    if (!categoryId && kind === "place") {
      categoryId = TYPE_TO_CATEGORY[place.primaryType] || "attractions";
    }
    const lng = place.location.longitude;
    const hours = place.currentOpeningHours;

    return {
      id: "g:" + place.id,
      placeId: place.id,
      kind: kind,
      emoji: emoji,
      categoryId: categoryId,
      name: (place.displayName && place.displayName.text) || "Place",
      typeLabel: (place.primaryTypeDisplayName && place.primaryTypeDisplayName.text) || "",
      routes: [],
      borough: "",
      ada: "",
      address: place.formattedAddress || "",
      rating: typeof place.rating === "number" ? place.rating : undefined,
      ratingCount: place.userRatingCount,
      priceLevel: place.priceLevel,
      openNow: hours && typeof hours.openNow === "boolean" ? hours.openNow : undefined,
      lat: lat,
      lng: lng,
      searchDistance: distanceMiles(center.lat, center.lng, lat, lng)
    };
  }

  async function searchCategory(cat, center, radius, maxResults) {
    const places = await placesNearby(cat.types, center, radius, maxResults);

    return places.map(function (place) {
      return normalizePlace(place, "place", cat.emoji, cat.id, center);
    });
  }

  // Bus, train, tram or the chosen place category around the map
  async function loadNearby(centerOverride) {
    const center = searchCenter(centerOverride);
    const radius = centerOverride ? 1200 : searchRadius(center);

    if (view === "places") {
      return searchCategory(category, center, radius, 20);
    }

    // Walking: popular places inside the walking circle, closest first
    if (mode === "walking") {
      const from = userPosition ? { lat: userPosition.lat, lng: userPosition.lng } : searchCenter();
      const walkRadius = walkMinutes * WALK_METERS_PER_MINUTE;
      drawWalkCircle(from, walkRadius);

      const walkPlaces = await placesNearby(WALK_TYPES, from, walkRadius, 20, "POPULARITY");
      return walkPlaces
        .map(function (place) { return normalizePlace(place, "place", "", undefined, from); })
        .sort(function (a, b) { return a.searchDistance - b.searchDistance; });
    }

    const places = await placesNearby(MODE_TYPES[mode], center, radius, 20);

    return places.map(function (place) {
      return normalizePlace(place, mode, "", undefined, center);
    });
  }

  // The circle that shows how far you can walk
  function drawWalkCircle(center, radius) {
    removeWalkCircle();
    walkCircle = new google.maps.Circle({
      map: map,
      center: center,
      radius: radius,
      clickable: false,
      strokeColor: "#F2701D",
      strokeOpacity: 0.7,
      strokeWeight: 2,
      fillColor: "#FF8A3D",
      fillOpacity: 0.08
    });
    map.fitBounds(walkCircle.getBounds(), 30);
  }

  function removeWalkCircle() {
    if (walkCircle) {
      walkCircle.setMap(null);
      walkCircle = null;
    }
  }

  function findCategory(id) {
    return PLACE_CATEGORIES.filter(function (cat) { return cat.id === id; })[0];
  }

  // Categories that match the interests saved on the home page
  function readInterestCategories() {
    try {
      const profile = JSON.parse(localStorage.getItem("sojournProfile_" + user.name.toLowerCase())) || {};
      return (profile.interests || [])
        .map(function (id) { return INTEREST_CATEGORIES[id]; })
        .filter(function (id) { return Boolean(id) && Boolean(findCategory(id)); });
    } catch (error) {
      return [];
    }
  }

  // "For you": places that match the interests chosen in Settings (or on
  // the home page). Saved places add a small boost to their categories.
  let foryouFilter = "all";
  let foryouMiles = 5;

  Array.from(document.querySelectorAll("#foryouRadius .filter")).forEach(function (chip) {
    chip.addEventListener("click", function () {
      foryouMiles = parseInt(chip.dataset.miles, 10);
      Array.from(document.querySelectorAll("#foryouRadius .filter")).forEach(function (other) {
        other.classList.toggle("active", other === chip);
      });
      refreshView(false);
    });
  });

  function renderForyouChips(ids) {
    const box = document.getElementById("foryouChips");
    box.innerHTML = "";
    if (ids.length < 2) { return; }

    if (foryouFilter !== "all" && ids.indexOf(foryouFilter) === -1) { foryouFilter = "all"; }

    [["all", "All picks"]].concat(ids.map(function (id) { return [id, findCategory(id).label]; })).forEach(function (pair) {
      const chip = el("button", "filter icon-chip" + (foryouFilter === pair[0] ? " active" : ""));
      chip.type = "button";
      if (PIN_STYLES[pair[0]]) {
        chip.innerHTML = icon(PIN_STYLES[pair[0]].icon);
      }
      chip.appendChild(document.createTextNode(pair[1]));
      chip.addEventListener("click", function () {
        foryouFilter = pair[0];
        refreshView(true);
      });
      box.appendChild(chip);
    });
  }

  async function loadRecommendations(centerOverride) {
    // Around the person (or Times Square as an example), within 1, 3 or 5 miles
    const origin = centerOverride
      ? { lat: centerOverride.lat, lng: centerOverride.lng, label: "this part of the map" }
      : startPoint();
    const center = { lat: origin.lat, lng: origin.lng };
    const radius = Math.round(foryouMiles * 1609);
    drawWalkCircle(center, radius);

    // How many favorites does the person have in each category?
    const counts = {};
    Object.keys(favorites).forEach(function (id) {
      const categoryId = favorites[id].categoryId;
      if (categoryId) {
        counts[categoryId] = (counts[categoryId] || 0) + 1;
      }
    });

    let ids = readInterestCategories();
    let reason;

    if (ids.length > 0) {
      reason = "Picked for your interests: " + ids.map(function (id) { return findCategory(id).label.toLowerCase(); }).join(", ") + ".";
    } else {
      // No interests chosen yet: use what the person saved, or popular picks
      ids = Object.keys(counts)
        .filter(function (id) { return Boolean(findCategory(id)); })
        .sort(function (a, b) { return counts[b] - counts[a]; })
        .slice(0, 3);
      reason = ids.length > 0
        ? "Picked because you saved " + ids.map(function (id) { return findCategory(id).label.toLowerCase(); }).join(", ") + ". Choose your interests for better picks."
        : "Popular places around here. Choose your interests and these picks will follow them.";
      if (ids.length === 0) {
        ids = ["attractions", "restaurants", "parks"];
      }
    }

    renderForyouChips(ids);
    const around = origin.label === "your location" ? "of you"
      : origin.label === "this part of the map" ? "of the map centre"
      : "of Times Square (an example: press Near me to use where you are)";
    document.getElementById("foryouHint").textContent = reason + " Within " + foryouMiles + (foryouMiles === 1 ? " mile " : " miles ") + around + ".";

    // One interest chosen with the chips: show more of just that one
    const searchIds = foryouFilter !== "all" && ids.indexOf(foryouFilter) !== -1 ? [foryouFilter] : ids;
    const perCategory = searchIds.length === 1 ? 20 : Math.min(20, Math.max(5, Math.ceil(24 / searchIds.length) + 2));

    const lists = await Promise.all(searchIds.map(function (id) {
      return searchCategory(findCategory(id), center, radius, perCategory).catch(function () { return []; });
    }));

    // Score each list: good rating, many reviews, open now, close by
    const seen = {};
    const ranked = lists.map(function (list) {
      return list.filter(function (item) {
        if (seen[item.id] || isFavorite(item.id)) { return false; }
        seen[item.id] = true;
        return true;
      }).map(function (item) {
        const rating = typeof item.rating === "number" ? item.rating : 3.5;
        const volume = Math.log10((item.ratingCount || 0) + 10);
        const liked = 1 + 0.15 * (counts[item.categoryId] || 0);
        let score = rating * volume * liked;
        if (item.openNow === false) { score = score * 0.7; }
        item.score = score - item.searchDistance * 0.4;
        return item;
      }).sort(function (a, b) { return b.score - a.score; });
    });

    // Take turns between the interests, so one kind of place
    // (for example landmarks) does not fill the whole list
    const picks = [];
    const limit = searchIds.length === 1 ? 20 : 24;
    for (let round = 0; picks.length < limit; round++) {
      let added = false;
      ranked.forEach(function (list) {
        if (list[round] && picks.length < limit) {
          picks.push(list[round]);
          added = true;
        }
      });
      if (!added) { break; }
    }

    return picks;
  }

  document.getElementById("foryouEdit").addEventListener("click", function () {
    if (window.SojournShell) { window.SojournShell.openSettings(); }
  });

  // "Open now" and "Top rated first" work on the results already loaded
  function applyPlaceFilters(list) {
    let result = list.slice();

    if (onlyOpen) {
      result = result.filter(function (item) { return item.openNow === true; });
    }

    if (topRatedFirst) {
      result.sort(function (a, b) { return (b.rating || 0) - (a.rating || 0); });
    }

    return result;
  }


  /* ---------- 8. PLACE DETAILS PANEL ---------- */

  const layout = document.getElementById("layout");
  const exploreLabel = document.getElementById("exploreLabel");
  const detailsPanel = document.getElementById("details");
  const detailsBody = document.getElementById("detailsBody");

  async function fetchPlaceDetails(placeId) {
    if (detailsCache[placeId]) {
      return detailsCache[placeId];
    }

    const response = await fetch(PLACES_BASE + "places/" + encodeURIComponent(placeId), {
      headers: {
        "X-Goog-Api-Key": placesKey(),
        "X-Goog-FieldMask": DETAIL_FIELDS
      }
    });

    if (!response.ok) {
      throw new Error(await readGoogleError(response));
    }

    const data = await response.json();
    detailsCache[placeId] = data;
    return data;
  }

  // Only allow normal web links
  function safeLink(url) {
    return typeof url === "string" && /^https?:\/\//i.test(url);
  }

  function makeLink(text, url, className) {
    const link = el("a", className || "action-link", text);
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    return link;
  }

  function makeFact(label, valueNode) {
    const row = el("div", "fact");
    row.appendChild(el("span", "fact-label", label));
    row.appendChild(valueNode);
    return row;
  }

  function renderDetails(item, data, errorText) {
    const d = data || {};
    detailsBody.innerHTML = "";

    // Photo (Google asks us to credit the photographer)
    if (d.photos && d.photos.length > 0) {
      const photo = d.photos[0];
      const figure = el("figure", "details-photo");

      const image = el("img");
      image.alt = item.name;
      image.src = PLACES_BASE + photo.name + "/media?maxHeightPx=420&maxWidthPx=840&key=" +
                  encodeURIComponent(placesKey());
      figure.appendChild(image);

      const author = photo.authorAttributions && photo.authorAttributions[0];
      if (author && author.displayName) {
        figure.appendChild(el("figcaption", "", "Photo: " + author.displayName));
      }

      detailsBody.appendChild(figure);
    }

    // Name and type
    detailsBody.appendChild(el("h2", "details-title", item.name));

    const typeLabel = (d.primaryTypeDisplayName && d.primaryTypeDisplayName.text) || item.typeLabel || "";
    const price = PRICE_LABELS[d.priceLevel || item.priceLevel] || "";
    const subtitle = [typeLabel, price].filter(Boolean).join(" · ");
    if (subtitle) {
      detailsBody.appendChild(el("p", "details-sub", subtitle));
    }

    // Subway lines
    if (item.kind === "subway" && item.routes.length > 0) {
      detailsBody.appendChild(makeBullets(item.routes));
      const info = [BOROUGHS[item.borough] || "", adaText(item)].filter(Boolean).join(" · ");
      if (info) {
        detailsBody.appendChild(el("p", "details-sub", info));
      }
    }

    // Rating and open / closed
    const rating = typeof d.rating === "number" ? d.rating : item.rating;
    const ratingCount = d.userRatingCount || item.ratingCount;
    const hours = d.currentOpeningHours;
    const openNow = hours && typeof hours.openNow === "boolean" ? hours.openNow : item.openNow;

    const statusRow = el("div", "details-status");

    if (typeof rating === "number") {
      let ratingText = "★ " + rating.toFixed(1);
      if (ratingCount) {
        ratingText += " · " + ratingCount.toLocaleString() + " reviews";
      }
      statusRow.appendChild(el("span", "rating-pill", ratingText));
    }

    if (typeof openNow === "boolean") {
      statusRow.appendChild(el("span", openNow ? "open-pill" : "closed-pill", openNow ? "Open now" : "Closed now"));
    }

    if (statusRow.children.length > 0) {
      detailsBody.appendChild(statusRow);
    }

    // Short description from Google
    if (d.editorialSummary && d.editorialSummary.text) {
      detailsBody.appendChild(el("p", "details-summary", d.editorialSummary.text));
    }

    // Address, phone, website
    const facts = el("div", "facts");
    const address = d.formattedAddress || item.address;

    if (address) {
      facts.appendChild(makeFact("Address", el("span", "", address)));
    }

    if (d.nationalPhoneNumber) {
      const phone = el("a", "", d.nationalPhoneNumber);
      phone.href = "tel:" + d.nationalPhoneNumber.replace(/[^0-9+]/g, "");
      facts.appendChild(makeFact("Phone", phone));
    }

    if (safeLink(d.websiteUri)) {
      const site = makeLink(d.websiteUri.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, ""), d.websiteUri, "");
      facts.appendChild(makeFact("Website", site));
    }

    if (facts.children.length > 0) {
      detailsBody.appendChild(facts);
    }

    // Opening hours for each day (today is highlighted)
    const weekHours = (d.regularOpeningHours && d.regularOpeningHours.weekdayDescriptions) ||
                      (hours && hours.weekdayDescriptions);

    if (weekHours && weekHours.length > 0) {
      detailsBody.appendChild(el("h3", "details-heading", "Opening hours"));

      const list = el("ul", "hours");
      const todayIndex = (new Date().getDay() + 6) % 7;   // Google starts the week on Monday

      weekHours.forEach(function (line, index) {
        list.appendChild(el("li", index === todayIndex ? "today" : "", line));
      });

      detailsBody.appendChild(list);
    }

    // Buttons
    const actions = el("div", "details-actions");

    const save = el("button", "save-btn big" + (isFavorite(item.id) ? " on" : ""));
    save.type = "button";
    save.dataset.id = item.id;
    save.textContent = isFavorite(item.id) ? "★ Saved" : "☆ Save to favorites";
    save.addEventListener("click", function () {
      toggleFavorite(item);
    });
    actions.appendChild(save);

    detailsBody.appendChild(actions);

    detailsBody.appendChild(el("h3", "details-heading", "Get directions"));
    detailsBody.appendChild(directionsBlock(item));

    // A place opened from the Saved tab: a suggested walk from it here,
    // and the good spots around it as pins on the map
    if (view === "favorites" && isFavorite(item.id) && typeof item.lat === "number" && map && hasPlacesKey()) {
      detailsBody.appendChild(aroundBlock(item));
    }

    if (errorText) {
      detailsBody.appendChild(el("p", "details-error", "Could not load all details: " + errorText));
    }
  }

  /* ---------- 8b. IDEAS AROUND A PLACE ----------
     For a saved place: "A short walk from SoHo": a coffee, a sight and
     somewhere to eat close by, in walking order, that can be drawn on
     the map or followed stop by stop. Below it, more spots nearby. */

  const AROUND_GROUPS = [
    { id: "coffee", label: "Coffee", icon: "coffee", types: ["cafe", "coffee_shop"], radius: 700 },
    { id: "sights", label: "Things to see", icon: "camera", types: ["tourist_attraction", "museum", "art_gallery"], radius: 1300 },
    { id: "food", label: "Food", icon: "food", types: ["restaurant"], radius: 800 },
    { id: "parks", label: "Parks", icon: "park", types: ["park"], radius: 1300 },
    { id: "shops", label: "Shops", icon: "bag", types: ["clothing_store", "book_store", "gift_shop", "shopping_mall"], radius: 800 }
  ];

  const aroundCache = {};

  function aroundIdeas(item) {
    if (aroundCache[item.id]) { return aroundCache[item.id]; }
    const center = { lat: item.lat, lng: item.lng };

    aroundCache[item.id] = Promise.all(AROUND_GROUPS.map(function (group) {
      return placesNearby(group.types, center, group.radius, 10, "POPULARITY")
        .then(function (places) {
          return places
            .map(function (p) { return normalizePlace(p, "place", "", undefined, center); })
            .filter(function (p) { return p.placeId !== item.placeId && p.searchDistance > 0.03; })
            .map(function (p) {
              const rating = typeof p.rating === "number" ? p.rating : 3.9;
              p.score = rating * Math.log10((p.ratingCount || 0) + 10) - p.searchDistance * 3 - ((p.ratingCount || 0) < 30 ? 2 : 0);
              return p;
            })
            .sort(function (a, b) { return b.score - a.score; });
        })
        .catch(function () { return []; });
    })).then(function (lists) {
      const result = {};
      AROUND_GROUPS.forEach(function (group, i) { result[group.id] = lists[i]; });
      return result;
    });

    // If it failed, let the next opening try again
    aroundCache[item.id].catch(function () { delete aroundCache[item.id]; });
    return aroundCache[item.id];
  }

  function walkMinutesBetween(a, b) {
    return Math.max(1, Math.round(distanceMiles(a.lat, a.lng, b.lat, b.lng) * 1.25 * 20));
  }

  // Coffee first, then something to see, then food (or a park), always
  // going to the closest next stop so the walk does not zigzag
  function aroundWalk(item, ideas) {
    const picks = [];
    const used = {};
    ["coffee", "sights", "food"].forEach(function (id) {
      const list = (ideas[id] && ideas[id].length ? ideas[id] : ideas.parks || []).filter(function (p) { return !used[p.placeId]; });
      if (list[0]) {
        picks.push(Object.assign({ group: id }, list[0]));
        used[list[0].placeId] = true;
      }
    });

    const ordered = [];
    let here = item;
    while (picks.length) {
      picks.sort(function (a, b) {
        return distanceMiles(here.lat, here.lng, a.lat, a.lng) - distanceMiles(here.lat, here.lng, b.lat, b.lng);
      });
      here = picks.shift();
      ordered.push(here);
    }
    return ordered;
  }

  function aroundRoute(item, walk) {
    return {
      id: "around-" + item.id,
      title: "A short walk from " + item.name,
      author: shortName(),
      time: new Date().getHours() < 12 ? "Morning" : new Date().getHours() < 17 ? "Afternoon" : "Evening",
      tip: "Suggested by Sojourn around a place you saved.",
      walked: 0,
      stops: [{ name: item.name, lat: item.lat, lng: item.lng, placeId: item.placeId || null }].concat(walk.map(function (p) {
        return { name: p.name, lat: p.lat, lng: p.lng, placeId: p.placeId, via: "walk" };
      }))
    };
  }

  /* Pins for the good spots around a saved place: coffee, sights, food,
     parks and shops, drawn around its pin on the map. Tapping one opens
     its little card. They go away when the details panel closes. */
  let aroundMarkers = [];
  let aroundPinsFor = null;

  function clearAroundPins() {
    aroundMarkers.forEach(function (marker) { marker.setMap(null); });
    aroundMarkers = [];
    aroundPinsFor = null;
  }

  function drawAroundPins(item, ideas, walk) {
    if (!map) { return; }
    const firstTime = aroundPinsFor !== item.id;
    clearAroundPins();
    aroundPinsFor = item.id;

    const onWalk = {};
    walk.forEach(function (p) { onWalk[p.placeId] = true; });
    const shown = {};
    const points = [{ lat: item.lat, lng: item.lng }];

    AROUND_GROUPS.forEach(function (group) {
      (ideas[group.id] || []).slice(0, 4).forEach(function (p) {
        if (shown[p.placeId]) { return; }
        shown[p.placeId] = true;
        p.aroundOf = item.id;
        if (!p.categoryId) { p.categoryId = TYPE_TO_CATEGORY[p.primaryType] || "attractions"; }

        const marker = new google.maps.Marker({
          map: map,
          position: { lat: p.lat, lng: p.lng },
          title: p.name,
          zIndex: onWalk[p.placeId] ? 940 : 930,
          icon: pinImage(styleKey(p), Boolean(onWalk[p.placeId]))
        });
        marker.addListener("click", function () {
          if (!infoWindow) { return; }
          infoWindow.setContent(buildInfo(p));
          infoWindow.open(map, marker);
        });
        aroundMarkers.push(marker);
        points.push({ lat: p.lat, lng: p.lng });
      });
    });

    // Show the saved place with everything around it, once
    if (firstTime && points.length > 1) {
      fitMapToItems(points);
    }
  }

  // Side panel: only the suggested walk. The other spots are pins on the map.
  function aroundBlock(item) {
    const box = el("section", "around");
    const content = el("div", "around-content");
    box.appendChild(content);
    content.appendChild(el("p", "details-loading", "Finding a short walk around " + item.name + "…"));

    aroundIdeas(item).then(function (ideas) {
      if (currentDetailsId !== item.id) { return; }
      content.innerHTML = "";
      const walk = aroundWalk(item, ideas);
      drawAroundPins(item, ideas, walk);

      if (walk.length === 0) {
        content.appendChild(el("p", "muted-line", "Sojourn could not find good spots close to this place."));
        return;
      }

      const route = aroundRoute(item, walk);
      const total = walk.reduce(function (sum, p, i) { return sum + walkMinutesBetween(i === 0 ? item : walk[i - 1], p); }, 0);

      const card = el("div", "around-walk");
      const title = el("div", "around-walk-title");
      title.innerHTML = icon("sparkle");
      const titleText = el("div");
      titleText.appendChild(el("strong", "", "Suggested walk from " + item.name));
      titleText.appendChild(el("span", "", (walk.length + 1) + " stops, about " + total + " min of walking. More spots nearby are pinned on the map."));
      title.appendChild(titleText);
      card.appendChild(title);

      const steps = el("ol", "around-steps");
      const first = el("li", "start");
      first.appendChild(el("span", "around-num", "1"));
      const firstText = el("div");
      firstText.appendChild(el("b", "", item.name));
      firstText.appendChild(el("small", "", "Your saved place"));
      first.appendChild(firstText);
      steps.appendChild(first);

      walk.forEach(function (p, i) {
        const leg = el("li", "around-leg");
        leg.innerHTML = icon("walk");
        leg.appendChild(document.createTextNode(walkMinutesBetween(i === 0 ? item : walk[i - 1], p) + " min walk"));
        steps.appendChild(leg);

        const li = el("li");
        li.appendChild(el("span", "around-num", String(i + 2)));
        const text = el("button", "around-stop");
        text.type = "button";
        text.appendChild(el("b", "", p.name));
        const group = AROUND_GROUPS.filter(function (g) { return g.id === p.group; })[0];
        text.appendChild(el("small", "", (group ? group.label : "Nearby") + (p.typeLabel ? ", " + p.typeLabel.toLowerCase() : "") + (typeof p.rating === "number" ? ", ★ " + p.rating.toFixed(1) : "")));
        text.addEventListener("click", function () {
          if (map) {
            map.panTo({ lat: p.lat, lng: p.lng });
            const marker = aroundMarkers.filter(function (m) { return m.getTitle() === p.name; })[0];
            if (marker && infoWindow) {
              infoWindow.setContent(buildInfo(p));
              infoWindow.open(map, marker);
            }
          }
        });
        li.appendChild(text);
        steps.appendChild(li);
      });
      card.appendChild(steps);

      const buttons = el("div", "around-buttons");
      const start = el("button", "btn-orange-sm wide");
      start.type = "button";
      start.innerHTML = icon("flag");
      start.appendChild(document.createTextNode("Start this walk"));
      start.addEventListener("click", function () { startFollowing(route); });
      const show = el("button", "save-btn big", "Show the walk on the map");
      show.type = "button";
      show.addEventListener("click", function () {
        clearRoute();
        if (infoWindow) { infoWindow.close(); }
        activeRouteId = route.id;
        drawStopMarkers(route);
        const bounds = new google.maps.LatLngBounds();
        route.stops.forEach(function (st) { bounds.extend({ lat: st.lat, lng: st.lng }); });
        fitRoute(bounds);
        showRouteBanner(route.title, (walk.length + 1) + " stops, about " + total + " min walking");
        drawRouteLegs(route);
      });
      buttons.appendChild(start);
      buttons.appendChild(show);
      card.appendChild(buttons);
      content.appendChild(card);
    });

    return box;
  }

  async function openDetails(item) {
    // Pins around a saved place stay while one of them is being looked at
    if (aroundPinsFor && item.id !== aroundPinsFor && item.aroundOf !== aroundPinsFor) {
      clearAroundPins();
    }
    currentDetailsId = item.id;
    clearOtherDirections(item);

    // Leave "Bigger map" so the panel has room
    layout.classList.remove("map-only");
    exploreLabel.textContent = "Bigger map";

    detailsPanel.hidden = false;
    detailsPanel.scrollTop = 0;

    // Show what we already know straight away
    renderDetails(item, null, "");

    if (!item.placeId) {
      return;
    }

    detailsBody.insertBefore(el("p", "details-loading", "Loading details…"), detailsBody.firstChild);

    try {
      const data = await fetchPlaceDetails(item.placeId);

      if (currentDetailsId === item.id && !detailsPanel.hidden) {
        renderDetails(item, data, "");
      }
    } catch (error) {
      console.error("Place details error:", error);

      if (currentDetailsId === item.id && !detailsPanel.hidden) {
        renderDetails(item, null, error.message);
      }
    }
  }

  function closeDetails() {
    detailsPanel.hidden = true;
    currentDetailsId = null;
    if (typeof clearAroundPins === "function") { clearAroundPins(); }

    // Leaving the share form or a guided route
    if (typeof setPickOnMap === "function" && pickOnMap) { setPickOnMap(false); }
    if (following) { stopFollowing(); }
  }

  document.getElementById("detailsBack").addEventListener("click", closeDetails);

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") {
      closeDetails();
    }
  });


  /* ---------- 9. VIEWS AND BUTTONS ---------- */

  function finishRefresh(fit) {
    renderList();
    showOnMap(items);

    if (fit) {
      fitMapToItems(items);
    }
  }

  // Rebuilds the list and the map for whatever is selected right now
  async function refreshView(fit, centerOverride) {
    requestCounter++;
    const myRequest = requestCounter;

    searchAreaButton.hidden = true;

    // Footprints: the start of every route is a flag on the map
    if (view === "routes") {
      items = filteredRoutes().map(function (route) {
        return { id: "route:" + route.id, kind: "route", name: route.title, lat: route.stops[0].lat, lng: route.stops[0].lng, route: route };
      });
      renderRoutes();
      showOnMap(items);
      if (fit && !activeRouteId) { fitMapToItems(items); }
      countElement.textContent = countLabel(items.length);
      return;
    }

    // Favorites
    if (view === "favorites") {
      items = favoritesList();
      emptyMessage = "No favorites yet. Tap the star on any stop or place to save it here.";
      finishRefresh(fit);
      return;
    }

    // Subway (MTA station list)
    if (view === "transit" && mode === "subway") {
      items = subwayStations.filter(matchesSubway);

      items.sort(function (a, b) {
        if (userPosition) {
          return displayDistance(a) - displayDistance(b);
        }
        return a.name.localeCompare(b.name);
      });

      emptyMessage = subwayStations.length === 0 ? "Loading stations…" : "No stations match your search.";
      finishRefresh(fit);
      return;
    }

    // Everything below comes from Google
    if (!map) {
      items = [];
      emptyMessage = "This needs the map. Add your Google Maps key in config.js.";
      finishRefresh(false);
      return;
    }

    if (!hasPlacesKey()) {
      items = [];
      emptyMessage = "Add your Google Places key in config.js to search for places.";
      finishRefresh(false);
      return;
    }

    countElement.textContent = "Searching…";
    listElement.innerHTML = "";

    try {
      const found = view === "search"
        ? await searchAnyPlace(searchQuery)
        : view === "foryou"
          ? await loadRecommendations(centerOverride)
          : await loadNearby(centerOverride);

      // The person already clicked something else: ignore this answer
      if (myRequest !== requestCounter) {
        return;
      }

      baseItems = found;
      items = view === "places" ? applyPlaceFilters(baseItems) : baseItems;

      emptyMessage = onlyOpen && baseItems.length > 0
        ? "Nothing is open right now in these results. Turn off “Open now” to see all."
        : "Nothing found here. Move the map and press “Search this area”.";

      if (view === "search") {
        emptyMessage = "Nothing found in New York for \u201c" + searchQuery + "\u201d. Try another name or a street.";
        document.getElementById("searchSummary").textContent = baseItems.length + (baseItems.length === 1 ? " result" : " results") + " for \u201c" + searchQuery + "\u201d";
      }

      if (view === "transit" && mode === "taxi") {
        emptyMessage = "No taxi stands found here. In New York you can hail a yellow cab on almost any street.";
      }
      if (view === "transit" && mode === "walking") {
        emptyMessage = "Nothing found within a " + walkMinutes + " minute walk. Try a longer walk.";
      }

      // Walking and For you show their circle, so the map keeps it in view
      finishRefresh((view === "transit" && mode === "walking") || view === "foryou" ? false : fit);

    } catch (error) {
      if (myRequest !== requestCounter) {
        return;
      }

      console.error("Google Places error:", error);
      items = [];
      emptyMessage = "Could not load places from Google: " + error.message;
      finishRefresh(false);
    }
  }

  // Main tabs: Transit, Places, For you, Favorites
  const tabButtons = Array.from(document.querySelectorAll(".tab"));
  const viewSections = {
    transit: document.getElementById("viewTransit"),
    places: document.getElementById("viewPlaces"),
    foryou: document.getElementById("viewForyou"),
    favorites: document.getElementById("viewFavorites"),
    routes: document.getElementById("viewRoutes"),
    search: document.getElementById("viewSearch")
  };

  function setView(newView, skipRefresh) {
    view = newView;

    // Keep the side bar in step with the tab that is open
    if (window.SojournShell) {
      window.SojournShell.setView(newView);
    }
    activeId = null;

    if (infoWindow) {
      infoWindow.close();
    }

    tabButtons.forEach(function (button) {
      button.classList.toggle("active", button.dataset.view === newView);
    });

    Object.keys(viewSections).forEach(function (name) {
      viewSections[name].hidden = name !== newView;
    });

    // A new tab shows its own list, so close any open details panel
    // and remove directions or routes drawn for the old tab
    closeDetails();
    clearRoute();

    // Footprints use their own list of route cards
    listElement.hidden = newView === "routes";
    document.getElementById("routeList").hidden = newView !== "routes";

    removeWalkCircle();

    if (!skipRefresh) {
      refreshView(true);
    }
  }

  tabButtons.forEach(function (button) {
    button.addEventListener("click", function () {
      setView(button.dataset.view);
    });
  });

  // Transport modes: Subway, Bus, Train, Taxi, Walk
  const modeButtons = Array.from(document.querySelectorAll(".mode"));
  const subwayTools = document.getElementById("subwayTools");
  const nearbyHint = document.getElementById("nearbyHint");

  function setMode(newMode) {
    mode = newMode;
    activeId = null;
    clearRoute();

    if (infoWindow) {
      infoWindow.close();
    }

    modeButtons.forEach(function (button) {
      button.classList.toggle("active", button.dataset.mode === newMode);
    });

    subwayTools.hidden = newMode !== "subway";
    nearbyHint.hidden = newMode !== "bus" && newMode !== "train";
    document.getElementById("taxiNote").hidden = newMode !== "taxi";
    document.getElementById("walkTools").hidden = newMode !== "walking";

    if (newMode !== "walking") {
      removeWalkCircle();
    }

    refreshView(true);
  }

  // Walking time chips: 5, 10, 15, 20 minutes
  Array.from(document.querySelectorAll("#walkChips .filter")).forEach(function (chip) {
    chip.addEventListener("click", function () {
      walkMinutes = parseInt(chip.dataset.minutes, 10);
      Array.from(document.querySelectorAll("#walkChips .filter")).forEach(function (other) {
        other.classList.toggle("active", other === chip);
      });
      refreshView(false);
    });
  });

  modeButtons.forEach(function (button) {
    button.addEventListener("click", function () {
      setMode(button.dataset.mode);
    });
  });

  // Place categories (Restaurants, Attractions, Parks, Museums ...)
  const categoryChips = document.getElementById("categoryChips");

  PLACE_CATEGORIES.forEach(function (item, index) {
    const chip = el("button", "filter icon-chip" + (index === 0 ? " active" : ""));
    chip.type = "button";
    chip.dataset.id = item.id;
    chip.innerHTML = icon(PIN_STYLES[item.id].icon);
    chip.appendChild(document.createTextNode(item.label));

    chip.addEventListener("click", function () {
      category = item;
      activeId = null;

      Array.from(categoryChips.children).forEach(function (other) {
        other.classList.toggle("active", other === chip);
      });

      refreshView(true);
    });

    categoryChips.appendChild(chip);
  });

  // "Open now" and "Top rated first"
  function setupToggle(id, onChange) {
    const button = document.getElementById(id);

    button.addEventListener("click", function () {
      const turnedOn = button.getAttribute("aria-pressed") !== "true";
      button.setAttribute("aria-pressed", turnedOn);
      button.classList.toggle("on", turnedOn);
      onChange(turnedOn);

      items = applyPlaceFilters(baseItems);
      emptyMessage = onlyOpen && baseItems.length > 0
        ? "Nothing is open right now in these results. Turn off “Open now” to see all."
        : "Nothing found here. Move the map and press “Search this area”.";
      finishRefresh(false);
    });
  }

  setupToggle("openNowToggle", function (on) { onlyOpen = on; });
  setupToggle("topRatedToggle", function (on) { topRatedFirst = on; });

  // Subway search and borough filters
  document.getElementById("search").addEventListener("input", function (event) {
    searchText = event.target.value.trim();
    refreshView(true);
  });

  const filterButtons = Array.from(document.querySelectorAll("#filters .filter"));

  filterButtons.forEach(function (button) {
    button.addEventListener("click", function () {
      boroughFilter = button.dataset.borough;

      filterButtons.forEach(function (other) {
        other.classList.toggle("active", other === button);
      });

      refreshView(true);
    });
  });

  // "Search this area" after dragging the map
  searchAreaButton.addEventListener("click", function () {
    refreshView(false);
  });

  // "Explore the map": hides the list so the map fills the screen
  document.getElementById("exploreBtn").addEventListener("click", function () {
    closeDetails();

    const exploring = layout.classList.toggle("map-only");
    exploreLabel.textContent = exploring ? "Show list" : "Bigger map";

    // Let Google Maps notice that its box changed size
    setTimeout(function () {
      if (map) {
        const center = map.getCenter();
        google.maps.event.trigger(map, "resize");
        map.setCenter(center);
      }
    }, 300);
  });


  /* ---------- 9b. OPEN FROM A HOME PAGE LINK ---------- */

  function startFromLink() {
    const chosen = startLink.cat && findCategory(startLink.cat);

    if (chosen) {
      category = chosen;
      Array.from(categoryChips.children).forEach(function (chip) {
        chip.classList.toggle("active", chip.dataset.id === chosen.id);
      });
    }

    if (startLink.view && viewSections[startLink.view]) {
      setView(startLink.view, true);
    }

    if (startLink.center) {
      map.setCenter(startLink.center);
      map.setZoom(15);
      refreshView(false, needsNearbySearch() ? startLink.center : undefined);
    } else {
      refreshView(false);
    }

    if (startLink.place) {
      openPlaceFromLink(startLink.place, chosen);
    }
  }

  // Opens the details panel for one Google place, with a marker on the map
  async function openPlaceFromLink(placeId, chosen) {
    try {
      const d = await fetchPlaceDetails(placeId);

      const item = {
        id: "g:" + placeId,
        placeId: placeId,
        kind: "place",
        emoji: chosen ? chosen.emoji : "📍",
        categoryId: chosen ? chosen.id : undefined,
        name: (d.displayName && d.displayName.text) || "Place",
        typeLabel: (d.primaryTypeDisplayName && d.primaryTypeDisplayName.text) || "",
        routes: [],
        borough: "",
        ada: "",
        address: d.formattedAddress || "",
        rating: typeof d.rating === "number" ? d.rating : undefined,
        ratingCount: d.userRatingCount,
        priceLevel: d.priceLevel,
        lat: d.location.latitude,
        lng: d.location.longitude
      };

      getMarker(item).setMap(map);
      map.panTo({ lat: item.lat, lng: item.lng });
      openDetails(item);
    } catch (error) {
      console.error("Could not open place:", error);
      toast("Could not open that place: " + error.message);
    }
  }


  /* ---------- 9c. DIRECTIONS ON SOJOURN'S OWN MAP ---------- */

  const ROUTES_URL = "https://routes.googleapis.com/directions/v2:computeRoutes";

  // What we ask the Routes API for (it only sends back these fields)
  const ROUTE_FIELDS = [
    "routes.duration",
    "routes.distanceMeters",
    "routes.polyline.encodedPolyline",
    "routes.viewport",
    "routes.localizedValues",
    "routes.legs.steps.navigationInstruction",
    "routes.legs.steps.localizedValues",
    "routes.legs.steps.distanceMeters",
    "routes.legs.steps.travelMode",
    "routes.legs.steps.transitDetails"
  ].join(",");
  let routeLines = [];
  let routeMarkers = [];
  let activeRouteId = null;

  const routeBanner = document.getElementById("routeBanner");

  function startPoint() {
    if (appSettings().startFrom === "times-square") {
      return { lat: TIMES_SQUARE.lat, lng: TIMES_SQUARE.lng, label: "Times Square (from your settings)" };
    }
    if (userPosition) {
      return {
        lat: userPosition.lat,
        lng: userPosition.lng,
        label: userPosition.demo ? "Times Square (example)" : "your location"
      };
    }
    return { lat: TIMES_SQUARE.lat, lng: TIMES_SQUARE.lng, label: "Times Square (example)" };
  }

  // The place that directions are drawn to right now (or null)
  var directionsFor = null;

  // Directions to one place go away when another place is chosen
  function clearOtherDirections(item) {
    if (directionsFor && directionsFor !== item.id) {
      clearRoute();
    }
  }

  function clearRoute() {
    directionsFor = null;
    routeLines.forEach(function (line) { line.setMap(null); });
    routeMarkers.forEach(function (marker) { marker.setMap(null); });
    routeLines = [];
    routeMarkers = [];
    activeRouteId = null;
    routeBanner.hidden = true;
    Array.from(document.querySelectorAll(".route-card.on")).forEach(function (card) { card.classList.remove("on"); });
  }

  document.getElementById("clearRouteBtn").addEventListener("click", function () {
    clearRoute();
    closeDetails();
  });

  function showRouteBanner(title, meta) {
    document.getElementById("routeBannerTitle").textContent = title;
    document.getElementById("routeBannerMeta").textContent = meta;
    routeBanner.hidden = false;
  }

  // Google sends the route line as a short code ("encoded polyline").
  // This turns it back into a list of points.
  function decodePolyline(encoded) {
    const points = [];
    let index = 0;
    let lat = 0;
    let lng = 0;

    while (index < encoded.length) {
      let result = 0;
      let shift = 0;
      let byte;
      do {
        byte = encoded.charCodeAt(index++) - 63;
        result |= (byte & 0x1f) << shift;
        shift += 5;
      } while (byte >= 0x20);
      lat += (result & 1) ? ~(result >> 1) : (result >> 1);

      result = 0;
      shift = 0;
      do {
        byte = encoded.charCodeAt(index++) - 63;
        result |= (byte & 0x1f) << shift;
        shift += 5;
      } while (byte >= 0x20);
      lng += (result & 1) ? ~(result >> 1) : (result >> 1);

      points.push({ lat: lat / 1e5, lng: lng / 1e5 });
    }

    return points;
  }

  function toLatLng(point) {
    return { location: { latLng: { latitude: point.lat, longitude: point.lng } } };
  }

  /* Asks the Google Routes API for a route.
     travel: "WALK", "TRANSIT" or "DRIVE". stopsBetween: optional
     places to pass on the way (walking routes only). */
  async function computeRoute(from, to, travel, stopsBetween, onlyModes) {
    const body = {
      origin: toLatLng(from),
      destination: toLatLng(to),
      travelMode: travel,
      languageCode: "en-US",
      units: appSettings().units === "km" ? "METRIC" : "IMPERIAL"
    };

    // For example only the subway, or only buses
    if (travel === "TRANSIT" && onlyModes) {
      body.transitPreferences = { allowedTravelModes: onlyModes };
    }

    if (stopsBetween && stopsBetween.length) {
      body.intermediates = stopsBetween.map(toLatLng);
    }
    if (travel === "DRIVE") {
      body.routingPreference = "TRAFFIC_AWARE";
    }

    const response = await fetch(ROUTES_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": placesKey(),
        "X-Goog-FieldMask": ROUTE_FIELDS
      },
      body: JSON.stringify(body)
    });

    if (!response.ok) {
      throw new Error(await readGoogleError(response));
    }

    const data = await response.json();
    const route = data.routes && data.routes[0];
    if (!route) {
      throw new Error(travel === "TRANSIT" ? "No transit route found for this trip right now." : "No route found.");
    }

    const bounds = new google.maps.LatLngBounds();
    const path = route.polyline ? decodePolyline(route.polyline.encodedPolyline) : [from, to];
    path.forEach(function (p) { bounds.extend(p); });

    const values = route.localizedValues || {};
    const seconds = parseInt(route.duration, 10) || 0;

    // All the steps of all the legs, in order
    const steps = [];
    (route.legs || []).forEach(function (leg) {
      (leg.steps || []).forEach(function (step) {
        steps.push({
          mode: step.travelMode,
          text: (step.navigationInstruction && step.navigationInstruction.instructions) || "",
          meters: step.distanceMeters || 0,
          distanceText: step.localizedValues && step.localizedValues.distance ? step.localizedValues.distance.text : "",
          transit: step.transitDetails || null
        });
      });
    });

    return {
      path: path,
      bounds: bounds,
      seconds: seconds,
      meters: route.distanceMeters || 0,
      durationText: values.duration ? values.duration.text : Math.round(seconds / 60) + " min",
      distanceText: values.distance ? values.distance.text : ((route.distanceMeters || 0) / 1609.34).toFixed(1) + " mi",
      fareText: values.transitFare ? values.transitFare.text : "",
      steps: steps
    };
  }

  // On transit trips, many small walking steps become one "Walk" line
  function groupTransitSteps(steps) {
    const grouped = [];
    let walk = null;

    steps.forEach(function (step) {
      if (step.mode === "TRANSIT" && step.transit) {
        if (walk) { grouped.push(walk); walk = null; }
        grouped.push(step);
      } else {
        if (!walk) { walk = { mode: "WALK", meters: 0, text: "" }; }
        walk.meters += step.meters;
      }
    });
    if (walk) { grouped.push(walk); }

    // Name where each walk goes: the next station, or the destination
    grouped.forEach(function (step, i) {
      if (step.mode !== "WALK") { return; }
      const next = grouped[i + 1];
      const minutes = Math.max(1, Math.round(step.meters / WALK_METERS_PER_MINUTE));
      step.text = next && next.transit && next.transit.stopDetails
        ? "Walk to " + next.transit.stopDetails.departureStop.name
        : "Walk to your destination";
      step.distanceText = minutes + " min";
    });

    return grouped;
  }

  // Draws a path: dotted for walking, solid for transit, dark for taxi
  // Colour of every route drawn on the map (walks, subway legs, numbered
  // stops). A deep crimson, so routes stand out from the orange pins.
  // Change it here to try another colour.
  const ROUTE_COLOR = "#B3123A";

  function drawPath(path, style) {
    routeLines.push(new google.maps.Polyline({
      map: map, path: path, clickable: false, zIndex: 5,
      strokeColor: "#FFFFFF", strokeOpacity: 1, strokeWeight: style === "walk" ? 8 : 10
    }));

    if (style === "walk") {
      routeLines.push(new google.maps.Polyline({
        map: map, path: path, clickable: false, zIndex: 6,
        strokeOpacity: 0,
        icons: [{
          icon: { path: google.maps.SymbolPath.CIRCLE, scale: 3.6, fillColor: ROUTE_COLOR, fillOpacity: 1, strokeWeight: 0 },
          offset: "0", repeat: "11px"
        }]
      }));
    } else {
      routeLines.push(new google.maps.Polyline({
        map: map, path: path, clickable: false, zIndex: 6,
        strokeColor: style === "taxi" ? "#2A1B10" : style === "bus" ? "#2D7FF9" : ROUTE_COLOR, strokeOpacity: 1, strokeWeight: 6
      }));
    }
  }

  function numberMarker(position, text, color) {
    const marker = new google.maps.Marker({
      map: map,
      position: position,
      zIndex: 950,
      label: { text: String(text), color: "#FFFFFF", fontWeight: "800", fontSize: "12px" },
      icon: { path: google.maps.SymbolPath.CIRCLE, scale: 12, fillColor: color || ROUTE_COLOR, fillOpacity: 1, strokeColor: "#FFFFFF", strokeWeight: 3 }
    });
    routeMarkers.push(marker);
    return marker;
  }

  function youDot(position) {
    routeMarkers.push(new google.maps.Marker({
      map: map, position: position, zIndex: 960, title: "Start",
      icon: { path: google.maps.SymbolPath.CIRCLE, scale: 8, fillColor: "#2D7FF9", fillOpacity: 1, strokeColor: "#FFFFFF", strokeWeight: 3 }
    }));
  }

  function plainText(html) {
    return new DOMParser().parseFromString(html || "", "text/html").body.textContent || "";
  }

  // Rough yellow cab fare: start fee, distance, some slow traffic, surcharges
  function taxiFare(meters, seconds) {
    const miles = meters / 1609.34;
    const minutes = seconds / 60;
    const fare = 3 + 3.5 * miles + 0.7 * minutes * 0.3 + 4.75;
    return "$" + Math.round(fare * 0.9) + " to $" + Math.round(fare * 1.15);
  }

  const TRAVEL = {
    walk: { label: "Walk", icon: "walk", mode: "WALK", line: "walk" },
    transit: { label: "Transit", icon: "subway", mode: "TRANSIT", line: "transit" },
    taxi: { label: "Taxi", icon: "taxi", mode: "DRIVE", line: "taxi" },
    subway: { label: "Subway", icon: "subway", mode: "TRANSIT", only: ["SUBWAY"], line: "transit" },
    bus: { label: "Bus", icon: "bus", mode: "TRANSIT", only: ["BUS"], line: "bus" }
  };

  // The three buttons under "Get directions"
  const DIRECTION_CHOICES = ["walk", "transit", "taxi"];

  // The "Get directions" block inside the details panel
  function directionsBlock(item) {
    const box = el("div", "dir");
    const from = startPoint();

    const fromLine = el("p", "dir-from", "From " + from.label + ".");
    if (!userPosition) {
      fromLine.appendChild(document.createTextNode(" Press Near me to start where you are."));
    }
    box.appendChild(fromLine);

    const buttons = el("div", "dir-modes");
    const result = el("div", "dir-result");

    DIRECTION_CHOICES.forEach(function (key) {
      const button = el("button", "dir-mode");
      button.type = "button";
      button.innerHTML = icon(TRAVEL[key].icon);
      button.appendChild(document.createTextNode(TRAVEL[key].label));
      button.addEventListener("click", function () {
        Array.from(buttons.children).forEach(function (other) { other.classList.toggle("on", other === button); });
        showDirections(item, key, result);
      });
      buttons.appendChild(button);
    });

    box.appendChild(buttons);
    box.appendChild(result);
    return box;
  }

  /* Fills a box with directions between two points and draws them.
     Used by "Get directions", by each step of "Start this route" and
     by the share builder. */
  // Fits a drawn route on the map, leaving room for the buttons on top
  // (Bigger map, the route banner) and the map key at the bottom, and
  // without zooming in too far on very short walks.
  function fitRoute(bounds) {
    if (!map) { return; }
    const phone = window.innerWidth <= 860;
    map.fitBounds(bounds, phone
      ? { top: 70, right: 24, bottom: 90, left: 24 }
      : { top: 90, right: document.body.classList.contains("sojo-open") ? 470 : 60, bottom: 70, left: 60 });

    if (google.maps.event && google.maps.event.addListenerOnce) {
      google.maps.event.addListenerOnce(map, "idle", function () {
        if (map.getZoom() > 17) { map.setZoom(17); }
      });
    }
  }

  async function directionsInto(box, from, to, travelKey, opts) {
    const options = opts || {};
    const travel = TRAVEL[travelKey];

    box.innerHTML = "";
    box.appendChild(el("p", "details-loading", "Finding the way…"));

    try {
      const route = await computeRoute(from, to, travel.mode, null, travel.only);
      if (options.isStale && options.isStale()) { return; }

      drawPath(route.path, travel.line);
      if (options.fit !== false) { fitRoute(route.bounds); }

      box.innerHTML = "";
      const summary = el("div", "dir-summary");
      summary.appendChild(el("strong", "", route.durationText));
      const how = { walk: " on foot", taxi: " by taxi", bus: " by bus", subway: " by subway", transit: " by transit" }[travelKey];
      summary.appendChild(el("span", "", route.distanceText + how));
      box.appendChild(summary);

      if (travelKey === "taxi") {
        box.appendChild(el("p", "dir-note", "Rough fare: " + taxiFare(route.meters, route.seconds) + " before tip and tolls. Traffic can change it a lot."));
      }
      if (travel.mode === "TRANSIT" && route.fareText) {
        box.appendChild(el("p", "dir-note", "Fare: " + route.fareText + " per person."));
      }

      const steps = el("ol", "dir-steps");
      const list = travel.mode === "TRANSIT" ? groupTransitSteps(route.steps) : route.steps.filter(function (step) { return step.text; });

      list.forEach(function (step) {
        const li = el("li");

        if (step.mode === "TRANSIT" && step.transit) {
          const t = step.transit;
          const lineInfo = t.transitLine || {};
          const line = lineInfo.nameShort || lineInfo.name || "Transit";
          const vehicle = lineInfo.vehicle && lineInfo.vehicle.type === "BUS" ? "Bus" : lineInfo.vehicle && lineInfo.vehicle.type === "FERRY" ? "Ferry" : "";
          const badge = el("span", "line-badge", line);
          badge.style.background = lineInfo.color || LINE_COLORS[line] || "#2A1B10";
          badge.style.color = lineInfo.textColor || "#FFFFFF";
          li.appendChild(badge);

          const stopsText = t.stopCount ? ", " + t.stopCount + (t.stopCount === 1 ? " stop" : " stops") : "";
          const fromStop = t.stopDetails && t.stopDetails.departureStop ? t.stopDetails.departureStop.name : "";
          const toStop = t.stopDetails && t.stopDetails.arrivalStop ? t.stopDetails.arrivalStop.name : "";
          li.appendChild(el("span", "", (vehicle ? vehicle + ": " : "") + "From " + fromStop + " to " + toStop + stopsText +
            (t.headsign ? " (toward " + t.headsign + ")" : "")));
        } else {
          li.innerHTML = icon(travelKey === "taxi" ? "taxi" : "walk");
          li.appendChild(el("span", "", step.text + (step.distanceText ? " (" + step.distanceText + ")" : "")));
        }

        steps.appendChild(li);
      });
      box.appendChild(steps);

      return route;

    } catch (error) {
      if (options.isStale && options.isStale()) { return; }
      console.error("Directions error:", error);

      // No route from Google: draw a straight line and estimate the walk
      const miles = distanceMiles(from.lat, from.lng, to.lat, to.lng);
      const walkMin = Math.max(1, Math.round(miles * 1.25 * 20));

      drawPath([from, to], "walk");
      if (options.fit !== false) { fitMapToItems([{ lat: from.lat, lng: from.lng }, { lat: to.lat, lng: to.lng }]); }

      box.innerHTML = "";
      const summary = el("div", "dir-summary");
      summary.appendChild(el("strong", "", "About " + walkMin + " min"));
      summary.appendChild(el("span", "", "on foot, " + formatDistance(miles * 1.25)));
      box.appendChild(summary);

      box.appendChild(el("p", "dir-note", "Google could not give " + travel.label.toLowerCase() +
        " directions, so this is a straight-line walking estimate. (" + error.message + ")"));

      return { durationText: "About " + walkMin + " min", distanceText: formatDistance(miles * 1.25) };
    }
  }

  async function showDirections(item, travel, box) {
    if (!map) {
      box.textContent = "Directions need the map. Add your Google Maps key in config.js.";
      return;
    }

    clearRoute();
    directionsFor = item.id;
    if (infoWindow) { infoWindow.close(); }
    const from = startPoint();
    const to = { lat: item.lat, lng: item.lng };

    youDot(from);
    routeMarkers.push(new google.maps.Marker({ map: map, position: to, zIndex: 955, icon: pinImage(styleKey(item), true), title: item.name }));

    const result = await directionsInto(box, from, to, travel);
    if (result) {
      showRouteBanner("To " + item.name, result.durationText + ", " + result.distanceText);
    }
  }


  /* ---------- 9d. FOOTPRINTS: ROUTES SHARED BY THE COMMUNITY ---------- */

  /* Each stop: { name, lat, lng, placeId, via }. "via" is how people got
     to that stop from the one before it: walk, subway or bus.
     A few sample routes by the Sojourn team keep the list from being
     empty. Routes people share are saved on the server (/api/routes). */
  const SAMPLE_ROUTES = [
    {
      id: "sample-lower-manhattan", title: "Lower Manhattan in a morning", author: "Sojourn team", sample: true,
      time: "Morning", tags: ["History", "Free"], walked: 0,
      tip: "Start early at The Battery while it is quiet, and finish on the Brooklyn Bridge before the crowds arrive.",
      stops: [
        { name: "The Battery", lat: 40.7033, lng: -74.0170 },
        { name: "9/11 Memorial", lat: 40.7115, lng: -74.0134, via: "walk" },
        { name: "The Oculus", lat: 40.7114, lng: -74.0110, via: "walk" },
        { name: "St. Paul's Chapel", lat: 40.7113, lng: -74.0091, via: "walk" },
        { name: "Brooklyn Bridge walkway", lat: 40.7121, lng: -74.0045, via: "walk" }
      ]
    },
    {
      id: "sample-high-line", title: "High Line and Hudson Yards", author: "Sojourn team", sample: true,
      time: "Afternoon", tags: ["Views", "Food"], walked: 0,
      tip: "Have lunch in Chelsea Market, then walk the High Line north. It gets busy on weekend afternoons.",
      stops: [
        { name: "Little Island", lat: 40.7420, lng: -74.0103 },
        { name: "Whitney Museum of American Art", lat: 40.7396, lng: -74.0089, via: "walk" },
        { name: "Chelsea Market", lat: 40.7424, lng: -74.0060, via: "walk" },
        { name: "High Line at 23rd Street", lat: 40.7465, lng: -74.0050, via: "walk" },
        { name: "Hudson Yards", lat: 40.7538, lng: -74.0021, via: "walk" }
      ]
    },
    {
      id: "sample-uptown-museums", title: "Midtown to the Museum Mile", author: "Sojourn team", sample: true,
      time: "Morning", tags: ["Museums", "Subway"], walked: 0,
      tip: "Take the 4, 5 or 6 uptown from Grand Central, then walk Fifth Avenue past The Met to the Guggenheim.",
      stops: [
        { name: "Grand Central Terminal", lat: 40.7527, lng: -73.9772 },
        { name: "86 St subway station", lat: 40.7795, lng: -73.9558, via: "subway" },
        { name: "The Metropolitan Museum of Art", lat: 40.7794, lng: -73.9632, via: "walk" },
        { name: "Solomon R. Guggenheim Museum", lat: 40.7830, lng: -73.9590, via: "walk" }
      ]
    },
    {
      id: "sample-central-park", title: "Central Park classics", author: "Sojourn team", sample: true,
      time: "Morning", tags: ["Nature", "Free"], walked: 0,
      tip: "Go in at Grand Army Plaza and walk north. Bethesda Terrace has the softest light in the morning.",
      stops: [
        { name: "Grand Army Plaza", lat: 40.7644, lng: -73.9737 },
        { name: "Gapstow Bridge", lat: 40.7660, lng: -73.9744, via: "walk" },
        { name: "The Mall, Central Park", lat: 40.7714, lng: -73.9729, via: "walk" },
        { name: "Bethesda Terrace", lat: 40.7740, lng: -73.9708, via: "walk" },
        { name: "Bow Bridge", lat: 40.7756, lng: -73.9718, via: "walk" },
        { name: "Strawberry Fields", lat: 40.7757, lng: -73.9750, via: "walk" }
      ]
    },
    {
      id: "sample-dumbo", title: "DUMBO at sunset", author: "Sojourn team", sample: true,
      time: "Evening", tags: ["Sunset", "Photos"], walked: 0,
      tip: "Get the Manhattan Bridge photo on Washington Street first, then be at Pier 1 for sunset.",
      stops: [
        { name: "Washington Street, DUMBO", lat: 40.7033, lng: -73.9893 },
        { name: "Jane's Carousel", lat: 40.7046, lng: -73.9915, via: "walk" },
        { name: "Brooklyn Bridge Park Pier 1", lat: 40.7023, lng: -73.9965, via: "walk" },
        { name: "Brooklyn Heights Promenade", lat: 40.6967, lng: -73.9973, via: "walk" }
      ]
    },
    {
      id: "sample-midtown-lights", title: "Midtown lights after dark", author: "Sojourn team", sample: true,
      time: "Evening", tags: ["Night", "Free"], walked: 0,
      tip: "Look up in Grand Central's main hall, then walk west and finish in Times Square at its brightest.",
      stops: [
        { name: "Chrysler Building", lat: 40.7516, lng: -73.9755 },
        { name: "Grand Central Terminal", lat: 40.7527, lng: -73.9772, via: "walk" },
        { name: "Bryant Park", lat: 40.7536, lng: -73.9832, via: "walk" },
        { name: "Rockefeller Center", lat: 40.7587, lng: -73.9787, via: "walk" },
        { name: "Times Square", lat: 40.7580, lng: -73.9855, via: "walk" }
      ]
    }
  ];

  // How people get from one stop to the next
  const VIA = {
    walk: { label: "Walk", icon: "walk" },
    subway: { label: "Subway", icon: "subway" },
    bus: { label: "Bus", icon: "bus" }
  };

  const walkedKey = "sojournWalked_" + user.name.toLowerCase();
  const localRoutesKey = "sojournRoutesLocal";
  let communityRoutes = SAMPLE_ROUTES.slice();
  let routeTimeFilter = "all";

  function readStore(key, fallback) {
    try {
      return JSON.parse(localStorage.getItem(key)) || fallback;
    } catch (error) {
      return fallback;
    }
  }

  function writeStore(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (error) {}
  }

  function shortName() {
    const parts = shownName().trim().split(/\s+/);
    return parts[0] + (parts[1] ? " " + parts[1].charAt(0).toUpperCase() + "." : "");
  }

  function legVia(route, index) {
    return index === 0 ? null : (VIA[route.stops[index].via] ? route.stops[index].via : "walk");
  }

  function legMiles(a, b) {
    return distanceMiles(a.lat, a.lng, b.lat, b.lng) * 1.25;   // streets are never straight lines
  }

  function routeMiles(route) {
    let miles = 0;
    for (let i = 1; i < route.stops.length; i++) {
      miles += legMiles(route.stops[i - 1], route.stops[i]);
    }
    return miles;
  }

  function legMinutes(route, index) {
    const miles = legMiles(route.stops[index - 1], route.stops[index]);
    return legVia(route, index) === "walk" ? miles * 20 : miles * 4 + 8;   // ride + waiting
  }

  function routeTimeText(route) {
    let minutes = route.stops.length * 15;
    for (let i = 1; i < route.stops.length; i++) {
      minutes += legMinutes(route, i);
    }
    minutes = Math.round(minutes);
    return minutes < 60 ? "About " + minutes + " min" : "About " + (Math.round(minutes / 30) / 2) + " h";
  }

  // Which ways of travelling a route uses, e.g. ["walk", "subway"]
  function routeModes(route) {
    const modes = [];
    for (let i = 1; i < route.stops.length; i++) {
      const via = legVia(route, i);
      if (modes.indexOf(via) === -1) { modes.push(via); }
    }
    return modes;
  }

  function walkedByMe(route) {
    return Boolean(readStore(walkedKey, {})[route.id]);
  }

  function walkedCount(route) {
    // Server routes already count everyone. Others add this person locally.
    return (route.walked || 0) + (route.source !== "server" && walkedByMe(route) ? 1 : 0);
  }

  function filteredRoutes() {
    return communityRoutes.filter(function (route) {
      return routeTimeFilter === "all" || route.time === routeTimeFilter;
    });
  }

  async function loadRoutes() {
    let shared = [];

    try {
      const response = await fetch("/api/routes");
      if (!response.ok) { throw new Error("Server answered " + response.status); }
      const body = await response.json();
      shared = (body.routes || []).map(function (route) { return Object.assign({ source: "server" }, route); });
    } catch (error) {
      // No server (for example the page opened as a file): use this device
      shared = readStore(localRoutesKey, []).map(function (route) { return Object.assign({ source: "local" }, route); });
    }

    communityRoutes = shared.concat(SAMPLE_ROUTES);
    renderRoutes();

    if (view === "routes") {
      refreshView(false);
    }
  }

  /* ----- Photos of the stops (from Google, kept in this browser) ----- */

  const stopPhotoKey = "sojournStopPhotos";
  const stopPhotoCache = readStore(stopPhotoKey, {});
  const stopPhotoPending = {};

  function stopKey(stop) {
    return stop.placeId || (stop.name + "@" + stop.lat.toFixed(3) + "," + stop.lng.toFixed(3));
  }

  function pickPhoto(photos) {
    if (!photos || photos.length === 0) { return null; }
    const wide = photos.filter(function (p) { return p.widthPx >= p.heightPx; })[0] || photos[0];
    const author = wide.authorAttributions && wide.authorAttributions[0];
    return { name: wide.name, credit: author && author.displayName ? author.displayName : "" };
  }

  function stopPhoto(stop) {
    const key = stopKey(stop);

    if (Object.prototype.hasOwnProperty.call(stopPhotoCache, key)) {
      return Promise.resolve(stopPhotoCache[key]);
    }
    if (stopPhotoPending[key]) {
      return stopPhotoPending[key];
    }
    if (!hasPlacesKey() || /^Pinned spot/.test(stop.name)) {
      return Promise.resolve(null);
    }

    stopPhotoPending[key] = (async function () {
      let photos = null;
      try {
        if (stop.placeId) {
          const response = await fetch(PLACES_BASE + "places/" + encodeURIComponent(stop.placeId), {
            headers: { "X-Goog-Api-Key": placesKey(), "X-Goog-FieldMask": "photos" }
          });
          if (response.ok) { photos = (await response.json()).photos; }
        } else {
          const response = await fetch(PLACES_BASE + "places:searchText", {
            method: "POST",
            headers: { "Content-Type": "application/json", "X-Goog-Api-Key": placesKey(), "X-Goog-FieldMask": "places.photos" },
            body: JSON.stringify({
              textQuery: stop.name + ", New York",
              maxResultCount: 1,
              locationBias: { circle: { center: { latitude: stop.lat, longitude: stop.lng }, radius: 600 } }
            })
          });
          if (response.ok) {
            const data = await response.json();
            photos = data.places && data.places[0] ? data.places[0].photos : null;
          }
        }
      } catch (error) {}

      const photo = pickPhoto(photos);
      stopPhotoCache[key] = photo;
      writeStore(stopPhotoKey, stopPhotoCache);
      delete stopPhotoPending[key];
      return photo;
    })();

    return stopPhotoPending[key];
  }

  function photoSrc(photo, width) {
    return PLACES_BASE + photo.name + "/media?maxWidthPx=" + width + "&key=" + encodeURIComponent(placesKey());
  }

  // Puts a stop's photo into a box once it is found
  function fillPhoto(box, stop, width) {
    stopPhoto(stop).then(function (photo) {
      if (!photo) { return; }
      const img = el("img");
      img.alt = "";
      img.loading = "lazy";
      img.src = photoSrc(photo, width);
      img.onload = function () { box.classList.add("has-photo"); };
      img.onerror = function () { img.remove(); };
      box.insertBefore(img, box.firstChild);
    });
  }

  /* ----- A small drawing of the route's shape ----- */

  function routeSketch(route, width, height, highlight) {
    const lats = route.stops.map(function (s) { return s.lat; });
    const lngs = route.stops.map(function (s) { return s.lng; });
    const minLat = Math.min.apply(null, lats), maxLat = Math.max.apply(null, lats);
    const minLng = Math.min.apply(null, lngs), maxLng = Math.max.apply(null, lngs);
    const span = Math.max(maxLat - minLat, (maxLng - minLng) * 0.76, 0.0005);
    const pad = 14;
    const inner = { w: width - pad * 2, h: height - pad * 2 };

    const points = route.stops.map(function (s) {
      const x = pad + ((s.lng - minLng) * 0.76 / span) * inner.w + (inner.w - ((maxLng - minLng) * 0.76 / span) * inner.w) / 2;
      const y = pad + ((maxLat - s.lat) / span) * inner.h + (inner.h - ((maxLat - minLat) / span) * inner.h) / 2;
      return [x.toFixed(1), y.toFixed(1)];
    });

    let svg = '<svg viewBox="0 0 ' + width + " " + height + '" aria-hidden="true">';
    for (let i = 1; i < points.length; i++) {
      const via = legVia(route, i);
      svg += '<line x1="' + points[i - 1][0] + '" y1="' + points[i - 1][1] + '" x2="' + points[i][0] + '" y2="' + points[i][1] +
        '" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round"' + (via === "walk" ? ' stroke-dasharray="1 6"' : "") + "/>";
    }
    points.forEach(function (p, i) {
      const last = i === points.length - 1;
      if (i === highlight) {
        svg += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="10" fill="none" stroke="#FFFFFF" stroke-width="2"/>';
      }
      svg += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + (i === 0 || last || i === highlight ? 5 : 3.5) + '" fill="' + (i === 0 ? "#FFFFFF" : last ? "#2A1B10" : "#FFE3CC") + '" stroke="#FFFFFF" stroke-width="1.5"/>';
    });
    return svg + "</svg>";
  }

  function modeIcons(route) {
    const box = el("span", "route-modes");
    routeModes(route).forEach(function (mode) {
      const chip = el("span", "mode-chip " + mode);
      chip.innerHTML = icon(VIA[mode].icon);
      chip.appendChild(document.createTextNode(VIA[mode].label));
      box.appendChild(chip);
    });
    return box;
  }

  function buildRouteCard(route) {
    const card = el("button", "route-card" + (route.id === activeRouteId ? " on" : ""));
    card.type = "button";
    card.dataset.route = route.id;

    // A photo of the first stop, with the route's shape drawn on it
    const art = el("div", "route-art");
    const sketch = el("div", "route-sketch");
    sketch.innerHTML = routeSketch(route, 160, 110);
    art.appendChild(sketch);
    art.appendChild(el("span", "route-time", route.time));
    fillPhoto(art, route.stops[0], 400);
    card.appendChild(art);

    const body = el("div", "route-body");
    body.appendChild(el("strong", "", route.title));
    body.appendChild(el("span", "route-by", (route.sample ? "Sample route by " : "By ") + route.author));

    const stats = el("span", "route-stats");
    stats.appendChild(el("span", "", formatDistance(routeMiles(route))));
    stats.appendChild(el("span", "", route.stops.length + " stops"));
    const walked = el("span", "route-walked");
    walked.innerHTML = icon("check");
    walked.appendChild(document.createTextNode(walkedCount(route) + " walked"));
    stats.appendChild(walked);
    body.appendChild(stats);
    body.appendChild(modeIcons(route));

    card.appendChild(body);
    card.addEventListener("click", function () {
      openRoute(route);
    });
    return card;
  }

  function renderRoutes() {
    const list = document.getElementById("routeList");
    const strip = document.getElementById("footprintStrip");
    list.innerHTML = "";
    strip.innerHTML = "";

    const shown = filteredRoutes();

    if (shown.length === 0) {
      list.appendChild(el("li", "empty", "No routes for this time of day yet. Be the first to share one."));
    }

    shown.forEach(function (route) {
      const li = el("li");
      li.appendChild(buildRouteCard(route));
      list.appendChild(li);
    });

    communityRoutes.slice(0, 10).forEach(function (route) {
      strip.appendChild(buildRouteCard(route));
    });
  }

  /* ----- Drawing a whole route on the map ----- */

  let stopMarkers = [];
  let drawToken = 0;

  function drawStopMarkers(route, doneUntil, current) {
    stopMarkers = route.stops.map(function (stop, i) {
      let color = i === route.stops.length - 1 ? "#2A1B10" : ROUTE_COLOR;
      if (typeof doneUntil === "number" && i < doneUntil) { color = "#B9A898"; }
      const marker = numberMarker({ lat: stop.lat, lng: stop.lng }, i + 1, color);
      marker.setTitle(stop.name);
      if (i === current) { highlightStopMarker(i); }
      return marker;
    });
  }

  function highlightStopMarker(index) {
    stopMarkers.forEach(function (marker, i) {
      const icon = marker.getIcon ? marker.getIcon() : null;
      if (icon && typeof icon === "object") {
        marker.setIcon(Object.assign({}, icon, { scale: i === index ? 16 : 12 }));
        marker.setZIndex(i === index ? 970 : 950);
      }
    });
  }

  // Each leg is asked separately, so walking, subway and bus can mix
  async function drawRouteLegs(route, onlyLeg) {
    const token = ++drawToken;
    const jobs = [];

    for (let i = 1; i < route.stops.length; i++) {
      if (onlyLeg && i !== onlyLeg) { continue; }
      const via = legVia(route, i);
      const a = route.stops[i - 1];
      const b = route.stops[i];
      jobs.push(computeRoute(a, b, TRAVEL[via].mode, null, TRAVEL[via].only)
        .then(function (r) { return { path: r.path, line: TRAVEL[via].line }; })
        .catch(function () { return { path: [a, b], line: "walk" }; }));
    }

    const legs = await Promise.all(jobs);
    if (token !== drawToken) { return; }
    legs.forEach(function (leg) { drawPath(leg.path, leg.line); });
  }

  async function openRoute(route) {
    clearRoute();
    stopFollowing();
    removeWalkCircle();
    activeRouteId = route.id;
    Array.from(document.querySelectorAll('.route-card[data-route="' + route.id + '"]')).forEach(function (card) { card.classList.add("on"); });

    renderRouteDetails(route);

    if (!map) { return; }

    drawStopMarkers(route);
    const bounds = new google.maps.LatLngBounds();
    route.stops.forEach(function (s) { bounds.extend({ lat: s.lat, lng: s.lng }); });
    fitRoute(bounds);

    showRouteBanner(route.title, formatDistance(routeMiles(route)) + ", " + route.stops.length + " stops, " + routeTimeText(route).toLowerCase());
    drawRouteLegs(route);
  }

  /* ----- Route details with an interactive photo gallery ----- */

  function renderRouteDetails(route) {
    currentDetailsId = "route:" + route.id;
    layout.classList.remove("map-only");
    exploreLabel.textContent = "Bigger map";
    detailsPanel.hidden = false;
    detailsPanel.scrollTop = 0;
    detailsBody.innerHTML = "";

    detailsBody.appendChild(buildGallery(route));

    detailsBody.appendChild(el("h2", "details-title", route.title));
    detailsBody.appendChild(el("p", "details-sub", (route.sample ? "Sample route by " : "Shared by ") + route.author + ", best in the " + route.time.toLowerCase()));

    const tags = el("div", "details-status");
    (route.tags || []).forEach(function (tag) { tags.appendChild(el("span", "rating-pill", tag)); });
    tags.appendChild(el("span", "open-pill", walkedCount(route) + " walked it"));
    detailsBody.appendChild(tags);
    detailsBody.appendChild(modeIcons(route));

    const facts = el("div", "route-facts");
    [[formatDistance(routeMiles(route)), "distance"], [routeTimeText(route).replace("About ", ""), "with stops"], [String(route.stops.length), "stops"]].forEach(function (f) {
      const box = el("div");
      box.appendChild(el("b", "", f[0]));
      box.appendChild(el("span", "", f[1]));
      facts.appendChild(box);
    });
    detailsBody.appendChild(facts);

    if (route.tip) {
      detailsBody.appendChild(el("blockquote", "route-tip", route.tip));
    }

    const actions = el("div", "route-actions");

    const start = el("button", "btn-orange-sm wide");
    start.type = "button";
    start.innerHTML = icon("flag");
    start.appendChild(document.createTextNode("Start this route"));
    start.addEventListener("click", function () { startFollowing(route); });
    actions.appendChild(start);

    const walked = el("button", "save-btn big" + (walkedByMe(route) ? " on" : ""), walkedByMe(route) ? "You walked this" : "I walked this");
    walked.type = "button";
    walked.addEventListener("click", function () { markWalked(route); });
    actions.appendChild(walked);

    detailsBody.appendChild(actions);

    detailsBody.appendChild(el("h3", "details-heading", "The stops"));
    const stops = el("ol", "route-stops");
    route.stops.forEach(function (stop, i) {
      const li = el("li");
      if (i > 0) {
        const via = legVia(route, i);
        const leg = el("span", "leg-chip " + via);
        leg.innerHTML = icon(VIA[via].icon);
        leg.appendChild(document.createTextNode(VIA[via].label + ", about " + Math.max(1, Math.round(legMinutes(route, i))) + " min"));
        li.appendChild(leg);
      }
      const button = el("button", "", stop.name);
      button.type = "button";
      button.addEventListener("click", function () { gallerySelect(i); });
      li.appendChild(button);
      stops.appendChild(li);
    });
    detailsBody.appendChild(stops);
  }

  let gallerySelect = function () {};

  // Big photo of one stop, small photos of all of them. Tapping a photo
  // moves the map to that stop.
  function buildGallery(route) {
    const box = el("div", "gallery");
    const main = el("div", "gallery-main");
    const photoBox = el("div", "gallery-photo");
    const caption = el("div", "gallery-caption");
    const mini = el("div", "gallery-mini");
    const credit = el("span", "gallery-credit");

    const prev = el("button", "gallery-nav prev");
    prev.type = "button";
    prev.setAttribute("aria-label", "Previous stop");
    prev.innerHTML = '<svg class="i" viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></svg>';
    const next = el("button", "gallery-nav next");
    next.type = "button";
    next.setAttribute("aria-label", "Next stop");
    next.innerHTML = '<svg class="i" viewBox="0 0 24 24"><path d="m9 18 6-6-6-6"/></svg>';

    main.appendChild(photoBox);
    main.appendChild(mini);
    main.appendChild(caption);
    main.appendChild(credit);
    main.appendChild(prev);
    main.appendChild(next);
    box.appendChild(main);

    const thumbs = el("div", "gallery-thumbs");
    route.stops.forEach(function (stop, i) {
      const thumb = el("button", "gallery-thumb");
      thumb.type = "button";
      thumb.setAttribute("aria-label", "Stop " + (i + 1) + ": " + stop.name);
      thumb.appendChild(el("span", "thumb-num", String(i + 1)));
      fillPhoto(thumb, stop, 200);
      thumb.addEventListener("click", function () { select(i); });
      thumbs.appendChild(thumb);
    });
    box.appendChild(thumbs);

    let index = 0;

    function select(i) {
      index = (i + route.stops.length) % route.stops.length;
      const stop = route.stops[index];

      photoBox.innerHTML = "";
      photoBox.classList.remove("has-photo");
      photoBox.appendChild(el("div", "gallery-fallback"));
      credit.textContent = "";
      stopPhoto(stop).then(function (photo) {
        if (!photo || route.stops[index] !== stop) { return; }
        const img = el("img");
        img.alt = stop.name;
        img.src = photoSrc(photo, 800);
        img.onload = function () { photoBox.classList.add("has-photo"); };
        photoBox.appendChild(img);
        credit.textContent = photo.credit ? "Photo: " + photo.credit : "";
      });

      caption.innerHTML = "";
      caption.appendChild(el("span", "thumb-num", String(index + 1)));
      const text = el("div");
      text.appendChild(el("strong", "", stop.name));
      text.appendChild(el("small", "", index === 0 ? "Start here" : "Then " + VIA[legVia(route, index)].label.toLowerCase() + " here, about " + Math.max(1, Math.round(legMinutes(route, index))) + " min"));
      caption.appendChild(text);

      mini.innerHTML = routeSketch(route, 120, 90, index);

      Array.from(thumbs.children).forEach(function (t, k) { t.setAttribute("aria-current", k === index); });
      thumbs.children[index].scrollIntoView({ block: "nearest", inline: "nearest" });

      if (map && activeRouteId === route.id && !following) {
        map.panTo({ lat: stop.lat, lng: stop.lng });
        if (map.getZoom && map.getZoom() < 15) { map.setZoom(16); }
        highlightStopMarker(index);
      }
    }

    prev.addEventListener("click", function () { select(index - 1); });
    next.addEventListener("click", function () { select(index + 1); });
    gallerySelect = select;

    // First stop, without moving the map (the whole route is shown first)
    setTimeout(function () {
      const keepMap = map;
      const hold = activeRouteId;
      activeRouteId = null;
      select(0);
      activeRouteId = hold;
      return keepMap;
    }, 0);

    return box;
  }

  async function markWalked(route) {
    const walked = readStore(walkedKey, {});
    if (walked[route.id]) {
      toast("You already marked this route as walked.");
      return;
    }

    if (route.source === "server") {
      try {
        const response = await fetch("/api/routes/" + encodeURIComponent(route.id) + "/walked", { method: "POST" });
        if (response.ok) {
          const body = await response.json();
          route.walked = body.walked;
        }
      } catch (error) {}
    }

    walked[route.id] = true;
    writeStore(walkedKey, walked);
    toast("Thanks! Your walk helps others find good routes.");
    renderRoutes();
  }

  /* ----- "Start this route": guided, stop by stop ----- */

  var following = null;   // { route, step }  step 0 = getting to the first stop

  function stopFollowing() {
    following = null;
    document.querySelector(".map-card").classList.remove("following");
  }

  function startFollowing(route) {
    following = { route: route, step: 0 };
    document.querySelector(".map-card").classList.add("following");
    renderFollowStep();
  }

  function followBack() {
    if (following && following.step > 0) {
      following.step--;
      renderFollowStep();
    }
  }

  function followNext() {
    if (!following) { return; }
    if (following.step >= following.route.stops.length - 1) {
      finishFollowing();
      return;
    }
    following.step++;
    renderFollowStep();
  }

  function renderFollowStep() {
    const route = following.route;
    const step = following.step;
    const total = route.stops.length;
    const target = route.stops[step];
    const isStart = step === 0;

    currentDetailsId = "follow:" + route.id;
    detailsPanel.hidden = false;
    detailsPanel.scrollTop = 0;
    detailsBody.innerHTML = "";

    // Header
    const head = el("div", "follow-head");
    const headText = el("div");
    headText.appendChild(el("span", "follow-label", "Following"));
    headText.appendChild(el("strong", "", route.title));
    head.appendChild(headText);
    const stop = el("button", "text-btn", "Stop");
    stop.type = "button";
    stop.addEventListener("click", function () {
      stopFollowing();
      openRoute(route);
    });
    head.appendChild(stop);
    detailsBody.appendChild(head);

    // Progress: one dot per stop
    const progress = el("ol", "follow-progress");
    route.stops.forEach(function (s, i) {
      const dot = el("li", i < step ? "done" : i === step ? "now" : "");
      dot.title = s.name;
      dot.appendChild(el("span", "", String(i + 1)));
      progress.appendChild(dot);
    });
    detailsBody.appendChild(progress);

    // Where we are going now
    const card = el("div", "follow-card");
    const photo = el("div", "follow-photo");
    photo.appendChild(el("span", "thumb-num", String(step + 1)));
    fillPhoto(photo, target, 600);
    card.appendChild(photo);

    const text = el("div", "follow-text");
    text.appendChild(el("span", "follow-label", isStart ? "First, get to the start" : "Stop " + (step + 1) + " of " + total));
    text.appendChild(el("h2", "details-title", target.name));
    card.appendChild(text);
    detailsBody.appendChild(card);

    // How to get there
    let travelKey;
    let from;

    if (isStart) {
      from = startPoint();
      const far = distanceMiles(from.lat, from.lng, target.lat, target.lng) > 1;
      travelKey = following.startMode || (far ? "transit" : "walk");
      detailsBody.appendChild(el("p", "dir-from", "From " + from.label + ". Choose how to get there:"));

      const choices = el("div", "dir-modes");
      DIRECTION_CHOICES.forEach(function (key) {
        const b = el("button", "dir-mode" + (key === travelKey ? " on" : ""));
        b.type = "button";
        b.innerHTML = icon(TRAVEL[key].icon);
        b.appendChild(document.createTextNode(TRAVEL[key].label));
        b.addEventListener("click", function () {
          following.startMode = key;
          renderFollowStep();
        });
        choices.appendChild(b);
      });
      detailsBody.appendChild(choices);
    } else {
      from = route.stops[step - 1];
      travelKey = legVia(route, step);
      const leg = el("p", "leg-chip big " + travelKey);
      leg.innerHTML = icon(VIA[travelKey].icon);
      leg.appendChild(document.createTextNode(VIA[travelKey].label + " from " + from.name));
      detailsBody.appendChild(leg);
    }

    const result = el("div", "dir-result");
    detailsBody.appendChild(result);

    // Buttons
    const buttons = el("div", "follow-buttons");
    if (step > 0) {
      const back = el("button", "save-btn big", "Back");
      back.type = "button";
      back.addEventListener("click", followBack);
      buttons.appendChild(back);
    }
    const last = step === total - 1;
    const next = el("button", "btn-orange-sm wide", isStart ? "I'm at the start" : last ? "I made it! Finish" : "I'm here, next stop");
    next.type = "button";
    next.addEventListener("click", followNext);
    buttons.appendChild(next);
    detailsBody.appendChild(buttons);

    // Map: all stops, done ones grey, and only this leg drawn
    if (!map) { return; }
    clearRoute();
    activeRouteId = route.id;
    drawStopMarkers(route, step, step);
    if (isStart) { youDot(from); }
    showRouteBanner(isStart ? "To the start: " + target.name : "Stop " + (step + 1) + " of " + total + ": " + target.name, route.title);

    const myStep = step;
    directionsInto(result, from, target, travelKey, {
      isStale: function () { return !following || following.step !== myStep || following.route !== route; }
    });
  }

  function finishFollowing() {
    const route = following.route;
    stopFollowing();

    detailsBody.innerHTML = "";
    const done = el("div", "follow-done");
    done.innerHTML = icon("check");
    done.appendChild(el("h2", "details-title", "Route complete!"));
    done.appendChild(el("p", "details-sub", "You finished “" + route.title + "”. Nice walk."));
    detailsBody.appendChild(done);

    const actions = el("div", "route-actions");
    const share = el("button", "btn-orange-sm wide", "Share a route of your own");
    share.type = "button";
    share.addEventListener("click", renderShareForm);
    const back = el("button", "save-btn big", "Back to the route");
    back.type = "button";
    back.addEventListener("click", function () { openRoute(route); });
    actions.appendChild(share);
    actions.appendChild(back);
    detailsBody.appendChild(actions);

    if (!walkedByMe(route)) {
      markWalked(route);
    }
  }

  /* ----- Sharing a route: any places in New York, walk, subway or bus ----- */

  const MAX_STOPS = 8;
  var draft = null;
  var pickOnMap = false;
  let addTab = "search";

  function inNewYork(lat, lng) {
    return lat > 40.4 && lat < 41.0 && lng > -74.3 && lng < -73.6;
  }

  function setPickOnMap(on) {
    pickOnMap = on;
    document.querySelector(".map-card").classList.toggle("picking", on);
    document.getElementById("pickHint").hidden = !on;
  }

  function addDraftStop(stop) {
    if (!draft) { return; }
    if (draft.stops.length >= MAX_STOPS) {
      toast("A route can have up to " + MAX_STOPS + " stops.");
      return;
    }
    if (!inNewYork(stop.lat, stop.lng)) {
      toast("Pick a place in New York City.");
      return;
    }
    draft.stops.push({
      name: stop.name,
      lat: stop.lat,
      lng: stop.lng,
      placeId: stop.placeId || null,
      via: draft.stops.length === 0 ? null : "walk"
    });
    renderShareForm();
    toast("Added “" + stop.name + "” as stop " + draft.stops.length);
  }

  // A tap on the map: use the name of the nearest place, if there is one
  async function addPickedStop(lat, lng) {
    let name = "Pinned spot";
    let placeId = null;

    if (hasPlacesKey()) {
      try {
        const response = await fetch(PLACES_BASE + "places:searchNearby", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Goog-Api-Key": placesKey(), "X-Goog-FieldMask": "places.id,places.displayName,places.location" },
          body: JSON.stringify({
            maxResultCount: 1,
            rankPreference: "DISTANCE",
            locationRestriction: { circle: { center: { latitude: lat, longitude: lng }, radius: 60 } }
          })
        });
        if (response.ok) {
          const place = ((await response.json()).places || [])[0];
          if (place && place.displayName) {
            name = place.displayName.text;
            placeId = place.id;
            lat = place.location.latitude;
            lng = place.location.longitude;
          }
        }
      } catch (error) {}
    }

    addDraftStop({ name: name, lat: lat, lng: lng, placeId: placeId });
  }

  async function searchPlacesFor(query, resultsBox) {
    resultsBox.innerHTML = "";
    resultsBox.appendChild(el("li", "muted-line", "Searching…"));

    if (!hasPlacesKey()) {
      resultsBox.innerHTML = "";
      resultsBox.appendChild(el("li", "muted-line", "Searching needs your Google key in config.js."));
      return;
    }

    try {
      const response = await fetch(PLACES_BASE + "places:searchText", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Goog-Api-Key": placesKey(), "X-Goog-FieldMask": "places.id,places.displayName,places.formattedAddress,places.location" },
        body: JSON.stringify({
          textQuery: query,
          maxResultCount: 6,
          locationBias: { circle: { center: { latitude: 40.73, longitude: -73.97 }, radius: 30000 } }
        })
      });
      if (!response.ok) { throw new Error(await readGoogleError(response)); }
      const places = ((await response.json()).places || []).filter(function (p) {
        return p.location && inNewYork(p.location.latitude, p.location.longitude);
      });

      resultsBox.innerHTML = "";
      if (places.length === 0) {
        resultsBox.appendChild(el("li", "muted-line", "Nothing found in New York for “" + query + "”."));
        return;
      }

      places.forEach(function (p) {
        const li = el("li");
        const button = el("button", "add-result");
        button.type = "button";
        const text = el("span");
        text.appendChild(el("strong", "", p.displayName ? p.displayName.text : "Place"));
        text.appendChild(el("small", "", (p.formattedAddress || "").split(",").slice(0, 2).join(",")));
        button.appendChild(text);
        button.appendChild(el("span", "add-plus", "Add"));
        button.addEventListener("click", function () {
          addDraftStop({ name: p.displayName ? p.displayName.text : "Place", lat: p.location.latitude, lng: p.location.longitude, placeId: p.id });
        });
        li.appendChild(button);
        resultsBox.appendChild(li);
      });
    } catch (error) {
      resultsBox.innerHTML = "";
      resultsBox.appendChild(el("li", "muted-line", "Could not search: " + error.message));
    }
  }

  // Shows the route being built: numbered stops joined by lines
  function previewDraft() {
    if (!map || !draft) { return; }
    clearRoute();
    if (draft.stops.length === 0) { return; }

    const preview = { stops: draft.stops };
    drawStopMarkers(preview);
    for (let i = 1; i < draft.stops.length; i++) {
      const via = draft.stops[i].via || "walk";
      drawPath([draft.stops[i - 1], draft.stops[i]], via === "walk" ? "walk" : via === "bus" ? "bus" : "transit");
    }
    if (draft.stops.length > 1) {
      fitMapToItems(draft.stops);
    } else {
      map.panTo({ lat: draft.stops[0].lat, lng: draft.stops[0].lng });
    }
    showRouteBanner(draft.title || "Your new route", draft.stops.length + (draft.stops.length === 1 ? " stop" : " stops") + " so far");
  }

  function renderShareForm() {
    if (!draft) {
      draft = { title: "", time: "Morning", tip: "", stops: [] };
    }
    stopFollowing();

    currentDetailsId = "share";
    layout.classList.remove("map-only");
    detailsPanel.hidden = false;
    detailsBody.innerHTML = "";

    detailsBody.appendChild(el("h2", "details-title", "Share your route"));
    detailsBody.appendChild(el("p", "details-sub", "Add the places you visited, in order, anywhere in New York. For each stop, say how you got there."));

    const form = el("form", "share-form");
    form.noValidate = true;

    const title = el("input");
    title.type = "text";
    title.maxLength = 80;
    title.placeholder = "For example: Coffee crawl in the West Village";
    title.value = draft.title;
    title.addEventListener("input", function () { draft.title = title.value; });
    form.appendChild(labelled("Route name", title));

    const time = el("select");
    ["Morning", "Afternoon", "Evening"].forEach(function (t) {
      const option = el("option", "", t);
      option.selected = t === draft.time;
      time.appendChild(option);
    });
    time.addEventListener("change", function () { draft.time = time.value; });
    form.appendChild(labelled("Best time to do it", time));

    const tip = el("textarea");
    tip.maxLength = 280;
    tip.rows = 2;
    tip.placeholder = "One tip for the next person (optional)";
    tip.value = draft.tip;
    tip.addEventListener("input", function () { draft.tip = tip.value; });
    form.appendChild(labelled("Your tip", tip));

    /* The stops so far */
    const stopsHead = el("div", "share-stops-head");
    stopsHead.appendChild(el("span", "share-label", "Your stops"));
    stopsHead.appendChild(el("span", "share-count", draft.stops.length + " of " + MAX_STOPS));
    form.appendChild(stopsHead);

    const list = el("ol", "draft-stops");
    if (draft.stops.length === 0) {
      list.appendChild(el("li", "muted-line", "No stops yet. Add the first one below."));
    }

    draft.stops.forEach(function (stop, i) {
      const li = el("li");

      if (i > 0) {
        const how = el("div", "how-row");
        how.appendChild(el("span", "", "Got here by"));
        const options = el("div", "how-options");
        Object.keys(VIA).forEach(function (key) {
          const b = el("button", "how-option " + key);
          b.type = "button";
          b.setAttribute("aria-pressed", (stop.via || "walk") === key);
          b.innerHTML = icon(VIA[key].icon);
          b.appendChild(document.createTextNode(VIA[key].label));
          b.addEventListener("click", function () {
            stop.via = key;
            renderShareForm();
          });
          options.appendChild(b);
        });
        how.appendChild(options);
        li.appendChild(how);
      }

      const row = el("div", "draft-row");
      row.appendChild(el("span", "stop-num", String(i + 1)));

      const name = el("input", "draft-name");
      name.type = "text";
      name.maxLength = 80;
      name.value = stop.name;
      name.setAttribute("aria-label", "Name of stop " + (i + 1));
      name.addEventListener("input", function () { stop.name = name.value; });
      row.appendChild(name);

      const tools = el("div", "draft-tools");
      [["up", "Move up", "M18 15l-6-6-6 6", i > 0], ["down", "Move down", "M6 9l6 6 6-6", i < draft.stops.length - 1], ["remove", "Remove", "M18 6 6 18M6 6l12 12", true]].forEach(function (t) {
        const b = el("button", "draft-tool");
        b.type = "button";
        b.disabled = !t[3];
        b.setAttribute("aria-label", t[1] + " stop " + (i + 1));
        b.innerHTML = '<svg class="i" viewBox="0 0 24 24"><path d="' + t[2] + '"/></svg>';
        b.addEventListener("click", function () {
          if (t[0] === "remove") {
            draft.stops.splice(i, 1);
          } else {
            const j = t[0] === "up" ? i - 1 : i + 1;
            const moved = draft.stops.splice(i, 1)[0];
            draft.stops.splice(j, 0, moved);
          }
          // The first stop never has a "got here by"
          draft.stops.forEach(function (s, k) { s.via = k === 0 ? null : (s.via || "walk"); });
          renderShareForm();
        });
        tools.appendChild(b);
      });
      row.appendChild(tools);
      li.appendChild(row);
      list.appendChild(li);
    });
    form.appendChild(list);

    /* Adding a stop: search, tap the map or saved places */
    const adder = el("div", "adder");
    const tabs = el("div", "adder-tabs");
    [["search", "Search"], ["map", "Tap the map"], ["saved", "Saved places"]].forEach(function (t) {
      const b = el("button", "", t[1]);
      b.type = "button";
      b.setAttribute("aria-selected", addTab === t[0]);
      b.addEventListener("click", function () {
        addTab = t[0];
        setPickOnMap(addTab === "map");
        renderShareForm();
      });
      tabs.appendChild(b);
    });
    adder.appendChild(tabs);

    const pane = el("div", "adder-pane");

    if (addTab === "search") {
      const searchRow = el("div", "adder-search");
      const query = el("input");
      query.type = "search";
      query.placeholder = "Search a place, e.g. Joe's Pizza or Bryant Park";
      const go = el("button", "btn-orange-sm", "Search");
      go.type = "button";
      const results = el("ul", "add-results");
      go.addEventListener("click", function () {
        if (query.value.trim().length > 1) { searchPlacesFor(query.value.trim(), results); }
      });
      query.addEventListener("keydown", function (event) {
        if (event.key === "Enter") {
          event.preventDefault();
          go.click();
        }
      });
      searchRow.appendChild(query);
      searchRow.appendChild(go);
      pane.appendChild(searchRow);
      pane.appendChild(results);
      setTimeout(function () { query.focus(); }, 50);
    } else if (addTab === "map") {
      const note = el("p", "adder-note");
      note.innerHTML = icon("pin");
      note.appendChild(document.createTextNode("Tap anywhere on the map to add a stop there. Sojourn uses the name of the closest place, and you can rename it."));
      pane.appendChild(note);
    } else {
      const saved = favoritesList().filter(function (f) { return typeof f.lat === "number" && inNewYork(f.lat, f.lng); });
      if (saved.length === 0) {
        pane.appendChild(el("p", "adder-note", "No saved places yet. Tap the star on any place to save it."));
      }
      const results = el("ul", "add-results");
      saved.forEach(function (place) {
        const li = el("li");
        const button = el("button", "add-result");
        button.type = "button";
        const text = el("span");
        text.appendChild(el("strong", "", place.name));
        text.appendChild(el("small", "", place.typeLabel || "Saved place"));
        button.appendChild(text);
        button.appendChild(el("span", "add-plus", "Add"));
        button.addEventListener("click", function () {
          addDraftStop({ name: place.name, lat: place.lat, lng: place.lng, placeId: place.placeId });
        });
        li.appendChild(button);
        results.appendChild(li);
      });
      pane.appendChild(results);
    }

    adder.appendChild(pane);
    form.appendChild(adder);

    const error = el("p", "details-error");
    error.hidden = true;
    form.appendChild(error);

    const submit = el("button", "btn-orange-sm wide", "Publish route");
    submit.type = "submit";
    form.appendChild(submit);

    const cancel = el("button", "text-btn center", "Discard this route");
    cancel.type = "button";
    cancel.addEventListener("click", function () {
      draft = null;
      setPickOnMap(false);
      clearRoute();
      closeDetails();
    });
    form.appendChild(cancel);

    form.addEventListener("submit", async function (event) {
      event.preventDefault();

      const name = draft.title.trim();
      if (name.length < 4) { error.textContent = "Give your route a name of at least 4 characters."; error.hidden = false; return; }
      if (draft.stops.length < 2) { error.textContent = "Add at least two stops."; error.hidden = false; return; }
      if (draft.stops.some(function (s) { return !s.name.trim(); })) { error.textContent = "Every stop needs a name."; error.hidden = false; return; }

      const route = {
        title: name,
        author: shortName(),
        time: draft.time,
        tip: draft.tip.trim(),
        tags: [],
        stops: draft.stops.map(function (s, i) {
          return { name: s.name.trim(), lat: s.lat, lng: s.lng, placeId: s.placeId || null, via: i === 0 ? null : (s.via || "walk") };
        })
      };

      submit.disabled = true;
      let published = null;

      try {
        const response = await fetch("/api/routes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(route)
        });
        const body = await response.json();
        if (!response.ok) { throw new Error(body.message || "Server error"); }
        // Older servers may not keep "via": put it back from what was sent
        published = Object.assign({ source: "server" }, body.route);
        published.stops = published.stops.map(function (s, i) { return Object.assign({ via: route.stops[i] ? route.stops[i].via : "walk" }, s); });
        toast("Route published. Thanks for sharing!");
      } catch (problem) {
        // Server not reachable: keep it on this device for now
        published = Object.assign({ id: "local-" + Date.now(), walked: 0, source: "local" }, route);
        const local = readStore(localRoutesKey, []);
        local.unshift(published);
        writeStore(localRoutesKey, local);
        toast("Saved on this device. Start the server to share it with everyone.");
      }

      draft = null;
      setPickOnMap(false);
      communityRoutes = [published].concat(communityRoutes);
      setView("routes");
      openRoute(published);
    });

    detailsBody.appendChild(form);
    previewDraft();
  }

  function labelled(text, input) {
    const label = el("label", "share-field");
    label.appendChild(el("span", "share-label", text));
    label.appendChild(input);
    return label;
  }

  document.getElementById("shareRouteBtn").addEventListener("click", renderShareForm);

  document.getElementById("allRoutesBtn").addEventListener("click", function () {
    setView("routes");
  });

  Array.from(document.querySelectorAll("#routeFilters .filter")).forEach(function (chip) {
    chip.addEventListener("click", function () {
      routeTimeFilter = chip.dataset.time;
      Array.from(document.querySelectorAll("#routeFilters .filter")).forEach(function (other) {
        other.classList.toggle("active", other === chip);
      });
      refreshView(true);
    });
  });


  /* ---------- 9e. SETTINGS AND THE GUIDED TOUR ---------- */

  // Settings changed in the Settings panel: apply them right away
  window.addEventListener("sojourn:settings", function () {
    favorites = loadFavorites();
    updateFavoriteCount();

    const night = appSettings().mapLook === "night";
    document.querySelector(".map-card").classList.toggle("night", night);
    if (map) { map.setOptions({ styles: currentMapStyle() }); }

    document.getElementById("greeting").textContent = timeGreeting + ", " + shownName().split(" ")[0];

    if (view === "favorites" || view === "foryou") {
      refreshView(false);
    } else {
      renderList();
      syncStars();
    }
    renderRoutes();
  });

  // Tools the day planner (planner.js) borrows from the map page
  window.SojournMap = {
    hasMap: function () { return Boolean(map); },
    placesBase: PLACES_BASE,
    placesKey: placesKey,
    hasPlacesKey: hasPlacesKey,
    distanceMiles: distanceMiles,
    startPoint: startPoint,
    mapCenter: function () {
      if (!map) { return { lat: TIMES_SQUARE.lat, lng: TIMES_SQUARE.lng }; }
      const c = map.getCenter();
      return { lat: c.lat(), lng: c.lng() };
    },
    computeRoute: computeRoute,
    travel: TRAVEL,
    stopPhoto: stopPhoto,
    photoSrc: photoSrc,
    icon: icon,
    toast: toast,
    // Draws a plan like a Footprints route: numbered stops and each leg
    showPlan: function (route, title, meta) {
      if (!map) { return; }
      stopFollowing();
      clearRoute();
      if (infoWindow) { infoWindow.close(); }
      removeWalkCircle();
      activeRouteId = route.id;
      drawStopMarkers(route);
      const bounds = new google.maps.LatLngBounds();
      route.stops.forEach(function (s) { bounds.extend({ lat: s.lat, lng: s.lng }); });
      fitRoute(bounds);
      showRouteBanner(title, meta);
      drawRouteLegs(route);
    },
    focusStop: function (route, index) {
      if (!map) { return; }
      const stop = route.stops[index];
      map.panTo({ lat: stop.lat, lng: stop.lng });
      if (map.getZoom() < 15) { map.setZoom(15); }
      highlightStopMarker(index);
    },
    clear: function () { clearRoute(); },
    startRoute: function (route) {
      closeDetails();
      startFollowing(route);
    },
    shareRoute: function (route) {
      draft = {
        title: route.title,
        time: route.time || "Evening",
        tip: route.tip || "",
        stops: route.stops.map(function (s, i) {
          return { name: s.name, lat: s.lat, lng: s.lng, placeId: s.placeId || null, via: i === 0 ? null : (s.via || "walk") };
        })
      };
      addTab = "search";
      renderShareForm();
    },
    openPlace: function (placeId) {
      openPlaceFromLink(placeId, null);
    }
  };

  // Steps for Help > Show me around
  window.SojournTour = [
    { el: "#placeSearchForm", title: "Search anything", text: "Type any place in New York, like SoHo, MoMA or a pizza spot, to see it on the map and look around it." },
    { el: "#tabs", title: "Choose what to explore", text: "Transit for stations and stops, Places for things to do, For you for picks that match your interests, Saved for your starred places." },
    { el: "#modes", title: "Ways to get around", text: "See subway, bus and train stops, taxi stands, or pick Walk to see what is within 5 to 20 minutes on foot.", before: function () { setView("transit"); } },
    { el: ".map-card", title: "Sojourn's map", text: "Each pin shows what a place is. Tap a place for details, then press Walk, Transit or Taxi to see the way drawn right here." },
    { el: "#nearBtnMap", title: "Near me", text: "Start from where you are. Without it, Sojourn uses Times Square as an example." },
    { el: ".tab[data-view=routes]", title: "Footprints", text: "Routes shared by other people. Open one and press Start this route to be guided stop by stop, or share your own." },
    { el: ".sojo-fab", title: "Plan my day with Sojo", text: "Tell Sojo when you are free and what you would like to do. Sojo plans the stops, the timing and the way between them." },
    { el: ".rail-end", title: "Settings and help", text: "Change your name, interests, units and map look in Settings. Help brings you back to this tour any time." }
  ];


  /* ---------- 10. NEAR ME ---------- */

  function showYouAreHere() {
    if (!map || !userPosition) {
      return;
    }

    if (youMarker) {
      youMarker.setMap(null);
    }

    youMarker = new google.maps.Marker({
      position: { lat: userPosition.lat, lng: userPosition.lng },
      map: map,
      title: userPosition.demo ? "Example location: Times Square" : "You are here",
      zIndex: 999,
      icon: {
        path: google.maps.SymbolPath.CIRCLE,
        scale: 9,
        fillColor: "#2D7FF9",
        fillOpacity: 1,
        strokeColor: "#FFFFFF",
        strokeWeight: 3
      }
    });

    map.setCenter({ lat: userPosition.lat, lng: userPosition.lng });
    map.setZoom(15);
  }

  function applyPosition(lat, lng, isDemo) {
    userPosition = { lat: lat, lng: lng, demo: isDemo };
    showYouAreHere();

    // Google searches are done around the person
    refreshView(false, needsNearbySearch() ? { lat: lat, lng: lng } : undefined);
    listElement.scrollTop = 0;
  }

  function useExampleLocation(message) {
    toast(message);
    applyPosition(TIMES_SQUARE.lat, TIMES_SQUARE.lng, true);
  }

  function findNearMe() {
    if (subwayStations.length === 0) {
      toast("The stations are still loading. Try again in a moment.");
      return;
    }

    if (!navigator.geolocation) {
      useExampleLocation("Location is not available here, so Sojourn is using Times Square as an example.");
      return;
    }

    toast("Finding your location…");

    navigator.geolocation.getCurrentPosition(
      function (position) {
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;

        // Closest subway station to the person
        let nearest = Infinity;
        subwayStations.forEach(function (station) {
          nearest = Math.min(nearest, distanceMiles(lat, lng, station.lat, station.lng));
        });

        if (nearest > 40) {
          useExampleLocation("You are outside New York, so Sojourn is using Times Square as an example location.");
        } else {
          applyPosition(lat, lng, false);
        }
      },
      function () {
        useExampleLocation("Could not get your location, so Sojourn is using Times Square as an example.");
      },
      { timeout: 8000 }
    );
  }

  document.getElementById("nearBtn").addEventListener("click", findNearMe);
  document.getElementById("nearBtnMap").addEventListener("click", findNearMe);


  /* ---------- 11. START ---------- */

  // Someone who just signed up gets the tour the first time they open
  // the map page.
  // Not when they arrive from a link that opens something else.
  // Before the tour: close anything covering the page
  window.SojournTourPrepare = function () {
    if (!detailsPanel.hidden) { closeDetails(); }
    layout.classList.remove("map-only");
    exploreLabel.textContent = "Bigger map";
  };

  (function firstVisitTour() {
    // Starts by itself (1) once for a brand-new account, marked by the
    // sign-up page (auth.js), or (2) when Help on another page sent the
    // person here with ?tour=1. People logging in to an existing account
    // do not get it by itself, but can always start it from Help.
    const key = "sojournNewUser_" + user.name.toLowerCase();
    let isNew = false;
    try { isNew = localStorage.getItem(key) === "yes"; } catch (error) {}
    const params = new URLSearchParams(window.location.search);
    const asked = params.get("tour") === "1";

    if (asked) {
      // Take ?tour=1 out of the address, so a refresh does not start it again
      params.delete("tour");
      const rest = params.toString();
      history.replaceState(null, "", "app.html" + (rest ? "?" + rest : ""));
    }

    // Sojo opened from a link: leave the tour for the next visit
    if ((!isNew && !asked) || params.get("plan")) { return; }

    let tries = 0;
    setTimeout(function tryStart() {
      tries++;
      const ready = window.SojournShell && window.SojournShell.startTour && document.querySelector("#placeSearchForm");
      const busy = document.querySelector("dialog[open]") || document.querySelector(".tour-card");
      if ((!ready || busy) && tries < 10) {
        setTimeout(tryStart, 700);
        return;
      }
      if (!ready || busy) { return; }
      try { localStorage.removeItem(key); } catch (error) {}
      window.SojournTourPrepare();
      window.SojournShell.startTour(window.SojournTour);
    }, 1200);
  })();

  updateFavoriteCount();
  loadGoogleMaps();
  loadRoutes();

  fetch(STATIONS_URL)
    .then(function (response) {
      if (!response.ok) {
        throw new Error("Station data request failed");
      }
      return response.json();
    })
    .then(function (rows) {
      subwayStations = rows
        .map(normalizeStation)
        .filter(function (station) {
          return !isNaN(station.lat) && !isNaN(station.lng);
        });

      refreshView(false);
    })
    .catch(function () {
      countElement.textContent = "Could not load stations";
      toast("Could not load the MTA station data. Check your internet connection and refresh.");
    });

})();
