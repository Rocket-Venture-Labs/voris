# Changelog

All notable changes to the Voris WordPress plugin. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project uses
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

The user-facing summary lives in `readme.txt`; this file carries the engineering detail.

## [1.4.2] — 2026-12-17

### Changed

- The name is **Voris - Privacy-first Analytics and AI Visibility** (VOR-1882). 1.4.1 shipped it as "Voris -
  Privacy Analytics and AI Visibility". The plugin header, the `readme.txt` title and the listing banner's
  headline now say "Privacy-first", as the readme's short description already did. Only the display name
  changes: the slug, folder, main file and text domain stay `voris-privacy-first-analytics`.

### Fixed

- The privacy step's fallback line, "Your privacy mode is set in app.voris.ai.", ends with a full stop, so it
  reads and translates as its own sentence next to "Open Voris" (VOR-2335). Its msgid gains the full stop.
  The lint warnings left by the `@wordpress/scripts` 38 upgrade are cleared without switching a rule off or
  changing behaviour.

## [1.4.1] — 2026-12-17

### Changed

- Renamed to **Voris - Privacy Analytics and AI Visibility** (the plugin header and the `readme.txt`
  title), and the readme's short description now names AI visibility (VOR-1882). Only the display name
  changes: the slug, folder, main file and text domain stay `voris-privacy-first-analytics`, so sites
  update normally and stored settings carry over. WordPress.org shows the new name from the release that
  carries it.
- New WordPress.org listing banner (`.wordpress-org/assets/banner-{1544x500,772x250}.png`): the new name's
  two halves as the headline, with an Overview card of visitors, revenue, AI citations and AI share of
  voice, in the voris.ai colours and the fonts the plugin bundles.
- `Tested up to: 7.2`, the WordPress release CI's current leg runs (with WooCommerce 11.3). Plugin Check
  reported 7.1 as outdated once WordPress 7.2 was out.
- The admin screen is built with `@wordpress/scripts` 38 instead of 30 (VOR-2331), which clears
  Dependabot's security updates for the build tooling: `npm audit` goes from 87 vulnerable packages
  (18 high, 1 critical) to 39 (none high or critical). The shipped `package.json` and lockfile change
  with it; the rebuilt bundle differs only in dropped unused `catch` bindings, and the zip's file list
  is unchanged.

### Fixed

- The settings screen's "receiving data" line now catches up with the dashboard (VOR-1879). An
  Overview that is open keeps the plan read fresh, so the plan's own age never scheduled the
  background refresh that also reads the onboarding evidence. The refresh is now scheduled too while
  that evidence is missing, or older than a minute and not yet "receiving". The setup guide's
  onboarding read records it as well.
- After "Check again" on a missing role, the connect step no longer shows "Valid for 30 more
  minutes" while it finishes connecting. This regressed in 1.4.0: the 30-minute fallback window also
  reached the already-approved resume.
- The billing link and the plan notices' action link again need an https URL on the Voris app host
  (`Voris_Nudge::safe_action_url`). 1.4.0's shared host check compared the host only, so a
  plain-http URL got through.
- Connecting: once the owner has approved, the "Finishing connecting…" step no longer polls forever. In
  1.4.0 a bind that never completed kept checking every few seconds while the page was open. It now gets
  a 30-minute window of its own, counted from approval, and then shows "The connection request expired."
  with Connect again, as before 1.4.0. A transient error during the bind, or a "Check again" after a
  missing role, no longer ends it on the original code's expiry.
- AI shelf: a share of voice Voris did not send reads "—" in the bar's legend, as it does in the headline,
  instead of "0%". A share sent as a numeric string (such as `"34"`) shows as that number instead of "—".

## [1.4.0] — 2026-12-16

### Added

- **Tools → Voris becomes Voris's home in WordPress** (A196, VOR-1041), at parity with the Shopify app.
  - Until setup is done, it shows a six-step setup guide. The steps: create or connect a Voris account,
    choose a plan (prices served by Voris; billing opens in Voris), turn on tracking, review privacy and
    data, and start AI visibility. A sixth, optional step on WooCommerce stores that can run it installs
    RocketCart in one click.
  - The setup screens and the dashboard cards follow the approved redesign (VOR-2004). A site with no account
    opens on a welcome screen: what Voris shows in WordPress, with sample figures marked as samples, and the two
    ways to start. The guide is an accordion with a preview of what the open step adds to the dashboard. First-run
    setup takes the whole window, on the plugin's own page only; "Exit setup" brings back the normal admin page
    and the browser remembers it (wp.org Guideline 11). Each dashboard card leads with one figure, with its
    supporting numbers as a smaller labelled list.
  - Once connected, an Overview tab shows key figures, Revenue & refunds, the AI shelf and Agent Readiness.
    It reads Today, Last 7 days or Last 30 days, and "Open full dashboard" links to Voris. The admin screen
    is a React app built with `@wordpress/scripts`: the build ships in `assets/admin/dist/`, its source in
    `src/admin/`.
- Every figure comes from Voris's partner dashboard reads (rocketanalytics A197) over the existing OAuth
  connection; the plugin computes no number of its own.
  - The reads run server-side and are kept in `voris_dash_*` options. Kept figures show at once with their
    age, then refresh in the background, so a slow or unreachable Voris never blocks an admin page.
  - When Voris has the reads switched off, the cards say so and link to the full dashboard. Uninstall
    removes the kept reads.
  - The AI shelf's tracked questions are kept for at most a day. A one-off WP-Cron event removes them at that
    age, even if nobody opens the screen.
- Each figure shows the state Voris served:
  - a value or a zero;
  - a reason when the site's privacy setting does not collect it ("Not counted" on page views only);
  - not enabled, or nothing yet;
  - "Couldn't refresh · as of …" with Retry.

  The words come from Voris's shared copy list, so the plugin and the Voris app say the same thing.
- A paused subscription, or a site paused on its plan, gets its own notice with no upgrade action
  (VOR-1303). Any other pause Voris reports, except the Free plan's event limit, gets a general paused
  notice. Each pause notice links to Voris billing, where the pause is resolved.
- No change to what the plugin collects or sends to Voris ingest: the dashboard only reads, and the RocketCart
  card sends nothing.
- `Voris_Rocketcart::OFFER_ENABLED` (default `true`) switches the RocketCart offer off for a build: the
  dashboard card and setup step 6 disappear, and no filter can bring them back (VOR-1881). Tests that need
  the offer skip in such a build, so hiding RocketCart is a one-line change.

### Changed

- The release zip now includes `composer.json`, `package.json` and their lockfiles next to `src/admin/`,
  so a WordPress.org reviewer can rebuild `assets/admin/dist/` from the zip with `npm ci && npm run build`
  (VOR-288). `vendor/`, `node_modules/` and `tests/` still never ship. `composer plugin-check` now checks
  those files too.

### Fixed

- The settings screen no longer says "Voris is receiving data" just because a well-formed site ID
  is saved (VOR-276).
  - **Account connections:** the status now comes from Voris's onboarding read (`trackingLive`).
    It is cached in `voris_onboarding_cache` and refreshed in the background on the plan read's
    cron event, so the screen itself never calls Voris. It reads "receiving data" only when
    onboarding said so for this site ID. It reads "has not received data from this site yet" when
    onboarding said not live, and "has not confirmed yet" when the plugin has no reading.
  - **Hand-entered site ID:** the screen says "Site ID saved. Voris can't confirm from here whether
    data is arriving."
  - **Tracking switched off:** this is a state of its own.
  - **Connect heartbeat:** `Voris_Connect::check()` reports `tracking_live` from the same cached
    evidence instead of `true` from the binding alone.
  - **Delivery log:** it shows how many events are waiting for a retry, and keeps the "everything
    has reached Voris" line for when nothing is waiting.

- A queued commerce event is no longer sent after the store switches tracking off, disconnects, or
  binds the site to a different Voris workspace (VOR-291). Settings are re-checked immediately
  before every send, in both the shutdown flush and the retry drain. An event that fails the check
  is discarded, not held. Holding it would send data the owner opted out of once tracking came back
  on, or one workspace's revenue to another. Each discard is recorded in the delivery log
  (`tracking_disabled` / `site_changed`), which says in plain words why the event was not sent. It
  also clears the order's pending marker, so the order is not left looking reported. An emptied
  queue leaves no drain scheduled.
- A store priced to three decimal places (the Kuwaiti dinar, say, or WooCommerce's decimals set to 3)
  now reports its orders and refunds to the third decimal (VOR-275). The payload rounded every amount
  to two places, so a 1.234 order reached Voris as 1.23. Amounts now round to the four places Voris
  stores (`Decimal64(4)`); a two-decimal store's figures are unchanged.
- Queued events are no longer lost or sent twice when two requests touch the retry queue at once
  (VOR-278).
  - **Drain:** two drains starting at the same moment could both pass the `voris_draining` transient
    check and send the same events. The drain is now claimed with a MySQL advisory lock
    (`GET_LOCK`), which exactly one request can hold.
  - **Queue and log:** `enqueue()`, `remove()` and `log_failure()` rewrote the whole option from the
    request's own snapshot, so the last writer erased the other's change: an event lost with its
    order left pending, or a settled one written back. Each now holds a queue advisory lock and
    re-reads the option from the database under it.
  - If the queue lock stays held for 5 seconds, the event is not written blind. It is logged as
    `queue_busy` and `voris_event_failed` fires, so the order's pending marker settles.
- Deleting the plugin from a WordPress multisite network now cleans every site, not just the main
  one (VOR-277). Each site's Voris OAuth credential, plan refresh and kept dashboard reads are
  always removed. Its settings, retry queue, delivery log, order markers and scheduled drain are
  removed unless that site chose to keep its data. `composer test` now also runs the `multisite`
  test group on a multisite install (`WP_MULTISITE=1`).
- An event sent while the site is paused on Voris (ingest's `403 site_paused`: a paused subscription,
  a site over its allowance, or a Free site at its cap) is no longer retried twice and then listed as
  a failed delivery (VOR-1770). It is settled after one attempt, logged under its own `site_paused`
  reason, and the delivery log says the site is paused on Voris. `voris_event_failed` still fires,
  with that reason. The site id and connection are kept. A bare `403`, or one with any other code,
  is still retried as before.
- Review fixes made just before the WordPress.org release, on the public mirror's
  `fix/1.4.0-review` branch, and brought back here with tests
  (`test-voris-review-fixes-1-4-0.php`, `tests/js/app/review-fixes-1-4-0.test.js`):
  - **Connecting:** a bind still finishing after the owner approved is no longer cancelled when the
    device code's approval window runs out. A begin or check answer without `expires_at` falls back to a
    30-minute window, so the poll always stops. An answer with an unknown or missing `status` reads as
    a transient error and the poll continues. A fast double-click on a start button mints one device
    code, not two.
  - **Agent Readiness re-check:** the local cooldown also holds after a re-check (a kept "ran" body
    carries `available_at` at its top level), and a zone-less `available_at` is read as UTC whatever
    the server's PHP zone.
  - **Overview:** a terminal answer (`off`, `needs_role`, `reconnect`) wins its refresh cycle over a
    reusable read that resolves after it. A kept read with no body (a backoff before any success) is
    inlined with its `last_status`, so first paint shows "couldn't load" rather than requesting it
    again; this reverses the T-049 rule that skipped such rows. An unknown currency code shows the bare
    amount instead of breaking the page; a missing share, band count or readiness score shows a dash
    or 0, never "undefined" or a full ring.
  - **Setup guide:** step 3's store row reads the store-report fact by the tracking site ID, so it
    turns done on a site that sends by a saved site ID without a Voris account connection.
  - **Billing link:** pinned to the Voris app host by the same check the plan notices use, and built
    from the plan read the page already has.
  - The unused nudge dismiss script (`assets/js/nudge.js`) and its `voris_nudge_dismiss` ajax handler
    are removed; notices are dismissed through the setup REST route.
- Known issue in 1.4.0: after "Check again" on a missing role, the connect step shows "Valid for 30 more
  minutes" again while it finishes connecting (the 30-minute fallback above also reaches the
  already-approved resume).

## [1.3.0] — 2026-11-16

Version-number alignment only. No change to the plugin's code or to what it sends.

### Changed

- The WordPress.org listing went live on 2026-11-04 labelled 1.0.0, although its code was this repo's
  1.2.0. 1.3.0 is the first release published to both channels under the same number, so a site that
  installed the GitHub zip also receives the directory's updates (VOR-814).
- WordPress.org releases are now published by hand over SVN. The dormant `deploy-wordpress-org.yml`
  workflow is removed, and `docs/developers/releasing.md` holds the manual steps (#55). Nothing in the
  shipped zip changes.

## [1.2.0] — 2026-10-29

Refunds now report in Voris's canonical refund shape, so Voris records them as their own figure instead
of lowering revenue. No change to what data the plugin collects.

### Changed

- A WooCommerce refund now reports the canonical **`order_refunded`** event in Voris's canonical
  refund shape (A124 refund half, CL6; rocketanalytics ADR-A142 / ADR-A133; closes #39). It
  previously sent `refund` with a negative `revenue_amount`. Now `revenue_amount` and
  `revenue_currency` are null, and the refunded magnitude travels, always positive, in
  `extensions.commerce = { refund_amount, currency }`, the shape the Shopify integration already
  sends. Voris reports it as a separate refunds figure and never nets it into gross revenue, so a
  refund no longer lowers the store's revenue in Voris. The order/refund references and the
  `partial` flag are unchanged, and no new data is collected. The refund delivery-log entries show
  `order_refunded`, and the settings screen and delivery-log copy no longer describe refunds as
  negative corrections. Refunds of orders delivered under the old `purchase` name still report
  (refunds reconcile by order meta, never by event name).

## [1.1.0] — 2026-10-28

The WordPress.org submission build. Renames the plugin to its directory name and slug, scopes the one
admin notice to the plugin's own screen, and links the settings screen to the docs and the Voris
dashboard. No change to what data the plugin collects or sends to Voris ingest.

### Added

- An **Open my Voris dashboard** link in the connection-status block, shown once the site is
  connected (an account grant held, or a site ID configured) and absent before then, so the settings
  screen no longer dead-ends after connecting (VOR-318). It opens the app.voris.ai home, host-pinned
  to the same host as the plugin's own requests to app.voris.ai.
- The settings screen now links to the matching WordPress help page on docs.voris.ai from each
  section — connecting, privacy, WooCommerce revenue, and troubleshooting — and `readme.txt` links
  the documentation hub, so admins can find the guides from inside WordPress (A125 / VOR-315). The
  links are static outbound anchors: no new option, request, or payload, and no site data in the
  URLs. The plugin does not contact docs.voris.ai; the admin's browser follows the link on click.

### Changed

- Renamed to **Voris - Privacy-first Analytics**, with the slug and text domain
  `voris-privacy-first-analytics` (the WordPress.org submission slug). The main file is now
  `voris-privacy-first-analytics.php` and the translation template
  `languages/voris-privacy-first-analytics.pot`. Internal identifiers are unchanged (the `Voris_`
  classes, `VORIS_` constants, `voris_*` options and meta, and the `tools.php?page=voris` screen), so
  stored settings carry over. `readme.txt` now states that Voris is a brand of Rocket Venture Labs B.V.,
  which develops the plugin and operates voris.ai.
- The "settings saved, purge your cache" notice now appears only on the Tools → Voris screen, not in
  the global admin notice area (wp.org Guideline 11).

## [1.0.0] — 2026-09-24

First stable release.

### Changed

- A completed WooCommerce order now reports the canonical **`order_created`** event instead of
  `purchase`, so Voris funnels, goals, and ad-platform forwarding recognise store sales without a
  custom event name (A124 / VOR-335). Only the event name on the wire changes — no change to what
  data is collected or sent, and the amount, currency, and order references are unchanged. The
  refund correction keeps its current `refund` name and negative `revenue_amount`; its canonical
  `order_refunded` rename lands in a later release, once the Voris vocabulary defines it.

### Internal

- Lint and i18n gates no longer scan nested `.claude/` worktrees (a per-session artifact that could
  block commits with a duplicate-class error / stale-`.pot` diff).

## [0.1.4] — 2026-09-17

Transparency, consent, and durability. Adds an in-admin privacy/consent surface with WP Consent API
integration, hardens revenue delivery and the OAuth refresh against silent loss, corrects two
WooCommerce commerce-accounting bugs, makes the connect flow translatable, and polishes the admin
screen. No change to what data the plugin collects or sends to Voris ingest.

### Added

- **Privacy & data sharing** section on the Tools → Voris screen: the plugin's Mode A posture and
  what Modes B/C mean (VOR-312), the consent-plugin situation (VOR-313), and an itemised list of
  what WooCommerce data is and is not sent (VOR-314).
- **WP Consent API integration** (`Voris_Consent`, ADR-ACH005). The plugin registers as
  consent-aware under `statistics-anonymous` and gates the hosted tag on
  `wp_has_consent()` when a compatible consent manager is active; with none present the tag renders
  exactly as before. A new `voris_tag_has_consent` filter is the escape hatch for unlisted managers.
- Detection of common consent plugins (CookieYes, Complianz, Cookiebot, Borlabs Cookie, Real Cookie
  Banner, WPConsent) to phrase the settings message; detection never drives the gate.
- **Settings link on the Plugins screen (VOR-317).** The plugin's row on `wp-admin/plugins.php` now
  carries a **Settings** link to Tools → Voris, so a just-activated site can jump straight to setup.

### Changed

- `Voris_Tag::render()` now also checks `Voris_Consent::has_consent()` after its existing
  connected/enabled guards.
- Corrected stale in-code and metadata claims to match shipped behaviour (VOR-309): the admin-page
  docblock no longer says the plugin adds no admin-ajax endpoint (the connect flow registers three and
  nudge dismissal one) and names the screen's real home (Tools → Voris); the dispatcher's shutdown-drain
  comment no longer claims to cover events raised by a *later* `shutdown` callback (it does not); and
  the developer README, `package.json`, and `docs/developers/integrating.md` no longer describe the
  plugin as bootstrap-only or as shipping no JavaScript, now that the Phase 2 admin scripts
  (`assets/js/connect.js`, `assets/js/nudge.js`) ship.
- **The Tools → Voris heading now shows the Voris wordmark (VOR-316)** — a shipped SVG rendered
  inside the `<h1>`, so the accessible heading name stays exactly "Voris". Presentation only.
- **Connect-flow runtime strings are now translatable (VOR-308).** Every user-facing string in
  `assets/js/connect.js` is wrapped for `wp.i18n`, and the `voris-connect` script depends on
  `wp-i18n` and registers `wp_set_script_translations()` for the `voris` text domain, so the in-admin
  connect copy can finally be localized. `languages/voris.pot` is regenerated (`composer make-pot`)
  and a pot-freshness CI gate keeps the catalog current. No change to tracking, revenue, or connect
  behaviour.

### Fixed

- **Delivery durability + OAuth-refresh correctness (VOR-300–303, ADR-A121).** Four validated
  residuals that could silently lose already-captured revenue or disconnect a site:
  - *VOR-300* — the under-lock OAuth-refresh re-read was served from the WP object cache, missing a
    concurrent rotation and re-presenting a poison refresh token → grant-family revoke. The re-read is
    now authoritative (`wp_cache_delete` first) and the `GET_LOCK` name is scoped per install.
  - *VOR-301* — deactivating cleared the drain cron but kept the queue and never rescheduled on
    reactivate, stranding captured revenue. `Voris_Dispatcher::reconcile_schedule()` now re-arms the
    drain on activate and on upgrade.
  - *VOR-302* — an event raised by a `shutdown` callback ordered after the flush was delivered by
    neither the loop nor a re-arm. `dispatch()` now persists it durably by event id so the drain
    delivers it.
  - *VOR-303* — the first shutdown flush had no count/time budget, so a bulk completion during a Voris
    outage could block the request or strand events on a fatal. It now applies the drain's per-run
    caps (`MAX_PER_RUN` / `MAX_RUN_SECONDS`) and enqueues the remainder for the cron drain.

- **WooCommerce refund corrections could reverse revenue against the wrong Voris workspace
  (VOR-304).** A confirmed purchase now pins the destination site id it was delivered to
  (`_voris_purchase_site_id` order meta, taken from the delivered event). A later refund is
  refused — and recorded in the delivery log as `purchase_site_mismatch` — when that pinned
  workspace differs from the one connected at refund time, instead of silently mis-routing the
  correction to a workspace that never saw the sale. Orders confirmed before this change (no
  pinned site) fall back to the connected site id, so existing stores that never changed
  workspace are unaffected. See ADR-ACH006.
- **Concurrent WooCommerce order callbacks could double-count revenue (VOR-305).** The
  exactly-once guard was a non-atomic read-then-write of order meta: two completion (or refund)
  callbacks for the same order running at once could both mint a different event id and both
  dispatch, which ingest — deduplicating on event id — counted twice. The purchase and refund
  ops now take a non-blocking MySQL advisory lock (`GET_LOCK`, the same primitive as the OAuth
  refresh) before minting, so a concurrent callback that cannot claim the op mints nothing.
  Storage-agnostic, so it holds under classic and High-Performance Order Storage alike. See
  ADR-ACH007.

### Security

- Release provenance gate (VOR-310). The Release workflow and the dormant WordPress.org deploy now
  refuse to build or publish a `v*` tag unless its commit is on `main` **and** has a green CI run,
  via `bin/verify-release-provenance.sh`. Previously either workflow would ship any `v*` tag wherever
  it pointed, checking only that the tag matched the plugin version. See
  `docs/developers/releasing.md` (which also recommends a GitHub tag ruleset restricting who may push
  `v*` tags).

## [0.1.3] — 2026-09-16

Hardens the in-admin **connect flow** so no state strands the owner, and stops a stalled attempt cleanly
(spec ACH002; VOR-298, VOR-299, VOR-306, VOR-307). No change to what is tracked or sent to Voris ingest.

### Fixed

- **A connection interrupted at mint no longer strands (VOR-298).** When the token minted but the follow-up
  onboarding read failed once, the screen reloaded into a "connected" state that hid Connect and locked the
  site-id field, with nothing left to retry the bind. The flow now distinguishes *binding / attesting /
  tracking*, retries a failed install attestation instead of skipping it, keeps the recovery controls visible
  until the connection is fully established, and resumes the poll on load (no click needed).
- **A blocked approval pop-up has a fallback (VOR-299).** Approval is now a persistent, keyboard-focusable
  link plus the visible user code; `window.open` is best-effort only, so a browser that blocks it no longer
  leaves the owner with no way to approve.
- **In-admin disconnect / switch account (VOR-306).** A nonce- and capability-gated Disconnect control drops
  the stored credential (keeping the manual site id, so manual tracking survives) and clears the cached
  plan/usage and dismissed upgrade prompts so a later connection to a different account starts clean.
- **The device-code poll is bounded (VOR-307).** It now stops at the code's advertised deadline with a
  recoverable "expired — click Connect again" state, even when Voris was unreachable the whole time, instead
  of retrying indefinitely.

### Changed

- Schema version advances to **2**: a forward-only migration backfills the new attestation flag onto grants
  connected under an earlier version, so an already-connected site is not misread as still-connecting. This is
  the first release with a migration — it is **forward-only and downgrade-safe**: any 0.1.x version reads the
  same data (the extra key is ignored), so a rollback needs no action.
- Repaired the Playwright end-to-end suite and gated it in CI, with a reproducible global setup and a
  deterministic ingest mock, so a browser regression fails a PR like a PHPUnit one (internal — no user impact).

## [0.1.2] — 2026-09-16

Prepared for submission to the WordPress.org plugin directory (spec A072). No behavioural change to
tracking, revenue, or connect — this release adds the required disclosure, the listing assets, and
the directory slug.

### Added

- **External-service disclosure (wp.org Guideline 7).** An `== External service ==` section in
  `readme.txt` and a disclosure line on the Tools → Voris screen name Voris and its operator
  (Rocket Venture Labs B.V.), enumerate the three hosts the plugin contacts (`cdn.voris.ai`,
  `ingest.voris.ai`, `app.voris.ai`) and what each sends, and link the Terms of Service and Privacy
  Policy. A test asserts the disclosed host set equals the hosts the shipped code actually contacts
  (and that `mcp.voris.ai` is in neither).
- WordPress.org listing assets under `.wordpress-org/assets/` — icon (128×128, 256×256, SVG), banner
  (772×250 and 1544×500), and two screenshots — plus a `composer plugin-check` step wired into CI.

### Changed

- Plugin slug and text domain renamed `voris-analytics` → `voris`; the main file is now `voris.php`.
- Listing copy uses "privacy-first" consistently, and `Tested up to` is set to WordPress 7.1.

## [0.1.1] — 2026-09-13

### Changed

- The plugin's admin screen moved from **Settings → Voris** to **Tools → Voris** — a connector
  fits Tools better than Settings. The page hook suffix is now single-sourced
  (`Voris_Admin_Page::HOOK_SUFFIX`) so the connect/nudge script enqueues and the plan
  background-refresh hook track the menu location, and the screen prints its own settings-validation
  errors (a Tools page does not get core's automatic `options-head.php` notices).
- `readme.txt` Description and Installation now cover the Phase 2 surface (one-click connect, plan
  awareness).

## [0.1.0] — 2026-09-13

First release. ACH001 Phase 1 (manual site-id connection, tracking, WooCommerce revenue, platform
hygiene) and Phase 2 (in-admin one-click connect, plan awareness, and upsell nudges) built on the
frozen Voris A067 partner surface.

### Added

- **Connect a site with its Voris site ID.** Settings → Voris, administrators only. A malformed id
  is rejected with a clear message and never saved; submitting an empty id disconnects.
- **One-click connect to Voris (device flow).** A "Connect to Voris" button opens the Voris-hosted
  approval page in a new tab and polls until the grant is minted, then binds the site and writes its
  id automatically. The credential is stored in a non-autoloaded, administrator-only option, refreshed
  with token rotation, and removed on uninstall even when settings are kept.
- **Plan &amp; usage awareness.** The settings screen shows the workspace plan usage against the served
  cap; figures come from Voris (never hardcoded), refreshed in the background so no admin request
  waits on a Voris call.
- **Upsell nudges from the served plan state** — approaching-cap (dismissible per threshold), at-cap
  (trial / free / paid worded honestly), billing lock, past-due, and a second-site check. Nudges are
  administrator-only and link out to app.voris.ai; no payment or checkout happens in WordPress.
- **Pageviews and Core Web Vitals** through Voris's hosted tag, rendered on the front end when a
  site is connected and tracking is on. The plugin ships no tracker code and adds no storage.
- **WooCommerce revenue** reported from the server when an order reaches Completed, so it is
  counted despite ad-blockers, page caches, and off-site payment redirects.
- **Refunds** reported as negative revenue corrections, full and partial.
- **Bounded delivery with retries.** First attempt on `shutdown`, then at most two more via single
  WP-Cron events at five and thirty minutes, with an admin-visit fallback for sites where WP-Cron
  does not fire. Retries reuse the original event id so Voris deduplicates.
- **Delivery log** on the settings screen listing events that could not be sent, in terms the site
  owner can act on.
- **Uninstall removes everything the plugin stored**, unless the owner opted to keep settings.
  Deactivation deletes nothing.
- Translation-ready throughout, with `languages/voris.pot`.

### Security

- Endpoints are class constants rather than `define()`d globals. A global constant keeps whichever
  value was set first, and both `wp-config.php` and mu-plugins run before plugins load — so a global
  endpoint could be repointed, and a host answering 200 would have been recorded as a successful
  delivery.
- The queue drain runs only for users who can `manage_options`. `admin_init` is not an authenticated
  hook: core fires it in `admin-ajax.php` and `admin-post.php` before either checks who is asking.
- Certificate verification is forced on for ingest requests, so a site-wide snippet disabling
  `sslverify` cannot downgrade them.
- The settings sanitizer is registered at bootstrap, so writes from WP-CLI, cron, or another plugin
  are validated too.
- Order and refund references are refused unless they match `^[A-Za-z0-9._-]{1,64}$`. WooCommerce
  order numbers are filterable and can be templated from customer fields.

### Privacy

- No visitor IP is collected or transmitted, in any mode.
- No customer name, email address, or postal address leaves the site, including from an order.
- No visitor, session, or user identifier is ever sent. Voris derives identity, geography, and
  device server-side.
- Event properties carry only order references, counts, and flags.

### Known limitations

- Uninstall cleans the current site only. On multisite, other subsites retain their data.
- High-Performance Order Storage compatibility is declared and implemented, and the cleanup path was
  verified by hand on an HPOS store. The automated suite still runs against legacy post-meta storage,
  so nothing guards that path against regression.

[1.4.2]: https://github.com/Rocket-Venture-Labs/voris-plugin-wordpress/releases/tag/v1.4.2
[1.4.1]: https://github.com/Rocket-Venture-Labs/voris-plugin-wordpress/releases/tag/v1.4.1
[1.4.0]: https://github.com/Rocket-Venture-Labs/voris-plugin-wordpress/releases/tag/v1.4.0
[1.3.0]: https://github.com/Rocket-Venture-Labs/voris-plugin-wordpress/releases/tag/v1.3.0
[1.2.0]: https://github.com/Rocket-Venture-Labs/voris-plugin-wordpress/releases/tag/v1.2.0
[1.1.0]: https://github.com/Rocket-Venture-Labs/voris-plugin-wordpress/releases/tag/v1.1.0
[1.0.0]: https://github.com/Rocket-Venture-Labs/voris-plugin-wordpress/releases/tag/v1.0.0
[0.1.4]: https://github.com/Rocket-Venture-Labs/voris-plugin-wordpress/releases/tag/v0.1.4
[0.1.3]: https://github.com/Rocket-Venture-Labs/voris-plugin-wordpress/releases/tag/v0.1.3
[0.1.2]: https://github.com/Rocket-Venture-Labs/voris-plugin-wordpress/releases/tag/v0.1.2
[0.1.1]: https://github.com/Rocket-Venture-Labs/voris-plugin-wordpress/releases/tag/v0.1.1
[0.1.0]: https://github.com/Rocket-Venture-Labs/voris-plugin-wordpress/releases/tag/v0.1.0
