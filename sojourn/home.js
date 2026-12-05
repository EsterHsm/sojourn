/* =========================================================
   SOJOURN – Home page behaviour
   (the side bar comes from shell.js, shared with the map page)

   1 Who is logged in    | 2 Settings and data  | 3 Icons
   4 Helpers             | 5 Profile and trips  | 6 Favorites
   7 Interests sheet     | 8 Greeting           | 9 Weather and sunset
   10 Dates and trips    | 11 Budget planner    | 12 Places near you
   13 Mini map           | 14 Trending around NYC: banner and list
   15 Local tips         | 16 Subway stations   | 17 Location
   18 Start

   - Interests, trips, budget choices and favorites are saved in this
     browser (localStorage), per user, like the favorites in app.js.
   - Places and ratings: Google Places API (New). Trending photos are your own (images/trending).
     Mini map: Google Maps JavaScript API (same key as the map page).
     Weather and sunset: Open-Meteo (free, no key). Stations: MTA.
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

  if (!user || !user.name) {
    window.location.replace("signup.html#login");
    return;
  }

  const firstName = user.name.split(" ")[0];
  const userKey = user.name.toLowerCase();

  document.getElementById("userName").textContent = user.name;
  document.getElementById("avatar").textContent = firstName.charAt(0).toUpperCase();

  document.getElementById("logoutBtn").addEventListener("click", function () {
    try {
      localStorage.removeItem("sojournUser");
    } catch (error) {}
    window.location.href = "index.html";
  });


  /* ---------- 2. SETTINGS AND DATA ---------- */

  const PLACES_BASE = "https://places.googleapis.com/v1/";
  const STATIONS_URL = "https://data.ny.gov/resource/39hk-dx4f.json?$limit=2000";
  const NYC_CENTER = { lat: 40.7128, lng: -74.006 };
  const TIMES_SQUARE = { lat: 40.758, lng: -73.9855, label: "Times Square", demo: true };
  const FEED_CACHE_MINUTES = 10;

  // What the person can pick. categoryId matches the Places tab in app.js
  const INTERESTS = [
    { id: "food", label: "Food", tab: "Where to eat", icon: "food", hint: "Restaurants and local spots", types: ["restaurant"], categoryId: "restaurants", setting: "indoor" },
    { id: "coffee", label: "Coffee", tab: "Coffee", icon: "coffee", hint: "Cafés and coffee shops", types: ["cafe", "coffee_shop"], categoryId: "cafes", setting: "indoor" },
    { id: "art", label: "Art and museums", tab: "Museums", icon: "museum", hint: "Museums and galleries", types: ["museum", "art_gallery"], categoryId: "museums", setting: "indoor" },
    { id: "nature", label: "Parks", tab: "Parks", icon: "park", hint: "Green space and gardens", types: ["park"], categoryId: "parks", setting: "outdoor" },
    { id: "landmarks", label: "Landmarks", tab: "What to see", icon: "camera", hint: "The sights New York is known for", types: ["tourist_attraction"], categoryId: "attractions", setting: "mixed" },
    { id: "shopping", label: "Shopping", tab: "Where to shop", icon: "bag", hint: "Stores and markets", types: ["shopping_mall", "clothing_store"], categoryId: "shopping", setting: "indoor" },
    { id: "nightlife", label: "Nightlife", tab: "Nightlife", icon: "glass", hint: "Bars and clubs", types: ["bar", "night_club"], categoryId: "nightlife", setting: "indoor" },
    { id: "shows", label: "Live shows", tab: "Shows", icon: "ticket", hint: "Theaters and performances", types: ["performing_arts_theater"], categoryId: "shows", setting: "indoor" }
  ];

  const DEFAULT_INTERESTS = ["landmarks", "food", "coffee"];

  // The map page still draws its own small badges for saved places
  const APP_BADGES = {
    restaurants: "🍽️", cafes: "☕", museums: "🏛️", parks: "🌳",
    attractions: "🎡", shopping: "🛍️", nightlife: "🍸", shows: "🎭"
  };

  /* Places trending around NYC. "months" = only shown in those months.
     image = YOUR photo. Save it in the images/trending folder with this
     exact name. If the file is missing, the Google photo is used. */
  const TRENDING = [
    { query: "Rockefeller Center, New York", name: "Rockefeller Center", borough: "Manhattan", image: "images/trending/rockefeller-center.jpg", why: "The holiday tree, the skating rink and the Fifth Avenue windows.", tag: "This season", months: [11, 12, 1] },
    { query: "Bryant Park Winter Village, New York", name: "Bryant Park Winter Village", borough: "Manhattan", image: "images/trending/bryant-park-winter-village.jpg", why: "Free-admission skating and a holiday market in Midtown.", tag: "This season", months: [11, 12, 1, 2] },
    { query: "Bronx Zoo Holiday Lights", name: "Bronx Zoo Holiday Lights", borough: "Bronx", image: "images/trending/bronx-zoo-holiday-lights.jpg", why: "Evening walks past glowing animal lanterns.", tag: "This season", months: [11, 12, 1] },
    { query: "New York Botanical Garden Holiday Train Show", name: "Holiday Train Show", borough: "Bronx", image: "images/trending/holiday-train-show.jpg", why: "Model trains running past landmarks built from bark and leaves.", tag: "This season", months: [11, 12, 1] },
    { query: "Union Square Holiday Market, New York", name: "Union Square Holiday Market", borough: "Manhattan", image: "images/trending/union-square-holiday-market.jpg", why: "Over a hundred stalls of local makers and warm food.", tag: "This season", months: [11, 12] },
    { query: "Dyker Heights Christmas Lights, Brooklyn", name: "Dyker Heights lights", borough: "Brooklyn", image: "images/trending/dyker-heights-lights.jpg", why: "Whole Brooklyn blocks covered in holiday lights.", tag: "This season", months: [12] },
    { query: "Little Island, New York", name: "Little Island", borough: "Manhattan", image: "images/trending/little-island.jpg", why: "A park floating on tulip-shaped piers in the Hudson.", tag: "Popular now" },
    { query: "SUMMIT One Vanderbilt, New York", name: "SUMMIT One Vanderbilt", borough: "Manhattan", image: "images/trending/summit-one-vanderbilt.jpg", why: "Mirrored rooms about 1,000 feet above Grand Central.", tag: "Popular now" },
    { query: "DUMBO, Brooklyn", name: "DUMBO", borough: "Brooklyn", image: "images/trending/dumbo.jpg", why: "Cobblestones and the classic Manhattan Bridge photo.", tag: "Popular now" },
    { query: "Domino Park, Brooklyn", name: "Domino Park", borough: "Brooklyn", image: "images/trending/domino-park.jpg", why: "A waterfront park in Williamsburg facing the skyline.", tag: "Popular now" },
    { query: "Chelsea Market, New York", name: "Chelsea Market", borough: "Manhattan", image: "images/trending/chelsea-market.jpg", why: "A food hall inside the old Nabisco factory.", tag: "Popular now" },
    { query: "The High Line, New York", name: "The High Line", borough: "Manhattan", image: "images/trending/high-line.jpg", why: "An old rail line turned into a garden walk above the street.", tag: "Classic" },
    { query: "Grand Central Terminal, New York", name: "Grand Central Terminal", borough: "Manhattan", image: "images/trending/grand-central.jpg", why: "Look up at the star ceiling, then find the whispering gallery.", tag: "Classic" }
  ];

  /* Budget: approximate 2026 New York prices in US dollars.
     hotel = one room per night with taxes, the rest per person. */
  const STYLES = {
    budget:  { label: "Budget",   hotel: 190, food: 65,  transport: 10, activities: 30,  airport: 12, note: "Budget hotel or hostel, casual food, the subway everywhere." },
    comfort: { label: "Standard", hotel: 360, food: 130, transport: 20, activities: 65,  airport: 35, note: "3 to 4 star hotel, sit-down meals, the odd taxi." },
    luxury:  { label: "Luxury",   hotel: 800, food: 280, transport: 70, activities: 150, airport: 80, note: "Top hotel, fine dining and cars door to door." }
  };

  // Hotel prices change through the year (December is the peak)
  const SEASON = [0.8, 0.8, 0.9, 1, 1.05, 1.05, 0.95, 0.95, 1.1, 1.1, 1.05, 1.25];

  const BUDGET_PARTS = [
    { key: "stay", label: "Stay", color: "#FFFFFF" },
    { key: "food", label: "Food and drink", color: "#FFD9B8" },
    { key: "activities", label: "Sights", color: "#FFB07A" },
    { key: "transport", label: "Getting around", color: "#9C3D0C" },
    { key: "flights", label: "Flights", color: "#2A1B10" }
  ];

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

  const DARK_TEXT_LINES = ["N", "Q", "R", "W"];

  const PRICE_LABELS = {
    PRICE_LEVEL_FREE: "Free",
    PRICE_LEVEL_INEXPENSIVE: "$",
    PRICE_LEVEL_MODERATE: "$$",
    PRICE_LEVEL_EXPENSIVE: "$$$",
    PRICE_LEVEL_VERY_EXPENSIVE: "$$$$"
  };

  const FEED_FIELDS = [
    "places.id", "places.displayName", "places.location", "places.formattedAddress",
    "places.rating", "places.userRatingCount", "places.priceLevel",
    "places.currentOpeningHours", "places.primaryTypeDisplayName", "places.photos"
  ].join(",");

  const TRENDING_FIELDS = [
    "places.id", "places.displayName", "places.location", "places.rating",
    "places.userRatingCount", "places.photos", "places.primaryTypeDisplayName"
  ].join(",");

  // Same soft orange map style as the map page
  const MAP_STYLE = [
    { featureType: "landscape", elementType: "geometry", stylers: [{ color: "#FFF8F1" }] },
    { featureType: "water", elementType: "geometry", stylers: [{ color: "#FFD9B8" }] },
    { featureType: "road.highway", elementType: "geometry", stylers: [{ color: "#FFE0C2" }] },
    { featureType: "road.arterial", elementType: "geometry", stylers: [{ color: "#FFFFFF" }] },
    { featureType: "road", elementType: "labels.icon", stylers: [{ visibility: "off" }] },
    { featureType: "poi", stylers: [{ visibility: "off" }] },
    { featureType: "poi.park", elementType: "geometry", stylers: [{ visibility: "on" }, { color: "#FFEBD6" }] }
  ];

  const STAR_SVG =
    '<svg viewBox="0 0 24 24"><path d="M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.9L12 17.8 5.8 21l1.2-6.9-5-4.9 6.9-1z"/></svg>';


  /* ---------- 3. ICONS (line drawings instead of emojis) ---------- */

  const ICONS = {
    food: '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2M7 2v20M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>',
    coffee: '<path d="M17 8h1a4 4 0 0 1 0 8h-1M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4ZM6 2v2M10 2v2M14 2v2"/>',
    museum: '<path d="M3 22h18M5 18h14M6 18v-7M10 18v-7M14 18v-7M18 18v-7M12 2l9 6H3Z"/>',
    park: '<path d="m17 14 3 3.3a1 1 0 0 1-.7 1.7H4.7a1 1 0 0 1-.7-1.7L7 14h-.3a1 1 0 0 1-.7-1.7L9 9h-.2A1 1 0 0 1 8 7.3L12 3l4 4.3a1 1 0 0 1-.8 1.7H15l3 3.3a1 1 0 0 1-.7 1.7ZM12 22v-3"/>',
    camera: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3Z"/><circle cx="12" cy="13" r="3"/>',
    bag: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4ZM3 6h18M16 10a4 4 0 0 1-8 0"/>',
    glass: '<path d="M8 22h8M12 11v11M4 3h16l-8 8Z"/>',
    ticket: '<path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2ZM13 5v2M13 17v2M13 11v2"/>',
    pin: '<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
    sparkle: '<path d="M12 3l1.9 5.8L20 10l-6.1 1.9L12 18l-1.9-6.1L4 10l6.1-1.2Z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
    cloud: '<path d="M17.5 19H9a7 7 0 1 1 6.7-9h1.8a4.5 4.5 0 1 1 0 9Z"/>',
    cloudSun: '<path d="M12 2v2M4.9 4.9l1.4 1.4M20 12h2M19.1 4.9l-1.4 1.4M15.9 13.1A4 4 0 0 0 8.4 9.3"/><path d="M13 22H7a5 5 0 1 1 4.9-6H13a3 3 0 0 1 0 6Z"/>',
    rain: '<path d="M20 16.6A5 5 0 0 0 18 7h-1.3A8 8 0 1 0 4 15.3M16 14v6M8 14v6M12 16v6"/>',
    snow: '<path d="M20 16.6A5 5 0 0 0 18 7h-1.3A8 8 0 1 0 4 15.3M8 15h.01M8 19h.01M12 17h.01M12 21h.01M16 15h.01M16 19h.01"/>',
    fog: '<path d="M4 14.9A7 7 0 1 1 15.7 8h1.8a4.5 4.5 0 0 1 2.5 8.2M16 17H7M17 21H9"/>',
    storm: '<path d="M6 16.3A7 7 0 1 1 15.7 8h1.8a4.5 4.5 0 0 1 .5 9M13 11l-3 5h4l-3 5"/>',
    card: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20M6 15h4"/>',
    dollar: '<circle cx="12" cy="12" r="10"/><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8M12 18V6"/>',
    walk: '<path d="M4 16v-2.4C4 11.5 3 10.5 3 8c0-2.7 1.5-6 4.5-6C9.4 2 10 3.8 10 5.5c0 3.1-2 5.7-2 8.7V16a2 2 0 1 1-4 0ZM20 20v-2.4c0-2.1 1-3.1 1-5.6 0-2.7-1.5-6-4.5-6C14.6 6 14 7.8 14 9.5c0 3.1 2 5.7 2 8.7V20a2 2 0 1 0 4 0ZM16 17h4M4 13h4"/>',
    alert: '<path d="m21.7 18-8-14a2 2 0 0 0-3.5 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3ZM12 9v4M12 17h.01"/>',
    sunset: '<path d="M12 10V2M4.9 10.9l1.4 1.4M2 18h2M20 18h2M19.1 10.9l-1.4 1.4M22 22H2M16 6l-4 4-4-4M16 18a4 4 0 0 0-8 0"/>',
    sparkles: '<path d="M12 3l1.9 5.8L20 10l-6.1 1.9L12 18l-1.9-6.1L4 10l6.1-1.2ZM19 17v4M17 19h4"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>',
    wallet: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
    suitcase: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    people: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/><circle cx="9" cy="7" r="4"/>',
    express: '<path d="M5 12h14M13 6l6 6-6 6M3 6v12"/>',
    compass: '<circle cx="12" cy="12" r="10"/><path d="m16.2 7.8-2.1 6.3-6.3 2.1 2.1-6.3Z"/>',
    ferry: '<path d="M2 21c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1 .6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1M19.4 18 21 13l-9-3-9 3 1.6 5M12 10V4M8 6h8v4"/>',
    taxi: '<path d="M10 2h4M5 17h14M6 17v3M18 17v3M4 17v-4l2-5h12l2 5v4"/><circle cx="8" cy="14" r="1"/><circle cx="16" cy="14" r="1"/>',
    bike: '<circle cx="5.5" cy="17.5" r="3.5"/><circle cx="18.5" cy="17.5" r="3.5"/><path d="M15 6a1 1 0 1 0 0-2 1 1 0 0 0 0 2ZM12 17.5V14l-3-3 4-3 2 3h2"/>',
    water: '<path d="M12 2.7S6 9 6 14a6 6 0 0 0 12 0c0-5-6-11.3-6-11.3Z"/>',
    phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2Z"/>',
    store: '<path d="M3 9h18l-1.5-5h-15ZM4 9v11h16V9M9 20v-6h6v6"/>'
  };

  function icon(name) {
    return '<svg class="i" viewBox="0 0 24 24" aria-hidden="true">' + (ICONS[name] || ICONS.pin) + "</svg>";
  }

  function iconEl(className, name) {
    const box = el("span", className);
    box.innerHTML = icon(name);
    return box;
  }


  /* ---------- 4. HELPERS ---------- */

  const toastElement = document.getElementById("toast");
  let toastTimer;

  function toast(message) {
    toastElement.textContent = message;
    toastElement.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastElement.classList.remove("show");
    }, 4500);
  }

  function el(tag, className, text) {
    const element = document.createElement(tag);
    if (className) {
      element.className = className;
    }
    if (text !== undefined && text !== null && text !== "") {
      element.textContent = text;
    }
    return element;
  }

  function distanceMiles(lat1, lng1, lat2, lng2) {
    const toRad = function (deg) { return deg * Math.PI / 180; };
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
              Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
              Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 3958.8 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function walkText(miles) {
    const minutes = Math.max(1, Math.round(miles * 20));
    return minutes <= 25 ? minutes + " min" : miles.toFixed(1) + " mi";
  }

  function money(value) {
    return "$" + Math.round(value).toLocaleString("en-US");
  }

  function findInterest(id) {
    return INTERESTS.filter(function (item) { return item.id === id; })[0];
  }

  /* New York time: the app is about New York, so the clock is too */

  function nyParts() {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York",
      year: "numeric", month: "2-digit", day: "2-digit",
      weekday: "long", hour: "numeric", minute: "2-digit", hourCycle: "h23"
    }).formatToParts(new Date());

    const get = function (type) {
      return parts.filter(function (p) { return p.type === type; })[0].value;
    };

    const hour = parseInt(get("hour"), 10) % 24;

    return {
      date: get("year") + "-" + get("month") + "-" + get("day"),
      month: parseInt(get("month"), 10),
      weekday: get("weekday"),
      hour: hour,
      minutes: hour * 60 + parseInt(get("minute"), 10)
    };
  }

  function partOfDay(hour) {
    if (hour < 5) { return "night"; }
    if (hour < 12) { return "morning"; }
    if (hour < 17) { return "afternoon"; }
    if (hour < 21) { return "evening"; }
    return "night";
  }

  /* Calendar days are kept as text "2026-12-10" so time zones never shift them */

  function dayValue(text) {
    const p = text.split("-").map(Number);
    return Date.UTC(p[0], p[1] - 1, p[2]);
  }

  function daysBetween(from, to) {
    return Math.round((dayValue(to) - dayValue(from)) / 86400000);
  }

  function dayText(y, m, d) {
    return y + "-" + String(m + 1).padStart(2, "0") + "-" + String(d).padStart(2, "0");
  }

  function formatDay(text, options) {
    return new Date(dayValue(text)).toLocaleDateString("en-US", Object.assign({ timeZone: "UTC" }, options));
  }

  // "Dec 10 to 14" or "Dec 28 to Jan 2"
  function rangeText(start, end) {
    const sameMonth = start.slice(0, 7) === end.slice(0, 7);
    const left = formatDay(start, { month: "short", day: "numeric" });
    const right = sameMonth ? formatDay(end, { day: "numeric" }) : formatDay(end, { month: "short", day: "numeric" });
    return left + " to " + right;
  }

  function clockMinutes(isoText) {
    const t = isoText.split("T")[1].split(":");
    return parseInt(t[0], 10) * 60 + parseInt(t[1], 10);
  }

  function clockText(minutes) {
    const h = Math.floor(minutes / 60) % 24;
    const m = minutes % 60;
    return (h % 12 || 12) + ":" + String(m).padStart(2, "0") + (h < 12 ? " am" : " pm");
  }

  function durationText(minutes) {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    if (h === 0) { return m + " min"; }
    return h + " h" + (m ? " " + m + " min" : "");
  }

  function placesKey() {
    const value = SOJOURN_CONFIG.GOOGLE_PLACES_API_KEY;
    if (value && value !== "PASTE_YOUR_PLACES_KEY_HERE") {
      return value;
    }
    return SOJOURN_CONFIG.GOOGLE_MAPS_API_KEY;
  }

  function hasPlacesKey() {
    const key = placesKey();
    return Boolean(key) && key !== "PASTE_YOUR_KEY_HERE";
  }

  function photoUrl(photoName, width) {
    return PLACES_BASE + photoName + "/media?maxWidthPx=" + width + "&key=" + encodeURIComponent(placesKey());
  }

  // Link to the map page with the right tab, area and place opened
  function appLink(options) {
    const params = new URLSearchParams();
    Object.keys(options).forEach(function (key) {
      if (options[key] !== undefined && options[key] !== null && options[key] !== "") {
        params.set(key, options[key]);
      }
    });
    return "app.html?" + params.toString();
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

  async function googleError(response) {
    let message = "Google answered with error " + response.status + ".";
    try {
      const body = await response.json();
      if (body.error && body.error.message) {
        message = body.error.message;
      }
    } catch (error) {}
    return new Error(message);
  }

  function fallbackArt(iconName) {
    const box = el("span", "fallback");
    box.innerHTML = icon(iconName);
    return box;
  }

  function photoImg(photoName, width, alt) {
    const img = el("img");
    img.src = photoUrl(photoName, width);
    img.alt = alt || "";
    img.loading = "lazy";
    img.onerror = function () { img.remove(); };
    return img;
  }


  /* ---------- 5. PROFILE AND TRIPS ---------- */

  const profileKey = "sojournProfile_" + userKey;
  const tripsKey = "sojournTrips_" + userKey;

  let profile = readJSON(profileKey, {});
  let trips = readJSON(tripsKey, []);

  function saveProfile() {
    writeJSON(profileKey, profile);
  }

  // A trip removed in "My trips" (shell.js): show the change here too
  window.addEventListener("sojourn:trips", function () {
    trips = readJSON(tripsKey, []);
    renderTrips();
  });

  function saveTrips() {
    writeJSON(tripsKey, trips);
  }

  function chosenInterests() {
    const list = (profile.interests || []).filter(findInterest);
    return list.length > 0 ? list : DEFAULT_INTERESTS;
  }

  function position() {
    return profile.position || TIMES_SQUARE;
  }


  /* ---------- 6. FAVORITES (same storage as app.js) ---------- */

  const favoritesKey = "sojournFavorites_" + userKey;
  let favorites = readJSON(favoritesKey, {});

  function isFavorite(id) {
    return Boolean(favorites[id]);
  }

  function toggleFavorite(item) {
    favorites = readJSON(favoritesKey, {});   // the map page may have changed them

    if (favorites[item.id]) {
      delete favorites[item.id];
      toast("Removed from Saved");
    } else {
      favorites[item.id] = {
        id: item.id,
        placeId: item.placeId,
        categoryId: item.categoryId,
        kind: "place",
        emoji: APP_BADGES[item.categoryId] || "📍",
        name: item.name,
        typeLabel: item.typeLabel,
        lat: item.lat,
        lng: item.lng,
        routes: [],
        borough: "",
        ada: "",
        address: item.address || "",
        rating: item.rating,
        ratingCount: item.ratingCount
      };
      toast("Saved. Find it under Saved in the side bar.");
    }

    writeJSON(favoritesKey, favorites);
    window.dispatchEvent(new Event("sojourn:favorites"));
    syncStars();
  }

  function syncStars() {
    Array.from(document.querySelectorAll("[data-fav]")).forEach(function (button) {
      const saved = isFavorite(button.dataset.fav);
      button.classList.toggle("on", saved);
      button.setAttribute("aria-pressed", saved);
      button.setAttribute("aria-label", (saved ? "Remove " : "Save ") + (button.dataset.name || "this place"));
    });
  }

  function makeStar(item) {
    const star = el("button", "star");
    star.type = "button";
    star.dataset.fav = item.id;
    star.dataset.name = item.name;
    star.innerHTML = STAR_SVG;
    star.addEventListener("click", function (event) {
      event.preventDefault();
      toggleFavorite(item);
    });
    return star;
  }

  window.addEventListener("storage", function (event) {
    if (event.key === favoritesKey) {
      favorites = readJSON(favoritesKey, {});
      syncStars();
    }
  });


  /* ---------- 7. INTERESTS SHEET ---------- */

  const dialog = document.getElementById("interestDialog");
  const interestGrid = document.getElementById("interestGrid");
  const travelerButtons = Array.from(document.querySelectorAll("#travelerType button"));
  const sheetError = document.getElementById("sheetError");
  const sheetCancel = document.getElementById("sheetCancel");

  let draftInterests = [];
  let draftTraveler = "visitor";
  let firstVisit = false;

  INTERESTS.forEach(function (interest) {
    const option = el("button", "interest-opt");
    option.type = "button";
    option.dataset.id = interest.id;

    option.appendChild(iconEl("opt-icon", interest.icon));

    const text = el("span");
    text.appendChild(el("b", "", interest.label));
    text.appendChild(el("small", "", interest.hint));
    option.appendChild(text);

    option.addEventListener("click", function () {
      const index = draftInterests.indexOf(interest.id);
      if (index === -1) {
        draftInterests.push(interest.id);
      } else {
        draftInterests.splice(index, 1);
      }
      sheetError.hidden = true;
      paintSheet();
    });

    interestGrid.appendChild(option);
  });

  travelerButtons.forEach(function (button) {
    button.addEventListener("click", function () {
      draftTraveler = button.dataset.type;
      paintSheet();
    });
  });

  function paintSheet() {
    Array.from(interestGrid.children).forEach(function (option) {
      option.setAttribute("aria-pressed", draftInterests.indexOf(option.dataset.id) !== -1);
    });
    travelerButtons.forEach(function (button) {
      button.setAttribute("aria-checked", button.dataset.type === draftTraveler);
    });
  }

  function openInterests(isFirstVisit) {
    firstVisit = isFirstVisit;
    draftInterests = (profile.interests || []).slice();
    draftTraveler = profile.traveler || "visitor";

    document.getElementById("sheetTitle").textContent = isFirstVisit
      ? "Welcome, " + firstName + ". What do you enjoy?"
      : "What do you enjoy?";
    sheetCancel.textContent = isFirstVisit ? "Skip for now" : "Cancel";
    sheetError.hidden = true;

    paintSheet();
    dialog.showModal();
  }

  function applyInterests(interests, traveler) {
    profile.interests = interests;
    profile.traveler = traveler;
    saveProfile();

    exploreTab = "top";
    renderTips();
    loadFeed(true);
  }

  document.getElementById("interestForm").addEventListener("submit", function (event) {
    event.preventDefault();

    if (draftInterests.length < 2) {
      sheetError.hidden = false;
      return;
    }

    const ordered = INTERESTS
      .map(function (item) { return item.id; })
      .filter(function (id) { return draftInterests.indexOf(id) !== -1; });

    dialog.close();
    applyInterests(ordered, draftTraveler);
    toast("Interests saved. Your home page is updated.");
  });

  function skipOrCancel() {
    if (firstVisit && !profile.interests) {
      applyInterests(DEFAULT_INTERESTS.slice(), draftTraveler);
      toast("Showing popular picks. Use Your interests at the top to change them.");
    }
  }

  sheetCancel.addEventListener("click", function () {
    dialog.close();
    skipOrCancel();
  });

  dialog.addEventListener("cancel", skipOrCancel);

  document.getElementById("editInterests").addEventListener("click", function () {
    openInterests(false);
  });


  /* ---------- 8. GREETING ---------- */

  let weather = null;   // filled by section 9

  function renderGreeting() {
    const now = nyParts();
    const part = partOfDay(now.hour);
    const hello = part === "morning" ? "Good morning" : part === "afternoon" ? "Good afternoon" : "Good evening";
    const place = position().label || "you";

    document.getElementById("hello").textContent = hello + ", " + firstName;
    document.getElementById("placeLabel").textContent = "Near " + place;

    // "Your Friday afternoon near Times Square. 46° and clear."
    const moment = document.getElementById("moment");
    moment.textContent = "Your " + now.weekday + " " + part + " near ";
    moment.appendChild(el("b", "", place));
    moment.appendChild(document.createTextNode(
      weather ? ". " + weather.temp + "° and " + weather.short + ". " + momentTip(part) : ". " + momentTip(part)));
  }

  function momentTip(part) {
    const likes = function (id) { return chosenInterests().indexOf(id) !== -1; };

    if (weather && weather.wet) { return "Your picks lean indoors today."; }
    if (weather && weather.temp <= 35) { return "Keep walks short between warm places."; }
    if (part === "morning") { return likes("coffee") ? "Start with a coffee nearby." : "The big sights are quietest now."; }
    if (part === "afternoon") { return "Here is what is worth your time."; }
    if (part === "evening") { return likes("food") || likes("nightlife") || likes("shows") ? "Dinner, a drink or a show?" : "Here is what is still open."; }
    return "These picks favor places still open.";
  }


  /* ---------- 9. WEATHER AND SUNSET (Open-Meteo, no key) ---------- */

  function describeWeather(code) {
    if (code === 0) { return { short: "clear", long: "Clear sky", scene: "clear" }; }
    if (code <= 2) { return { short: "mostly clear", long: "Partly cloudy", scene: "partly" }; }
    if (code === 3) { return { short: "cloudy", long: "Overcast", scene: "cloudy" }; }
    if (code === 45 || code === 48) { return { short: "foggy", long: "Foggy", scene: "fog" }; }
    if (code >= 51 && code <= 57) { return { short: "drizzly", long: "Light drizzle", scene: "rain", wet: true }; }
    if (code >= 61 && code <= 67) { return { short: "rainy", long: "Rain", scene: "rain", wet: true }; }
    if (code >= 71 && code <= 77) { return { short: "snowy", long: "Snow", scene: "snow", wet: true }; }
    if (code >= 80 && code <= 82) { return { short: "showery", long: "Rain showers", scene: "rain", wet: true }; }
    if (code >= 85 && code <= 86) { return { short: "snowy", long: "Snow showers", scene: "snow", wet: true }; }
    if (code >= 95) { return { short: "stormy", long: "Thunderstorms", scene: "rain", wet: true }; }
    return { short: "mild", long: "Mild", scene: "partly" };
  }

  function windWords(mph) {
    if (mph < 4) { return "calm air"; }
    if (mph < 13) { return "a light breeze"; }
    if (mph < 25) { return "a fresh wind"; }
    return "strong wind";
  }

  async function loadWeather() {
    const pos = position();
    const url = "https://api.open-meteo.com/v1/forecast" +
      "?latitude=" + pos.lat.toFixed(3) + "&longitude=" + pos.lng.toFixed(3) +
      "&current=temperature_2m,apparent_temperature,weather_code,is_day,wind_speed_10m" +
      "&daily=temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_probability_max" +
      "&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=America%2FNew_York&forecast_days=2";

    const response = await fetch(url);
    if (!response.ok) {
      throw new Error("Weather request failed");
    }

    const data = await response.json();
    const info = describeWeather(data.current.weather_code);
    const temp = Math.round(data.current.temperature_2m);

    return {
      temp: temp,
      feels: Math.round(typeof data.current.apparent_temperature === "number" ? data.current.apparent_temperature : data.current.temperature_2m),
      short: info.short,
      long: info.long,
      scene: info.scene,
      isDay: data.current.is_day === 1,
      wind: windWords(data.current.wind_speed_10m || 0),
      wet: Boolean(info.wet),
      nice: !info.wet && temp >= 55 && temp <= 85,
      high: Math.round(data.daily.temperature_2m_max[0]),
      low: Math.round(data.daily.temperature_2m_min[0]),
      rainChance: data.daily.precipitation_probability_max[0] || 0,
      sunrise: clockMinutes(data.daily.sunrise[0]),
      sunset: clockMinutes(data.daily.sunset[0]),
      sunriseTomorrow: clockMinutes(data.daily.sunrise[1])
    };
  }

  /* The drawn sky behind the temperature */

  const CLOUD_DEFS =
    '<defs>' +
      '<linearGradient id="cloudA" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#ECE5DF"/></linearGradient>' +
      '<linearGradient id="cloudB" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F6F1EC"/><stop offset="1" stop-color="#E2D9D2"/></linearGradient>' +
      '<radialGradient id="sunBall" cx="0.4" cy="0.35" r="0.7"><stop offset="0" stop-color="#FFC48A"/><stop offset="1" stop-color="#FF9447"/></radialGradient>' +
      '<radialGradient id="sunHalo"><stop offset="0" stop-color="#FFD3A8" stop-opacity="0.7"/><stop offset="1" stop-color="#FFD3A8" stop-opacity="0"/></radialGradient>' +
      '<filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="1.2"/></filter>' +
    '</defs>';

  function cloud(x, y, size, fill, className) {
    const r = size;
    return '<g class="' + className + '" filter="url(#soft)" fill="url(#' + fill + ')">' +
      '<ellipse cx="' + x + '" cy="' + (y + r * 0.35) + '" rx="' + (r * 1.9) + '" ry="' + (r * 0.62) + '"/>' +
      '<circle cx="' + (x - r * 0.75) + '" cy="' + (y + r * 0.05) + '" r="' + (r * 0.62) + '"/>' +
      '<circle cx="' + (x + r * 0.1) + '" cy="' + (y - r * 0.2) + '" r="' + (r * 0.85) + '"/>' +
      '<circle cx="' + (x + r * 0.95) + '" cy="' + (y + r * 0.1) + '" r="' + (r * 0.6) + '"/>' +
      '</g>';
  }

  function skyScene(w) {
    let art = "";
    const scene = w.scene;

    // Sun or moon in the top corner
    if (scene === "clear" || scene === "partly") {
      if (w.isDay) {
        art += '<circle cx="236" cy="132" r="54" fill="url(#sunHalo)"/>';
        art += '<circle cx="236" cy="132" r="20" fill="url(#sunBall)"/>';
      } else {
        art += '<circle cx="236" cy="132" r="18" fill="#DCD0E8"/><circle cx="245" cy="126" r="16" fill="#F4F0F7"/>';
      }
    }

    // Rain or snow falls from a cloud at the top
    if (scene === "rain") {
      let drops = "";
      for (let i = 0; i < 16; i++) {
        const x = 20 + i * 17 + (i % 3) * 4;
        const y = 70 + (i % 4) * 22;
        drops += '<line x1="' + x + '" y1="' + y + '" x2="' + (x - 4) + '" y2="' + (y + 12) + '"/>';
      }
      art += '<g stroke="#C7B9AE" stroke-width="2" stroke-linecap="round" opacity="0.7">' + drops + '</g>';
    }

    if (scene === "snow") {
      let flakes = "";
      for (let i = 0; i < 18; i++) {
        flakes += '<circle cx="' + (14 + i * 16) + '" cy="' + (70 + (i % 5) * 20) + '" r="' + (2 + (i % 3)) + '"/>';
      }
      art += '<g fill="#FFFFFF" stroke="#DCD2CA" stroke-width="1">' + flakes + '</g>';
    }

    if (scene === "fog") {
      art += '<g stroke="#E3DAD3" stroke-width="10" stroke-linecap="round" opacity="0.8">' +
        '<line x1="20" y1="120" x2="200" y2="120"/><line x1="90" y1="145" x2="290" y2="145"/><line x1="10" y1="170" x2="240" y2="170"/></g>';
    }

    // Clouds along the bottom, under the big number
    if (scene !== "clear") {
      art += cloud(70, 182, 34, "cloudB", "drift-b");
      art += cloud(232, 176, 40, "cloudB", "drift-a");
      art += cloud(150, 196, 46, "cloudA", "drift-a");
      if (scene !== "partly") {
        art += cloud(60, 60, 26, "cloudB", "drift-a");
        art += cloud(215, 44, 30, "cloudA", "drift-b");
      }
    } else {
      art += cloud(140, 206, 40, "cloudA", "drift-a");
    }

    return '<svg viewBox="0 0 300 220" preserveAspectRatio="xMidYMax slice">' + CLOUD_DEFS + art + "</svg>";
  }

  function renderWeather() {
    const card = document.getElementById("weatherCard");
    const line = document.getElementById("weatherLine");
    const temp = document.getElementById("weatherTemp");
    const range = document.getElementById("weatherRange");

    if (!weather) {
      line.textContent = "The forecast is not available right now.";
      temp.textContent = "–";
      range.textContent = "";
      document.getElementById("sky").innerHTML = skyScene({ scene: "cloudy", isDay: true });
      return;
    }

    card.classList.toggle("is-clear", weather.scene === "clear" && weather.isDay);
    card.classList.toggle("is-wet", weather.wet);
    card.classList.toggle("is-night", !weather.isDay);

    line.textContent = weather.long + " with " + weather.wind + ", high of " + weather.high + "°";
    temp.textContent = weather.temp + "°";
    range.textContent = "Feels like " + weather.feels + "°, low " + weather.low + "°, rain " + weather.rainChance + "%";
    document.getElementById("sky").innerHTML = skyScene(weather);
  }

  function renderSunset() {
    const note = document.getElementById("sunsetNote");
    const extra = document.getElementById("sunsetExtra");
    const sun = document.getElementById("sun");

    if (!weather) {
      note.textContent = "Sunset times load with the weather.";
      extra.textContent = "";
      return;
    }

    const now = nyParts().minutes;
    const golden = weather.sunset - 60;

    // "Watch the sky turn to magic, 4:29 pm"
    note.textContent = "Watch the sky turn to magic, ";
    note.appendChild(el("b", "", clockText(weather.sunset)));

    if (now < weather.sunrise) {
      extra.textContent = "Sunrise at " + clockText(weather.sunrise);
    } else if (now < golden) {
      extra.textContent = "Golden hour in " + durationText(golden - now);
    } else if (now < weather.sunset) {
      extra.textContent = "Golden hour now";
    } else {
      extra.textContent = "Tomorrow's sunrise " + clockText(weather.sunriseTomorrow);
    }

    // The sun is high at midday and melts into the card at sunset
    const share = Math.min(1, Math.max(0, (now - weather.sunrise) / (weather.sunset - weather.sunrise)));
    const fromNoon = Math.abs(share - 0.5) * 2;   // 0 at midday, 1 at sunrise or sunset
    const night = now >= weather.sunset || now < weather.sunrise;
    sun.style.setProperty("--sun-y", night ? "70%" : (28 + fromNoon * 32) + "%");
    sun.style.opacity = night ? "0.5" : "1";
  }


  /* ---------- 10. DATES AND TRIPS ---------- */

  const today = nyParts().date;
  const calGrid = document.getElementById("calGrid");
  const calMonthLabel = document.getElementById("calMonth");
  const calPrev = document.getElementById("calPrev");
  const calNext = document.getElementById("calNext");
  const planTripButton = document.getElementById("planTrip");
  const datesSummary = document.getElementById("datesSummary");

  let calYear = parseInt(today.slice(0, 4), 10);
  let calMonth = parseInt(today.slice(5, 7), 10) - 1;
  let arrive = null;
  let leave = null;
  let tripTravelers = 2;
  let tripsTab = "upcoming";
  let tripPhotos = [];   // trending places, so each trip shows one of their photos

  function monthsFromToday(y, m) {
    return (y - parseInt(today.slice(0, 4), 10)) * 12 + (m - (parseInt(today.slice(5, 7), 10) - 1));
  }

  function renderCalendar() {
    calMonthLabel.textContent = new Date(Date.UTC(calYear, calMonth, 1))
      .toLocaleDateString("en-US", { timeZone: "UTC", month: "long", year: "numeric" });

    calPrev.disabled = monthsFromToday(calYear, calMonth) <= 0;
    calNext.disabled = monthsFromToday(calYear, calMonth) >= 18;

    calGrid.innerHTML = "";

    // Weeks start on Monday
    const firstWeekday = (new Date(Date.UTC(calYear, calMonth, 1)).getUTCDay() + 6) % 7;
    const daysInMonth = new Date(Date.UTC(calYear, calMonth + 1, 0)).getUTCDate();
    const span = arrive && leave ? daysBetween(arrive, leave) : 0;

    for (let i = 0; i < firstWeekday; i++) {
      calGrid.appendChild(el("span"));
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const value = dayText(calYear, calMonth, d);
      const button = el("button", "cal-day");
      button.type = "button";
      button.innerHTML = "<span>" + d + "</span>";
      button.setAttribute("aria-label", formatDay(value, { weekday: "long", month: "long", day: "numeric" }));

      if (value < today) { button.disabled = true; }
      if (value === today) { button.classList.add("is-today"); }
      if (value === arrive) {
        button.classList.add("start");
        if (leave) { button.classList.add("has-end"); }
      }
      if (value === leave) { button.classList.add("end"); }

      // The band gets more orange toward the last day
      if (arrive && leave && value >= arrive && value <= leave) {
        if (value > arrive && value < leave) { button.classList.add("in"); }
        const step = daysBetween(arrive, value) / span;
        button.style.setProperty("--a1", (0.18 + step * 0.55).toFixed(2));
        button.style.setProperty("--a2", (0.18 + Math.min(1, step + 1 / span) * 0.55).toFixed(2));
      }

      button.addEventListener("click", function () {
        pickDay(value);
      });

      calGrid.appendChild(button);
    }

    if (arrive && leave) {
      datesSummary.textContent = rangeText(arrive, leave) + ", " + span + (span === 1 ? " night" : " nights");
      datesSummary.classList.add("ready");
      planTripButton.disabled = false;
    } else if (arrive) {
      datesSummary.textContent = "Arriving " + formatDay(arrive, { month: "short", day: "numeric" }) + ". Now tap the day you leave.";
      datesSummary.classList.remove("ready");
      planTripButton.disabled = true;
    } else {
      datesSummary.textContent = "No dates chosen yet";
      datesSummary.classList.remove("ready");
      planTripButton.disabled = true;
    }
  }

  function pickDay(value) {
    if (!arrive || leave) {
      arrive = value;
      leave = null;
    } else if (value <= arrive) {
      arrive = value;
    } else {
      leave = value;
    }
    renderCalendar();
  }

  calPrev.addEventListener("click", function () {
    calMonth--;
    if (calMonth < 0) { calMonth = 11; calYear--; }
    renderCalendar();
  });

  calNext.addEventListener("click", function () {
    calMonth++;
    if (calMonth > 11) { calMonth = 0; calYear++; }
    renderCalendar();
  });

  planTripButton.addEventListener("click", function () {
    if (!arrive || !leave) { return; }

    const trip = {
      id: String(Date.now()),
      start: arrive,
      end: leave,
      travelers: tripTravelers,
      style: budgetState.style
    };

    trips.push(trip);
    saveTrips();
    loadTripIntoBudget(trip);

    toast("Trip saved for " + rangeText(arrive, leave) + ". The budget planner now matches it.");
    arrive = null;
    leave = null;
    renderCalendar();
    setTripsTab("upcoming");
  });

  /* Steppers */

  const STEPPER_LIMITS = {
    tripTravelers: [1, 12],
    bTravelers: [1, 12],
    bNights: [1, 30]
  };

  function setStepper(id, value) {
    const limits = STEPPER_LIMITS[id];
    const clean = Math.min(limits[1], Math.max(limits[0], value));
    document.getElementById(id).textContent = clean;
    return clean;
  }

  Array.from(document.querySelectorAll("[data-stepper]")).forEach(function (box) {
    const id = box.dataset.stepper;

    Array.from(box.querySelectorAll("button")).forEach(function (button) {
      button.addEventListener("click", function () {
        const current = parseInt(document.getElementById(id).textContent, 10);
        const next = setStepper(id, current + parseInt(button.dataset.step, 10));

        if (id === "tripTravelers") {
          tripTravelers = next;
        } else if (id === "bTravelers") {
          budgetState.travelers = next;
          updateBudget();
        } else {
          budgetState.nights = next;
          updateBudget();
        }
      });
    });
  });

  /* Trip list */

  const tripTabs = Array.from(document.querySelectorAll("[data-trips]"));

  function setTripsTab(name) {
    tripsTab = name;
    tripTabs.forEach(function (tab) {
      tab.setAttribute("aria-selected", tab.dataset.trips === name);
    });
    renderTrips();
  }

  tripTabs.forEach(function (tab) {
    tab.addEventListener("click", function () {
      setTripsTab(tab.dataset.trips);
    });
  });

  function tripStatus(trip) {
    const untilStart = daysBetween(today, trip.start);
    const sinceEnd = daysBetween(trip.end, today);

    if (untilStart > 1) { return { text: "In " + untilStart + " days", kind: "" }; }
    if (untilStart === 1) { return { text: "Tomorrow", kind: "" }; }
    if (sinceEnd <= 0) { return { text: "Happening now", kind: "now" }; }
    if (sinceEnd === 1) { return { text: "Ended yesterday", kind: "past" }; }
    if (sinceEnd < 14) { return { text: "Ended " + sinceEnd + " days ago", kind: "past" }; }
    return { text: "Ended " + formatDay(trip.end, { month: "short", year: "numeric" }), kind: "past" };
  }

  function tripTitle(trip) {
    const month = parseInt(trip.start.slice(5, 7), 10);
    const season = month === 12 || month <= 2 ? "Winter" : month <= 5 ? "Spring" : month <= 8 ? "Summer" : "Fall";
    return season + " trip to New York";
  }

  function tripLine(iconName, text) {
    const line = el("div", "trip-line");
    line.innerHTML = icon(iconName);
    line.appendChild(document.createTextNode(text));
    return line;
  }

  function renderTrips() {
    const list = document.getElementById("tripList");
    list.innerHTML = "";

    const shown = trips
      .filter(function (trip) {
        return tripsTab === "upcoming" ? trip.end >= today : trip.end < today;
      })
      .sort(function (a, b) {
        return tripsTab === "upcoming" ? a.start.localeCompare(b.start) : b.end.localeCompare(a.end);
      });

    if (shown.length === 0) {
      const empty = el("li", "trip-empty");
      empty.innerHTML = icon("suitcase");
      empty.appendChild(el("span", "", tripsTab === "upcoming"
        ? "No upcoming trips. Choose your dates and press Plan this trip."
        : "No past trips yet. Trips move here after you get back."));
      list.appendChild(empty);
      return;
    }

    shown.forEach(function (trip) {
      const nights = daysBetween(trip.start, trip.end);
      const status = tripStatus(trip);
      const cost = estimate({
        travelers: trip.travelers,
        nights: nights,
        style: trip.style || "comfort",
        month: parseInt(trip.start.slice(5, 7), 10),
        flight: 0
      });

      const li = el("li", "trip");

      // A photo of a place trending in New York
      const photo = el("div", "trip-photo");
      const photoItem = tripPhotos.length ? tripPhotos[Math.abs(parseInt(trip.id, 10) || 0) % tripPhotos.length] : null;
      photo.appendChild(fallbackArt("suitcase"));
      if (photoItem) {
        photo.appendChild(placeImage(photoItem, 240, ""));
      }
      li.appendChild(photo);

      const text = el("div", "trip-text");

      const top = el("div", "trip-top");
      top.appendChild(el("div", "trip-title", tripTitle(trip)));

      const actions = el("div", "trip-actions");

      const budgetButton = el("button", "icon-btn");
      budgetButton.type = "button";
      budgetButton.innerHTML = icon("wallet");
      budgetButton.title = "Open in budget planner";
      budgetButton.setAttribute("aria-label", "Open this trip in the budget planner");
      budgetButton.addEventListener("click", function () {
        loadTripIntoBudget(trip);
        document.getElementById("budget").scrollIntoView();
      });

      const removeButton = el("button", "icon-btn");
      removeButton.type = "button";
      removeButton.innerHTML = icon("trash");
      removeButton.title = "Delete trip";
      removeButton.setAttribute("aria-label", "Delete this trip");
      removeButton.addEventListener("click", function () {
        trips = trips.filter(function (other) { return other.id !== trip.id; });
        saveTrips();
        renderTrips();
        toast("Trip deleted");
      });

      actions.appendChild(budgetButton);
      actions.appendChild(removeButton);
      top.appendChild(actions);
      text.appendChild(top);

      text.appendChild(tripLine("calendar", rangeText(trip.start, trip.end) + ", " + formatDay(trip.end, { year: "numeric" }) + ". " + nights + (nights === 1 ? " night" : " nights")));
      text.appendChild(tripLine("people", trip.travelers + (trip.travelers === 1 ? " traveler" : " travelers")));

      const foot = el("div", "trip-foot");
      foot.appendChild(el("span", "trip-status " + status.kind, status.text));
      const costText = el("span", "trip-cost", money(cost.total) + " ");
      costText.appendChild(el("small", "", (STYLES[trip.style] || STYLES.comfort).label.toLowerCase() + " estimate"));
      foot.appendChild(costText);
      text.appendChild(foot);

      li.appendChild(text);
      list.appendChild(li);
    });
  }


  /* ---------- 11. BUDGET PLANNER ---------- */

  const monthSelect = document.getElementById("bMonth");
  const flightInput = document.getElementById("bFlight");
  const styleButtons = Array.from(document.querySelectorAll("#bStyle button"));

  const thisMonth = parseInt(today.slice(5, 7), 10);
  const thisYear = parseInt(today.slice(0, 4), 10);

  const budgetState = Object.assign({
    travelers: 2,
    nights: 4,
    style: "comfort",
    month: thisMonth,
    flight: 0
  }, profile.budget || {});

  for (let i = 0; i < 12; i++) {
    const m = (thisMonth - 1 + i) % 12;
    const y = thisYear + Math.floor((thisMonth - 1 + i) / 12);
    const option = el("option", "", new Date(Date.UTC(y, m, 1)).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", year: "numeric" }));
    option.value = m + 1;
    monthSelect.appendChild(option);
  }

  // Works out the cost. Used by the planner and by each trip.
  function estimate(s) {
    const style = STYLES[s.style] || STYLES.comfort;
    const rooms = Math.ceil(s.travelers / 2);
    const days = s.nights + 1;   // arrival and departure days included
    const season = SEASON[(s.month || thisMonth) - 1];

    const parts = {
      stay: style.hotel * season * rooms * s.nights,
      food: style.food * s.travelers * days,
      activities: style.activities * s.travelers * s.nights,
      transport: style.transport * s.travelers * days + style.airport * s.travelers * 2,
      flights: (s.flight || 0) * s.travelers
    };

    const total = Object.keys(parts).reduce(function (sum, key) { return sum + parts[key]; }, 0);
    return { parts: parts, total: total, perPerson: total / s.travelers, perDay: total / days };
  }

  function paintBudgetInputs() {
    setStepper("bTravelers", budgetState.travelers);
    setStepper("bNights", budgetState.nights);
    monthSelect.value = budgetState.month;
    flightInput.value = budgetState.flight ? budgetState.flight : "";
    styleButtons.forEach(function (button) {
      button.setAttribute("aria-checked", button.dataset.style === budgetState.style);
    });
    document.getElementById("styleNote").textContent = STYLES[budgetState.style].note;
  }

  function updateBudget() {
    profile.budget = budgetState;
    saveProfile();

    const result = estimate(budgetState);

    document.getElementById("bTotal").textContent = money(result.total);
    document.getElementById("bSplit").textContent =
      money(result.perPerson) + " per person, " + money(result.perDay) + " a day for the group";

    const stack = document.getElementById("bStack");
    const legend = document.getElementById("bLegend");
    stack.innerHTML = "";
    legend.innerHTML = "";

    BUDGET_PARTS.forEach(function (part) {
      const value = result.parts[part.key];
      if (value <= 0) { return; }

      const share = value / result.total * 100;

      const bar = el("span");
      bar.style.width = share + "%";
      bar.style.background = part.color;
      stack.appendChild(bar);

      const li = el("li");
      const swatch = el("i");
      swatch.style.background = part.color;
      li.appendChild(swatch);

      const text = el("div");
      text.appendChild(el("b", "", money(value)));
      text.appendChild(el("span", "", part.label));
      li.appendChild(text);
      legend.appendChild(li);
    });

    renderTrips();
  }

  function loadTripIntoBudget(trip) {
    budgetState.travelers = trip.travelers;
    budgetState.nights = Math.max(1, daysBetween(trip.start, trip.end));
    budgetState.month = parseInt(trip.start.slice(5, 7), 10);
    budgetState.style = trip.style || budgetState.style;
    paintBudgetInputs();
    updateBudget();
  }

  styleButtons.forEach(function (button) {
    button.addEventListener("click", function () {
      budgetState.style = button.dataset.style;
      paintBudgetInputs();
      updateBudget();
    });
  });

  monthSelect.addEventListener("change", function () {
    budgetState.month = parseInt(monthSelect.value, 10);
    updateBudget();
  });

  flightInput.addEventListener("input", function () {
    budgetState.flight = Math.max(0, parseFloat(flightInput.value) || 0);
    updateBudget();
  });


  /* ---------- 12. PLACES NEAR YOU (explore tabs and the table) ---------- */

  const exploreRow = document.getElementById("exploreRow");
  const exploreTabsBox = document.getElementById("exploreTabs");
  let feedRequest = 0;
  let feedGroups = [];
  let topPicks = [];
  let exploreTab = "top";

  async function placesNearby(types, center, radius, maxResults) {
    const response = await fetch(PLACES_BASE + "places:searchNearby", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": placesKey(),
        "X-Goog-FieldMask": FEED_FIELDS
      },
      body: JSON.stringify({
        includedTypes: types,
        maxResultCount: maxResults,
        rankPreference: "POPULARITY",
        locationRestriction: {
          circle: {
            center: { latitude: center.lat, longitude: center.lng },
            radius: radius
          }
        }
      })
    });

    if (!response.ok) {
      throw await googleError(response);
    }

    const data = await response.json();
    return data.places || [];
  }

  function firstPhoto(place) {
    const photo = place.photos && place.photos[0];
    const author = photo && photo.authorAttributions && photo.authorAttributions[0];
    return {
      name: photo ? photo.name : "",
      credit: author && author.displayName ? author.displayName : ""
    };
  }

  /* Google returns up to 10 photos per place, in no special order of
     quality. For big wide spaces (banner, trending cards) choose a wide,
     sharp one instead of simply the first, which is often a close-up
     or a phone picture taken upright. */
  function bestPhoto(place) {
    const photos = (place.photos || []).filter(function (p) { return p.widthPx && p.heightPx; });

    if (photos.length === 0) {
      return firstPhoto(place);
    }

    function wide(minRatio, minWidth) {
      return photos.filter(function (p) {
        return p.widthPx / p.heightPx >= minRatio && p.widthPx >= minWidth;
      })[0];
    }

    const chosen =
      wide(1.45, 2400) ||
      wide(1.45, 1600) ||
      wide(1.3, 1200) ||
      photos.slice().sort(function (a, b) {
        return (b.widthPx / b.heightPx) - (a.widthPx / a.heightPx);
      })[0];

    const author = chosen.authorAttributions && chosen.authorAttributions[0];
    return {
      name: chosen.name,
      credit: author && author.displayName ? author.displayName : ""
    };
  }

  function normalizePlace(place, interest, center) {
    const lat = place.location.latitude;
    const lng = place.location.longitude;
    const hours = place.currentOpeningHours;
    const photo = firstPhoto(place);

    return {
      id: "g:" + place.id,
      placeId: place.id,
      interestId: interest.id,
      categoryId: interest.categoryId,
      name: (place.displayName && place.displayName.text) || "Place",
      typeLabel: (place.primaryTypeDisplayName && place.primaryTypeDisplayName.text) || interest.label,
      address: place.formattedAddress || "",
      rating: typeof place.rating === "number" ? place.rating : undefined,
      ratingCount: place.userRatingCount || 0,
      price: PRICE_LABELS[place.priceLevel] || "",
      openNow: hours && typeof hours.openNow === "boolean" ? hours.openNow : undefined,
      photoName: photo.name,
      photoCredit: photo.credit,
      lat: lat,
      lng: lng,
      miles: distanceMiles(center.lat, center.lng, lat, lng)
    };
  }

  // One Google request per interest, kept for a few minutes in this tab
  async function fetchFeed(force) {
    const center = position();
    const interests = chosenInterests();
    const cacheKey = interests.join(",") + "@" + center.lat.toFixed(3) + "," + center.lng.toFixed(3);

    if (!force) {
      try {
        const cached = JSON.parse(sessionStorage.getItem("sojournFeed"));
        if (cached && cached.key === cacheKey && Date.now() - cached.time < FEED_CACHE_MINUTES * 60000) {
          return cached.groups;
        }
      } catch (error) {}
    }

    const groups = await Promise.all(interests.map(function (id) {
      const interest = findInterest(id);
      return placesNearby(interest.types, center, 2000, 12).then(function (places) {
        return {
          interestId: id,
          items: places.map(function (place) { return normalizePlace(place, interest, center); })
        };
      });
    }));

    try {
      sessionStorage.setItem("sojournFeed", JSON.stringify({ key: cacheKey, time: Date.now(), groups: groups }));
    } catch (error) {}

    return groups;
  }

  function scoreItem(item) {
    const interest = findInterest(item.interestId);
    const part = partOfDay(nyParts().hour);
    const rating = typeof item.rating === "number" ? item.rating : 3.6;

    let score = rating * Math.log10(item.ratingCount + 10);

    if (item.openNow === false) { score *= 0.55; }
    if (item.openNow === true) { score *= 1.08; }

    if (weather && (weather.wet || weather.temp <= 35)) {
      if (interest.setting === "outdoor") { score *= 0.6; }
      if (interest.setting === "indoor") { score *= 1.15; }
    } else if (weather && weather.nice && interest.setting === "outdoor") {
      score *= 1.15;
    }

    if (part === "morning" && item.interestId === "coffee") { score *= 1.2; }
    if (part === "morning" && item.interestId === "nightlife") { score *= 0.5; }
    if ((part === "evening" || part === "night") && ["food", "nightlife", "shows"].indexOf(item.interestId) !== -1) { score *= 1.2; }
    if ((part === "evening" || part === "night") && item.interestId === "nature") { score *= 0.7; }

    if (profile.traveler === "local" && item.interestId === "landmarks") { score *= 0.8; }
    if (profile.traveler !== "local" && item.interestId === "landmarks") { score *= 1.1; }

    return score - item.miles * 0.6;
  }

  function reasonFor(item) {
    const interest = findInterest(item.interestId);

    if (weather && weather.wet && interest.setting === "indoor") { return "Good on a wet day"; }
    if (weather && weather.nice && interest.setting === "outdoor") { return "Nice weather for it"; }
    if (typeof item.rating === "number" && item.rating >= 4.6 && item.ratingCount >= 1000) {
      return "Loved by " + item.ratingCount.toLocaleString() + " reviewers";
    }
    if (item.miles < 0.3) { return "Right around the corner"; }
    return "Because you like " + interest.label.toLowerCase();
  }

  function placeLink(item) {
    return appLink({
      view: "places",
      cat: item.categoryId,
      lat: position().lat.toFixed(5),
      lng: position().lng.toFixed(5),
      place: item.placeId
    });
  }

  // Tall photo card with the name on the photo
  function buildExploreCard(item, showWhy) {
    const interest = findInterest(item.interestId);
    const card = el("article", "xcard");
    const link = el("a");
    link.href = placeLink(item);

    if (item.photoName) {
      link.appendChild(photoImg(item.photoName, 480, ""));
    } else {
      link.appendChild(fallbackArt(interest.icon));
    }

    if (showWhy) {
      link.appendChild(el("span", "xcard-why", reasonFor(item)));
    }

    const body = el("div", "xcard-body");
    body.appendChild(el("div", "xcard-type", [item.typeLabel, item.price].filter(Boolean).join(", ")));
    body.appendChild(el("h3", "", item.name));

    const facts = el("div", "xcard-facts");
    if (typeof item.rating === "number") {
      facts.appendChild(el("span", "", "★ " + item.rating.toFixed(1)));
    }
    facts.appendChild(el("span", "", walkText(item.miles) + " walk"));
    if (typeof item.openNow === "boolean") {
      facts.appendChild(el("span", item.openNow ? "open" : "closed", item.openNow ? "Open" : "Closed"));
    }
    body.appendChild(facts);
    link.appendChild(body);

    card.appendChild(link);
    card.appendChild(makeStar(item));
    return card;
  }

  // The "Explore near you" row was taken off the home page; these do
  // nothing unless it is put back in home.html
  function renderExploreTabs() {
    if (!exploreTabsBox) { return; }
    exploreTabsBox.innerHTML = "";

    const tabs = [{ id: "top", tab: "Top picks", icon: "sparkle" }].concat(
      feedGroups.map(function (group) { return findInterest(group.interestId); }));

    tabs.forEach(function (tab) {
      const button = el("button");
      button.type = "button";
      button.setAttribute("role", "tab");
      button.setAttribute("aria-selected", tab.id === exploreTab);
      button.innerHTML = icon(tab.icon);
      button.appendChild(document.createTextNode(tab.tab));
      button.addEventListener("click", function () {
        exploreTab = tab.id;
        renderExploreTabs();
        renderExploreRow();
      });
      exploreTabsBox.appendChild(button);
    });
  }

  function renderExploreRow() {
    if (!exploreRow) { return; }
    exploreRow.innerHTML = "";
    let items;
    const link = document.getElementById("exploreAll");

    if (exploreTab === "top") {
      items = topPicks;
      link.href = appLink({ view: "foryou" });
    } else {
      const group = feedGroups.filter(function (g) { return g.interestId === exploreTab; })[0];
      items = group ? group.items.slice().sort(function (a, b) { return scoreItem(b) - scoreItem(a); }) : [];
      const interest = findInterest(exploreTab);
      link.href = appLink({ view: "places", cat: interest.categoryId, lat: position().lat.toFixed(5), lng: position().lng.toFixed(5) });
    }

    if (items.length === 0) {
      notice(exploreRow, "Nothing here yet.", "Try the location button at the top, or choose other interests.");
      return;
    }

    items.slice(0, 10).forEach(function (item) {
      exploreRow.appendChild(buildExploreCard(item, exploreTab === "top"));
    });
    syncStars();
  }

  // The table under the mini map: the five best picks
  function renderNearTable() {
    const rows = document.getElementById("nearRows");
    rows.innerHTML = "";

    topPicks.slice(0, 4).forEach(function (item, index) {
      const tr = el("tr");
      tr.addEventListener("click", function () {
        window.location.href = placeLink(item);
      });

      const nameCell = el("td");
      const name = el("span", "near-name");
      name.appendChild(el("span", "near-num", String(index + 1)));
      const link = el("a", "", item.name);
      link.href = placeLink(item);
      name.appendChild(link);
      nameCell.appendChild(name);
      tr.appendChild(nameCell);

      tr.appendChild(el("td", "", item.typeLabel));
      tr.appendChild(el("td", "", walkText(item.miles)));

      const status = el("td");
      if (typeof item.openNow === "boolean") {
        status.textContent = item.openNow ? "Open now" : "Closed";
        status.style.color = item.openNow ? "#1F7D4B" : "#C5303A";
        status.style.fontWeight = "700";
      } else {
        status.textContent = "–";
      }
      tr.appendChild(status);

      rows.appendChild(tr);
    });
  }

  function skeletons(box, count, className) {
    if (!box) { return; }
    box.innerHTML = "";
    for (let i = 0; i < count; i++) {
      const card = el("div", className + " skeleton");
      card.setAttribute("aria-hidden", "true");
      box.appendChild(card);
    }
  }

  function notice(box, strong, text) {
    if (!box) { return; }
    box.innerHTML = "";
    const note = el("div", "notice");
    note.appendChild(el("b", "", strong + " "));
    note.appendChild(document.createTextNode(text));
    box.appendChild(note);
  }

  function tableMessage(text) {
    const rows = document.getElementById("nearRows");
    rows.innerHTML = "";
    const tr = el("tr");
    const td = el("td", "muted", text);
    td.colSpan = 4;
    tr.appendChild(td);
    rows.appendChild(tr);
  }

  async function loadFeed(force, weatherReady) {
    feedRequest++;
    const myRequest = feedRequest;

    skeletons(exploreRow, 5, "xcard");

    if (!hasPlacesKey()) {
      notice(exploreRow, "Places are not set up yet.", "Add your Google key in config.js to see places near you.");
      tableMessage("Add your Google key in config.js to see places near you.");
      return;
    }

    try {
      const results = await Promise.all([fetchFeed(force), weatherReady || Promise.resolve()]);
      feedGroups = results[0];
    } catch (error) {
      if (myRequest !== feedRequest) { return; }
      console.error("Feed error:", error);
      notice(exploreRow, "Could not load places from Google.", error.message);
      tableMessage("Could not load places: " + error.message);
      return;
    }

    if (myRequest !== feedRequest) { return; }

    // Top picks: best of every interest, at most 4 from one interest
    const seen = {};
    const all = [];
    feedGroups.forEach(function (group) {
      group.items.forEach(function (item) {
        if (!seen[item.id]) {
          seen[item.id] = true;
          item.score = scoreItem(item);
          all.push(item);
        }
      });
    });

    all.sort(function (a, b) { return b.score - a.score; });

    const perInterest = {};
    topPicks = [];
    all.forEach(function (item) {
      perInterest[item.interestId] = (perInterest[item.interestId] || 0) + 1;
      if (topPicks.length < 10 && perInterest[item.interestId] <= 4) {
        topPicks.push(item);
      }
    });

    if (topPicks.length === 0) {
      tableMessage("Nothing found within a mile or so. Try the location button at the top.");
    } else {
      renderNearTable();
    }

    renderExploreTabs();
    renderExploreRow();
    drawMiniMap();
  }


  /* ---------- 13. MINI MAP (Google Maps, same key as the map page) ---------- */

  let miniMap = null;
  let miniMarkers = [];
  let mapsLoading = false;

  window.initHomeMap = function () {
    miniMap = new google.maps.Map(document.getElementById("miniMap"), {
      center: position(),
      zoom: 15,
      styles: MAP_STYLE,
      disableDefaultUI: true,
      zoomControl: true,
      gestureHandling: "cooperative",
      clickableIcons: false
    });
    document.getElementById("miniMapEmpty").hidden = true;
    drawMiniMap();
  };

  // Called by Google when the key is not accepted
  window.gm_authFailure = function () {
    document.getElementById("miniMapEmpty").hidden = false;
    document.querySelector("#miniMapEmpty span").textContent =
      "Google did not accept the map key. Check it in config.js.";
  };

  function loadMiniMap() {
    const key = SOJOURN_CONFIG.GOOGLE_MAPS_API_KEY;
    if (mapsLoading || !key || key === "PASTE_YOUR_KEY_HERE") {
      return;
    }
    mapsLoading = true;

    const script = document.createElement("script");
    script.src = "https://maps.googleapis.com/maps/api/js?key=" + encodeURIComponent(key) + "&callback=initHomeMap&v=weekly";
    script.async = true;
    script.onerror = function () {
      document.querySelector("#miniMapEmpty span").textContent = "The map could not be loaded. Check your connection.";
    };
    document.head.appendChild(script);
  }

  function drawMiniMap() {
    if (!miniMap || !window.google) {
      return;
    }

    miniMarkers.forEach(function (marker) { marker.setMap(null); });
    miniMarkers = [];

    const pos = position();
    const bounds = new google.maps.LatLngBounds();
    bounds.extend(pos);

    // You
    miniMarkers.push(new google.maps.Marker({
      map: miniMap,
      position: { lat: pos.lat, lng: pos.lng },
      title: pos.demo ? "Example location: Times Square" : "You are here",
      zIndex: 999,
      icon: { path: google.maps.SymbolPath.CIRCLE, scale: 8, fillColor: "#2D7FF9", fillOpacity: 1, strokeColor: "#fff", strokeWeight: 3 }
    }));

    // Nearest subway station
    const station = stations.length ? nearestStations(1)[0].station : null;
    if (station) {
      miniMarkers.push(new google.maps.Marker({
        map: miniMap,
        position: { lat: station.lat, lng: station.lng },
        title: station.name + " subway station",
        icon: { path: google.maps.SymbolPath.CIRCLE, scale: 6, fillColor: "#2A1B10", fillOpacity: 1, strokeColor: "#fff", strokeWeight: 2 }
      }));
    }

    // Numbered top picks, same numbers as the table
    topPicks.slice(0, 4).forEach(function (item, index) {
      const marker = new google.maps.Marker({
        map: miniMap,
        position: { lat: item.lat, lng: item.lng },
        title: item.name,
        label: { text: String(index + 1), color: "#fff", fontWeight: "800", fontSize: "12px" },
        icon: { path: google.maps.SymbolPath.CIRCLE, scale: 12, fillColor: "#F2701D", fillOpacity: 1, strokeColor: "#fff", strokeWeight: 3 }
      });
      marker.addListener("click", function () {
        window.location.href = placeLink(item);
      });
      miniMarkers.push(marker);
      bounds.extend({ lat: item.lat, lng: item.lng });
    });

    if (topPicks.length > 0) {
      miniMap.fitBounds(bounds, 36);
    } else {
      miniMap.setCenter({ lat: pos.lat, lng: pos.lng });
      miniMap.setZoom(15);
    }
  }


  /* ---------- 14. TRENDING AROUND NYC: BANNER AND LIST ---------- */

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let trending = [];

  function trendingForNow() {
    const month = nyParts().month;
    return TRENDING.filter(function (entry) {
      return !entry.months || entry.months.indexOf(month) !== -1;
    });
  }

  // Your own photo first. If the file is missing, the Google photo, then nothing.
  function placeImage(item, width, alt) {
    const img = el("img");
    img.alt = alt || "";
    img.loading = "lazy";
    img.src = item.image || (item.photoName ? photoUrl(item.photoName, width) : "");
    if (!item.image && item.photoName) {
      img.dataset.google = "1";
    }

    img.onerror = function () {
      if (item.photoName && img.src.indexOf("places.googleapis.com") === -1) {
        img.src = photoUrl(item.photoName, width);
        img.dataset.google = "1";
      } else {
        img.remove();
      }
    };

    return img;
  }

  async function searchOne(entry) {
    const response = await fetch(PLACES_BASE + "places:searchText", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": placesKey(),
        "X-Goog-FieldMask": TRENDING_FIELDS
      },
      body: JSON.stringify({
        textQuery: entry.query,
        maxResultCount: 1,
        locationBias: {
          circle: { center: { latitude: NYC_CENTER.lat, longitude: NYC_CENTER.lng }, radius: 40000 }
        }
      })
    });

    if (!response.ok) {
      throw await googleError(response);
    }

    const data = await response.json();
    const place = data.places && data.places[0];
    if (!place) {
      throw new Error("Not found: " + entry.name);
    }

    const photo = bestPhoto(place);

    return Object.assign({}, entry, {
      id: "g:" + place.id,
      placeId: place.id,
      categoryId: "attractions",
      typeLabel: (place.primaryTypeDisplayName && place.primaryTypeDisplayName.text) || "Attraction",
      rating: typeof place.rating === "number" ? place.rating : undefined,
      ratingCount: place.userRatingCount || 0,
      photoName: photo.name,
      photoCredit: photo.credit,
      lat: place.location.latitude,
      lng: place.location.longitude
    });
  }

  // Looked up once a day and kept in this browser, to keep Google costs low
  async function fetchTrending() {
    const day = nyParts().date;
    const cached = readJSON("sojournTrending3", null);

    if (cached && cached.day === day && cached.items && cached.items.length > 0) {
      // Always use the newest photo names and texts from the list above,
      // and drop places that were taken off the list
      return cached.items
        .map(function (item) {
          const entry = TRENDING.filter(function (e) { return e.name === item.name; })[0];
          return entry ? Object.assign({}, item, entry) : null;
        })
        .filter(Boolean);
    }

    const results = await Promise.allSettled(trendingForNow().map(searchOne));
    const items = results
      .filter(function (r) { return r.status === "fulfilled"; })
      .map(function (r) { return r.value; });

    if (items.length === 0) {
      const failed = results.filter(function (r) { return r.status === "rejected"; })[0];
      throw failed ? failed.reason : new Error("No trending places found.");
    }

    writeJSON("sojournTrending3", { day: day, items: items });
    return items;
  }

  function trendLink(item) {
    if (!item.placeId) {
      return appLink({ view: "places", cat: "attractions" });
    }
    return appLink({ view: "places", cat: "attractions", lat: item.lat.toFixed(5), lng: item.lng.toFixed(5), place: item.placeId });
  }

  function tagLabel(item) {
    if (item.tag === "This season") { return "Trending this season"; }
    if (item.tag === "Classic") { return "New York classic"; }
    return "Popular right now";
  }

  /* Banner: YOUR photos, listed in home.html (search for "BANNER PHOTOS").
     Nothing is fetched from Google here. */

  let slideTimer = null;
  let slideIndex = 0;
  let slides = [];   // { el, id, name, area, why, credit, lat, lng }

  function readSlides() {
    return Array.from(document.querySelectorAll("#heroSlides .hero-slide")).map(function (figure, i) {
      const lat = parseFloat(figure.dataset.lat);
      const lng = parseFloat(figure.dataset.lng);
      const name = figure.dataset.name || "New York";

      return {
        el: figure,
        id: "icon:" + name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
        name: name,
        area: figure.dataset.area || "New York",
        why: figure.dataset.why || "",
        credit: figure.dataset.credit || "",
        categoryId: "attractions",
        typeLabel: "Landmark",
        lat: isNaN(lat) ? null : lat,
        lng: isNaN(lng) ? null : lng,
        index: i
      };
    });
  }

  function bannerLink(item) {
    if (item.lat === null) {
      return appLink({ view: "places", cat: "attractions" });
    }
    return appLink({ view: "places", cat: "attractions", lat: item.lat.toFixed(5), lng: item.lng.toFixed(5) });
  }

  function showSlide(index) {
    if (slides.length === 0) { return; }
    slideIndex = (index + slides.length) % slides.length;
    const item = slides[slideIndex];

    slides.forEach(function (slide, i) {
      slide.el.classList.toggle("on", i === slideIndex);
    });

    document.getElementById("heroTag").textContent = "New York icon, " + item.area;
    document.getElementById("heroTitle").textContent = item.name;
    document.getElementById("heroWhy").textContent = item.why;
    document.getElementById("heroCredit").textContent = item.credit ? "Photo: " + item.credit : "";

    const save = document.getElementById("heroSave");
    save.hidden = item.lat === null;
    save.dataset.fav = item.id;
    save.dataset.name = item.name;

    document.getElementById("heroOpen").href = bannerLink(item);
    syncStars();
  }

  function startSlides() {
    clearInterval(slideTimer);
    if (reduceMotion || slides.length < 2) { return; }
    slideTimer = setInterval(function () {
      showSlide(slideIndex + 1);
    }, 6000);
  }

  function setupBanner() {
    slides = readSlides();

    slides.forEach(function (item) {
      const img = item.el.querySelector("img");
      if (!img) { return; }

      // Missing file: hide the broken picture, the drawn skyline shows instead
      function missing() {
        console.warn("Banner photo not found: " + img.getAttribute("src") + ". Put it in the images/banner folder.");
        img.remove();
      }

      img.addEventListener("error", missing);
      if (img.complete && img.naturalWidth === 0 && img.getAttribute("src")) {
        missing();
      }
    });

    showSlide(0);
    startSlides();
  }

  const hero = document.getElementById("hero");
  hero.addEventListener("mouseenter", function () { clearInterval(slideTimer); });
  hero.addEventListener("mouseleave", startSlides);

  document.getElementById("heroPrev").addEventListener("click", function () {
    showSlide(slideIndex - 1);
    startSlides();
  });

  document.getElementById("heroNext").addEventListener("click", function () {
    showSlide(slideIndex + 1);
    startSlides();
  });

  document.getElementById("heroSave").addEventListener("click", function () {
    const item = slides[slideIndex];
    if (item && item.lat !== null) {
      toggleFavorite(item);
    }
  });

  document.getElementById("heroShare").addEventListener("click", async function () {
    const item = slides[slideIndex];
    const name = item ? item.name : "New York";
    const url = "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(name + ", New York");

    try {
      if (navigator.share) {
        await navigator.share({ title: name, text: name + ", found on Sojourn", url: url });
      } else {
        await navigator.clipboard.writeText(url);
        toast("Link to " + name + " copied");
      }
    } catch (error) {}
  });

  /* Trending list */

  function buildTrendCard(item) {
    const card = el("article", "mcard");
    const link = el("a");
    link.href = trendLink(item);

    link.appendChild(fallbackArt("camera"));
    const img = placeImage(item, 600, "");
    img.addEventListener("load", function () {
      if (img.dataset.google && item.photoCredit && !link.querySelector(".mcard-credit")) {
        link.insertBefore(el("span", "mcard-credit", "Photo: " + item.photoCredit), link.querySelector(".mcard-body"));
      }
    });
    link.appendChild(img);

    const body = el("div", "mcard-body");
    const tags = el("div", "mcard-tags");
    tags.appendChild(el("span", item.tag === "This season" ? "season" : "", item.tag));
    tags.appendChild(el("span", "", item.borough));
    body.appendChild(tags);
    body.appendChild(el("h3", "", item.name));
    body.appendChild(el("p", "", item.why));
    link.appendChild(body);
    card.appendChild(link);

    // Rating on a small pill. Tapping it saves the place.
    if (item.placeId) {
      const count = el("button", "mcard-count");
      count.type = "button";
      count.dataset.fav = item.id;
      count.dataset.name = item.name;
      count.innerHTML = STAR_SVG;
      count.appendChild(document.createTextNode(typeof item.rating === "number" ? item.rating.toFixed(1) : "Save"));
      count.title = typeof item.rating === "number" ? item.ratingCount.toLocaleString() + " Google reviews. Tap to save." : "Tap to save";
      count.addEventListener("click", function (event) {
        event.preventDefault();
        toggleFavorite(item);
      });
      card.appendChild(count);
    }

    return card;
  }

  function renderTrendingList(items) {
    const list = document.getElementById("mustList");
    list.innerHTML = "";
    items.forEach(function (item) {
      list.appendChild(buildTrendCard(item));
    });
    syncStars();
  }

  async function loadTrending() {
    // Show your photos straight away, then add ratings and links from Google
    const local = trendingForNow();
    tripPhotos = local;
    renderTrendingList(local);
    renderTrips();

    if (!hasPlacesKey()) {
      return;
    }

    try {
      trending = await fetchTrending();
      tripPhotos = trending;
      renderTrendingList(trending);
      renderTrips();
    } catch (error) {
      console.error("Trending error:", error);
      toast("Could not load ratings for trending places: " + error.message);
    }
  }

  /* ---------- 15. LOCAL TIPS ---------- */

  /* Tips for each interest the person can pick */
  const INTEREST_TIPS = {
    food: [
      { title: "Book popular restaurants ahead", text: "Well-known spots release tables online weeks in advance. Without a booking, arrive right at opening or sit at the bar." },
      { title: "Restaurant Week deals", text: "Twice a year, usually in winter and summer, hundreds of restaurants offer fixed-price lunch and dinner menus." }
    ],
    coffee: [
      { title: "Small cafés, few seats", text: "Many New York cafés are tiny and limit laptops at busy times. Take your coffee to go and drink it in the nearest park." }
    ],
    art: [
      { title: "The Met's pay-what-you-wish rule", text: "Pay-what-you-wish at The Met is only for New York State residents and students from New York, New Jersey and Connecticut." },
      { title: "Go to big museums early", text: "Book a timed ticket for the first slot of the day. The galleries are quietest in the first hour after opening." }
    ],
    nature: [
      { title: "Pick the right Central Park entrance", text: "The park is 843 acres. For Bethesda Terrace and Strawberry Fields, go in around 72nd Street instead of walking up from the south end." }
    ],
    landmarks: [
      { title: "Buy Statue of Liberty tickets from the official seller", text: "Statue City Cruises is the only official ferry. People selling tours around Battery Park are not, so book online before you go." },
      { title: "Book observation decks for sunset", text: "Sunset slots at the observation decks sell out first. Book a day or two ahead, or go after dark to see the city lights." }
    ],
    shopping: [
      { title: "No sales tax on cheaper clothes", text: "Clothing and shoes under $110 per item are free of sales tax in New York City. Above that, 8.875% is added at the register." }
    ],
    nightlife: [
      { title: "Bring ID to every bar", text: "The drinking age is 21 and most bars check ID at the door, whatever your age. Carry a passport or driver's license." }
    ],
    shows: [
      { title: "Same-day Broadway for less", text: "The TKTS booth in Times Square sells discounted tickets for shows that day. Many shows also run online lotteries and rush tickets." }
    ]
  };

  /* Tips for everyone. "months" = only in those months, "visitor" = only for visitors */
  const GENERAL_TIPS = [
    { icon: "card", title: "Tap to pay on the subway", text: "Use a contactless card or phone at the OMNY reader. After 12 paid rides in 7 days, the rest of that week is free.", tag: "Getting around", kind: "move" },
    { icon: "express", title: "Check express or local", text: "Express trains skip stops. Signs on the platform and on the side of the train tell you which one it is.", tag: "Getting around", kind: "move" },
    { icon: "compass", title: "How the grid works", text: "In most of Manhattan, avenues run north to south and streets run east to west. About 20 street blocks make a mile.", tag: "Getting around", kind: "move" },
    { icon: "ferry", title: "The free ferry with a view", text: "The Staten Island Ferry is free, runs all day and night, and passes the Statue of Liberty on the way.", tag: "Free and cheap", kind: "money" },
    { icon: "taxi", title: "Hailing a yellow cab", text: "A cab is free when the number on its roof light is lit. Pay by card or phone on the screen in the back.", tag: "Getting around", kind: "move" },
    { icon: "bike", title: "Citi Bike for short trips", text: "Bike docks are all over Manhattan and nearby parts of Brooklyn and Queens. Buy a ride or day pass in the Citi Bike app.", tag: "Getting around", kind: "move" },
    { icon: "dollar", title: "Tipping is expected", text: "Leave 18 to 20% at sit-down restaurants and about $1 to $2 a drink at bars. Menu prices do not include the 8.875% sales tax.", tag: "Money", kind: "money" },
    { icon: "water", title: "Tap water is free and good", text: "New York tap water is safe and tastes good. Ask for tap water at restaurants, it costs nothing.", tag: "Money", kind: "money" },
    { icon: "walk", title: "Walk like a local", text: "Keep moving on busy sidewalks and step to the side to check your map or take a photo.", tag: "Etiquette", kind: "", visitor: true },
    { icon: "train", title: "Let people off first", text: "Stand to the side of the subway doors until everyone is off, then move to the middle of the car.", tag: "Etiquette", kind: "" },
    { icon: "alert", title: "Costumed characters charge for photos", text: "In Times Square, characters who pose with you will ask for a tip. A polite no thank you is fine.", tag: "Heads up", kind: "heads", visitor: true },
    { icon: "alert", title: "Keep your bag closed in crowds", text: "Busy spots like Times Square and packed trains attract pickpockets. Wear your bag in front.", tag: "Heads up", kind: "heads" },
    { icon: "phone", title: "Two numbers to know", text: "Call 911 in an emergency. Call 311 for city questions, like noise, lost items or opening hours of city services.", tag: "Safety", kind: "heads" },
    { icon: "store", title: "Bodegas stay open late", text: "Corner shops called bodegas sell snacks, drinks and basics, and many are open very late or all night.", tag: "Local life", kind: "" },
    { icon: "sparkles", title: "Holiday crowds peak after 5 pm", text: "The Fifth Avenue windows and Rockefeller Center are calmest early in the morning, before the offices open.", tag: "Season", kind: "season", months: [11, 12] },
    { icon: "snow", title: "Dress in layers", text: "Streets between tall buildings can be very windy, while trains and shops are warm. Layers you can take off work best.", tag: "Season", kind: "season", months: [11, 12, 1, 2, 3] },
    { icon: "sun", title: "Summer heat on the platforms", text: "Subway platforms get hot in summer, but the trains are air conditioned. Carry water on long walking days.", tag: "Season", kind: "season", months: [6, 7, 8] }
  ];

  const TIPS_PER_SET = 4;   // two rows of two, next to the budget
  let tipsRound = 0;

  // Today's number, so the tips are different each day
  function dayNumber() {
    return Math.floor(dayValue(nyParts().date) / 86400000);
  }

  function takeRotating(pool, count, start) {
    const out = [];
    for (let i = 0; i < Math.min(count, pool.length); i++) {
      out.push(pool[(start + i) % pool.length]);
    }
    return out;
  }

  function renderTips() {
    const month = nyParts().month;
    const visitor = profile.traveler !== "local";

    // Tips for this person's interests, taking turns between interests
    // (first tip of each interest, then the second of each, and so on)
    const mine = [];
    for (let round = 0; round < 3; round++) {
      chosenInterests().forEach(function (id) {
        const interest = findInterest(id);
        const tip = (INTEREST_TIPS[id] || [])[round];
        if (tip) {
          mine.push({ icon: interest.icon, title: tip.title, text: tip.text, tag: "For you: " + interest.label, kind: "you" });
        }
      });
    }

    // Tips for everyone, for this month
    const general = GENERAL_TIPS.filter(function (tip) {
      if (tip.months && tip.months.indexOf(month) === -1) { return false; }
      if (tip.visitor && !visitor) { return false; }
      return true;
    });

    if (weather && weather.sunset < 17 * 60 + 30) {
      general.unshift({ icon: "sunset", title: "Sunset comes early", text: "The sun is down by " + clockText(weather.sunset) + " today. Do viewpoints and parks first, and save museums and dinner for after dark.", tag: "Season", kind: "season" });
    }

    // Each set: 2 tips for your interests and 2 for everyone.
    // "Other tips" moves both groups forward, so all four change.
    const seed = dayNumber();
    const fromMine = Math.min(2, mine.length);
    const fromGeneral = TIPS_PER_SET - fromMine;

    const shown = takeRotating(mine, fromMine, seed + tipsRound * fromMine)
      .concat(takeRotating(general, fromGeneral, seed + tipsRound * fromGeneral));

    const list = document.getElementById("tipList");
    list.innerHTML = "";

    shown.forEach(function (tip) {
      const li = el("li", "tip");
      const top = el("div", "tip-top");
      top.appendChild(iconEl("tip-icon", tip.icon));
      top.appendChild(el("span", "tip-tag " + tip.kind, tip.tag));
      li.appendChild(top);
      li.appendChild(el("h3", "", tip.title));
      li.appendChild(el("p", "", tip.text));
      list.appendChild(li);
    });
  }

  document.getElementById("moreTips").addEventListener("click", function () {
    tipsRound++;
    renderTips();
  });


  /* ---------- 16. SUBWAY STATIONS (MTA open data) ---------- */

  let stations = [];

  async function loadStations() {
    const response = await fetch(STATIONS_URL);
    if (!response.ok) {
      throw new Error("Station request failed");
    }
    const rows = await response.json();

    stations = rows.map(function (row) {
      return {
        name: row.stop_name || "Station",
        routes: String(row.daytime_routes || "").trim().split(/\s+/).filter(Boolean),
        lat: parseFloat(row.gtfs_latitude),
        lng: parseFloat(row.gtfs_longitude)
      };
    }).filter(function (station) {
      return !isNaN(station.lat) && !isNaN(station.lng);
    });
  }

  function nearestStations(count) {
    const pos = position();
    return stations
      .map(function (station) {
        return { station: station, miles: distanceMiles(pos.lat, pos.lng, station.lat, station.lng) };
      })
      .sort(function (a, b) { return a.miles - b.miles; })
      .slice(0, count);
  }

  function makeBullets(routes) {
    const wrap = el("span", "bullets");
    routes.slice(0, 8).forEach(function (route) {
      const bullet = el("span", "bullet", route);
      bullet.style.background = LINE_COLORS[route] || "#808183";
      if (DARK_TEXT_LINES.indexOf(route) !== -1) {
        bullet.style.color = "#2A1B10";
      }
      wrap.appendChild(bullet);
    });
    return wrap;
  }

  function renderNearestSubway() {
    const box = document.getElementById("nearSubway");
    box.innerHTML = "";
    if (stations.length === 0) { return; }

    const nearest = nearestStations(1)[0];
    const text = el("span", "", "Nearest subway: ");
    text.appendChild(el("b", "", nearest.station.name));
    text.appendChild(document.createTextNode(", " + walkText(nearest.miles) + " walk"));
    box.appendChild(text);
    box.appendChild(makeBullets(nearest.station.routes));
  }


  /* ---------- 17. LOCATION ---------- */

  function labelForPosition() {
    return stations.length === 0 ? "you" : nearestStations(1)[0].station.name;
  }

  function useLocation() {
    if (!navigator.geolocation) {
      toast("Location is not available in this browser. Showing Times Square.");
      return;
    }

    toast("Finding your location…");

    navigator.geolocation.getCurrentPosition(
      function (result) {
        const lat = result.coords.latitude;
        const lng = result.coords.longitude;

        if (distanceMiles(lat, lng, NYC_CENTER.lat, NYC_CENTER.lng) > 30) {
          profile.position = null;
          saveProfile();
          toast("You are outside New York, so Sojourn is showing Times Square as an example.");
          refreshForPosition();
          return;
        }

        profile.position = { lat: lat, lng: lng, label: "", demo: false };
        profile.position.label = labelForPosition();
        saveProfile();
        toast("Showing picks around you.");
        refreshForPosition();
      },
      function () {
        toast("Could not get your location. Showing Times Square instead.");
      },
      { timeout: 8000 }
    );
  }

  document.getElementById("locateBtn").addEventListener("click", useLocation);

  function refreshForPosition() {
    renderGreeting();
    renderNearestSubway();

    const weatherReady = loadWeather()
      .then(function (data) { weather = data; })
      .catch(function () { weather = null; })
      .finally(function () {
        renderWeather();
        renderSunset();
        renderGreeting();
        renderTips();
      });

    loadFeed(false, weatherReady);
  }


  /* ---------- 18. START ---------- */

  renderTips();
  renderCalendar();
  paintBudgetInputs();
  updateBudget();
  setTripsTab(trips.some(function (t) { return t.end >= today; }) || trips.length === 0 ? "upcoming" : "recent");

  loadStations()
    .then(function () {
      if (profile.position && !profile.position.label) {
        profile.position.label = labelForPosition();
        saveProfile();
      }
      renderGreeting();
      renderNearestSubway();
      drawMiniMap();
    })
    .catch(function () {
      document.getElementById("nearSubway").textContent = "Could not load the MTA station list.";
    });

  refreshForPosition();
  setupBanner();
  loadTrending();
  loadMiniMap();

  if (!profile.interests) {
    openInterests(true);
  }

})();
