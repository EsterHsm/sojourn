# Sojourn

Sojourn is a city companion for New York City. It is a web app that you can also install on a phone or a computer (a Progressive Web App).

- **Map:** places by category and every subway station, from MTA open data.
- **Directions:** walking, subway, bus and taxi, with the time and an estimated taxi fare.
- **Home page:** the weather, the sunset time, trip dates, My trips, a trip budget planner and tips.
- **Footprints:** walking routes shared by other users, which you can follow step by step.
- **Sojo:** a day planner. Type "something chill tomorrow before 6 PM, see something nice and eat" and you get a timed plan made from real places.


---

## What is in this repository

| Folder or file | What it is |
|---|---|
| `sojourn/` | The website: pages, styles, scripts, icons, the manifest and the service worker |
| `backend/` | The Node.js and Express server and its REST API |
| `database.sql` | Creates the MySQL database and the `users` table |
| `backend/.env.example` | A template for the server's secret settings |

The two folders must stay side by side. The server serves the website from `../sojourn`.

---

## How to run it on your computer

### What you need
- [Node.js](https://nodejs.org) 18 or newer
- [MySQL Server 8 and MySQL Workbench](https://dev.mysql.com/downloads/)
- A Google Maps Platform API key. In [Google Cloud Console](https://console.cloud.google.com), turn on the **Maps JavaScript API**, **Places API (New)** and **Routes API**.
- Optional: a [Google Gemini API key](https://aistudio.google.com) for the AI part of Sojo. Sojo also works without it.

### Steps
1. **Download the code.** Click the green **Code** button on this page, then **Download ZIP**, and unzip it.
2. **Create the database.** Open `database.sql` in MySQL Workbench and run it with the lightning button.
3. **Add your Maps key.** Open `sojourn/config.js` and replace `PASTE_YOUR_GOOGLE_MAPS_KEY_HERE` with your key.
4. **Add the server settings.** In the `backend` folder, make a copy of `.env.example`, name the copy `.env`, and fill in your MySQL password. You can also add a Gemini key there if you have one.
5. **Install and start the server.** Open a terminal in the `backend` folder and run:
   ```
   npm install
   node server.js
   ```
   When it is running, you will see `Server running at http://localhost:3000`.
6. **Open the app.** Go to **http://localhost:3000** in Chrome or Edge, then sign up for an account.

### Trying it from outside New York
Open the menu, go to **Settings**, then **Test location**, and choose a place such as Wall Street. The app then acts as if you were standing there.

---

## Built with
HTML, CSS and JavaScript (no framework) · Node.js · Express 5 · MySQL · bcryptjs · Google Maps JavaScript API, Places API (New) and Routes API · NY Open Data (MTA Subway Stations) · Open-Meteo · Google Gemini (optional)

## Data credits
- Subway stations: [MTA Subway Stations, data.ny.gov](https://data.ny.gov/Transportation/MTA-Subway-Stations/39hk-dx4f)
- Weather: [Open-Meteo](https://open-meteo.com) (CC BY 4.0)
