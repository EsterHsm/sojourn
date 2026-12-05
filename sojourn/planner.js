/* =========================================================================
   SOJOURN — "Plan my day" with Sojo, the city guide
   -------------------------------------------------------------------------
   The person tells Sojo when they are free and what they want to do
   ("free 6 to 9 pm, a landmark, the sunset and dinner"). Sojo:
     1. reads the time window and the activities from the message
        (with Gemini on the server if it is set up, see section 3b;
        otherwise parseMessage below: times, activities, food, budget, area),
     2. looks up today's sunset and weather (Open-Meteo),
     3. picks real places with Google Places: open at that time, well
        rated and close to each other,
     4. times the walks and rides with the Google Routes API,
     5. shows the plan as a timeline and draws it on the map. It can be
        followed stop by stop ("Start this plan") or shared as a Footprint.

   Needs: config.js (Google key), shell.js, app.js (window.SojournMap).
   ========================================================================= */

(function () {
  "use strict";

  const M = window.SojournMap;
  if (!M) { return; }

  /* ---------- 1. SMALL HELPERS ---------- */

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) { node.className = className; }
    if (text !== undefined && text !== null) { node.textContent = text; }
    return node;
  }

  function firstName() {
    const name = window.SojournShell ? window.SojournShell.displayName() : "";
    return (name || "there").split(" ")[0];
  }

  // Minutes after midnight -> "6:05 PM"
  function clock(minutes) {
    const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
    const h = Math.floor(m / 60);
    const mm = m % 60;
    return (h % 12 === 0 ? 12 : h % 12) + ":" + String(mm).padStart(2, "0") + " " + (h < 12 ? "AM" : "PM");
  }

  function roundUp(minutes, step) {
    return Math.ceil(minutes / step) * step;
  }

  function miles(a, b) {
    return M.distanceMiles(a.lat, a.lng, b.lat, b.lng);
  }

  function wait(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  // Date and time right now in New York, whatever the computer's time zone
  function newYorkNow() {
    const parts = {};
    new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York", hour12: false, year: "numeric", month: "2-digit",
      day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short", timeZoneName: "short"
    }).formatToParts(new Date()).forEach(function (p) { parts[p.type] = p.value; });

    const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    return {
      date: parts.year + "-" + parts.month + "-" + parts.day,
      minutes: (parseInt(parts.hour, 10) % 24) * 60 + parseInt(parts.minute, 10),
      weekday: days.indexOf(parts.weekday),
      summerTime: /EDT/.test(parts.timeZoneName || "")
    };
  }


  /* ---------- 2. WHAT SOJO CAN PLAN ---------- */

  const SUN_ICON = '<svg class="i" viewBox="0 0 24 24"><path d="M12 3v2M5.6 5.6l1.4 1.4M3 12h2M19 12h2M17 7l1.4-1.4M7 17h10M9 21h6"/><path d="M8 17a4 4 0 0 1 8 0"/></svg>';
  const VIEW_ICON = '<svg class="i" viewBox="0 0 24 24"><path d="M3 21h18M5 21V10l3-2v13M10 21V5l4-2v18M16 21v-9l3 2v7"/></svg>';

  const ACTS = {
    landmark: { label: "Landmark", icon: "camera", types: ["tourist_attraction"], dur: 45, min: 25 },
    sunset: { label: "Sunset", svg: SUN_ICON, dur: 40, min: 25, spot: true },
    view: { label: "Skyline view", svg: VIEW_ICON, dur: 35, min: 20, spot: true },
    museum: { label: "Museum", icon: "museum", types: ["museum", "art_gallery"], dur: 90, min: 50 },
    park: { label: "Park", icon: "park", types: ["park"], dur: 45, min: 25 },
    coffee: { label: "Coffee", icon: "coffee", types: ["cafe", "coffee_shop"], dur: 30, min: 20 },
    brunch: { label: "Brunch", icon: "food", types: ["brunch_restaurant", "breakfast_restaurant"], dur: 60, min: 45, meal: true },
    lunch: { label: "Lunch", icon: "food", types: ["restaurant"], dur: 60, min: 40, meal: true },
    dinner: { label: "Dinner", icon: "food", types: ["restaurant"], dur: 75, min: 55, meal: true },
    dessert: { label: "Dessert", icon: "heart", types: ["dessert_shop", "ice_cream_shop", "bakery"], dur: 25, min: 15 },
    shopping: { label: "Shopping", icon: "bag", types: ["clothing_store", "shopping_mall", "book_store", "gift_shop"], dur: 60, min: 30 },
    drinks: { label: "Drinks", icon: "glass", types: ["bar", "wine_bar", "pub"], dur: 60, min: 40 },
    show: { label: "Show", icon: "ticket", types: ["performing_arts_theater"], dur: 150, min: 120 }
  };

  const CHIP_ORDER = ["landmark", "sunset", "dinner", "coffee", "museum", "park", "view", "lunch", "brunch", "dessert", "drinks", "shopping", "show"];

  // Where New Yorkers watch the sun go down (and the skyline light up)
  const SPOTS = [
    { name: "Little Island", lat: 40.7420, lng: -74.0103, why: "faces west over the Hudson, with the sun dropping behind New Jersey" },
    { name: "Hudson River Park Pier 45", lat: 40.7334, lng: -74.0123, why: "a long pier straight into the sunset, loved by locals" },
    { name: "Brooklyn Bridge Park Pier 1", lat: 40.7023, lng: -73.9965, why: "the whole Lower Manhattan skyline lights up in front of you" },
    { name: "Brooklyn Heights Promenade", lat: 40.6967, lng: -73.9973, why: "a quiet promenade with the classic skyline view" },
    { name: "The Battery", lat: 40.7033, lng: -74.0170, why: "the sun sets near the Statue of Liberty" },
    { name: "Gantry Plaza State Park", lat: 40.7455, lng: -73.9583, why: "Midtown glows across the East River, Empire State Building included" },
    { name: "Top of the Rock", lat: 40.7593, lng: -73.9794, why: "the best view of the Empire State Building and Central Park", ticket: true, high: true },
    { name: "Summit One Vanderbilt", lat: 40.7530, lng: -73.9785, why: "mirrored rooms 1,000 feet above Midtown", ticket: true, high: true },
    { name: "Edge at Hudson Yards", lat: 40.7539, lng: -74.0011, why: "the highest outdoor sky deck in the Western Hemisphere", ticket: true, high: true }
  ];

  // Areas people mention ("in Brooklyn", "near Central Park")
  const AREAS = [
    ["times square", 40.7580, -73.9855], ["midtown", 40.7549, -73.9840], ["central park", 40.7712, -73.9742],
    ["upper west side", 40.7870, -73.9754], ["upper east side", 40.7736, -73.9566], ["harlem", 40.8116, -73.9465],
    ["chelsea", 40.7465, -74.0014], ["west village", 40.7358, -74.0036], ["greenwich village", 40.7336, -74.0027],
    ["east village", 40.7265, -73.9815], ["soho", 40.7233, -74.0030], ["tribeca", 40.7163, -74.0086],
    ["lower east side", 40.7150, -73.9843], ["chinatown", 40.7158, -73.9970], ["little italy", 40.7191, -73.9973],
    ["financial district", 40.7075, -74.0113], ["lower manhattan", 40.7075, -74.0113], ["wall street", 40.7060, -74.0088],
    ["hudson yards", 40.7538, -74.0021], ["flatiron", 40.7411, -73.9897], ["union square", 40.7359, -73.9911],
    ["dumbo", 40.7033, -73.9893], ["williamsburg", 40.7081, -73.9571], ["brooklyn", 40.6928, -73.9903],
    ["long island city", 40.7447, -73.9485], ["queens", 40.7447, -73.9485], ["astoria", 40.7644, -73.9235],
    ["bronx", 40.8296, -73.9262], ["staten island", 40.6437, -74.0736]
  ];

  const CUISINES = ["pizza", "italian", "sushi", "japanese", "ramen", "mexican", "tacos", "thai", "indian", "chinese",
    "dim sum", "korean", "vegan", "vegetarian", "burger", "steak", "seafood", "french", "greek", "mediterranean",
    "middle eastern", "halal", "bagel", "deli", "bbq", "spanish", "tapas", "vietnamese", "pho"];


  /* ---------- 3. READING WHAT THE PERSON WROTE ---------- */

  const WORDS = [
    ["sunset", /\b(sunset|sun ?set|golden hour|sundown)\b/],
    ["view", /\b(view|views|skyline|rooftop|observation|lookout|top of the rock|city lights)\b/],
    ["landmark", /\b(landmarks?|sights?|sightseeing|iconic|famous|monuments?|attractions?|must[- ]see|see something|something (nice|cool|beautiful|interesting|fun)|explore|look around|walk around)\b/],
    ["museum", /\b(museums?|art|gallery|galleries|exhibit\w*)\b/],
    ["park", /\b(parks?|nature|green|garden)\b/],
    ["coffee", /\b(coffee|cafe|café|espresso|latte)\b/],
    ["brunch", /\b(brunch|breakfast)\b/],
    ["lunch", /\blunch\b/],
    ["dinner", /\b(dinner|supper|dine|eat|food|restaurant)\b/],
    ["dessert", /\b(dessert|ice cream|gelato|sweets?|bakery|cake|pastr(y|ies)|cookies?)\b/],
    ["drinks", /\b(drinks?|bars?|cocktails?|beer|wine|nightlife|pub)\b/],
    ["shopping", /\b(shop|shopping|stores?|boutiques?|souvenirs?)\b/],
    ["show", /\b(a show|broadway|theater|theatre|musical|concert|jazz)\b/]
  ];

  function readTime(h, m, meridiem, otherMeridiem) {
    let hour = parseInt(h, 10);
    const minute = m ? parseInt(m, 10) : 0;
    let mer = (meridiem || otherMeridiem || "").replace(/\./g, "").toLowerCase();

    if (!mer && hour <= 12) {
      // "6 to 9" means the evening; "10 to 2" means the morning to the afternoon
      mer = hour >= 8 && hour <= 11 ? "am" : "pm";
    }
    if (mer === "pm" && hour < 12) { hour += 12; }
    if (mer === "am" && hour === 12) { hour = 0; }
    if (mer === "noon") { hour = 12; }
    return hour * 60 + minute;
  }

  function parseMessage(text) {
    const t = " " + text.toLowerCase().replace(/[’']/g, "'") + " ";
    const found = { acts: [], removed: [] };

    // Time window
    const range = t.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?\s*(?:-|–|to|until|till|and)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?/);
    if (range) {
      const endMer = range[6];
      const startMer = range[3];
      let start = readTime(range[1], range[2], startMer, endMer && !startMer && parseInt(range[1], 10) > parseInt(range[4], 10) && endMer.indexOf("p") === 0 ? "am" : endMer);
      let end = readTime(range[4], range[5], endMer, startMer);
      if (end <= start) { end += 12 * 60; }
      if (end > 24 * 60) { end = 24 * 60 - 1; }
      found.start = start;
      found.end = end;
    } else {
      const until = t.match(/(?:until|till|before)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/);
      const hours = t.match(/(?:for|got|have)\s*(?:about\s*)?(\d(?:\.\d)?|an?|one|two|three|four|five)\s*(?:hours?|hrs?)/);
      const nums = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5 };
      const startAt = t.match(/\b(?:(?:start|begin|leave|go)\s*(?:at|from|around)|after|from)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/);
      if (startAt) {
        found.start = readTime(startAt[1], startAt[2], startAt[3]);
        found.keepLength = true;
      }
      if (until) {
        found.startNow = /\b(now|right away)\b/.test(t);
        found.end = readTime(until[1], until[2], until[3] || (parseInt(until[1], 10) <= 11 && parseInt(until[1], 10) >= 1 && parseInt(until[1], 10) < 8 ? "pm" : ""));
      } else if (hours) {
        found.startNow = true;
        found.length = Math.round((nums[hours[1]] || parseFloat(hours[1])) * 60);
      } else if (/\b(tonight|this evening|evening)\b/.test(t)) {
        found.start = 18 * 60; found.end = 22 * 60;
      } else if (/\b(this afternoon|afternoon)\b/.test(t)) {
        found.start = 13 * 60; found.end = 17 * 60 + 30;
      } else if (/\b(this morning|morning)\b/.test(t)) {
        found.start = 9 * 60; found.end = 12 * 60 + 30;
      } else if (/\b(all day|whole day|full day)\b/.test(t)) {
        found.start = 10 * 60; found.end = 20 * 60;
      }
    }
    if (/\btomorrow\b/.test(t)) { found.tomorrow = true; }

    // Things to do, and things to drop ("no museum", "skip the park")
    WORDS.forEach(function (pair) {
      const match = t.match(pair[1]);
      if (!match) { return; }
      const before = t.slice(Math.max(0, match.index - 18), match.index);
      if (/\b(no|not|skip|without|remove|drop|instead of|don't want|dont want)\b[^,.]*$/.test(before)) {
        found.removed.push(pair[0]);
      } else {
        found.acts.push(pair[0]);
      }
    });

    // "sunset rooftop" is a sunset, not an extra view
    if (found.acts.indexOf("sunset") !== -1 && found.acts.indexOf("view") !== -1) {
      found.acts.splice(found.acts.indexOf("view"), 1);
      found.high = true;
    }
    if (/\b(rooftop|observation|sky ?deck|top of the rock|edge|summit)\b/.test(t)) { found.high = true; }
    // "eat" and "food" count as dinner only when no other meal is named
    if (found.acts.indexOf("dinner") !== -1 && (found.acts.indexOf("lunch") !== -1 || found.acts.indexOf("brunch") !== -1) && !/\b(dinner|supper)\b/.test(t)) {
      found.acts.splice(found.acts.indexOf("dinner"), 1);
    }

    CUISINES.forEach(function (c) {
      if (new RegExp("\\b" + c + "\\b").test(t)) { found.cuisine = c; }
    });
    if (/\b(cheap|budget|affordable|inexpensive|low cost)\b/.test(t)) { found.budget = "cheap"; }
    if (/\b(fancy|nice|special|romantic|upscale|treat)\b/.test(t)) { found.budget = "nice"; }

    AREAS.forEach(function (a) {
      if (t.indexOf(a[0]) !== -1 && !found.area) { found.area = { name: a[0], lat: a[1], lng: a[2] }; }
    });

    found.isNewPlan = /\b(free|plan|i have|i've got|i got|my day|my evening|my afternoon)\b/.test(t) && (found.acts.length >= 2 || found.start !== undefined);
    found.wantsAdd = /\b(add|also|plus|and then|as well)\b/.test(t);
    return found;
  }

  /* ---------- 3b. GEMINI (OPTIONAL) ----------
     When the server has a Gemini key (see SOJO-GEMINI-SETUP.txt), Sojo
     asks Gemini to (1) understand the message, (2) choose the best fit
     among the real places Sojo found, and (3) describe each stop.
     Gemini never adds places: it only picks from Google's results.
     No key, or Gemini fails: Sojo uses its own rules, as before. */

  let aiOn = false;
  let lastWish = "";

  async function postJson(url, body, ms) {
    const controller = new AbortController();
    const timer = setTimeout(function () { controller.abort(); }, ms);
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: controller.signal
      });
      if (!response.ok) { return null; }
      return await response.json();
    } catch (error) {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  // Is Gemini set up on the server?
  (async function checkAi() {
    if (location.protocol === "file:") { return; }
    try {
      const response = await fetch("/api/sojo/status");
      if (response.ok) {
        const body = await response.json();
        aiOn = Boolean(body && body.ai);
      }
    } catch (error) {}
    if (aiOn) { setIdleStatus(); }
  })();

  function hhmm(v) {
    const m = typeof v === "string" && v.match(/^(\d{1,2}):(\d{2})$/);
    return m ? parseInt(m[1], 10) * 60 + parseInt(m[2], 10) : undefined;
  }

  // (1) Gemini reads the message
  async function aiUnderstand(text) {
    const now = newYorkNow();
    const body = await postJson("/api/sojo/understand", {
      message: text,
      now: String(Math.floor(now.minutes / 60)).padStart(2, "0") + ":" + String(now.minutes % 60).padStart(2, "0"),
      date: now.date,
      current: request && request.acts.length ? {
        start: clock(request.start), end: clock(request.end), activities: request.acts,
        cuisine: request.cuisine || null, area: request.area ? request.area.name : null, vibe: request.vibe || null
      } : null,
      hasPlan: Boolean(plan)
    }, 12000);
    if (!body || typeof body !== "object") { return null; }

    const pick = function (list) { return (list || []).filter(function (a) { return ACTS[a]; }); };
    const area = AREAS.filter(function (a) { return body.area && a[0] === String(body.area).toLowerCase(); })[0];
    let start = hhmm(body.start);
    let end = hhmm(body.end);
    if (start !== undefined && end !== undefined && end <= start) {
      if (end < 12 * 60 && end + 12 * 60 > start) { end += 12 * 60; } else { start = undefined; }
    }

    const acts = pick(body.activities);
    const local = parseMessage(text);
    local.acts.forEach(function (a) {
      const sameKind = (a === "landmark" && acts.indexOf("view") !== -1) || (ACTS[a].meal && acts.some(function (x) { return ACTS[x].meal; }));
      if (acts.indexOf(a) === -1 && !sameKind && (body.remove || []).indexOf(a) === -1) { acts.push(a); }
    });

    return {
      start: start,
      end: end,
      acts: acts,
      removed: pick(body.remove),
      cuisine: body.cuisine ? String(body.cuisine).toLowerCase().slice(0, 30) : undefined,
      budget: body.budget === "cheap" || body.budget === "nice" ? body.budget : undefined,
      area: area ? { name: area[0], lat: area[1], lng: area[2] } : undefined,
      tomorrow: Boolean(body.tomorrow),
      isNewPlan: Boolean(body.newPlan),
      high: /rooftop|observation|sky ?deck|high/i.test(body.vibe || ""),
      vibe: body.vibe ? String(body.vibe).slice(0, 80) : "",
      reply: typeof body.reply === "string" ? body.reply.slice(0, 400) : "",
      fromAi: true
    };
  }

  function placeFacts(s) {
    return {
      name: s.name,
      type: s.type || "",
      rating: typeof s.rating === "number" ? s.rating : null,
      reviews: s.ratingCount || null,
      price: priceSign(s.price) || null,
      about: (s.summary || s.why || "").slice(0, 200),
      ticket: Boolean(s.ticket)
    };
  }

  // (2) and (3): Gemini picks the best fit and writes the descriptions
  async function aiDescribe(p) {
    const body = await postJson("/api/sojo/describe", {
      wish: lastWish,
      name: firstName(),
      window: clock(p.req.start) + " to " + clock(p.req.end) + (p.req.tomorrow ? " tomorrow" : " today"),
      vibe: p.req.vibe || "",
      cuisine: p.req.cuisine || "",
      budget: p.req.budget || "",
      startFrom: p.from.label,
      sunset: clock(p.sky.sunset),
      weather: { rainChance: p.sky.rain, highF: p.sky.high },
      notes: p.notes,
      stops: p.rows.map(function (r, i) {
        return {
          index: i,
          activity: ACTS[r.stop.act].label,
          arrive: clock(r.start),
          minutes: r.stay,
          travel: legText(r.leg),
          place: placeFacts(r.stop),
          options: (r.stop.options || []).slice(0, 3).map(placeFacts)
        };
      })
    }, 20000);
    if (!body || !Array.isArray(body.stops)) { return null; }
    return body;
  }

  // Uses Gemini's choices and words in the plan
  async function applyAi(p, ai) {
    const byName = {};
    let swapped = false;

    ai.stops.forEach(function (s) {
      const row = p.rows[s.index];
      if (!row) { return; }
      const choice = parseInt(s.choice, 10) || 0;
      const options = (row.stop.options || []).slice(0, 3);
      const currentName = row.stop.name;
      const optionNames = options.map(function (o) { return o.name; });

      if (choice >= 1 && options[choice - 1]) {
        const chosen = options[choice - 1];
        const rest = (row.stop.options || []).filter(function (o) { return o !== chosen; });
        rest.unshift(Object.assign({}, row.stop, { options: undefined }));
        row.stop = Object.assign({}, chosen, { act: row.stop.act, options: rest });
        swapped = true;
      }
      byName[row.stop.name] = {
        why: typeof s.why === "string" ? s.why.slice(0, 260) : "",
        tip: typeof s.tip === "string" ? s.tip.slice(0, 160) : ""
      };
      // One sentence for each of the other options (newer server block)
      if (Array.isArray(s.optionWhy)) {
        s.optionWhy.forEach(function (text, j) {
          const name = optionNames[j];
          if (name && typeof text === "string" && !byName[name]) { byName[name] = { why: text.slice(0, 220), tip: "" }; }
        });
        if (choice >= 1 && !byName[currentName] && typeof s.keptWhy === "string") {
          byName[currentName] = { why: s.keptWhy.slice(0, 220), tip: "" };
        }
      }
    });

    if (swapped) { await retime(p); }

    p.ai = {
      title: typeof ai.title === "string" ? ai.title.slice(0, 70) : "",
      intro: typeof ai.intro === "string" ? ai.intro.slice(0, 600) : "",
      closing: typeof ai.closing === "string" ? ai.closing.slice(0, 300) : "",
      byName: byName
    };
  }


  /* ---------- 4. THE REQUEST (what to plan) ---------- */

  let request = null;     // { start, end, tomorrow, acts, cuisine, budget, area, from }
  let plan = null;        // the plan on screen
  let busy = false;

  function defaultRequest() {
    const now = newYorkNow();
    let start = roundUp(now.minutes + 10, 15);
    let tomorrow = false;
    if (start > 21 * 60) { start = 10 * 60; tomorrow = true; }
    if (start < 6 * 60) { start = 10 * 60; }
    return { start: start, end: Math.min(start + 180, 23 * 60 + 45), tomorrow: tomorrow, acts: [], from: "auto", cuisine: "", budget: "", area: null, high: false };
  }

  // Puts what was read from a message into the request
  function applyParsed(found) {
    if (!request) { request = defaultRequest(); }
    const now = newYorkNow();
    const soon = roundUp(now.minutes + 10, 15);

    if (found.isNewPlan) {
      if (found.acts.length > 0) { request.acts = []; }
      request.cuisine = "";
      request.budget = "";
    }

    const hasStart = found.start !== undefined;
    const hasEnd = found.end !== undefined;

    if (found.startNow) {
      // "2 hours now", "until 9 pm, starting now"
      request.start = roundUp(now.minutes + 5, 5);
      request.tomorrow = false;
      if (hasEnd) { request.end = found.end > request.start ? found.end : found.end + 12 * 60; }
      if (found.length) { request.end = request.start + found.length; }
    } else if (hasStart && hasEnd) {
      // "from 6 to 9 pm"
      request.start = found.start;
      request.end = found.end;
      request.tomorrow = Boolean(found.tomorrow) || request.end <= now.minutes;
    } else if (hasEnd) {
      // Only an end: "before 6 pm", "until 5". Start now if that leaves
      // at least an hour today; otherwise plan the hours before it
      // tomorrow (or on the day they named).
      request.end = found.end;
      if (!found.tomorrow && request.end - soon >= 60) {
        request.start = soon;
        request.tomorrow = false;
      } else {
        request.start = Math.max(9 * 60, request.end - 4 * 60);
        request.tomorrow = true;
      }
    } else if (hasStart) {
      // Only a start: "after 6", "start at 7"
      const length = found.keepLength ? request.end - request.start : 3 * 60;
      request.start = found.start;
      request.end = request.start + Math.max(60, length);
      request.tomorrow = Boolean(found.tomorrow) || request.start < now.minutes - 30;
    } else if (found.tomorrow) {
      // "tomorrow" with no times: keep the times, move the day
      request.tomorrow = true;
    }

    if (request.end <= request.start) { request.end = request.start + 120; }
    if (request.end > 24 * 60 - 1) { request.end = 24 * 60 - 1; }
    if (request.start < 6 * 60) { request.start = 6 * 60; }

    (found.removed || []).forEach(function (a) {
      const i = request.acts.indexOf(a);
      if (i !== -1) { request.acts.splice(i, 1); }
    });
    found.acts.forEach(function (a) {
      if (request.acts.indexOf(a) === -1) { request.acts.push(a); }
    });

    if (found.cuisine) {
      request.cuisine = found.cuisine;
      if (request.acts.indexOf("dinner") === -1 && request.acts.indexOf("lunch") === -1 && request.acts.indexOf("brunch") === -1) {
        request.acts.push("dinner");
      }
    }
    if (found.budget) { request.budget = found.budget; }
    if (found.area) { request.area = found.area; request.from = "area"; }
    if (found.high) { request.high = true; }
    if (found.vibe !== undefined && (found.vibe || found.isNewPlan)) { request.vibe = found.vibe; }

    fitMealsToTime(request);
  }

  // "Eat" at 3 pm is lunch, at 8 pm dinner: the meal follows the time
  function fitMealsToTime(req) {
    const mealAt = Math.min(Math.max(req.start, 12 * 60), req.end - 45);
    const right = mealAt < 11 * 60 ? "brunch" : mealAt < 16 * 60 + 30 ? "lunch" : "dinner";
    ["brunch", "lunch", "dinner"].forEach(function (meal) {
      const i = req.acts.indexOf(meal);
      if (i !== -1 && meal !== right && req.acts.indexOf(right) === -1 && req.acts.filter(function (a) { return ACTS[a].meal; }).length === 1) {
        req.acts[i] = right;
      }
    });
  }



  /* ---------- 5. SUNSET AND WEATHER ---------- */

  const skyCache = {};

  // Rough sunset for New York when the weather service cannot be reached
  function estimateSunset(dateText, summerTime) {
    const d = new Date(dateText + "T12:00:00Z");
    const start = new Date(Date.UTC(d.getUTCFullYear(), 0, 0));
    const day = Math.floor((d - start) / 86400000);
    const lat = 40.71 * Math.PI / 180;
    const decl = 23.44 * Math.PI / 180 * Math.sin(2 * Math.PI * (284 + day) / 365);
    const hourAngle = Math.acos(-Math.tan(lat) * Math.tan(decl)) * 180 / Math.PI;
    const b = 2 * Math.PI * (day - 81) / 364;
    const equation = 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b);
    const noon = 12 * 60 - 4 - equation;   // New York is 1 degree east of its time zone line
    return Math.round(noon + hourAngle * 4 + 4 + (summerTime ? 60 : 0));
  }

  async function skyFor(tomorrow) {
    const now = newYorkNow();
    const key = now.date + (tomorrow ? "+1" : "");
    if (skyCache[key]) { return skyCache[key]; }

    let sky = null;
    try {
      const url = "https://api.open-meteo.com/v1/forecast?latitude=40.7128&longitude=-74.006" +
        "&daily=sunset,precipitation_probability_max,temperature_2m_max,weathercode" +
        "&temperature_unit=fahrenheit&timezone=America%2FNew_York&forecast_days=2";
      const response = await fetch(url);
      if (response.ok) {
        const data = await response.json();
        const i = tomorrow ? 1 : 0;
        const sunsetText = data.daily.sunset[i];
        const hm = sunsetText.slice(11, 16).split(":");
        sky = {
          sunset: parseInt(hm[0], 10) * 60 + parseInt(hm[1], 10),
          rain: data.daily.precipitation_probability_max ? data.daily.precipitation_probability_max[i] : null,
          high: data.daily.temperature_2m_max ? Math.round(data.daily.temperature_2m_max[i]) : null,
          code: data.daily.weathercode ? data.daily.weathercode[i] : null
        };
      }
    } catch (error) {}

    if (!sky) {
      const base = new Date(now.date + "T12:00:00Z");
      if (tomorrow) { base.setUTCDate(base.getUTCDate() + 1); }
      sky = { sunset: estimateSunset(base.toISOString().slice(0, 10), now.summerTime), rain: null, high: null, code: null, estimated: true };
    }
    skyCache[key] = sky;
    return sky;
  }


  /* ---------- 6. FINDING PLACES ---------- */

  const PLACE_FIELDS = [
    "places.id", "places.displayName", "places.location", "places.rating", "places.userRatingCount",
    "places.primaryTypeDisplayName", "places.regularOpeningHours", "places.priceLevel", "places.photos",
    "places.formattedAddress", "places.editorialSummary"
  ].join(",");

  const placeCache = {};

  async function googlePlaces(path, body) {
    const response = await fetch(M.placesBase + path, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Goog-Api-Key": M.placesKey(), "X-Goog-FieldMask": PLACE_FIELDS },
      body: JSON.stringify(body)
    });
    if (!response.ok) {
      let message = "Google answered " + response.status;
      try { message = (await response.json()).error.message || message; } catch (error) {}
      const problem = new Error(message);
      problem.status = response.status;
      throw problem;
    }
    return (await response.json()).places || [];
  }

  async function findPlaces(actId, center, radius, wishes) {
    const act = ACTS[actId];
    const key = actId + (wishes.cuisine || "") + "@" + center.lat.toFixed(3) + "," + center.lng.toFixed(3) + "/" + radius;
    if (placeCache[key]) { return placeCache[key]; }

    let places;
    if (act.meal && wishes.cuisine) {
      places = await googlePlaces("places:searchText", {
        textQuery: wishes.cuisine + " restaurant",
        includedType: "restaurant",
        maxResultCount: 15,
        locationBias: { circle: { center: { latitude: center.lat, longitude: center.lng }, radius: radius } }
      });
    } else {
      const body = {
        includedTypes: act.types,
        maxResultCount: 20,
        rankPreference: "POPULARITY",
        locationRestriction: { circle: { center: { latitude: center.lat, longitude: center.lng }, radius: radius } }
      };
      try {
        places = await googlePlaces("places:searchNearby", body);
      } catch (error) {
        // An older key or region may not know one of the newer types: try the first one alone
        if (error.status === 400 && act.types.length > 1) {
          body.includedTypes = [act.types[0]];
          places = await googlePlaces("places:searchNearby", body);
        } else {
          throw error;
        }
      }
    }

    placeCache[key] = places;
    return places;
  }

  // Is a place open for a visit that starts at "minute" on "weekday"?
  function openAt(place, weekday, minute, stay) {
    const hours = place.regularOpeningHours;
    if (!hours || !hours.periods || hours.periods.length === 0) { return true; }   // unknown: allow
    const t = weekday * 1440 + minute;
    const need = Math.min(stay, 40);

    return hours.periods.some(function (p) {
      if (!p.close) { return true; }                         // open 24 hours
      let open = p.open.day * 1440 + p.open.hour * 60 + (p.open.minute || 0);
      let close = p.close.day * 1440 + p.close.hour * 60 + (p.close.minute || 0);
      if (close <= open) { close += 7 * 1440; }
      return [t, t + 7 * 1440, t - 7 * 1440].some(function (x) { return x >= open && x + need <= close; });
    });
  }

  function toStop(place, actId) {
    const photo = (place.photos || []).filter(function (p) { return p.widthPx >= p.heightPx; })[0] || (place.photos || [])[0];
    return {
      act: actId,
      placeId: place.id,
      name: place.displayName ? place.displayName.text : "Place",
      lat: place.location.latitude,
      lng: place.location.longitude,
      type: place.primaryTypeDisplayName ? place.primaryTypeDisplayName.text : ACTS[actId].label,
      rating: place.rating,
      ratingCount: place.userRatingCount,
      price: place.priceLevel,
      summary: place.editorialSummary ? place.editorialSummary.text : "",
      address: (place.formattedAddress || "").split(",").slice(0, 2).join(","),
      photo: photo ? { name: photo.name } : null
    };
  }

  function priceSign(level) {
    return { PRICE_LEVEL_INEXPENSIVE: "$", PRICE_LEVEL_MODERATE: "$$", PRICE_LEVEL_EXPENSIVE: "$$$", PRICE_LEVEL_VERY_EXPENSIVE: "$$$$" }[level] || "";
  }

  // Best few places for one activity, near "center", open at "arrive"
  async function candidatesFor(actId, center, arrive, weekday, wishes, used) {
    const act = ACTS[actId];
    let places = [];
    for (const radius of [1200, 2600]) {
      places = (await findPlaces(actId, center, radius, wishes)).filter(function (p) {
        if (!p.location || used[p.id]) { return false; }
        return openAt(p, weekday, arrive, act.dur);
      });
      if (places.length >= 3) { break; }
    }

    const scored = places.map(function (p) {
      const stop = toStop(p, actId);
      const rating = typeof p.rating === "number" ? p.rating : 3.9;
      const count = p.userRatingCount || 0;
      let score = rating * Math.log10(count + 10) - miles(center, stop) * 2.2;
      if (count < 40) { score -= 2; }
      if (wishes.budget === "cheap" && /EXPENSIVE/.test(p.priceLevel || "")) { score -= 4; }
      if (wishes.budget === "nice" && /INEXPENSIVE/.test(p.priceLevel || "")) { score -= 1.5; }
      if (wishes.budget === "nice" && /EXPENSIVE/.test(p.priceLevel || "")) { score += 1; }
      // Do not send people to a "landmark" that is just a sunset spot already in the plan
      if (used.__spots && used.__spots.some(function (s) { return miles(s, stop) < 0.08; })) { score -= 10; }
      stop.score = score;
      return stop;
    });

    return scored.sort(function (a, b) { return b.score - a.score; }).slice(0, 6);
  }

  function spotCandidates(near, wishes, used) {
    return SPOTS.filter(function (s) { return !used["spot:" + s.name]; }).map(function (s) {
      let score = -miles(near, s);
      if (s.ticket && !wishes.high) { score -= 0.8; }
      if (s.high && wishes.high) { score += 1.5; }
      return Object.assign({ act: null, placeId: null, type: s.ticket ? "Observation deck" : "Viewpoint", summary: s.why, score: score }, s);
    }).sort(function (a, b) { return b.score - a.score; }).slice(0, 5);
  }


  /* ---------- 7. BUILDING THE PLAN ---------- */

  // When each activity fits best in the day
  function idealTime(actId, req, sunset) {
    const s = req.start, e = req.end;
    switch (actId) {
      case "brunch": return Math.max(s, 10 * 60);
      case "lunch": return Math.max(s, 12 * 60 + 30);
      case "coffee": return s;
      case "museum": return s + 1;
      case "landmark": return s + 2;
      case "park": return Math.min(s + 3, sunset - 60);
      case "shopping": return s + 4;
      case "sunset": return sunset - 30;
      case "view": return sunset > s && sunset < e ? sunset : Math.max(s + 5, sunset + 25);
      case "dinner": return Math.min(Math.max(s, 19 * 60), e - 80);
      case "show": return Math.max(s, 19 * 60 + 30);
      case "dessert": return e - 30;
      case "drinks": return e - 55;
      default: return s;
    }
  }

  // Minutes to get from a to b; a guess before Google's real times arrive
  function guessLeg(a, b) {
    const d = miles(a, b) * 1.25;
    return d <= 1.1 ? { minutes: Math.max(2, Math.round(d * 20)), via: "walk", miles: d } : { minutes: Math.round(d * 4 + 10), via: "subway", miles: d };
  }

  /* Puts times on the stops. Sunset is fixed to the clock: the stops
     before it get shorter if needed so the person is there 30 minutes
     before the sun goes down. The stops after it share the time that
     is left. A visit never gets shorter than its minimum; if it still
     does not fit, one stop is left out. */
  function fitStays(stays, minimums, indexes, budget) {
    const total = indexes.reduce(function (sum, i) { return sum + stays[i]; }, 0);
    if (total <= budget) { return true; }
    const slack = indexes.reduce(function (sum, i) { return sum + (stays[i] - minimums[i]); }, 0);
    const need = total - budget;
    if (need > slack) {
      indexes.forEach(function (i) { stays[i] = minimums[i]; });
      return false;
    }
    indexes.forEach(function (i) {
      const cut = Math.ceil(((stays[i] - minimums[i]) / slack) * need / 5) * 5;
      stays[i] = Math.max(minimums[i], stays[i] - cut);
    });
    return true;
  }

  function timeline(stops, legs, req, sky, from) {
    const dropped = [];
    let list = stops.slice();
    let legList = legs.slice();

    function dropAt(index) {
      dropped.push(list[index]);
      list.splice(index, 1);
      legList.splice(index, 1);
      if (index < list.length) {
        legList[index] = guessLeg(index === 0 ? from : list[index - 1], list[index]);
      }
    }

    function pickDrop(indexes) {
      for (let k = indexes.length - 1; k >= 0; k--) {
        const act = list[indexes[k]].act;
        if (act !== "sunset" && act !== "dinner") { return indexes[k]; }
      }
      return indexes.length ? indexes[indexes.length - 1] : -1;
    }

    for (let attempt = 0; attempt < 6 && list.length > 0; attempt++) {
      const stays = list.map(function (s) { return ACTS[s.act].dur; });
      const minimums = list.map(function (s) { return ACTS[s.act].min; });
      const legMin = legList.map(function (l) { return l.minutes; });
      const sumLegs = function (from_, to_) { let t = 0; for (let i = from_; i <= to_; i++) { t += legMin[i]; } return t; };
      const sunsetIndex = list.findIndex(function (s) { return s.act === "sunset"; });

      let ok = true;
      let failing = [];
      let anchor = null;

      if (sunsetIndex !== -1) {
        anchor = sky.sunset - 30;
        const before = []; for (let i = 0; i < sunsetIndex; i++) { before.push(i); }
        // Arriving up to 20 minutes after the best moment still catches the sunset
        const budget = anchor + 20 - req.start - sumLegs(0, sunsetIndex);
        if (budget < 0 || !fitStays(stays, minimums, before, budget)) {
          ok = false;
          failing = before;
        }
        if (ok) {
          const after = []; for (let i = sunsetIndex + 1; i < list.length; i++) { after.push(i); }
          const tooEarly = Math.max(0, anchor - (req.start + sumLegs(0, sunsetIndex) + before.reduce(function (s, i) { return s + stays[i]; }, 0)));
          const sunsetStart = req.start + sumLegs(0, sunsetIndex) + before.reduce(function (s, i) { return s + stays[i]; }, 0) + tooEarly;
          const budget2 = req.end - sunsetStart - sumLegs(sunsetIndex + 1, list.length - 1);
          if (!fitStays(stays, minimums, [sunsetIndex].concat(after), budget2)) {
            ok = false;
            failing = after.length ? after : [sunsetIndex];
          }
        }
      } else {
        const all = list.map(function (s, i) { return i; });
        if (!fitStays(stays, minimums, all, req.end - req.start - sumLegs(0, list.length - 1))) {
          ok = false;
          failing = all;
        }
      }

      if (!ok && list.length > 1) {
        const index = pickDrop(failing.length ? failing : list.map(function (s, i) { return i; }));
        if (index !== -1) { dropAt(index); continue; }
      }

      // Put the times on
      let t = req.start;
      const rows = [];
      list.forEach(function (stop, i) {
        t += legMin[i];
        let arrive = t;
        let gap = 0;
        if (i === sunsetIndex && arrive < anchor) {
          gap = anchor - arrive;
          const prev = rows[rows.length - 1];
          if (prev) {
            const extra = Math.min(gap, 20);
            prev.stay += extra;
            prev.end += extra;
            gap -= extra;
          }
          arrive = anchor;
        }
        rows.push({ stop: stop, leg: legList[i], gapBefore: gap, start: arrive, stay: stays[i], end: arrive + stays[i] });
        t = arrive + stays[i];
      });

      // Time left over: give it back to the visits (up to 25% longer)
      let spare = req.end - t;
      if (spare >= 15) {
        for (let i = rows.length - 1; i >= 0 && spare >= 10; i--) {
          if (sunsetIndex !== -1 && i < sunsetIndex) { break; }
          const add = Math.min(spare - 5, Math.round(ACTS[rows[i].stop.act].dur * 0.25 / 5) * 5, Math.max(0, ACTS[rows[i].stop.act].dur - rows[i].stay + 15));
          if (add <= 0) { continue; }
          rows[i].stay += add;
          rows[i].end += add;
          for (let j = i + 1; j < rows.length; j++) { rows[j].start += add; rows[j].end += add; }
          spare -= add;
        }
      }

      return { rows: rows, dropped: dropped, spare: req.end - rows[rows.length - 1].end };
    }

    // Nothing could be fitted in a sensible way: show the minimum version
    let t = req.start;
    const rows = list.map(function (stop, i) {
      t += legList[i].minutes;
      const row = { stop: stop, leg: legList[i], gapBefore: 0, start: t, stay: ACTS[stop.act].min, end: t + ACTS[stop.act].min };
      t = row.end;
      return row;
    });
    return { rows: rows, dropped: dropped, spare: req.end - t };
  }

  function startLocation(req) {
    if (req.from === "area" && req.area) { return { lat: req.area.lat, lng: req.area.lng, label: titleCase(req.area.name) }; }
    if (req.from === "center") { const c = M.mapCenter(); return { lat: c.lat, lng: c.lng, label: "the map centre" }; }
    if (req.from === "times-square") { return { lat: 40.758, lng: -73.9855, label: "Times Square" }; }
    const p = M.startPoint();
    return { lat: p.lat, lng: p.lng, label: p.label };
  }

  function titleCase(text) {
    return text.replace(/\b\w/g, function (c) { return c.toUpperCase(); }).replace(/\bSoho\b/, "SoHo").replace(/\bDumbo\b/, "DUMBO");
  }

  async function buildPlan(req, progress) {
    const now = newYorkNow();
    const weekday = (now.weekday + (req.tomorrow ? 1 : 0)) % 7;
    const from = startLocation(req);

    // Nothing in the past: today's plan starts now at the earliest
    if (!req.tomorrow && req.start < now.minutes) {
      req.start = roundUp(now.minutes + 5, 5);
      if (req.end <= req.start + 30) { req.end = req.start + 120; }
    }

    progress("sky");
    const sky = await skyFor(req.tomorrow);

    // Sunset outside the free time becomes a skyline view
    let acts = req.acts.slice();
    const notes = [];
    if (acts.indexOf("sunset") !== -1 && !(sky.sunset - 20 >= req.start && sky.sunset - 10 <= req.end)) {
      const i = acts.indexOf("sunset");
      if (acts.indexOf("view") === -1) { acts[i] = "view"; } else { acts.splice(i, 1); }
      notes.push(sky.sunset < req.start
        ? "Sunset is at " + clock(sky.sunset) + (req.tomorrow ? " tomorrow" : " today") + ", before your free time starts, so I swapped it for a skyline view after dark. The city lights are worth it."
        : "Sunset is at " + clock(sky.sunset) + ", after your free time ends, so I added a skyline view instead.");
    }

    acts.sort(function (a, b) { return idealTime(a, req, sky.sunset) - idealTime(b, req, sky.sunset); });

    const wishes = { cuisine: req.cuisine, budget: req.budget, high: req.high };
    const used = { __spots: [] };
    const stops = [];
    const legs = [];

    // Pick the viewpoint first: everything else is chosen around it
    let spot = null;
    const spotAct = acts.filter(function (a) { return ACTS[a].spot; })[0];
    if (spotAct) {
      progress("spot");
      const near = req.from === "area" ? from : { lat: (from.lat * 2 + 40.73) / 3, lng: (from.lng * 2 - 73.995) / 3 };
      const options = spotCandidates(near, wishes, used);
      spot = Object.assign({}, options[0], { act: spotAct, options: options.slice(1) });
    }

    let here = from;
    let clockGuess = req.start;

    for (const actId of acts) {
      let stop;
      if (ACTS[actId].spot && spot && spot.act === actId) {
        stop = spot;
      } else if (ACTS[actId].spot) {
        const options = spotCandidates(here, wishes, used);
        stop = Object.assign({}, options[0], { act: actId, options: options.slice(1) });
      } else {
        progress(actId);
        // Lean toward the viewpoint if it comes later
        const spotAhead = spot && stops.indexOf(spot) === -1 && acts.indexOf(spot.act) > acts.indexOf(actId);
        const center = spotAhead ? { lat: here.lat * 0.55 + spot.lat * 0.45, lng: here.lng * 0.55 + spot.lng * 0.45 } : here;
        const leg = guessLeg(here, center);
        const options = await candidatesFor(actId, center, clockGuess + leg.minutes, weekday, wishes, used);
        if (options.length === 0) {
          notes.push("I could not find a good " + ACTS[actId].label.toLowerCase() + " open at that time nearby, so I left it out.");
          continue;
        }
        stop = Object.assign({}, options[0], { options: options.slice(1) });
      }

      if (stop.placeId) { used[stop.placeId] = true; }
      if (ACTS[actId].spot) { used["spot:" + stop.name] = true; used.__spots.push(stop); }
      const leg = guessLeg(here, stop);
      legs.push(leg);
      stops.push(stop);
      clockGuess += leg.minutes + ACTS[actId].dur;
      here = stop;
    }

    if (stops.length === 0) {
      return { empty: true, notes: notes, sky: sky };
    }

    // Real walking and transit times from Google
    progress("legs");
    await refineLegs(from, stops, legs);

    const timed = timeline(stops, legs, req, sky, from);
    timed.dropped.forEach(function (s) {
      notes.push("There was not enough time for " + ACTS[s.act].label.toLowerCase() + ", so I left it out. Give me more time and I will add it back.");
    });

    return { req: Object.assign({}, req), from: from, sky: sky, rows: timed.rows, spare: timed.spare, notes: notes, weekday: weekday, id: "plan-" + Date.now() };
  }

  async function refineLegs(from, stops, legs) {
    await Promise.all(stops.map(async function (stop, i) {
      const a = i === 0 ? from : stops[i - 1];
      const guess = legs[i];
      const travel = guess.via === "walk" ? M.travel.walk : M.travel.transit;
      try {
        const route = await M.computeRoute({ lat: a.lat, lng: a.lng }, { lat: stop.lat, lng: stop.lng }, travel.mode, null, null);
        const minutes = Math.max(1, Math.round(route.seconds / 60));
        const usesBus = route.steps.some(function (s) { return s.transit && s.transit.transitLine && s.transit.transitLine.vehicle && s.transit.transitLine.vehicle.type === "BUS"; });
        const onlyWalk = route.steps.length > 0 && route.steps.every(function (s) { return s.mode !== "TRANSIT"; });
        legs[i] = { minutes: minutes, via: guess.via === "walk" || onlyWalk ? "walk" : usesBus ? "bus" : "subway", miles: route.meters / 1609, real: true };
      } catch (error) {
        // keep the guess
      }
    }));
  }

  // Swapping a stop or a new time: keep the places, redo the times
  async function retime(p) {
    const stops = p.rows.map(function (r) { return r.stop; });
    const legs = stops.map(function (s, i) { return guessLeg(i === 0 ? p.from : stops[i - 1], s); });
    await refineLegs(p.from, stops, legs);
    const timed = timeline(stops, legs, p.req, p.sky, p.from);
    p.rows = timed.rows;
    p.spare = timed.spare;
    timed.dropped.forEach(function (s) {
      p.notes.push("Not enough time for " + ACTS[s.act].label.toLowerCase() + " after that change, so I left it out.");
    });
    return p;
  }

  function planAsRoute(p) {
    const stops = p.rows.map(function (r, i) {
      return { name: r.stop.name, lat: r.stop.lat, lng: r.stop.lng, placeId: r.stop.placeId || null, via: i === 0 ? null : r.leg.via };
    });
    return {
      id: p.id,
      title: planTitle(p),
      author: firstName(),
      time: p.req.start < 12 * 60 ? "Morning" : p.req.start < 17 * 60 ? "Afternoon" : "Evening",
      tip: "Planned with Sojo for " + clock(p.req.start) + " to " + clock(p.req.end) + ".",
      stops: stops,
      walked: 0
    };
  }

  function planTitle(p) {
    const part = p.req.start < 12 * 60 ? "morning" : p.req.start < 17 * 60 ? "afternoon" : "evening";
    const area = p.req.area ? titleCase(p.req.area.name) : neighbourhoodOf(p.rows[0].stop);
    return "Your " + part + (area ? " in " + area : "");
  }

  function neighbourhoodOf(point) {
    let best = null;
    let bestMiles = 0.9;
    AREAS.forEach(function (a) {
      const d = M.distanceMiles(point.lat, point.lng, a[1], a[2]);
      if (d < bestMiles && ["brooklyn", "queens", "lower manhattan", "wall street", "central park"].indexOf(a[0]) === -1) { best = a[0]; bestMiles = d; }
    });
    return best ? titleCase(best) : "";
  }


  /* ---------- 8. SOJO, THE AVATAR ---------- */

  let avatarCount = 0;

  function sojoFace() {
    const id = "sojoGrad" + (++avatarCount);
    return '<svg class="sojo-face" viewBox="0 0 64 64" aria-hidden="true">' +
      '<defs><radialGradient id="' + id + '" cx="35%" cy="30%" r="75%">' +
      '<stop offset="0" stop-color="#FFC98F"/><stop offset="0.55" stop-color="#FF8A3D"/><stop offset="1" stop-color="#E05A12"/>' +
      "</radialGradient></defs>" +
      '<circle cx="32" cy="32" r="29" fill="url(#' + id + ')"/>' +
      '<ellipse cx="23" cy="17" rx="10" ry="5" fill="#FFFFFF" opacity="0.28" transform="rotate(-20 23 17)"/>' +
      '<g class="sojo-eyes"><rect x="21" y="26" width="5.5" height="10" rx="2.75" fill="#2A1B10"/>' +
      '<rect x="37.5" y="26" width="5.5" height="10" rx="2.75" fill="#2A1B10"/>' +
      '<circle cx="24.6" cy="28.4" r="1.2" fill="#FFFFFF"/><circle cx="41.1" cy="28.4" r="1.2" fill="#FFFFFF"/></g>' +
      '<circle cx="17.5" cy="40" r="3.4" fill="#FF5A36" opacity="0.32"/><circle cx="46.5" cy="40" r="3.4" fill="#FF5A36" opacity="0.32"/>' +
      '<path d="M26 41.5q6 5.2 12 0" fill="none" stroke="#2A1B10" stroke-width="2.8" stroke-linecap="round"/>' +
      '<path class="sojo-spark" d="M51 6l1.6 4.4L57 12l-4.4 1.6L51 18l-1.6-4.4L45 12l4.4-1.6z" fill="#FFF3E2"/>' +
      "</svg>";
  }

  function sojoAvatar(size, extraClass) {
    const box = el("span", "sojo-avatar" + (extraClass ? " " + extraClass : ""));
    box.style.setProperty("--size", size + "px");
    box.innerHTML = '<span class="sojo-orbit"></span>' + sojoFace();
    return box;
  }


  /* ---------- 9. THE PANEL ---------- */

  const fab = el("button", "sojo-fab");
  fab.type = "button";
  fab.setAttribute("aria-label", "Plan my day with Sojo");
  fab.appendChild(sojoAvatar(40));
  const fabText = el("span", "sojo-fab-text");
  fabText.appendChild(el("strong", "", "Plan my day"));
  fabText.appendChild(el("small", "", "with Sojo, your city guide"));
  fab.appendChild(fabText);
  document.body.appendChild(fab);

  const panel = el("section", "sojo-panel");
  panel.setAttribute("aria-label", "Sojo day planner");
  panel.hidden = true;

  const head = el("header", "sojo-head");
  const headAvatar = sojoAvatar(44, "head");
  head.appendChild(headAvatar);
  const headText = el("div", "sojo-head-text");
  headText.appendChild(el("strong", "", "Sojo"));
  const status = el("span", "sojo-status", "Your city guide for New York");
  headText.appendChild(status);
  head.appendChild(headText);

  const newBtn = el("button", "sojo-icon-btn", "");
  newBtn.type = "button";
  newBtn.title = "Start a new plan";
  newBtn.setAttribute("aria-label", "Start a new plan");
  newBtn.innerHTML = '<svg class="i" viewBox="0 0 24 24"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>';
  const minBtn = el("button", "sojo-icon-btn", "");
  minBtn.type = "button";
  minBtn.title = "See the map";
  minBtn.setAttribute("aria-label", "Make Sojo small to see the map");
  minBtn.innerHTML = '<svg class="i" viewBox="0 0 24 24"><path d="M5 12h14"/></svg>';
  const closeBtn = el("button", "sojo-icon-btn", "");
  closeBtn.type = "button";
  closeBtn.title = "Close";
  closeBtn.setAttribute("aria-label", "Close Sojo");
  closeBtn.innerHTML = '<svg class="i" viewBox="0 0 24 24"><path d="M18 6 6 18M6 6l12 12"/></svg>';
  head.appendChild(newBtn);
  head.appendChild(minBtn);
  head.appendChild(closeBtn);
  panel.appendChild(head);

  const thread = el("div", "sojo-thread");
  thread.setAttribute("aria-live", "polite");
  panel.appendChild(thread);

  const composer = el("form", "sojo-composer");
  const input = el("textarea", "sojo-input");
  input.rows = 1;
  input.maxLength = 400;
  input.placeholder = "Tell Sojo your free time and plans";
  input.setAttribute("aria-label", "Message to Sojo");
  const send = el("button", "sojo-send");
  send.type = "submit";
  send.setAttribute("aria-label", "Send");
  send.innerHTML = '<svg class="i" viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  composer.appendChild(input);
  composer.appendChild(send);
  panel.appendChild(composer);

  // Small bar shown when the panel is made small to see the map
  const mini = el("button", "sojo-mini");
  mini.type = "button";
  mini.hidden = true;
  mini.appendChild(sojoAvatar(30));
  const miniText = el("span", "", "Back to Sojo's plan");
  mini.appendChild(miniText);

  document.body.appendChild(panel);
  document.body.appendChild(mini);

  let started = false;

  function openPanel() {
    panel.hidden = false;
    mini.hidden = true;
    fab.hidden = true;
    document.body.classList.add("sojo-open");
    if (!started) {
      started = true;
      greet();
    }
    setTimeout(function () { input.focus(); }, 60);
  }

  function minimize() {
    panel.hidden = true;
    mini.hidden = false;
    fab.hidden = true;
    document.body.classList.remove("sojo-open");
  }

  function closePanel() {
    panel.hidden = true;
    mini.hidden = true;
    fab.hidden = false;
    document.body.classList.remove("sojo-open");
  }

  fab.addEventListener("click", openPanel);
  mini.addEventListener("click", openPanel);
  minBtn.addEventListener("click", minimize);
  closeBtn.addEventListener("click", closePanel);
  newBtn.addEventListener("click", function () {
    if (busy) { return; }
    thread.innerHTML = "";
    request = null;
    plan = null;
    M.clear();
    greet();
  });
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && !panel.hidden && !document.querySelector(".shell-dialog[open]")) { minimize(); }
  });

  input.addEventListener("input", function () {
    input.style.height = "auto";
    input.style.height = Math.min(input.scrollHeight, 120) + "px";
  });
  input.addEventListener("keydown", function (event) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      composer.requestSubmit ? composer.requestSubmit() : composer.dispatchEvent(new Event("submit"));
    }
  });
  composer.addEventListener("submit", function (event) {
    event.preventDefault();
    const text = input.value.trim();
    if (!text || busy) { return; }
    input.value = "";
    input.style.height = "auto";
    handleMessage(text);
  });


  /* ---------- 10. MESSAGES ---------- */

  function scrollDown() {
    requestAnimationFrame(function () { thread.scrollTop = thread.scrollHeight; });
  }

  function userBubble(text) {
    const row = el("div", "sojo-row me");
    row.appendChild(el("div", "sojo-bubble me", text));
    thread.appendChild(row);
    scrollDown();
  }

  function sojoBubble(content) {
    const row = el("div", "sojo-row");
    row.appendChild(sojoAvatar(30, "small"));
    const bubble = el("div", "sojo-bubble");
    if (typeof content === "string") {
      bubble.appendChild(el("p", "", content));
    } else {
      bubble.appendChild(content);
    }
    row.appendChild(bubble);
    thread.appendChild(row);
    scrollDown();
    return bubble;
  }

  function sojoCard(node) {
    const row = el("div", "sojo-row card");
    row.appendChild(node);
    thread.appendChild(row);
    scrollDown();
    return row;
  }

  function greet() {
    const hour = newYorkNow().minutes / 60;
    const hello = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
    const box = el("div");
    box.appendChild(el("p", "", hello + ", " + firstName() + ". I'm Sojo. Tell me when you're free and what you'd like to do, and I'll plan the stops, the timing and the way between them."));
    box.appendChild(el("p", "sojo-soft", "For example: “I'm free from 6 to 9 pm. I want to see a landmark, watch the sunset and grab dinner.”"));
    sojoBubble(box);

    const ideas = el("div", "sojo-ideas");
    [
      "Free 6 to 9 pm: a landmark, the sunset and dinner",
      "Coffee and a museum this afternoon",
      "Cheap pizza and drinks in Brooklyn tonight",
      "2 hours now: a park and dessert"
    ].forEach(function (text) {
      const chip = el("button", "sojo-idea", text);
      chip.type = "button";
      chip.addEventListener("click", function () {
        if (!busy) { handleMessage(text); }
      });
      ideas.appendChild(chip);
    });
    sojoCard(ideas);

    request = defaultRequest();
    sojoCard(setupCard());
    setTimeout(function () { thread.scrollTop = 0; }, 60);
  }

  // Times, start point and activities as buttons, for people who prefer tapping
  function setupCard() {
    const card = el("div", "sojo-setup");
    card.appendChild(el("span", "sojo-label", "Or set it up here"));

    const times = el("div", "sojo-times");
    times.appendChild(timeSelect("From", "start"));
    times.appendChild(timeSelect("Until", "end"));
    card.appendChild(times);

    const fromRow = el("label", "sojo-field");
    fromRow.appendChild(el("span", "", "Start from"));
    const fromSelect = el("select");
    [["auto", "My location (or Times Square)"], ["center", "Where the map is"], ["times-square", "Times Square"]].forEach(function (o) {
      const option = el("option", "", o[1]);
      option.value = o[0];
      option.selected = request.from === o[0];
      fromSelect.appendChild(option);
    });
    if (request.area) {
      const option = el("option", "", titleCase(request.area.name));
      option.value = "area";
      option.selected = request.from === "area";
      fromSelect.appendChild(option);
    }
    fromSelect.addEventListener("change", function () { request.from = fromSelect.value; });
    fromRow.appendChild(fromSelect);
    card.appendChild(fromRow);

    card.appendChild(el("span", "sojo-label", "I'd like to"));
    const chips = el("div", "sojo-chips");
    CHIP_ORDER.forEach(function (id) {
      const chip = el("button", "sojo-chip");
      chip.type = "button";
      chip.setAttribute("aria-pressed", request.acts.indexOf(id) !== -1);
      chip.innerHTML = ACTS[id].svg || M.icon(ACTS[id].icon);
      chip.appendChild(document.createTextNode(ACTS[id].label));
      chip.addEventListener("click", function () {
        const i = request.acts.indexOf(id);
        if (i === -1) { request.acts.push(id); } else { request.acts.splice(i, 1); }
        chip.setAttribute("aria-pressed", i === -1);
      });
      chips.appendChild(chip);
    });
    card.appendChild(chips);

    const go = el("button", "sojo-primary");
    go.type = "button";
    go.innerHTML = '<svg class="i" viewBox="0 0 24 24"><path d="m12 3 1.9 5.8L20 10l-5 3.6L16.5 20 12 16.6 7.5 20 9 13.6 4 10l6.1-1.2z"/></svg>';
    go.appendChild(document.createTextNode("Plan it"));
    go.addEventListener("click", function () {
      if (busy) { return; }
      if (request.acts.length === 0) {
        sojoBubble("Pick at least one thing you'd like to do, and I'll build the plan around it.");
        return;
      }
      userBubble(describeRequest(request));
      runPlan();
    });
    card.appendChild(go);
    return card;
  }

  function timeSelect(label, field) {
    const wrap = el("label", "sojo-field");
    wrap.appendChild(el("span", "", label));
    const select = el("select");
    for (let m = 6 * 60; m <= 23 * 60 + 45; m += 15) {
      const option = el("option", "", clock(m));
      option.value = String(m);
      select.appendChild(option);
    }
    select.value = String(roundUp(request[field], 15));
    select.addEventListener("change", function () {
      request[field] = parseInt(select.value, 10);
      if (field === "start" && request.end <= request.start) {
        request.end = Math.min(request.start + 120, 23 * 60 + 45);
        const other = wrap.parentNode.querySelectorAll("select")[1];
        if (other) { other.value = String(request.end); }
      }
    });
    wrap.appendChild(select);
    return wrap;
  }

  function describeRequest(req) {
    const names = req.acts.map(function (a) { return ACTS[a].label.toLowerCase(); });
    const list = names.length > 1 ? names.slice(0, -1).join(", ") + " and " + names[names.length - 1] : names[0];
    return "I'm free from " + clock(req.start) + " to " + clock(req.end) + (req.tomorrow ? " tomorrow" : "") + ". I'd like " + list + (req.cuisine ? " (" + req.cuisine + ")" : "") + ".";
  }

  async function handleMessage(text) {
    userBubble(text);
    busy = true;
    setThinking(true, "Reading your message…");

    const ai = aiOn ? await aiUnderstand(text) : null;
    if (!ai) { await wait(350); }
    const found = ai || parseMessage(text);
    if (!request) { request = defaultRequest(); }
    lastWish = (found.isNewPlan || !lastWish ? "" : lastWish + " / ") + text;

    // A small change after a plan ("make dinner Italian", "start at 7")
    const hadPlan = Boolean(plan);
    applyParsed(found);
    setThinking(false);
    busy = false;

    if (ai && ai.reply) {
      sojoBubble(ai.reply);
    }

    if (request.acts.length === 0) {
      const box = el("div");
      box.appendChild(el("p", "", "Happy to plan " + clock(request.start) + " to " + clock(request.end) + (request.tomorrow ? " tomorrow" : "") + ". What would you like to do? Tap a few, then press Plan it."));
      sojoBubble(box);
      sojoCard(setupCard());
      return;
    }

    if (!found.acts.length && !found.removed.length && found.start === undefined && !found.startNow && !found.cuisine && !found.area && !found.budget && !found.vibe && !hadPlan) {
      sojoBubble("I'm not sure what you'd like yet. Try something like “free 2 to 5 pm, a museum and coffee”.");
      return;
    }

    runPlan();
  }

  function setIdleStatus() {
    status.textContent = aiOn ? "Your city guide, with Gemini" : "Your city guide for New York";
  }

  function setThinking(on, text) {
    headAvatar.classList.toggle("thinking", on);
    if (on) { status.textContent = text || "Planning…"; } else { setIdleStatus(); }
  }


  /* ---------- 11. RUNNING THE PLANNER ---------- */

  const STEP_TEXT = {
    sky: "Checking today's sunset and weather",
    spot: "Choosing the best viewpoint",
    legs: "Timing the walks and rides",
    ai: "Choosing the best fit and writing your plan"
  };

  async function runPlan() {
    if (!M.hasPlacesKey()) {
      sojoBubble("I need the Google key in config.js to look up real places. Once it is there, ask me again.");
      return;
    }

    busy = true;
    setThinking(true, "Planning your " + (request.start < 12 * 60 ? "morning" : request.start < 17 * 60 ? "afternoon" : "evening") + "…");

    // A list of what Sojo is doing, ticked off as it goes
    const steps = el("ul", "sojo-steps");
    const stepBubble = sojoBubble(steps);
    stepBubble.classList.add("working");
    let lastStep = null;

    function progress(key) {
      if (lastStep) { lastStep.classList.add("done"); }
      const text = STEP_TEXT[key] || "Finding " + (ACTS[key].meal && request.cuisine ? "a great " + request.cuisine + " place for " + ACTS[key].label.toLowerCase() : "a great " + ACTS[key].label.toLowerCase()) + " open at the right time";
      lastStep = el("li", "", text);
      steps.appendChild(lastStep);
      scrollDown();
    }

    try {
      const result = await buildPlan(Object.assign({}, request), progress);

      // Gemini picks among the real places found and describes them
      if (aiOn && !result.empty) {
        progress("ai");
        const words = await aiDescribe(result);
        if (words) {
          try { await applyAi(result, words); } catch (error) { console.warn("Sojo: could not use Gemini's answer", error); }
        }
      }
      if (lastStep) { lastStep.classList.add("done"); }
      await wait(250);
      stepBubble.parentNode.remove();

      if (result.empty) {
        sojoBubble((result.notes.join(" ") || "") + " I couldn't find places for that. Try a longer time or other activities.");
        return;
      }

      plan = result;
      request.start = plan.req.start;
      request.end = plan.req.end;
      const intro = introMessage(plan);
      sojoCard(planCard(plan)).classList.add("wide");
      showOnMap(plan);
      // Show the plan from its start, not its end
      setTimeout(function () {
        thread.scrollTop = intro.parentNode.offsetTop - 12;
      }, 80);
    } catch (error) {
      console.error("Planner error:", error);
      stepBubble.parentNode.remove();
      sojoBubble("Something went wrong while I was looking up places (" + error.message + "). Please try again in a moment.");
    } finally {
      busy = false;
      setThinking(false);
    }
  }

  function introMessage(p) {
    const box = el("div");
    const rows = p.rows;
    const first = rows[0];
    const names = rows.map(function (r) { return r.stop.name; });

    if (p.ai && p.ai.intro) {
      box.appendChild(el("p", "", p.ai.intro));
    } else {
      box.appendChild(el("p", "", "Here's your plan, " + firstName() + ". " + rows.length + (rows.length === 1 ? " stop" : " stops") + " between " + clock(p.req.start) + " and " + clock(p.req.end) +
        ", starting at " + names[0] + (rows.length > 1 ? " and ending at " + names[names.length - 1] : "") + "."));
    }

    const sunsetRow = rows.filter(function (r) { return r.stop.act === "sunset"; })[0];
    if (sunsetRow) {
      box.appendChild(el("p", "", "Sunset is at " + clock(p.sky.sunset) + (p.sky.estimated ? " (about)" : "") + ", so you'll be at " + sunsetRow.stop.name + " from " + clock(sunsetRow.start) + " for golden hour."));
    }

    p.notes.forEach(function (n) { box.appendChild(el("p", "", n)); });

    const weather = [];
    if (typeof p.sky.rain === "number" && p.sky.rain >= 50) { weather.push("Rain is likely (" + p.sky.rain + "%), so bring an umbrella."); }
    if (typeof p.sky.high === "number" && p.sky.high <= 45) { weather.push("It's a cold one, around " + p.sky.high + "°F, so wear a warm layer."); }
    if (weather.length) { box.appendChild(el("p", "sojo-soft", weather.join(" "))); }

    if (p.spare >= 25) {
      box.appendChild(el("p", "sojo-soft", "You'll have about " + Math.round(p.spare / 5) * 5 + " minutes to spare at the end. Ask me to add something if you like."));
    }
    if (first && first.leg.minutes > 25) {
      box.appendChild(el("p", "sojo-soft", "Getting to the first stop from " + p.from.label + " takes about " + first.leg.minutes + " minutes."));
    }

    if (p.ai && p.ai.closing) {
      box.appendChild(el("p", "", p.ai.closing));
    }

    box.appendChild(el("p", "sojo-soft", "Use the arrows on a stop to see other options, or tell me what to change, like “make dinner Italian” or “start at 7”."));
    return sojoBubble(box);
  }

  function legText(leg) {
    const how = leg.via === "walk" ? "walk" : leg.via === "bus" ? "by bus" : "by subway";
    return leg.minutes + " min " + how;
  }

  function planCard(p) {
    const card = el("article", "sojo-plan");

    const top = el("div", "sojo-plan-head");
    const titles = el("div");
    titles.appendChild(el("h3", "", (p.ai && p.ai.title) || planTitle(p)));
    const totalMiles = p.rows.reduce(function (sum, r) { return sum + (r.leg.miles || 0); }, 0);
    titles.appendChild(el("span", "", clock(p.req.start) + " to " + clock(p.req.end) + (p.req.tomorrow ? ", tomorrow" : "") + ", " + p.rows.length + (p.rows.length === 1 ? " stop, " : " stops, ") + totalMiles.toFixed(1) + " mi"));
    top.appendChild(titles);
    if (p.rows.some(function (r) { return r.stop.act === "sunset" || r.stop.act === "view"; })) {
      const sun = el("span", "sojo-sun");
      sun.innerHTML = SUN_ICON;
      sun.appendChild(document.createTextNode(clock(p.sky.sunset)));
      sun.title = "Sunset";
      top.appendChild(sun);
    }
    card.appendChild(top);

    const list = el("ol", "sojo-timeline");

    // Where the day starts
    const startLi = el("li", "sojo-start");
    startLi.appendChild(el("span", "sojo-time", clock(p.req.start)));
    startLi.appendChild(el("span", "sojo-start-text", "Leave from " + p.from.label));
    list.appendChild(startLi);

    p.cardEl = card;
    const taken = {};
    p.rows.forEach(function (r) { if (r.stop.placeId) { taken[r.stop.placeId] = true; } taken["n:" + r.stop.name] = true; });

    p.rows.forEach(function (row, index) {
      const leg = el("li", "sojo-leg " + row.leg.via);
      leg.innerHTML = M.icon(row.leg.via === "walk" ? "walk" : row.leg.via);
      leg.appendChild(document.createTextNode(legText(row.leg)));
      if (row.gapBefore >= 10) {
        leg.appendChild(el("em", "", ", then " + row.gapBefore + " min to wander before sunset"));
      }
      list.appendChild(leg);

      const li = el("li", "sojo-stop");
      li.appendChild(el("span", "sojo-time", clock(row.start)));

      // Up to 3 options for this stop: Sojo's pick and two others.
      // Arrows or a swipe move between them; the one left showing is
      // the one in the plan.
      ensureChoices(row.stop, taken, index);
      const choices = row.stop.choices;
      const box = el("div", "sojo-choice");

      const choiceHead = el("div", "sojo-choice-head");
      const kind = el("span", "sojo-kind");
      kind.innerHTML = ACTS[row.stop.act].svg || M.icon(ACTS[row.stop.act].icon);
      kind.appendChild(document.createTextNode(ACTS[row.stop.act].label + ", " + row.stay + " min"));
      choiceHead.appendChild(kind);

      let counter = null;
      let prev = null;
      let next = null;
      if (choices.length > 1) {
        const nav = el("div", "sojo-choice-nav");
        prev = el("button", "sojo-arrow");
        prev.type = "button";
        prev.setAttribute("aria-label", "Previous option for " + ACTS[row.stop.act].label.toLowerCase());
        prev.innerHTML = '<svg class="i" viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></svg>';
        counter = el("span", "sojo-count");
        next = el("button", "sojo-arrow");
        next.type = "button";
        next.setAttribute("aria-label", "Next option for " + ACTS[row.stop.act].label.toLowerCase());
        next.innerHTML = '<svg class="i" viewBox="0 0 24 24"><path d="m9 18 6-6-6-6"/></svg>';
        nav.appendChild(prev);
        nav.appendChild(counter);
        nav.appendChild(next);
        choiceHead.appendChild(nav);
      }
      box.appendChild(choiceHead);

      const track = el("div", "sojo-track");
      choices.forEach(function (choice, k) {
        track.appendChild(choiceSlide(p, row, index, choice, k, card));
      });
      box.appendChild(track);

      let dots = null;
      if (choices.length > 1) {
        dots = el("div", "sojo-dots");
        choices.forEach(function (choice, k) {
          const dot = el("button", "sojo-dot");
          dot.type = "button";
          dot.setAttribute("aria-label", "Option " + (k + 1) + ": " + choice.name);
          dot.addEventListener("click", function () { goTo(k); });
          dots.appendChild(dot);
        });
        box.appendChild(dots);
      }

      function mark(k) {
        if (!counter) { return; }
        counter.textContent = "Option " + (k + 1) + " of " + choices.length;
        prev.disabled = k === 0;
        next.disabled = k === choices.length - 1;
        Array.from(dots.children).forEach(function (d, j) { d.setAttribute("aria-current", j === k); });
        Array.from(track.children).forEach(function (s, j) { s.setAttribute("aria-hidden", j !== k); });
      }

      function goTo(k) {
        track.scrollTo({ left: k * track.clientWidth, behavior: "smooth" });
      }

      if (choices.length > 1) {
        prev.addEventListener("click", function () { goTo(p.rows[index].stop.pick - 1); });
        next.addEventListener("click", function () { goTo(p.rows[index].stop.pick + 1); });

        // When the sliding stops, the option showing goes into the plan
        let settle = null;
        track.addEventListener("scroll", function () {
          clearTimeout(settle);
          settle = setTimeout(function () {
            const k = Math.max(0, Math.min(choices.length - 1, Math.round(track.scrollLeft / Math.max(1, track.clientWidth))));
            mark(k);
            if (k !== p.rows[index].stop.pick) { pickChoice(p, index, k); }
          }, 140);
        });

        // Open on the option that is in the plan
        requestAnimationFrame(function () {
          track.scrollLeft = row.stop.pick * track.clientWidth;
          mark(row.stop.pick);
        });
      }

      li.appendChild(box);
      list.appendChild(li);
    });

    const last = p.rows[p.rows.length - 1];
    const endLi = el("li", "sojo-start end");
    endLi.appendChild(el("span", "sojo-time", clock(last.end)));
    endLi.appendChild(el("span", "sojo-start-text", p.spare >= 10 ? "Done, with " + Math.round(p.spare / 5) * 5 + " min to spare" : "Done"));
    list.appendChild(endLi);
    card.appendChild(list);

    const actions = el("div", "sojo-actions");
    const start = el("button", "sojo-primary");
    start.type = "button";
    start.innerHTML = M.icon("flag");
    start.appendChild(document.createTextNode("Start this plan"));
    start.addEventListener("click", function () {
      minimize();
      M.startRoute(planAsRoute(p));
    });
    actions.appendChild(start);

    const map = el("button", "sojo-secondary", "See it on the map");
    map.type = "button";
    map.addEventListener("click", function () {
      showOnMap(p);
      minimize();
    });
    actions.appendChild(map);

    if (p.rows.length >= 2) {
      const share = el("button", "sojo-link", "Share it as a Footprint");
      share.type = "button";
      share.addEventListener("click", function () {
        minimize();
        M.shareRoute(planAsRoute(p));
      });
      actions.appendChild(share);
    }
    card.appendChild(actions);

    return card;
  }

  function whyText(row) {
    const s = row.stop;
    if (s.act === "sunset") { return "Golden hour here: " + (s.why || "a wide-open view to the west"); }
    if (s.act === "view") { return s.why ? s.why.charAt(0).toUpperCase() + s.why.slice(1) : "A wide view of the skyline"; }
    if (typeof s.rating === "number" && s.ratingCount) {
      return "Rated " + s.rating.toFixed(1) + " by " + s.ratingCount.toLocaleString("en-US") + " people" + (row.leg.via === "walk" && row.leg.minutes <= 12 ? ", and an easy walk from your last stop" : "");
    }
    return "";
  }

  function fillPhoto(box, stop) {
    const show = function (photo) {
      if (!photo) { return; }
      const img = el("img");
      img.alt = "";
      img.loading = "lazy";
      img.src = M.photoSrc(photo, 400);
      img.onload = function () { box.classList.add("has-photo"); };
      img.onerror = function () { img.remove(); };
      box.insertBefore(img, box.firstChild);
    };
    if (stop.photo) {
      show(stop.photo);
    } else {
      M.stopPhoto({ name: stop.name, lat: stop.lat, lng: stop.lng, placeId: stop.placeId }).then(show);
    }
  }

  function minimizeOnPhone() {
    if (window.innerWidth <= 860) { minimize(); }
  }

  function showOnMap(p) {
    const route = planAsRoute(p);
    M.showPlan(route, "Sojo's plan: " + planTitle(p).replace(/^Your /, ""), clock(p.req.start) + " to " + clock(p.req.end) + ", " + p.rows.length + " stops");
  }

  async function replanCard(p, card) {
    busy = true;
    card.classList.add("updating");
    setThinking(true, "Re-timing your plan…");
    try {
      await retime(p);
      const fresh = planCard(p);
      (p.cardEl && p.cardEl.isConnected ? p.cardEl : card).replaceWith(fresh);
      p.cardEl = fresh;
      showOnMap(p);
    } finally {
      busy = false;
      setThinking(false);
    }
  }

  /* ----- Options for a stop ----- */

  function bare(stop) {
    return Object.assign({}, stop, { options: undefined, choices: undefined, pick: undefined });
  }

  // The first time a stop is shown: its options are Sojo's pick and the
  // two next best places that are not already elsewhere in the plan
  function ensureChoices(stop, taken) {
    if (stop.choices) { return; }
    const others = (stop.options || []).filter(function (o) {
      return !(o.placeId && taken[o.placeId]) && !taken["n:" + o.name];
    }).slice(0, 2);
    stop.choices = [bare(stop)].concat(others.map(function (o) { return Object.assign(bare(o), { act: stop.act }); }));
    stop.pick = 0;
  }

  function pickChoice(p, index, k) {
    const stop = p.rows[index].stop;
    p.rows[index].stop = Object.assign({}, stop.choices[k], { act: stop.act, choices: stop.choices, pick: k, options: stop.options });
    // Re-time and redraw once the person stops sliding
    clearTimeout(p.replanTimer);
    p.replanTimer = setTimeout(function again() {
      if (busy) { p.replanTimer = setTimeout(again, 400); return; }
      replanCard(p, p.cardEl);
    }, 650);
  }

  // One option: photo, name, facts, description and buttons
  function choiceSlide(p, row, index, stop, k, card) {
    const slide = el("div", "sojo-stop-card sojo-slide");

    const photo = el("button", "sojo-photo");
    photo.type = "button";
    photo.setAttribute("aria-label", "Show " + stop.name + " on the map");
    photo.appendChild(el("span", "sojo-num", String(index + 1)));
    fillPhoto(photo, stop);
    photo.addEventListener("click", function () { M.focusStop(planAsRoute(p), index); minimizeOnPhone(); });
    slide.appendChild(photo);

    const info = el("div", "sojo-stop-info");
    if (k === 0 && row.stop.choices.length > 1) {
      info.appendChild(el("span", "sojo-badge", "Sojo's pick"));
    }
    info.appendChild(el("strong", "", stop.name));

    const facts = [];
    if (stop.type && stop.type !== ACTS[stop.act].label) { facts.push(stop.type); }
    if (typeof stop.rating === "number") { facts.push("\u2605 " + stop.rating.toFixed(1)); }
    if (priceSign(stop.price)) { facts.push(priceSign(stop.price)); }
    if (stop.ticket) { facts.push("Tickets needed"); }
    if (facts.length) { info.appendChild(el("small", "", facts.join(", "))); }

    // Gemini's description when it wrote one for this place
    const words = p.ai && p.ai.byName[stop.name];
    const why = (words && words.why) || stop.summary || whyText({ stop: stop, leg: row.leg });
    if (why) { info.appendChild(el("p", "sojo-why", why.charAt(0).toUpperCase() + why.slice(1))); }
    if (words && words.tip) {
      const tip = el("p", "sojo-tip");
      tip.innerHTML = '<svg class="i" viewBox="0 0 24 24"><path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z"/></svg>';
      tip.appendChild(document.createTextNode(words.tip));
      info.appendChild(tip);
    }

    const tools = el("div", "sojo-stop-tools");
    if (stop.placeId) {
      const details = el("button", "", "Details");
      details.type = "button";
      details.addEventListener("click", function () { M.openPlace(stop.placeId); minimizeOnPhone(); });
      tools.appendChild(details);
    }
    if (p.rows.length > 1) {
      const remove = el("button", "", "Remove stop");
      remove.type = "button";
      remove.addEventListener("click", function () { removeStop(p, index, card); });
      tools.appendChild(remove);
    }
    info.appendChild(tools);
    slide.appendChild(info);
    return slide;
  }

  function removeStop(p, index, card) {
    if (busy) { return; }
    const gone = p.rows.splice(index, 1)[0];
    M.toast("Removed " + gone.stop.name);
    const i = p.req.acts.indexOf(gone.stop.act);
    if (i !== -1) { p.req.acts.splice(i, 1); }
    if (request) {
      const j = request.acts.indexOf(gone.stop.act);
      if (j !== -1) { request.acts.splice(j, 1); }
    }
    replanCard(p, p.cardEl || card);
  }

  // Other pages can open Sojo with a link: app.html?plan=1
  if (new URLSearchParams(window.location.search).get("plan") && !new URLSearchParams(window.location.search).get("ask")) {
    setTimeout(openPanel, 400);
  }

  // Opens Sojo with the start of a message typed in (used by My trips)
  function openWith(text) {
    openPanel();
    input.value = text || "";
    input.dispatchEvent(new Event("input"));
    setTimeout(function () {
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
    }, 80);
  }

  const askParam = new URLSearchParams(window.location.search).get("ask");
  if (askParam) {
    setTimeout(function () { openWith(askParam.slice(0, 200)); }, 450);
  }

  window.SojoPlanner = { open: openPanel, openWith: openWith, _parse: parseMessage, _timeline: timeline, _estimateSunset: estimateSunset };
})();
