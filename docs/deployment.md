# First public beta on Render

The `render.yaml` Blueprint describes two Free services in Frankfurt and on
Render's CDN: the API (`belotruse`, a Docker image that also contains a copy of
the site) and the static site players open (`belotruse-web`, see
[Static frontend](#static-frontend-instant-first-load)). Both get an HTTPS
address from Render, so buying a domain is optional.

Once `Cors__AllowedOrigins__0` names the static site, the API sends
`X-Robots-Tag: noindex`, so search engines list only the real site.

## Connect and deploy

1. Sign in to Render and connect the GitHub account that owns BelotRuse.
   Grant Render access to this repository.
2. After the production branch is reviewed and merged, create a Blueprint
   from `mxrt0/BelotRuse`, using `main` and the root `render.yaml`.
3. Review the resources before confirming. The Blueprint requests one Free
   web service and one static site. It creates no database or paid disk.
4. Use the generated HTTPS address after the deployment becomes healthy.
   The application listens on port 8080 and Render checks `/health`.
5. Open four browser tabs and complete a deal. Refresh one tab mid-deal and
   verify that its seat and hand return.

The Blueprint leaves automatic deployments off. Deploy manually after CI passes
and current players finish their matches. A new deployment replaces the process
and clears its in-memory rooms.

Render redirects public HTTP requests to HTTPS at its edge. The Blueprint
therefore disables application-level HTTPS redirection with
`Hosting__HttpsRedirect=false`. Other deployments retain the default redirect
and can configure trusted proxy IPs through `ReverseProxy__KnownProxies__0`.
The blueprint does not enable blanket trust of forwarded headers.

One address may keep 10 rooms open and create 10 in 10 minutes. The visitor's
address comes from `CF-Connecting-IP` (`ReverseProxy:ClientIpHeader` in
`appsettings.Production.json`), because Render sits behind Cloudflare, which
refuses requests that bring that header themselves. On another host, set the
header its proxy overwrites, or an empty value to turn the limit off.

## Free-plan behavior

Render Free services sleep after 15 minutes without incoming traffic and take
about a minute to wake. Incoming WebSocket messages also count as traffic.
The workspace receives 750 free service hours per month. Render can restart
free instances. A sleeping or restarted process loses this application's active
rooms, and a reconnect token cannot recover a deleted room.

These limits make the free service suitable for an initial hobby beta with a
small group. Review the provider's bandwidth and build allowances in the
dashboard. Render describes the free plan's limitations in its
[free service documentation](https://render.com/docs/free).
TLS behavior is described in its
[certificate documentation](https://render.com/docs/tls).

## Launch safeguards

- One application instance owns all rooms.
- `RoomLifecycle__MaxRooms` caps retained rooms at 200 by default. Existing
  rooms remain joinable when the capacity limit blocks new room creation.
- Fully disconnected rooms expire after 30 minutes. Returning cancels expiry.
- Each connection can make up to 240 hub calls per minute. Leaving remains
  available after the request budget is exhausted.
- The production UI sets content-security, framing, referrer, and MIME headers.
- Each push on a production branch and each pull request runs tests, builds
  the container, and completes a disposable four-player deal against it.

## Verification and rollback

From `frontend/`, run the live smoke script against the staging URL:

```sh
SMOKE_BASE_URL=https://your-service.onrender.com node scripts/smoke.mjs
```

On PowerShell:

```powershell
$env:SMOKE_BASE_URL = "https://your-service.onrender.com"
node scripts/smoke.mjs
```

This check also verifies session restoration, private hands, bid history,
scoring, security headers, and request limits. It creates disposable rooms
and closes them when the checks succeed.

If a release fails its health or smoke check, select the previous successful
deployment in Render's dashboard. Rollback starts a fresh process and clears
rooms as well. Keep automatic deployment off until restarts and persistence
have the behavior needed for a wider launch.

## Accounts (optional, Supabase)

Players can play as guests forever. Accounts only add a saved name and table
settings. Without the three settings below, the site runs guest-only and the
"Вход" button does not appear.

1. Create a free Supabase project in **Frankfurt (eu-central-1)** and keep its
   database password.
2. **Authentication → Sign In / Providers → Email:** keep Email enabled and turn
   **Confirm email** off. Supabase's built-in mailer only reaches the project's
   own team, so confirmation and password reset need a mail service (for example
   Resend with your own domain) first.
3. **Project Settings → API Keys:** copy the **publishable** key. Make sure the
   project uses the asymmetric **JWT signing keys** (the default for new
   projects); the API checks tokens against
   `https://<ref>.supabase.co/auth/v1/.well-known/jwks.json`.
4. **Connect → Session pooler:** copy the connection string and fill in the
   password. Render's free plan cannot reach the IPv6-only direct connection.
   Either the `.NET` form or the default `postgresql://` URI works; the API
   converts URIs (percent-encode special characters in a URI password).
5. In Render → Environment, set `Supabase__Url` (`https://<ref>.supabase.co`),
   `Supabase__PublishableKey`, and the secret `ConnectionStrings__Accounts`,
   then deploy. On startup the API creates its tables
   (`Accounts/Migrations/*.sql`, recorded in `schema_migrations`).

For local development, store the same values as user secrets (kept outside
the repository; the project already has a `UserSecretsId`):

```powershell
dotnet user-secrets set "Supabase:Url" "https://<ref>.supabase.co" --project backend/BelotRuse.Api
dotnet user-secrets set "Supabase:PublishableKey" "<publishable key>" --project backend/BelotRuse.Api
dotnet user-secrets set "ConnectionStrings:Accounts" "<Session pooler string>" --project backend/BelotRuse.Api
```

User secrets load only in the Development environment, for example
`dotnet run --project backend/BelotRuse.Api --launch-profile http`.

### Redirect URLs, password reset and Google sign-in

Reset links and Google sign-in send the player back to the site with
`?code=…` (Supabase's PKCE flow). Supabase only redirects to addresses it
knows:

1. **Authentication → URL Configuration:** set **Site URL** to the address
   players use (`https://belotruse-web.onrender.com`) and add these
   **Redirect URLs**: `https://belotruse-web.onrender.com/**`,
   `https://belotruse.onrender.com/**` and `http://localhost:5173/**`.
2. **Password reset ("Забравена парола?")** sends an email, so it needs the
   custom SMTP from step 2 above (Authentication → Emails → SMTP Settings).
   Supabase's built-in mailer only delivers to the project's own team. Edit
   the **Reset Password** template to Bulgarian if you like; keep
   `{{ .ConfirmationURL }}` as the link. The link only works in the browser
   that asked for it.
3. **Google sign-in** (optional; the button appears only once it is on):
   - In Google Cloud Console → APIs & Services, configure the OAuth consent
     screen (External, app name Kartarena, your contact email) and publish it.
   - Credentials → Create credentials → OAuth client ID → **Web application**.
     Authorized redirect URI: `https://<ref>.supabase.co/auth/v1/callback`
     (Supabase shows the exact address on its Google provider page).
   - In Supabase → Authentication → Sign In / Providers → **Google**, turn it
     on and paste the client ID and secret.

   The site reads `https://<ref>.supabase.co/auth/v1/settings` to decide
   whether to show the button. A new Google account takes its display name
   from the Google profile; its photo is not imported. With
   "Allow automatic linking" on (the default), Google and email sign-in with
   the same verified address reach the same account.

A free Supabase project pauses after about a week without activity. Sign-in
then fails until you resume it from the Supabase dashboard; games keep working.

### Email for launch (custom SMTP)

Supabase's built-in mailer sends only a couple of emails an hour, and only to
the project's own team. Before you market the site, send auth emails through
a mail service from your own domain. Resend and Brevo both have free tiers
that cover a launch; these steps use Resend.

1. **Add the domain.** In Resend → Domains, add a subdomain such as
   `mail.<your domain>`. Then add the DNS records it shows (an MX and a TXT
   for SPF, plus a TXT for DKIM) at your domain registrar. Also add a DMARC
   record: TXT `_dmarc.<your domain>` with the value `v=DMARC1; p=none;`.
   Wait until Resend shows the domain as verified.
2. **Create a key.** In Resend → API Keys, create a key with "Sending access"
   only.
3. **Point Supabase at it.** In Supabase → Authentication → Emails → SMTP
   Settings, turn on custom SMTP:
   - host `smtp.resend.com`, port `465`, username `resend`, password: the API key;
   - sender email `noreply@mail.<your domain>`, sender name: the site's name.
4. **Check the limit.** Authentication → Rate Limits starts custom SMTP at 30
   emails an hour. Resend's free plan stops at 100 a day, so raise it only on a
   paid plan.
5. **Confirm new accounts.** Now that email works, turn **Confirm email** back
   on (Sign In / Providers → Email). It keeps throwaway sign-ups down. After
   signing up, the player sees "Потвърди имейла си" and can ask for the link
   again. The link signs them in on the browser they signed up with; anywhere
   else it confirms the email and asks them to sign in.
6. **Templates in both languages** (Authentication → Emails → Templates). One
   template serves everyone, so each has the Bulgarian first and the English
   under it. Keep `{{ .ConfirmationURL }}` as the link:
   - **Confirm signup:** subject `Потвърди профила си · Confirm your account`. Body:

     ```html
     <p>Здравей! Натисни, за да потвърдиш профила си и да започнеш да играеш.</p>
     <p><a href="{{ .ConfirmationURL }}">Потвърди профила</a></p>
     <p>Ако не си се регистрирал(а) в Kartarena, не прави нищо.</p>
     <hr>
     <p>Hello! Confirm your account to start playing.</p>
     <p><a href="{{ .ConfirmationURL }}">Confirm my account</a></p>
     <p>If you didn't sign up for Kartarena, you can ignore this email.</p>
     ```
   - **Reset password:** subject `Нова парола · New password`. Body:

     ```html
     <p>Някой (надяваме се ти) поиска нова парола за Kartarena.</p>
     <p><a href="{{ .ConfirmationURL }}">Избери нова парола</a></p>
     <p>Връзката работи само в браузъра, от който я поиска. Ако не си ти, не прави нищо: паролата ти остава същата.</p>
     <hr>
     <p>Someone (hopefully you) asked for a new Kartarena password.</p>
     <p><a href="{{ .ConfirmationURL }}">Choose a new password</a></p>
     <p>The link works only in the browser you asked from. If it wasn't you, ignore this email: your password stays the same.</p>
     ```
   - **Magic link** and **Change email address:** the same style, with the
     subjects `Вход в профила · Sign in` and `Потвърди новия имейл · Confirm your new email`.
7. **Test it.** Use "Забравена парола?" with your own address and check that
   the email arrives and isn't marked as spam. Gmail's "Show original" should
   show `SPF: PASS` and `DKIM: PASS`.

### Reviewing player reports

"Докладвай" in the menu on a player's name stores a row in `public.reports`.
There is no admin page yet, so review reports in Supabase → SQL Editor:

```sql
select r.created_at, r.game, r.reason,
       coalesce(p.display_name, '') as reported, r.reported_id,
       (select count(*) from public.reports x where x.reported_id = r.reported_id) as total_reports
from public.reports r left join public.profiles p on p.user_id = r.reported_id
order by r.created_at desc
limit 100;
```

To act on a report, use Supabase → Authentication → Users to ban or delete the
account. Each player can send at most 10 reports a day, and only one a day
about the same person.

Names are checked when they are chosen (`Accounts/NameRules.cs`), but no filter
catches everything. To replace a bad one, run this with the player's id. It uses
up their monthly change, so they can choose again after 30 days:

```sql
update public.profiles
set display_name = 'Играч ' || (1000 + floor(random() * 90000))::int, name_changed_at = now()
where user_id = '<reported_id>';
```

### Weekly cups

Cups need accounts; a guest-only site shows none. By default the Belote cup
("Неделна купа") runs on Sundays 20:00–21:30 and the Santase cup ("Съботна
купа") on Saturdays 20:00–21:00, Bulgarian time. To change them, set
environment variables on the API service (no deploy needed, a restart is):

```text
Cups__Schedule__0__Game = belote
Cups__Schedule__0__Day = Sunday
Cups__Schedule__0__Start = 20:00
Cups__Schedule__0__Minutes = 90
Cups__Schedule__1__Game = santase
...
```

Setting any slot replaces both defaults, so list every cup you want.
`Cups__Enabled = false` turns cups off. `Cups__FinishMinutes` (default 30) is
how long after the end games may still finish before the top three get their
trophies (`public.cup_awards`, with the premium days each place earns).

**Never deploy or restart during a cup.** Finished games are already saved, but
games in progress are lost. Before a cup, open the site once so the free
service is awake.

### Premium (Paddle)

Premium needs accounts. Until the switch below is on, `#/premium` shows the
prices with "Скоро" and no buy button, nothing loads Paddle and the webhook returns 404; cup prize days still
give premium. Paddle is the merchant of record: it sells to the player, charges
VAT and sends invoices, and pays you out.

**Before selling, have a lawyer read the terms** (`#/terms`, section 8), the
refund policy (`#/refunds`) and the privacy page.

1. **Sandbox first.** Sign up at <https://sandbox-vendors.paddle.com> (free,
   no verification). Do every step there and test, then repeat them in the live
   account at <https://vendors.paddle.com>, which needs Paddle's seller
   verification and an approved website domain (**Checkout → Website approval**;
   do it once the final domain is live, with the terms, privacy, refund and
   pricing pages public).
2. **Catalog → Products:** one product "Премиум" (tax category *Standard digital
   goods*) with two recurring prices in EUR: monthly (€2.99) and yearly
   (€19.99), both **tax inclusive**. Copy both price ids (`pri_…`). The site shows
   the same prices from `listPrices` in `services/premium.ts`; change them together.
3. **Developer tools → Authentication:** create a **client-side token**
   (`test_…` in sandbox, `live_…` in production) and an **API key** with
   *Customer portal sessions: write* (the server only opens the portal).
4. **Developer tools → Notifications → New destination:** URL
   `https://<api host>/api/billing/paddle`, type webhook, events
   `subscription.created`, `subscription.updated`, `subscription.activated`,
   `subscription.canceled`, `subscription.past_due`, `subscription.paused`,
   `subscription.resumed` and `subscription.trialing`. Copy its **secret key**.
5. **Checkout → Checkout settings:** set the default payment link to
   `https://<site>/#/premium`.
6. In Render → Environment on the API service:

   ```text
   Billing__Enabled = true
   Billing__Environment = sandbox            (production when live)
   Billing__ClientToken = test_…              (safe to expose: it only opens checkouts)
   Billing__WebhookSecret = pdl_ntfset_…     (secret)
   Billing__ApiKey = pdl_sdbx_apikey_…       (secret)
   Billing__MonthlyPriceId = pri_…
   Billing__YearlyPriceId = pri_…
   ```

   Selling turns on only when all of these are set. The CSP then allows
   Paddle's script, frames and API.
7. Test with Paddle's test card `4242 4242 4242 4242` (any future date, CVC
   100): after paying, the premium page shows "Премиум до …" within seconds.
   Cancel from "Управлявай абонамента": premium stays until the period ends.
   Paddle's **Notifications** log shows each delivery and its response.

**Refunds.** The site promises a full refund within 14 days of the first payment
(`#/refunds`). A refund in Paddle doesn't end the subscription, so also cancel
it there with immediate effect; premium then stops through the webhook.

The webhook trusts only signed notifications from the last five minutes and
ignores duplicates and out-of-order events (`billing_events`,
`subscriptions.last_event_at`). A player can't delete their account while a
subscription would still renew; they cancel first.

### Notifications (web push)

Off until the API has a key; until then the site doesn't mention them. They need
accounts. Players turn them on in their profile, separately for table invites,
friend messages and cups, and get one only while the site isn't open.

1. Make a key. It is a secret: paste it only into Render, never into the repository.

   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
   ```

2. In Render → Environment on the API service, set `Push__PrivateKey` to it and
   save. Keep it: with a new key every player has to turn notifications on again.
3. After the restart `GET /api/config` shows a `pushKey` (the public half, safe
   to see) and the profile page shows "Известия на това устройство". If the key is
   wrong, the log says so and notifications stay off.

**Cup reminders.** The free server sleeps, so `.github/workflows/cup-reminders.yml`
wakes it in the half hour before each cup, and the server sends each reminder once.
GitHub may start the job late, and pauses it after 60 days without a commit (it
emails you, and one click turns it on again). If you change `Cups:Schedule` or the
API's address, change that file too. On a paid plan that never sleeps it isn't needed.

On iPhone and iPad notifications work only after the site is added to the home
screen (iOS 16.4 or newer); the profile page explains how.

## Static frontend (instant first load)

On the free plan the API sleeps, and a sleeping service also delays the page
it serves. The Blueprint therefore adds a second, free **static site**,
`belotruse-web`, which serves the frontend from Render's CDN and never sleeps.
The page opens at once. When a player opens a game while the API is asleep,
they see "Свързваме се със сървъра…" until it answers. The home page starts waking the
API in the background as soon as it loads.

1. Sync the Blueprint (Render → Blueprints → BelotRuse → **Manual sync**). Render
   asks for the new values:
   - `belotruse-web` → `VITE_API_URL`: the API's address, for example
     `https://belotruse.onrender.com`, with no trailing slash.
   - `belotruse-web` → `VITE_SITE_URL`: the static site's own address, for
     example `https://belotruse-web.onrender.com` or your domain.
   - `belotruse` → `Cors__AllowedOrigins__0`: the same address as `VITE_SITE_URL`.
2. Deploy the API first, then the static site (both deploy manually).
3. Open the static site's address, check that the home page loads at once, and
   play a deal.
4. Share the static site's address from now on. The API's own address keeps
   working too, which is how the Docker smoke tests run.

`VITE_*` values are baked in at build time, so after you change one, redeploy
the static site. If you add a custom domain (see "Custom domain" below), put it in both `VITE_SITE_URL` and
`Cors__AllowedOrigins__0`, then redeploy both services.

The static site sends its own security headers (see `render.yaml`). Its
Content-Security-Policy allows any `https:`/`wss:` connection, because the API,
Supabase and Sentry are on other hosts. Scripts are still limited to the site
itself, Umami Cloud and Paddle's checkout. After a change to those headers in
`render.yaml`, sync the Blueprint; a plain redeploy does not pick them up.

## Custom domain (kartarena.bg)

The bare name goes on the static site, `belotruse-web`, and `api.kartarena.bg`
on the API, `belotruse`. Players only see the first; the API address appears in
network requests, the Paddle webhook and the smoke tests. A `.bg` name can only
be pointed once the registry shows it as **active**, not while it is pending.

1. **Render:**
   - Open `belotruse-web` → **Settings → Custom Domains → Add**, and enter
     `kartarena.bg`. Render adds `www.kartarena.bg` too and redirects it to
     the bare name.
   - Open `belotruse` → **Settings → Custom Domains → Add**, and enter
     `api.kartarena.bg`.

   Each page then shows the DNS records it expects.
2. **At the registrar** (its DNS or zone editor), add:

   | Type | Name | Value |
   |------|------|-------|
   | `A` | `@` (the bare name) | `216.24.57.1` |
   | `CNAME` | `www` | `belotruse-web.onrender.com` |
   | `CNAME` | `api` | `belotruse.onrender.com` |

   - If the registrar offers `ALIAS`/`ANAME` for the bare name, you can use it
     instead of the `A` record, pointing at `belotruse-web.onrender.com`.
   - Delete any other `A`, `AAAA` or `CNAME` records on `@` and `www`, such as
     the registrar's parking page. Render does not serve IPv6, so a leftover
     `AAAA` record breaks the site for some visitors.
   - If there is a `CAA` record, it must allow `letsencrypt.org` and
     `pki.goog`.
   - Leave `MX`/`TXT` records alone; email (step 2 of "Email for launch") adds
     its own.
   - If the registrar has no DNS editor, move the nameservers to Cloudflare's
     free plan and add the same records there, with the proxy off (grey cloud).
   - Use Render's own page if its values differ from the ones above.
3. Back in Render, click **Verify** next to each domain. DNS can take from
   minutes to a few hours. Render then issues the HTTPS certificate on its own.
4. **Point everything at the new address**, then redeploy:
   - `belotruse` → `Cors__AllowedOrigins__0` = `https://kartarena.bg`. Add
     `Cors__AllowedOrigins__1` = `https://belotruse-web.onrender.com` if the
     old address should keep working. Redeploy the API first.
   - `belotruse-web` → `VITE_SITE_URL` = `https://kartarena.bg` and
     `VITE_API_URL` = `https://api.kartarena.bg` (no trailing slash). Then
     redeploy the static site, since both are baked in at build time.
   - **Supabase → Authentication → URL Configuration:** set Site URL to
     `https://kartarena.bg` and add `https://kartarena.bg/**` to the Redirect
     URLs (also `https://api.kartarena.bg/**`, since the API serves the site
     too). Keep the old ones until nobody uses them.
   - **Google Cloud → OAuth consent screen:** add `kartarena.bg` to Authorized
     domains, and the home page, privacy and terms links on `kartarena.bg`.
     The redirect URI stays the Supabase callback.
   - **Paddle:** request website approval for `kartarena.bg`, and set the
     default payment link to `https://kartarena.bg/#/premium`. Change the
     webhook destination's URL to `https://api.kartarena.bg/api/billing/paddle`
     (the secret stays the same).
   - **Umami:** change the website's domain to `kartarena.bg`. **Sentry** needs
     nothing.
   - **Email:** if you set up custom SMTP, use `mail.kartarena.bg` as its
     domain.
5. Check `https://api.kartarena.bg/health`, then `https://kartarena.bg` and
   `https://www.kartarena.bg` (it should redirect). Sign in with Google and play
   a deal; the browser's network tab should show calls going to
   `api.kartarena.bg`. Then refresh the share
   preview in Facebook's Sharing Debugger.
