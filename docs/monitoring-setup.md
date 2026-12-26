# Setting up Sentry and Umami (step by step)

Kartarena can use two free services:

- **Sentry** collects **errors**: crashes in the browser and on the server, with the
  stack trace and the browser or OS. You get an email when something new breaks.
- **Umami Cloud** counts **visits and actions**: how many people opened the site,
  which pages, and how often they start a quick match or finish a game. It uses
  no cookies and stores no IP addresses, so no consent banner is needed.

Each one is off until you give the API one setting, and you can set up either
one alone. Neither needs a code change: you create an account, copy one value,
paste it into Render and redeploy.

**What you need:** about 20 minutes, your Render login, and an email address
for the two new accounts.

> The sites change their wording from time to time. If a button has a
> slightly different name, look for the closest match. The steps stay the same.

---

## Part 1: Sentry (errors)

### 1.1 Create the account

1. Go to **https://sentry.io/signup/**.
2. Sign up with email, Google or GitHub, whichever you prefer.
3. Sentry asks for an **organization name**. Type `Kartarena` (or your own name).
4. If it asks where to store data (**Data Storage Location**), choose
   **European Union (EU)**. Your players are in the EU, and the privacy page
   says data stays in the EU where possible. **This can't be changed later.**
5. Accept the terms and continue. If you're asked about a plan, pick the free
   **Developer** plan. A paid trial may start on its own; it falls back to the
   free plan when it ends and asks for no card.

### 1.2 Create the project

Sentry shows "Create your first project" (if not: left menu → **Projects** →
**Create Project**).

1. **Choose your platform:** type `ASP.NET Core` in the search box and select it.
   (One project receives both the server errors and the browser errors.)
2. **Set your alert frequency:** keep **"Alert me on high priority issues"**.
3. **Project name:** `belotruse`.
4. Click **Create Project**.

### 1.3 Copy the DSN

The next page shows setup instructions with code. **Ignore the code**, because
The site already contains it. You only need the **DSN**: a line that looks like
this:

```
https://1a2b3c4d5e6f...@o123456.ingest.de.sentry.io/7890123
```

- It appears in the code sample, after `Dsn =` or `dsn:`. Copy the whole
  address inside the quotes, starting with `https://` and ending with the
  number.
- If you've already left that page, open it again from **Settings** (gear icon,
  bottom left) → **Projects** → **belotruse** → **Client Keys (DSN)**. Then click
  **Copy** next to the DSN.

The DSN is not a password. Browsers see it anyway. It only lets someone *send*
errors to your project, not read them. Still, keep it in Render rather than in
the code.

### 1.4 Put it into Render

1. Open **https://dashboard.render.com** and click the **API service**,
   `belotruse` (not `belotruse-web`).
2. Left menu → **Environment**.
3. Click **+ Add Environment Variable** (or **Edit**, then **Add**).
   - **Key:** `Sentry__Dsn` (capital S, **two** underscores)
   - **Value:** paste the DSN.
4. Click **Save, rebuild, and deploy**. If you only see **Save changes**, save,
   then click **Manual Deploy** → **Deploy latest commit** at the top right.
5. Wait for the deploy to show **Live**. On the free plan this takes a few
   minutes. Remember that a deploy ends any game in progress.

You don't need to change anything on the static site, `belotruse-web`. The
browser fetches the DSN from the API (`/api/config`) when the page loads.

### 1.5 Check that it works

1. Open **`https://<your API address>/api/config`** in your browser. It should
   show `"sentryDsn":"https://...ingest.de.sentry.io/..."`. If it shows
   `"sentryDsn":null`, check the key name (`Sentry__Dsn`, two underscores) and
   that the deploy finished.
2. Send a test error from the browser:
   1. Open the site and wait for the home page.
   2. Press **F12** to open the developer tools, then click the **Console** tab.
   3. Paste this line and press Enter:
      ```js
      setTimeout(() => { throw new Error("BelotRuse Sentry test") })
      ```
      A red error appears in the console. That's expected.
3. Within a minute, Sentry → **Issues** shows **"Error: BelotRuse Sentry test"**.
   Open it to see the browser, OS and the page it came from. Then click
   **Resolve** so it doesn't stay in your list.

If nothing arrives, turn off any ad blocker for your site and try again. Some
block Sentry, which also means a few players' errors will never reach you.

### 1.6 Day to day

- Sentry emails you when a **new** kind of error appears. Open it, read the
  message and stack trace, and send it to me (or whoever maintains the code)
  if it isn't obvious.
- Refusals a player sees at a table (a name that isn't allowed, a full table) are
  not reported: they are answers, not errors.
- The free plan includes 5,000 errors a month. If one bug floods it, click
  **Resolve** or **Archive** on that issue after it's fixed.
- No player names, emails or IP addresses are sent. The code turns that off.

**Optional:** to keep browser and server errors in separate projects, create a
second project with the **React** platform. Then put its DSN in Render as
`Sentry__BrowserDsn`. The browser then reports there, and the server keeps
using `Sentry__Dsn`.

---

## Part 2: Umami Cloud (visits and actions)

### 2.1 Create the account

1. Go to **https://cloud.umami.is/signup** (or **https://umami.is** → **Sign up**).
2. Sign up with your email and confirm it from the email they send.
3. Choose the free **Hobby** plan if asked. The current limits are on their
   pricing page. They are far beyond what a new site needs.

### 2.2 Add your website

1. After you sign in, open **Websites** (top menu, or **Settings** → **Websites**).
2. Click **+ Add website**.
   - **Name:** `Kartarena`
   - **Domain:** the address people use, **without** `https://` and without a
     slash, for example `belotruse-web.onrender.com` or your own domain.
3. Click **Save**.

### 2.3 Copy the Website ID

1. In the website list, click **Edit** (or the gear icon) next to **Kartarena**.
2. The **Details** tab shows the **Website ID**: a long code like
   `94db1cb1-74f4-4a40-ad6c-962362670409`. Click **Copy** next to it.
   - The **Tracking code** tab shows the same ID inside a `<script ...>` line,
     after `data-website-id=`. **Don't paste that script anywhere**; the site
     adds it itself. Only the ID is needed.

### 2.4 Put it into Render

1. Render dashboard → the **API service** `belotruse` → **Environment**.
2. **+ Add Environment Variable**:
   - **Key:** `Analytics__UmamiWebsiteId` (capital A, two underscores)
   - **Value:** paste the Website ID.
3. **Save, rebuild, and deploy** (or save, then **Manual Deploy**).
4. Wait for **Live**.

If you set up Sentry and Umami at the same time, add both variables first, then
deploy once.

### 2.5 Check that it works

1. Open **`https://<your API address>/api/config`**. It should show
   `"umamiWebsiteId":"94db…"` and
   `"umamiScriptUrl":"https://cloud.umami.is/script.js"`.
2. Open your site in a normal browser window with no ad blocker. Click
   **Игра с приятели** and go back.
3. In Umami, open **Kartarena** → **Realtime**. Within a minute it shows a
   visitor and the pages `/` and `/belote`. The normal dashboard shows today's
   visitors.
4. The **Events** tab (or the events section at the bottom of the dashboard)
   lists the actions the site sends:

   | Event | When |
   | --- | --- |
   | `game_opened` | Someone opens Belote or poker (`game` tells which) |
   | `room_created` | A room is created (`game`) |
   | `quick_match_started` | Someone clicks Бърза игра |
   | `quick_match_found` | A quick match starts (`bots` = how many bots filled seats) |
   | `match_finished` | A game ends (`game`, `bots`, `quick`) |
   | `spectate_started` | Someone starts watching a table |
   | `signed_up` | A new account is created |
   | `google_sign_in` | Someone leaves for Google sign-in |
   | `leaderboard_viewed` | Someone opens the leaderboard |

   Room codes, names and emails are never sent.

**Note:** ad blockers and some privacy browsers (Brave, Firefox strict mode)
block Umami, so the numbers are a little lower than the truth. That's normal.

---

## Part 3: If something goes wrong

| What you see | What to do |
| --- | --- |
| `/api/config` still shows `null` | Check the **key** spelling and the two underscores, check you added it to the API service (`belotruse`), not `belotruse-web`, and that the latest deploy is **Live**. |
| The site doesn't load after the change | Delete the variable you added, then deploy again. The site works without both services. Then send me what you pasted (the DSN or ID is fine to share) and I'll check it. |
| Sentry gets no test error | Try with the ad blocker off. Make sure you ran the `setTimeout(...)` line on **your site's** page, not on a blank tab. |
| Umami shows 0 visitors | Try with the ad blocker off. Check that the **Domain** in Umami matches the address you're visiting. |

## Turning them off

Delete `Sentry__Dsn` and/or `Analytics__UmamiWebsiteId` in Render →
**Environment**, then deploy. The site goes back to sending nothing, and the
page stops loading those scripts.

---

## Other things only you can do

These are outside the code too, and are listed here so you have them in one place:

1. **Legal pages:** fill in your name (or company), a contact email and the
   database region in `frontend/src/services/legal.ts`. Until then, the
   privacy, terms and cookie pages show a "not filled in yet" notice. Before
   you charge money, have someone qualified review the texts.
2. **Static site (instant loading):** follow "Static frontend" in
   `docs/deployment.md`. It sets up `belotruse-web` and the `VITE_API_URL`,
   `VITE_SITE_URL` and `Cors__AllowedOrigins__0` values.
3. **Sharing preview:** once `VITE_SITE_URL` is set and the static site is
   deployed, paste the site's address into a Facebook or Viber chat. It should
   show the card with the four jacks and "Белот онлайн с приятели — по русенски".
   Facebook's **Sharing Debugger** (https://developers.facebook.com/tools/debug/)
   can refresh an old preview.
