=== Voris - Privacy-first Analytics and AI Visibility ===
Contributors: rocketventurelabs
Tags: analytics, privacy, woocommerce, statistics, core web vitals
Requires at least: 6.6
Tested up to: 7.2
Requires PHP: 8.1
Stable tag: 1.4.2
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Privacy-first analytics and AI visibility for WordPress and WooCommerce. Connect to Voris in one click — no code, no cookie banner.

== Description ==

Voris is a privacy-first analytics platform. This plugin connects your WordPress site to it without editing a theme, pasting a snippet into a code-snippets plugin, or losing your setup on the next theme update.

**Who makes it**

Voris is a brand of Rocket Venture Labs B.V., based in Amsterdam, the Netherlands. Rocket Venture Labs develops this plugin and operates the Voris service at voris.ai, so the plugin and the analytics it connects to come from the same team.

**What it does**

* **Connects in one click.** "Connect to Voris" opens Voris's approval page, and the plugin binds this site and stores the connection for you — no copy-pasting IDs. You can still enter a site ID by hand if you prefer.
* **Walks you through setup.** A short guide under Tools → Voris takes you step by step: connect your account, pick a plan, turn on tracking, review what is and isn't shared, start AI visibility, and (on WooCommerce) offer abandoned-cart recovery. It remembers how far you got.
* **Shows your figures in WordPress.** Once connected, the Overview screen reads your figures back from Voris and shows them in wp-admin: pageviews and visitors, store revenue and refunds, how AI assistants cite your brand, and an Agent Readiness score — for Today, the last 7 days or the last 30 days. The figures come from Voris; the plugin sends nothing new about your visitors to show them.
* **Counts visits.** Once connected, every public page reports pageviews and Core Web Vitals to Voris, exactly as Voris's standard install does.
* **Keeps you ahead of your plan.** The screen shows your usage against your plan, with a nudge as you approach the limit. Plan figures come from Voris, so an upgrade is reflected without updating the plugin. No payment or checkout happens in WordPress.
* **Reports store revenue.** With WooCommerce active, completing an order reports the order total and currency to Voris from your server — so revenue is counted even when a visitor uses an ad-blocker, your pages are cached, or payment happens on the gateway's own site.
* **Corrects refunds.** Refunding an order, in full or in part, reports the matching correction.
* **Offers abandoned-cart recovery (optional).** On a WooCommerce store, the guide and dashboard can install RocketCart, a separate, optional plugin with its own privacy terms. It is never installed unless you choose to, and skipping it changes nothing about your analytics.
* **Stays out of the way.** If Voris is slow or unreachable, your pages, your admin, your checkout, and the Overview screen carry on exactly as if the plugin were not installed. Failed deliveries are retried in the background and, if they still cannot be sent, listed for you on the settings screen.

**What it never sends**

No visitor IP address. No names, email addresses or postal addresses — not even from an order. No visitor, session or user identifiers. Voris works out geography and device from the request on its own side and discards the IP; the plugin's job is to send the event, nothing more. (This describes the plugin's own events; the browser tag's per-mode behavior is set out under "External service" below.)

**Documentation**

Step-by-step guides for installing, connecting your site, privacy modes, WooCommerce revenue tracking, and troubleshooting live on the Voris help site: https://docs.voris.ai/wordpress. The settings screen also links to the right page for each section. (Opening a help page sends nothing to Voris — it is documentation, not an analytics endpoint.)

== External service ==

This plugin is a client for **Voris**, a privacy-first analytics service operated by **Rocket Venture Labs B.V.** (Amsterdam, the Netherlands). It is not a standalone plugin: analytics are collected and shown by Voris, so using it means sending data to Voris. The plugin contacts Voris in three ways:

* **Browser analytics tag** — on every public page, the plugin loads Voris's tracking script from `https://cdn.voris.ai/v1/vor.js` (deferred). It reports pageviews and Core Web Vitals to Voris. In Voris's default setting, page views only, it sets no cookies, uses no browser storage, and creates no visitor identifier. If your Voris site counts same-day visits or uses any other setting, identifiers are derived on Voris's side according to your configuration and your own legal setup.
* **Server events** — once connected, and with WooCommerce active, the plugin sends order and refund events from your server to `https://ingest.voris.ai/api/event`, so revenue is counted even behind a cache or an ad-blocker. These events carry no IP address, no names or addresses, and no visitor, session or user identifiers.
* **Connection & dashboard data** — connecting your site (one-click OAuth), reading your plan usage, and reading the figures the Overview screen shows (pageviews, revenue, AI citations, Agent Readiness) all happen against `https://app.voris.ai` (`/oauth/*` and `/api/partner`). These reads happen from your server, carry no visitor data, and read totals Voris already holds for your site. The only site-level detail added to a read is a two-letter ISO country code (for example `NL` or `US`), worked out from your WooCommerce store country or your site language and sent **only** on the plan-prices read so prices show in the right currency; it is used to pick prices and is not stored with your site or account. Nothing is sent to Voris until you connect.

One more host is contacted only if you choose it: clicking "Install and activate RocketCart" on the optional offer uses WordPress's own plugin installer, which downloads RocketCart from WordPress.org. That request is WordPress's own, the same as installing any plugin from Plugins → Add New; Voris is not contacted for it.

Voris derives geography and device on its own side and discards the IP address; it is never stored. Data is processed primarily in the EU, with some sub-processors elsewhere — the Privacy Policy has the specifics.

By connecting your site you agree to Voris's terms and privacy practices:

* Terms of Service: https://voris.ai/legal/terms/
* Privacy Policy: https://voris.ai/legal/privacy/

== Installation ==

1. Install and activate the plugin.
2. Go to **Tools → Voris**. A welcome screen opens.
3. Click **Create your account**, or **I already have one**, and approve the connection in the Voris tab that opens.
4. Follow the rest of the guide: choose a plan, turn on tracking, review what is shared, and start AI visibility. It remembers how far you got.

Prefer to enter a site ID by hand? Open the **Settings** tab, paste it (find it in your site's settings in app.voris.ai; it looks like `3f2504e0-4f89-41d3-9a0c-0305e82c3301`) and save. Tracking starts immediately.

Full documentation — installing, connecting, privacy modes, WooCommerce revenue, and troubleshooting — is at https://docs.voris.ai/wordpress.

== Frequently Asked Questions ==

= Do I need a cookie banner? =

Not for Voris's default setting. With page views only the tracker sets no cookies and uses no browser storage, and no visitor identifier is ever created. If your Voris site counts same-day visits or uses any other setting, consent is part of your own legal setup rather than something this plugin decides.

= Does it work with my consent plugin? =

Yes. Voris registers with the WP Consent API, which most consent plugins (CookieYes, Complianz, Cookiebot, Borlabs Cookie, Real Cookie Banner and others) support. When one of these is active and set to require statistics consent, Voris's tracking tag waits for that consent before it loads. When no consent plugin is present, page views only needs no banner, so the tag loads as usual. The settings screen tells you which state you are in.

= I changed my settings and nothing seems different =

If your site uses a page cache, the old HTML is still being served. Purge the cache and the change takes effect. The plugin reminds you of this whenever you save.

= My store's revenue is not showing up =

Revenue is reported when an order reaches **Completed**, not when it is paid. Stores that leave orders in Processing indefinitely will not see revenue in Voris. Virtual and downloadable orders that auto-complete report immediately.

= A refund did not show up =

A refund is only reported when Voris confirmed receiving the original purchase. If the purchase could not be delivered, reporting the refund would leave your dashboard showing a refund against a sale Voris has no record of, so the plugin skips it and notes the skip in the delivery log.

= Does it work without WooCommerce? =

Yes. Commerce features simply do not appear, and nothing errors.

= What happens if I uninstall? =

Everything the plugin stored is removed. If you would rather keep your settings for later, tick **Keep my settings if I uninstall Voris** on the settings screen first. Deactivating never deletes anything.

= Does it slow my site down? =

No. The tracking tag is loaded from Voris's CDN with `defer`, and revenue events are sent after the page has finished rendering, with a two-second ceiling. The Overview screen shows the figures it already has and refreshes them from Voris in the background, with a short timeout. Nothing about Voris blocks a page, an admin screen, or a checkout.

= What does the Overview dashboard read, and does it send more data? =

It reads figures Voris already holds for your connected site — pageviews and visitors, store revenue and refunds, how AI assistants cite your brand, and an Agent Readiness score — and shows them in wp-admin. It is read-only and sends nothing new about your visitors to display them. The reads happen from your server (never the visitor's browser), and the figures are kept only for the currently connected site; disconnecting or uninstalling removes them. The AI questions you track in Voris are shown on the AI shelf and kept for at most a day, then removed, even if nobody opens the screen. The one site-level value a read adds is a two-letter country code, used only to localise plan prices — see the External service section.

= Where is the admin screen's code, and how is it built? =

The Overview screen is a small React app. Its human-readable source is in the `src/admin` folder of the plugin, and the built version that actually runs is in `assets/admin/dist`. The plugin also includes its build configuration, `package.json` and `package-lock.json`, so you can rebuild it: in the plugin folder, run `npm ci`, then `npm run build` (which runs `@wordpress/scripts`). `composer.json` lists the PHP tools used only in development (coding standards and tests); the plugin has no Composer runtime dependencies, so it ships no `vendor` folder. The front end of your site still runs no JavaScript of the plugin's own — this app loads only on the Tools → Voris screen.

= Is RocketCart part of Voris? =

No. RocketCart is a separate, optional WordPress plugin for abandoned-cart recovery, with its own privacy policy and terms. The guide and dashboard can offer to install it on a WooCommerce store, but it is never installed unless you choose to, and installing or skipping it changes nothing about your Voris analytics.

== Screenshots ==

1. The welcome screen on a new site — what Voris will show you in WordPress, with sample figures marked as samples, and the two ways to start: create a Voris account or connect the one you have.
2. The setup steps — connect your Voris account, choose a plan, turn on tracking, review what is shared and start AI visibility, with your progress shown and a preview of what each step adds to your dashboard.
3. Your figures in WordPress — pageviews and visitors, store revenue and refunds, how AI assistants cite your brand, and an Agent Readiness score, for a WooCommerce store that counts same-day visits.
4. The same dashboard on a site that counts page views only — figures that are not collected there say so in plain words instead of showing a misleading zero.

== Changelog ==

= 1.4.2 =
* Changed: the plugin's name is Voris - Privacy-first Analytics and AI Visibility. 1.4.1 called it Voris - Privacy Analytics and AI Visibility. Only the name changes; your settings carry over.

= 1.4.1 =
* Changed: the plugin is now called Voris - Privacy Analytics and AI Visibility. Only the name changes; your settings carry over.
* Fixed: the settings screen's "receiving data" line now keeps up with the dashboard.
* Fixed: connecting no longer keeps checking forever when the last step never finishes. After 30 minutes it says the request expired and offers Connect again.
* Fixed: after "Check again" on a missing role, the connect step no longer shows "Valid for 30 more minutes" while it finishes connecting.
* Fixed: the billing link and the plan notices' links again open only a secure (https) address on the Voris app.
* Fixed: on the AI shelf, a share of voice that Voris did not send reads "—" in the bar's legend instead of "0%".
* Tested with WordPress 7.2.

= 1.4.0 =
* New: Tools → Voris opens a welcome screen and a setup guide on a new site. The guide takes you step by step through creating or connecting your Voris account, choosing a plan, turning on tracking, reviewing what is shared, starting AI visibility and, on WooCommerce, optional abandoned-cart recovery with RocketCart. It remembers how far you got.
* New: an Overview dashboard in wp-admin with your key figures, store revenue and refunds, the AI shelf and your Agent Readiness score, for Today, the last 7 days or the last 30 days. The figures are read from Voris; nothing new about your visitors is sent.
* New: the plan step shows Voris's plans with their prices. Choosing one opens Voris billing; nothing is bought in WordPress.
* New: when your Voris subscription or site is paused, the screen says so and links to Voris billing.
* Changed: the settings screen and the dashboard name Voris's privacy settings as Voris does, page views only (the default) or same-day visits, both cookieless, instead of mode letters. What is collected does not change.
* Fixed: the settings screen no longer says Voris is receiving data just because a site ID is saved. It now says what Voris has confirmed.
* Fixed: a queued order event is no longer sent after you switch tracking off, disconnect, or connect the site to another Voris workspace.
* Fixed: events sent while your site is paused on Voris are no longer retried and listed as failed deliveries.
* Fixed: a store priced to three decimal places (the Kuwaiti dinar, for example) now reports its orders and refunds to the third decimal instead of rounding them to two.
* Fixed: queued events are no longer lost or sent twice when two requests reach the retry queue at the same moment.
* Fixed: deleting the plugin from a multisite network now cleans up every site, not just the main one.

= 1.3.0 =
* Maintenance release: the WordPress.org directory and the GitHub download now carry the same version number. Nothing changes in what the plugin does or sends.

= 1.2.0 =
* Changed: WooCommerce refunds now report as the canonical `order_refunded` event. Voris records refunds as their own figure instead of subtracting them from your revenue, so your sales total stays what you sold. What is sent is unchanged: the refunded amount, its currency, whether it was partial, and the order and refund references.

= 1.1.0 =
* Renamed to Voris - Privacy-first Analytics, the plugin's WordPress.org name. Your settings carry over.
* New: an "Open my Voris dashboard" link on the settings screen once your site is connected.
* New: each section of the settings screen links to its help page on docs.voris.ai.
* The "purge your page cache" reminder after saving now shows only on the Voris settings screen.

= 1.0.0 =
* First stable release.
* Changed: completed WooCommerce orders now report the canonical `order_created` event (previously `purchase`), so Voris funnels and goals recognise your sales out of the box. Only the event name changes — the amount, currency, and what data is sent are unchanged.

= 0.1.4 =
* New "Privacy & data sharing" section on the settings screen: it explains your privacy mode and lists exactly what WooCommerce data is and isn't sent.
* Works with consent plugins: when a WP Consent API-compatible consent manager is active, the tracking tag waits for statistics consent; with none installed, nothing changes.
* More reliable revenue: fixes that could otherwise silently lose an order's revenue, double-count it, or file a refund against the wrong workspace — plus a cleaner reconnect after the plugin is deactivated and reactivated.
* Polish: a Settings link on the Plugins list, the Voris wordmark on the settings screen, and the connect flow is now fully translatable.

= 0.1.3 =
* Connecting to Voris is more reliable: an interrupted setup now recovers on its own instead of getting stuck, and the connection controls stay available until it finishes.
* The approval step always shows a clickable link and the code, so it still works when your browser blocks pop-ups.
* You can now disconnect, or switch Voris accounts, from the settings screen.
* A stalled connection attempt stops cleanly with a clear message instead of retrying forever.

= 0.1.2 =
* The settings screen now summarises exactly what is shared with Voris, with links to the Terms of Service and Privacy Policy.
* Prepared the plugin for the WordPress.org plugin directory — listing icon, banner, screenshots, and a full external-service disclosure in this readme. No change to tracking or your data.

= 0.1.1 =
* The Voris screen moved from Settings to **Tools → Voris**.

= 0.1.0 =
* First release.
* Connect a site with its Voris site ID, or connect in one click through Voris.
* Pageviews and Core Web Vitals via Voris's hosted tag.
* WooCommerce revenue on order completion, and corrections on refund.
* See your plan usage on the settings screen, with upgrade nudges as you approach your limit.
* Background retries with a visible delivery log when an event cannot be sent.
* Choose whether uninstalling keeps your settings.

== Upgrade Notice ==

= 1.4.2 =
The plugin is now called Voris - Privacy-first Analytics and AI Visibility, and brings 1.4.1's fixes to connecting, the AI shelf and the billing link. Your connection and settings carry over; nothing new is sent.

= 1.4.1 =
The plugin is renamed Voris - Privacy Analytics and AI Visibility, with fixes to connecting, the AI shelf and the billing link. Your connection and settings carry over; nothing new is sent.

= 1.4.0 =
Tools → Voris becomes a setup guide and a dashboard of your Voris figures, read from Voris; nothing new about your visitors is sent. Your connection and settings carry over, and a site already set up opens on the dashboard.

= 1.3.0 =
Maintenance release with no changes to what the plugin does or sends. From this version on, the WordPress.org directory and the GitHub download share one version number.

= 1.2.0 =
Refunds now report as `order_refunded` and no longer lower your revenue in Voris. If you built a Voris funnel or goal on the old `refund` event name, point it at `order_refunded`.

= 1.1.0 =
Renamed to Voris - Privacy-first Analytics.

= 1.0.0 =
First stable release. Completed orders now report as the canonical `order_created` event. If you built a Voris funnel or goal on the old `purchase` event name, point it at `order_created`.

= 0.1.4 =
Adds an on-screen privacy & consent summary with WP Consent API integration, hardens revenue delivery and refunds against silent loss or misfiling, and polishes the admin screen. No change to what is tracked or sent.

= 0.1.3 =
Makes connecting to Voris more reliable and recoverable, adds an in-admin disconnect / switch-account, and shows a clickable approval link when pop-ups are blocked. No change to what is tracked or sent.

= 0.1.2 =
Adds an on-screen summary of what is shared with Voris, with links to the Terms and Privacy Policy. No change to tracking or your data.

= 0.1.1 =
The Voris screen is now under Tools, not Settings.

= 0.1.0 =
First release.
