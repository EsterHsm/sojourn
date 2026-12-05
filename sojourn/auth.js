/* =========================================================
   SOJOURN – Sign up / Log in behaviour
   1 Rotating headline word + postcard spotlight | 2 Sign up / Log in switch
   3 Show / hide password   | 4 Password strength
   5 Validation and submit  | 6 Social buttons
   Sign up and log in send their data to the Node.js server
   (/api/signup and /api/login), which saves it in MySQL.
   Open the site at http://localhost:3000 for this to work.
   ========================================================= */


/* ---------- 1. ROTATING HEADLINE WORD ---------- */

(function rotatingWord() {
  const words = ["discovered", "planned", "explored", "remembered"];
  const element = document.getElementById("rotator");
  let index = 0;

  setInterval(function () {
    element.classList.add("hide");

    setTimeout(function () {
      index = (index + 1) % words.length;
      element.textContent = words[index];
      element.classList.remove("hide");
    }, 400);
  }, 2600);
})();


/* ---------- 1b. POSTCARDS: LIGHT UP ONE BY ONE ---------- */

(function postcardSpotlight() {
  const cards = Array.from(document.querySelectorAll(".postcard"));
  let current = -1;

  function next() {
    if (current >= 0) {
      cards[current].classList.remove("active");
    }

    current = (current + 1) % cards.length;
    cards[current].classList.add("active");
  }

  // Wait until the cards have popped in, then move down the list
  setTimeout(function () {
    next();
    setInterval(next, 2200);
  }, 1500);
})();


/* ---------- 2. SIGN UP / LOG IN SWITCH ---------- */

const switchBox = document.getElementById("switch");
const switchButtons = Array.from(switchBox.querySelectorAll("button"));
const signupForm = document.getElementById("signupForm");
const loginForm = document.getElementById("loginForm");
const authTitle = document.getElementById("authTitle");
const authSub = document.getElementById("authSub");
const formArea = document.getElementById("formArea");
const notice = document.getElementById("notice");

const texts = {
  signup: {
    title: "Create your account",
    sub: "Start exploring your city in less than a minute."
  },
  login: {
    title: "Welcome back",
    sub: "Log in to pick up where you left off."
  }
};

function setMode(mode) {
  switchBox.dataset.mode = mode;

  switchButtons.forEach(function (button) {
    button.classList.toggle("active", button.dataset.mode === mode);
  });

  signupForm.hidden = mode !== "signup";
  loginForm.hidden = mode !== "login";

  authTitle.textContent = texts[mode].title;
  authSub.textContent = texts[mode].sub;
  notice.textContent = "";

  // Replay the small entrance animation
  formArea.style.animation = "none";
  void formArea.offsetWidth;
  formArea.style.animation = "";
}

switchButtons.forEach(function (button) {
  button.addEventListener("click", function () {
    setMode(button.dataset.mode);
  });
});

// Open directly on "Log in" with signup.html#login
if (window.location.hash === "#login") {
  setMode("login");
}


/* ---------- 3. SHOW / HIDE PASSWORD ---------- */

document.querySelectorAll(".eye").forEach(function (button) {
  button.addEventListener("click", function () {
    const input = button.parentElement.querySelector("input");
    const showing = input.type === "text";

    input.type = showing ? "password" : "text";
    button.setAttribute("aria-label", showing ? "Show password" : "Hide password");
  });
});


/* ---------- 4. PASSWORD STRENGTH METER ---------- */

const signupPassword = document.getElementById("suPassword");
const strengthBars = Array.from(document.querySelectorAll("#strength i"));
const strengthLabel = document.getElementById("strengthLabel");

const strengthNames = ["Use 8+ characters", "Weak", "Fair", "Good", "Strong"];

function scorePassword(value) {
  let score = 0;

  if (value.length >= 8) { score++; }
  if (/[a-z]/.test(value) && /[A-Z]/.test(value)) { score++; }
  if (/\d/.test(value)) { score++; }
  if (/[^A-Za-z0-9]/.test(value)) { score++; }

  // A short password never scores above "Weak"
  if (value.length < 8) { score = Math.min(score, 1); }
  if (value.length === 0) { score = 0; }

  return score;
}

signupPassword.addEventListener("input", function () {
  const score = scorePassword(signupPassword.value);

  strengthBars.forEach(function (bar, i) {
    bar.className = i < score ? "on-" + score : "";
  });

  strengthLabel.textContent = strengthNames[score];
});


/* ---------- 5. VALIDATION AND SUBMIT ---------- */

function isEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

// Marks a field as valid or invalid, returns true when valid
function check(form, fieldName, isValid) {
  const field = form.querySelector('[data-field="' + fieldName + '"]');
  field.classList.toggle("invalid", !isValid);
  return isValid;
}

// Sends the form data to the server and shows the result
function sendToServer(form, url, data, onSuccess) {
  const button = form.querySelector('button[type="submit"]');
  const errorBox = form.querySelector(".form-error");

  errorBox.hidden = true;
  button.classList.add("loading");

  fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data)
  })
    .then(function (response) {
      return response.json().then(function (body) {
        return { ok: response.ok, body: body };
      });
    })
    .then(function (result) {
      if (result.ok) {
        onSuccess(result.body);
      } else {
        errorBox.textContent = result.body.message || "Something went wrong. Please try again.";
        errorBox.hidden = false;
      }
    })
    .catch(function () {
      errorBox.textContent = "Cannot reach the server. Make sure it is running and open the site at http://localhost:3000";
      errorBox.hidden = false;
    })
    .finally(function () {
      button.classList.remove("loading");
    });
}

// Remembers who is logged in so app.html can greet them.
// Simple version for a school project (not a secure session).
function saveUser(name, email) {
  try {
    localStorage.setItem("sojournUser", JSON.stringify({ name: name, email: email || "" }));
  } catch (error) {}
}

function showSuccess(title, text) {
  document.getElementById("successTitle").textContent = title;
  document.getElementById("successText").textContent = text;

  switchBox.hidden = true;
  formArea.hidden = true;
  document.getElementById("success").hidden = false;

  startCountdown();
}

// Gives the person time to read the welcome, then opens the home feed.
// The bar shows how long is left and "Open Sojourn" skips the wait.
function startCountdown() {
  const seconds = 5;
  const label = document.getElementById("countdownText");
  const bar = document.getElementById("countdownBar");
  let left = seconds;

  bar.style.animationDuration = seconds + "s";
  label.textContent = "Opening your home feed in " + left + " seconds";

  const timer = setInterval(function () {
    left--;

    if (left <= 0) {
      clearInterval(timer);
      label.textContent = "Opening your home feed…";
      window.location.href = "home.html";
      return;
    }

    label.textContent = "Opening your home feed in " + left + (left === 1 ? " second" : " seconds");
  }, 1000);

  document.getElementById("stayHere").addEventListener("click", function () {
    clearInterval(timer);
    bar.style.animationPlayState = "paused";
    label.textContent = "Take your time. Open Sojourn when you are ready.";
    this.hidden = true;
  });
}

// Sign up
signupForm.addEventListener("submit", function (event) {
  event.preventDefault();

  const name = document.getElementById("suName").value.trim();
  const email = document.getElementById("suEmail").value;
  const password = signupPassword.value;
  const terms = document.getElementById("suTerms").checked;

  const okName = check(signupForm, "name", name.length > 1);
  const okEmail = check(signupForm, "email", isEmail(email));
  const okPassword = check(signupForm, "password", password.length >= 8);

  document.getElementById("termsError").classList.toggle("show", !terms);

  if (!(okName && okEmail && okPassword && terms)) {
    return;
  }

  sendToServer(signupForm, "/api/signup", { name: name, email: email, password: password }, function (body) {
    saveUser(body.name, email.trim().toLowerCase());
    // A brand-new account: the map page shows the tour once (app.js)
    try { localStorage.setItem("sojournNewUser_" + body.name.toLowerCase(), "yes"); } catch (error) {}
    const firstName = body.name.split(" ")[0];
    showSuccess("Welcome, " + firstName + "!", "Your account is ready. Your city is waiting.");
  });
});

// Log in
loginForm.addEventListener("submit", function (event) {
  event.preventDefault();

  const email = document.getElementById("liEmail").value;
  const password = document.getElementById("liPassword").value;

  const okEmail = check(loginForm, "email", isEmail(email));
  const okPassword = check(loginForm, "password", password.length > 0);

  if (!(okEmail && okPassword)) {
    return;
  }

  sendToServer(loginForm, "/api/login", { email: email, password: password }, function (body) {
    saveUser(body.name, email.trim().toLowerCase());
    const firstName = body.name.split(" ")[0];
    showSuccess("Welcome back, " + firstName + "!", "You are logged in. Let's find something new today.");
  });
});

// Clear an error as soon as the person starts typing again
document.querySelectorAll(".field input").forEach(function (input) {
  input.addEventListener("input", function () {
    input.closest(".field").classList.remove("invalid");
  });
});

document.getElementById("suTerms").addEventListener("change", function () {
  document.getElementById("termsError").classList.remove("show");
});

document.getElementById("forgotLink").addEventListener("click", function (event) {
  event.preventDefault();
  notice.textContent = "Password reset will be added in a later step.";
});



