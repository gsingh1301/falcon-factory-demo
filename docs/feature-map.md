# Feature map

What a user can see and do in this app, in their words. Each journey has a stable ID; the saved browser test for it is in `e2e/` and its test titles start with that ID. Run them with `npm run e2e`.

When a change adds or changes a page or journey, update this map and the matching spec in the same PR.

The app keeps users, sessions and trips in memory: a restart forgets everything.

## Pages

| URL | Who can see it | What is on it |
|---|---|---|
| `/` | Anyone | "Falcon trips" heading and a **Trips** link to `/trips` (J-HOME-TRIPS-LINK), a list of links to **Destinations**, **FAQ** and **Help** (J-HOME-LINKS), and a footer "Falcon trips v<version>" (just "Falcon trips" if the version cannot be loaded). |
| `/signup.html` | Anyone | Email and password form, **Sign up** button, error line, link to sign in. |
| `/login.html` | Anyone | Email and password form, **Sign in** button, error line, link to sign up. |
| `/account` | Signed in (else sent to `/login.html`) | "Signed in as <email>", **My trips** link, **Sign out** button. |
| `/trips` | Signed in (else sent to `/login.html`) | "My trips" with a trip count line ("No trips yet", "You have 1 trip", "You have N trips"), a next-trip line ("Next trip: <destination> on <start date>" or "No upcoming trips"), then the user's trips sorted by start date ("Destination (start to end) - notes", with an **Upcoming** badge after the dates of trips that have not started, each with **Delete**), an add form (destination, start date, end date, notes, **Add trip**), an error line, **Account** link. |
| `/destinations.html` | Anyone | "Falcon Destinations": a **Find a destination** filter box (J-DESTINATIONS-FILTER), Mumbai, Dubai, Singapore; **Travel help** link. |
| `/help.html` | Anyone | "Travel help": three travel tips. |
| `/team.html` | Anyone | "Falcon Team": three people and their roles. |
| `/contact.html` | Anyone | "Contact Falcon": the ops email address. |
| `/faq.html` | Anyone | "Frequently asked questions": four questions with answers; **Back to home** link. |

Not pages: `/health` and `/api/version` (JSON, covered by unit tests in `test/`), and the JSON API under `/api/auth` and `/api/trips` (including `/api/trips/summary`) that the pages call.

## Journeys

| ID | Journey | Files | Spec |
|---|---|---|---|
| J-HOME | The home page loads with its Trips link. | `public/index.html` | `e2e/home.spec.mjs` |
| J-HOME-TRIPS-LINK | A signed-in user clicks **Trips** on the home page and sees My trips. | `public/index.html` | `e2e/home.spec.mjs` |
| J-HOME-LINKS | The home page links to **Destinations**, **FAQ** and **Help**, each opening its page, and the footer shows "Falcon trips v<version>". | `public/index.html` | `e2e/home.spec.mjs` |
| J-AUTH-SIGNUP | Sign up with a new email and password → signed in on `/account`. A registered email (any case) shows "Email already registered". | `public/signup.html`, `src/auth.js`, `src/app.js` | `e2e/auth.spec.mjs` |
| J-AUTH-LOGIN | Sign in → `/account`. A wrong password or unknown email shows "Invalid email or password". Sign in and sign up link to each other. | `public/login.html`, `src/auth.js`, `src/app.js` | `e2e/auth.spec.mjs` |
| J-AUTH-LOGOUT | **Sign out** on `/account` → `/login.html`; `/account` then sends you to sign in. | `src/app.js`, `src/auth.js` | `e2e/auth.spec.mjs` |
| J-AUTH-GUARD | Signed out, `/account` and `/trips` send you to `/login.html`. | `src/app.js`, `src/trips.js`, `src/auth.js` | `e2e/auth.spec.mjs` |
| J-AUTH-LOCKOUT | Five wrong passwords within 15 minutes lock that email: even the right password shows "Too many failed attempts. Try again later." | `src/auth.js`, `public/login.html` | `e2e/auth.spec.mjs` |
| J-TRIPS-LIST | **My trips** on `/account` opens `/trips`: the trip count ("No trips yet" / "You have 1 trip" / "You have N trips") and the user's trips, sorted by start date, each trip that has not started yet marked with an **Upcoming** badge after its dates; **Account** goes back. | `src/trips.js`, `src/app.js` | `e2e/trips.spec.mjs` |
| J-TRIPS-UPCOMING | A trip whose start date is after today shows a green **Upcoming** badge right after its dates, also right after adding it without reloading; trips that started today or earlier show none. | `src/trips.js` | `e2e/trips.spec.mjs` |
| J-TRIPS-NEXT | Under the trip count, "Next trip: <destination> on <start date>" shows the upcoming trip with the earliest start date, or "No upcoming trips" if none starts after today; it updates right after adding or deleting a trip without reloading, and the destination is shown as typed, never as HTML. | `src/trips.js` | `e2e/trips.spec.mjs` |
| J-TRIPS-COUNT | The trip count under the heading says "No trips yet", "You have 1 trip" or "You have N trips", updates right after adding or deleting a trip without reloading, and is per user. | `src/trips.js` | `e2e/trips.spec.mjs` |
| J-TRIPS-ADD | Fill the form and **Add trip** → the trip appears in the list. Text is shown as typed, never run as HTML. | `src/trips.js` | `e2e/trips.spec.mjs` |
| J-TRIPS-EDIT | Change a trip's details. There is no edit form: it is `PATCH /api/trips/:id`, and `/trips` shows the result. An invalid edit changes nothing. | `src/trips.js` | `e2e/trips.spec.mjs` |
| J-TRIPS-DELETE | **Delete** on a trip removes only that trip. | `src/trips.js` | `e2e/trips.spec.mjs` |
| J-TRIPS-VALIDATION | A bad trip shows an error and is not saved: "Destination must be 1-80 characters", "Start date must be a real date (YYYY-MM-DD)", "End date must be a real date (YYYY-MM-DD)", "End date must not be before start date". | `src/trips.js` | `e2e/trips.spec.mjs` |
| J-TRIPS-LIMIT | A user can save at most 20 trips; the 21st shows "You can save at most 20 trips". | `src/trips.js` | `e2e/trips.spec.mjs` |
| J-TRIPS-PRIVACY | Users see only their own trips; another user's trip cannot be read, changed or deleted (404, same as a missing trip). | `src/trips.js`, `src/auth.js` | `e2e/trips.spec.mjs` |
| J-STATIC-DESTINATIONS | The destinations page lists the destinations and links to travel help. | `public/destinations.html` | `e2e/static-pages.spec.mjs` |
| J-DESTINATIONS-FILTER | Typing in **Find a destination** filters the destinations as you type, ignoring case ("du" shows Dubai, "MUM" shows Mumbai); clearing shows all three; with no match, "No destinations match "<typed>"" shows the text as typed, never as HTML. | `public/destinations.html` | `e2e/static-pages.spec.mjs` |
| J-STATIC-HELP | The travel help page lists its tips. | `public/help.html` | `e2e/static-pages.spec.mjs` |
| J-STATIC-TEAM | The team page lists the team. | `public/team.html` | `e2e/static-pages.spec.mjs` |
| J-STATIC-CONTACT | The contact page shows the ops email. | `public/contact.html` | `e2e/static-pages.spec.mjs` |
| J-STATIC-FAQ | The FAQ page shows questions with answers and links back home. | `public/faq.html` | `e2e/static-pages.spec.mjs` |

Every spec also fails on an uncaught script error in the page (`e2e/helpers.mjs`). Specs use unique synthetic emails (`e2e+<tag>-<random>@example.com`), so tests never share a user.
