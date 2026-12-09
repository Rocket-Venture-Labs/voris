# Voris - Privacy-first Analytics

For WordPress & WooCommerce.

![Voris](.wordpress-org/banner-1544x500.png)

![Version](https://img.shields.io/badge/version-1.4.0-2563eb)
![WordPress](https://img.shields.io/badge/WordPress-6.6%2B-21759b)
![Tested up to](https://img.shields.io/badge/tested%20up%20to-7.1-21759b)
![PHP](https://img.shields.io/badge/PHP-8.1%2B-777bb4)
![License](https://img.shields.io/badge/license-GPL--2.0--or--later-green)

Privacy-first analytics for WordPress and WooCommerce. Connect to [Voris](https://voris.ai) in one click — **no code, no cookie banner.**

This plugin connects your WordPress site to Voris without editing a theme, pasting a snippet into a code-snippets plugin, or losing your setup on the next theme update.

Voris is a brand of **Rocket Venture Labs B.V.** (Amsterdam, the Netherlands). Rocket Venture Labs develops this plugin and operates the Voris service at [voris.ai](https://voris.ai).

---

## What it does

- **Connects in one click.** "Connect to Voris" opens Voris's approval page; the plugin binds this site and stores the connection for you — no copy-pasting IDs. You can still enter a site ID by hand if you prefer.
- **Walks you through setup.** A short guide under **Tools → Voris** takes you step by step: connect your account, pick a plan, turn on tracking, review what is and isn't shared, start AI visibility, and (on WooCommerce) offer abandoned-cart recovery. It remembers how far you got.
- **Shows your figures in WordPress.** Once connected, the Overview screen reads your figures back from Voris: pageviews and visitors, store revenue and refunds, how AI assistants cite your brand, and an Agent Readiness score — for Today, the last 7 days or the last 30 days. The plugin sends nothing new about your visitors to show them.
- **Counts visits.** Every public page reports pageviews and Core Web Vitals to Voris, exactly as Voris's standard install does.
- **Reports store revenue.** With WooCommerce active, a completed order reports the order total and currency **from your server** — so revenue is counted even behind ad-blockers, page caches, or off-site payment gateways. Refunds are reported too, as their own figure rather than subtracted from your revenue.
- **Keeps you ahead of your plan.** The screen shows your usage against your plan, with a nudge as you approach the limit, and the setup guide shows Voris's plans with their prices. Choosing one opens Voris billing; no payment or checkout happens in WordPress.
- **Offers abandoned-cart recovery (optional).** On a WooCommerce store, the guide and dashboard can install RocketCart, a separate, optional plugin with its own privacy terms. It is never installed unless you choose to, and skipping it changes nothing about your analytics.
- **Stays out of the way.** If Voris is slow or unreachable, your pages, admin, checkout, and the Overview screen carry on exactly as if the plugin were not installed. Failed deliveries retry in the background and, if they still can't be sent, are listed for you on the settings screen.

## Privacy

Voris is **cookieless**. In its default setting, **page views only**, it sets no cookies, uses no browser storage, and creates **no visitor, session, or user identifier**, so no cookie banner is needed for it.

**What the plugin never sends:** no visitor IP address; no names, email addresses, or postal addresses (not even from an order); no visitor/session/user identifiers. Voris derives geography and device from the request on its own side and **discards the IP** — it is never stored.

### Works with your consent plugin

Voris registers with the **WP Consent API**, which most consent managers support (CookieYes, Complianz, Cookiebot, Borlabs Cookie, Real Cookie Banner, and others). When one is active and set to require statistics consent, Voris's tracking tag **waits for that consent** before it loads. With no consent plugin present, page views only needs no banner and the tag loads as usual. The settings screen tells you which state you're in.

### External service

This plugin is a client for **Voris**, a service operated by **Rocket Venture Labs B.V.** (Amsterdam, the Netherlands). It contacts Voris in three ways:

| Purpose | Endpoint | Sends |
|---|---|---|
| Browser analytics tag (deferred) | `https://cdn.voris.ai/v1/vor.js` | pageviews + Core Web Vitals |
| Server-side commerce events | `https://ingest.voris.ai/api/event` | order/refund total + currency + item count (no PII, no IP, no identifiers) |
| Connect, plan and dashboard reads | `https://app.voris.ai` (`/oauth/*`, `/api/partner`) | one-click OAuth connect; reads of your plan and of the figures the Overview screen shows (no visitor data). The plan-prices read adds a two-letter country code so prices show in your currency. |

Nothing is sent to Voris until you connect. Clicking **Install and activate RocketCart** on the optional offer uses WordPress's own plugin installer, which downloads RocketCart from WordPress.org; Voris is not contacted for it. By connecting you agree to the [Terms of Service](https://voris.ai/legal/terms/) and [Privacy Policy](https://voris.ai/legal/privacy/).

## Requirements

- WordPress **6.6+** (tested up to **7.1**)
- PHP **8.1+**
- WooCommerce is optional — commerce features appear only when it's active, and nothing errors without it.

## Installation

Install from the [WordPress.org plugin directory](https://wordpress.org/plugins/voris-privacy-first-analytics/), or from this repository:

1. Download **voris.zip** from the [latest release](https://github.com/Rocket-Venture-Labs/voris/releases/latest) and upload it under **Plugins → Add New → Upload Plugin**.
2. Activate **Voris - Privacy-first Analytics** under **Plugins**.
3. Go to **Tools → Voris**. A welcome screen opens.
4. Click **Create your account**, or **I already have one**, and approve the connection in the Voris tab that opens. Then follow the rest of the guide: choose a plan, turn on tracking, review what is shared, and start AI visibility.

Prefer to enter a site ID by hand? Open the **Settings** tab, paste it (it looks like `3f2504e0-4f89-41d3-9a0c-0305e82c3301`) and save. Tracking starts immediately.

### Upgrading from 1.0.0

Version 1.1.0 renamed the plugin to **Voris - Privacy-first Analytics**, and it now installs in a `voris-privacy-first-analytics/` folder instead of `voris/`. Your settings carry over. If you installed 1.0.0:

1. Deactivate the old **Voris** plugin first. The two copies cannot be active at the same time.
2. Install and activate the new version as above.
3. Remove the old copy by deleting its `voris/` folder. If you would rather delete it from the Plugins screen, first tick **Keep my settings if I uninstall Voris** on Tools → Voris, because the old copy's uninstall would otherwise clear the settings the new one uses.

## Screenshots

**The welcome screen on a new site:** what Voris will show you in WordPress, with sample figures marked as samples, and the two ways to start: create a Voris account or connect the one you have.

![Welcome screen](.wordpress-org/screenshot-1.png)

**The setup steps:** connect your Voris account, choose a plan, turn on tracking, review what is shared and start AI visibility, with your progress shown and a preview of what each step adds to your dashboard.

![Setup steps](.wordpress-org/screenshot-2.png)

**Your figures in WordPress:** pageviews and visitors, store revenue and refunds, how AI assistants cite your brand, and an Agent Readiness score, for a WooCommerce store that counts same-day visits.

![Overview dashboard](.wordpress-org/screenshot-3.png)

**On a site that counts page views only:** figures that are not collected there say so in plain words instead of showing a misleading zero.

![Overview dashboard, page views only](.wordpress-org/screenshot-4.png)

## Links

- Website: **https://voris.ai**
- Documentation: **https://docs.voris.ai**
- [Terms of Service](https://voris.ai/legal/terms/) · [Privacy Policy](https://voris.ai/legal/privacy/)

## Contributing & issues

Bug reports and feature requests are welcome — please [open an issue](https://github.com/Rocket-Venture-Labs/voris/issues).

The admin screen's JavaScript ships built in `assets/admin/dist/`; its source is in `src/admin/`. To rebuild it, run `npm ci && npm run build` (`package.json` and `package-lock.json` are included). `composer.json` lists development tools only: the plugin has no runtime Composer packages.

> This repository is the **public distribution mirror** of the Voris WordPress plugin (the code that ships to WordPress.org). It carries released, shipping code only; day-to-day development happens in a separate repository.

## License

[GPL-2.0-or-later](LICENSE). See [`CHANGELOG.md`](CHANGELOG.md) for release history and [`readme.txt`](readme.txt) for the WordPress.org listing.
