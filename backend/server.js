/* =========================================================
   SOJOURN – Backend server
   - Serves the website files
   - POST /api/signup  saves a new user in MySQL
   - POST /api/login   checks email and password
   ========================================================= */

require("dotenv").config();

const express = require("express");
const path = require("path");
const mysql = require("mysql2/promise");
const bcrypt = require("bcryptjs");


/* ---------- SETTINGS ---------- */

const WEBSITE_FOLDER = path.join(__dirname, "..", "sojourn");

const PORT = process.env.PORT || 3000;


/* ---------- APP AND DATABASE ---------- */

const app = express();
app.use(express.json());
app.use(express.static(WEBSITE_FOLDER));

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10
});


/* ---------- HELPERS ---------- */

function isEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}


/* ---------- SIGN UP ---------- */

app.post("/api/signup", async function (req, res) {
  try {
    const name = String(req.body.name || "").trim();
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");

    // Check the data again on the server (never trust the browser only)
    if (name.length < 2) {
      return res.status(400).json({ message: "Please enter your name." });
    }
    if (!isEmail(email)) {
      return res.status(400).json({ message: "Please enter a valid email address." });
    }
    if (password.length < 8) {
      return res.status(400).json({ message: "Password must be at least 8 characters." });
    }

    // Is the email already used?
    const [existing] = await pool.execute(
      "SELECT id FROM users WHERE email = ?",
      [email]
    );

    if (existing.length > 0) {
      return res.status(409).json({ message: "This email is already registered." });
    }

    // Scramble the password before saving it
    const passwordHash = await bcrypt.hash(password, 10);

    await pool.execute(
      "INSERT INTO users (full_name, email, password_hash) VALUES (?, ?, ?)",
      [name, email, passwordHash]
    );

    return res.status(201).json({ message: "Account created.", name: name });

  } catch (error) {
    // Two people signing up with the same email at the exact same moment
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ message: "This email is already registered." });
    }

    console.error("Sign up error:", error);
    return res.status(500).json({ message: "Something went wrong. Please try again." });
  }
});


/* ---------- LOG IN ---------- */

app.post("/api/login", async function (req, res) {
  try {
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");

    if (!isEmail(email) || password.length === 0) {
      return res.status(400).json({ message: "Please enter your email and password." });
    }

    const [rows] = await pool.execute(
      "SELECT full_name, password_hash FROM users WHERE email = ?",
      [email]
    );

    // Same message for "no such email" and "wrong password" on purpose
    const wrongMessage = "Incorrect email or password.";

    if (rows.length === 0) {
      return res.status(401).json({ message: wrongMessage });
    }

    const matches = await bcrypt.compare(password, rows[0].password_hash);

    if (!matches) {
      return res.status(401).json({ message: wrongMessage });
    }

    return res.json({ message: "Logged in.", name: rows[0].full_name });

  } catch (error) {
    console.error("Log in error:", error);
    return res.status(500).json({ message: "Something went wrong. Please try again." });
  }
});

/* ---------- FOOTPRINTS: COMMUNITY ROUTES ---------- */

const TIMES_OF_DAY = ["Morning", "Afternoon", "Evening"];

function routeFromRow(row) {
  let stops = [];
  try {
    stops = JSON.parse(row.stops);
  } catch (error) {}

  return {
    id: String(row.id),
    title: row.title,
    author: row.author,
    time: row.time_of_day,
    tip: row.tip,
    tags: [],
    stops: stops,
    walked: row.walked,
    createdAt: row.created_at
  };
}

// Checks the stops sent by the browser: 2 to 8 places in New York
function cleanStops(list) {
  if (!Array.isArray(list) || list.length < 2 || list.length > 8) {
    return null;
  }

  const stops = [];

  for (let i = 0; i < list.length; i++) {
    const stop = list[i];
    const name = String((stop && stop.name) || "").trim().slice(0, 80);
    const lat = Number(stop && stop.lat);
    const lng = Number(stop && stop.lng);

    const inNewYork = lat > 40.4 && lat < 41.0 && lng > -74.3 && lng < -73.6;
    if (!name || !inNewYork) {
      return null;
    }

    stops.push({
      name: name,
      lat: Math.round(lat * 1e6) / 1e6,
      lng: Math.round(lng * 1e6) / 1e6,
      placeId: stop.placeId ? String(stop.placeId).slice(0, 200) : null,
      // How people got to this stop: walk, subway or bus (none for the first stop)
      via: i === 0 ? null : (["walk", "subway", "bus"].includes(stop.via) ? stop.via : "walk")
    });
  }

  return stops;
}

// GET /api/routes: the 50 newest shared routes
app.get("/api/routes", async function (req, res) {
  try {
    const [rows] = await pool.query(
      "SELECT * FROM community_routes ORDER BY created_at DESC LIMIT 50"
    );
    return res.json({ routes: rows.map(routeFromRow) });
  } catch (error) {
    console.error("Routes list error:", error);
    return res.status(500).json({ message: "Could not load routes." });
  }
});

// POST /api/routes: share a new route
app.post("/api/routes", async function (req, res) {
  try {
    const title = String(req.body.title || "").trim().slice(0, 80);
    const author = String(req.body.author || "").trim().slice(0, 60) || "A Sojourn traveler";
    const time = TIMES_OF_DAY.includes(req.body.time) ? req.body.time : "Afternoon";
    const tip = String(req.body.tip || "").trim().slice(0, 280);
    const stops = cleanStops(req.body.stops);

    if (title.length < 4) {
      return res.status(400).json({ message: "Give your route a name of at least 4 characters." });
    }
    if (!stops) {
      return res.status(400).json({ message: "A route needs 2 to 8 stops in New York." });
    }

    const [result] = await pool.execute(
      "INSERT INTO community_routes (title, author, time_of_day, tip, stops) VALUES (?, ?, ?, ?, ?)",
      [title, author, time, tip, JSON.stringify(stops)]
    );

    const [rows] = await pool.execute("SELECT * FROM community_routes WHERE id = ?", [result.insertId]);
    return res.status(201).json({ route: routeFromRow(rows[0]) });
  } catch (error) {
    console.error("Route share error:", error);
    return res.status(500).json({ message: "Could not save the route. Please try again." });
  }
});

// POST /api/routes/:id/walked: someone pressed "I walked this"
app.post("/api/routes/:id/walked", async function (req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (!id) {
      return res.status(404).json({ message: "Route not found." });
    }

    await pool.execute("UPDATE community_routes SET walked = walked + 1 WHERE id = ?", [id]);
    const [rows] = await pool.execute("SELECT walked FROM community_routes WHERE id = ?", [id]);

    if (rows.length === 0) {
      return res.status(404).json({ message: "Route not found." });
    }
    return res.json({ walked: rows[0].walked });
  } catch (error) {
    console.error("Route walked error:", error);
    return res.status(500).json({ message: "Something went wrong." });
  }
});



const GEMINI_KEY = process.env.GEMINI_API_KEY || "";
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";

const SOJO_ACTIVITIES = ["landmark", "sunset", "view", "museum", "park", "coffee", "brunch",
  "lunch", "dinner", "dessert", "shopping", "drinks", "show"];
const SOJO_AREAS = ["times square", "midtown", "central park", "upper west side", "upper east side",
  "harlem", "chelsea", "west village", "greenwich village", "east village", "soho", "tribeca",
  "lower east side", "chinatown", "little italy", "financial district", "lower manhattan",
  "wall street", "hudson yards", "flatiron", "union square", "dumbo", "williamsburg", "brooklyn",
  "long island city", "queens", "astoria", "bronx", "staten island"];

// Sends one request to Gemini and returns its JSON answer
async function askGemini(instructions, text, schema) {
  const url = "https://generativelanguage.googleapis.com/v1beta/models/" +
    encodeURIComponent(GEMINI_MODEL) + ":generateContent";

  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": GEMINI_KEY },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: instructions }] },
      contents: [{ role: "user", parts: [{ text: text }] }],
      generationConfig: {
        temperature: 0.4,
        responseMimeType: "application/json",
        responseSchema: schema
      }
    })
  });

  if (!response.ok) {
    throw new Error("Gemini answered " + response.status + ": " + (await response.text()).slice(0, 300));
  }

  const data = await response.json();
  const part = data.candidates && data.candidates[0] && data.candidates[0].content &&
    data.candidates[0].content.parts && data.candidates[0].content.parts[0];
  if (!part || !part.text) {
    throw new Error("Gemini sent no answer.");
  }
  return JSON.parse(part.text);
}

app.get("/api/sojo/status", (req, res) => {
  res.json({ ai: Boolean(GEMINI_KEY) });
});

// 1. Understand a message: "free after 6, something chill, I'm starving"
app.post("/api/sojo/understand", async (req, res) => {
  if (!GEMINI_KEY) {
    return res.status(501).json({ message: "No Gemini key on the server." });
  }

  const message = String(req.body.message || "").slice(0, 500);
  const context = {
    timeNowInNewYork: String(req.body.now || ""),
    dateToday: String(req.body.date || ""),
    currentPlan: req.body.current || null,
    planIsOnScreen: Boolean(req.body.hasPlan)
  };

  const instructions =
    "You read messages for Sojo, the day planner in Sojourn, a New York City app. " +
    "Turn the message into a planning request. Rules: " +
    "Times are 24-hour HH:MM New York time. 'now' means the current time given. " +
    "'before 6 pm' or 'until 6' means end 18:00 and start null. 'after 6 pm' means start 18:00 and end null. " +
    "'from 2 to 5' means start 14:00 and end 17:00. Never put the current time as start unless they say now. " +
    "'for 2 hours' means from now (or the given start) to two hours later. 'tonight' without times means 18:00 to 22:00. " +
    "tomorrow is true only when they say tomorrow (or a time that has already passed today). " +
    "Use only these activities: " + SOJO_ACTIVITIES.join(", ") + ". " +
    "Every separate thing they want to do becomes one activity, so 'see something nice and eat' gives two activities. " +
    "Map meanings: hungry, eat, food, supper -> dinner (lunch if they eat before about 4:30 pm, brunch in the morning); " +
    "see something, something nice, sights, famous, iconic, explore -> landmark; art -> museum; " +
    "nature, green, walk in a park -> park; bars, cocktails -> drinks; " +
    "Broadway, theatre, concert -> show; rooftop or skyline with no sunset -> view. " +
    "area must be one of: " + SOJO_AREAS.join(", ") + ", or null. " +
    "vibe is a few words about the mood or who is coming (for example 'romantic', 'with kids', 'chill', 'budget'), or null. " +
    "newPlan is true when the message describes a whole outing. When it changes the plan already on screen, " +
    "newPlan is false: put only activities to add in activities and ones to drop in remove. " +
    "reply is one or two short, warm sentences saying what you understood, in plain English, no emojis. " +
    "If the message is not about planning, answer it briefly in reply and leave activities empty. Never invent places.";

  const schema = {
    type: "OBJECT",
    properties: {
      reply: { type: "STRING" },
      newPlan: { type: "BOOLEAN" },
      start: { type: "STRING", nullable: true },
      end: { type: "STRING", nullable: true },
      tomorrow: { type: "BOOLEAN" },
      activities: { type: "ARRAY", items: { type: "STRING", enum: SOJO_ACTIVITIES } },
      remove: { type: "ARRAY", items: { type: "STRING", enum: SOJO_ACTIVITIES } },
      cuisine: { type: "STRING", nullable: true },
      budget: { type: "STRING", enum: ["cheap", "nice", "any"] },
      area: { type: "STRING", nullable: true },
      vibe: { type: "STRING", nullable: true }
    },
    required: ["reply", "newPlan", "tomorrow", "activities", "remove", "budget"]
  };

  try {
    const answer = await askGemini(instructions, "Context: " + JSON.stringify(context) + "\nMessage: " + message, schema);
    res.json(answer);
  } catch (error) {
    console.error("Sojo Gemini (understand):", error.message);
    res.status(502).json({ message: "Gemini could not read that." });
  }
});

// 2. Choose the best fit among the real places Sojo found, and describe them
app.post("/api/sojo/describe", async (req, res) => {
  if (!GEMINI_KEY) {
    return res.status(501).json({ message: "No Gemini key on the server." });
  }

  const plan = JSON.stringify(req.body || {}).slice(0, 12000);

  const instructions =
    "You are Sojo, a friendly, knowledgeable New York City guide inside the Sojourn app. " +
    "You get a plan Sojo already built from real Google places: each stop has the place chosen now and up to 3 options. " +
    "For each stop, set choice to 0 to keep the place, or 1, 2 or 3 to use that option instead, " +
    "only when it clearly fits the person's wish, vibe, cuisine or budget better (for example a quieter cafe for 'chill', a cheaper spot for 'budget'). " +
    "Then write: title (max 6 words, no emojis), intro (2 to 3 sentences that make the plan feel exciting and explain the idea behind it), " +
    "for each stop why (1 to 2 sentences on what makes this place worth it and what to do or order there) " +
    "and an optional tip (one practical line, like when it gets busy or a must-try dish), " +
    "and closing (one short encouraging sentence). " +
    "People can slide between the options of each stop, so also write optionWhy: one short sentence for each option, " +
    "in the same order as the options, saying what makes it different (cheaper, quieter, more famous, closer). " +
    "If you changed the choice, write keptWhy: one short sentence about the place Sojo had picked first. " +
    "Rules: only talk about the places given, never invent places, prices, opening hours or events. " +
    "Do not write clock times or minutes, the app shows those. Use the person's name at most once. Plain English, no emojis, no lists.";

  const schema = {
    type: "OBJECT",
    properties: {
      title: { type: "STRING" },
      intro: { type: "STRING" },
      closing: { type: "STRING" },
      stops: {
        type: "ARRAY",
        items: {
          type: "OBJECT",
          properties: {
            index: { type: "INTEGER" },
            choice: { type: "INTEGER" },
            why: { type: "STRING" },
            tip: { type: "STRING", nullable: true },
            optionWhy: { type: "ARRAY", items: { type: "STRING" } },
            keptWhy: { type: "STRING", nullable: true }
          },
          required: ["index", "choice", "why"]
        }
      }
    },
    required: ["title", "intro", "stops"]
  };

  try {
    const answer = await askGemini(instructions, "The plan: " + plan, schema);
    res.json(answer);
  } catch (error) {
    console.error("Sojo Gemini (describe):", error.message);
    res.status(502).json({ message: "Gemini could not describe the plan." });
  }
});


/* ---------- START ---------- */

app.listen(PORT, async function () {
  console.log("Server running at http://localhost:" + PORT);

  try {
    await pool.query("SELECT 1");
    console.log("Connected to MySQL");
  } catch (error) {
    console.error("Could not connect to MySQL:", error.message);
  }
});
