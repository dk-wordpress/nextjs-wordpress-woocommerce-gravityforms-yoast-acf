# Next.js for WordPress

Headless **WordPress + WooCommerce** storefront and blog on **Next.js 16**, with first-class support for
**ACF, Yoast SEO and Gravity Forms**.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fdk-wordpress%2Fnextjs-wordpress-woocommerce-gravityforms-yoast-acf&env=WP_URL,WP_USER,WP_APP_PASSWORD,SITE_URL,REVALIDATE_SECRET&envDescription=WordPress%20URL%2C%20API%20user%20%2B%20Application%20Password%2C%20public%20site%20URL%20and%20revalidation%20secret&project-name=nextjs-wordpress&repository-name=nextjs-wordpress-woocommerce-gravityforms-yoast-acf)

> **Requires the companion WordPress plugin:**
> [dk-wordpress/headless-wp-helper-plugin](https://github.com/dk-wordpress/headless-wp-helper-plugin).
> Install it on your WordPress site first — the app talks to WordPress through it.

Content editors keep working in the familiar WordPress admin. Visitors get a fast, cached, accessible React frontend.

## Table of Contents

- [Features](#features)
- [Supported WordPress plugins](#supported-wordpress-plugins)
- [Quick Start](#quick-start)
- [Prerequisites](#prerequisites)
- [Environment Variables](#environment-variables)
- [WordPress Setup](#wordpress-setup)
- [Project Structure](#project-structure)
- [Data Layer](#data-layer)
- [Cache Revalidation](#cache-revalidation)
- [Deployment](#deployment)
- [Testing](#testing)
- [Scripts](#scripts)
- [Troubleshooting](#troubleshooting)

## Features

- **REST or GraphQL** - switch with one env var (`WP_API=rest|graphql`); components never know which one is used
- **All standard permalinks** - post structures (with dates or not), category/tag bases, WooCommerce product base, pagination; read from WordPress, no hard-coded URLs
- **WooCommerce** - shop, filters, product pages, reviews, cart and checkout via the Store API
- **My Account** - login, registration, lost/reset password, orders, downloads, addresses, profile
- **Admin bar for logged-in staff** - editors and above see a WP-style bar with "Edit this page", without making pages dynamic
- **Instant updates** - WordPress pushes a webhook on every change; only the affected cache tags are revalidated
- **SEO from Yoast** - titles, meta, Open Graph, JSON-LD, breadcrumbs; Yoast sitemaps served from the frontend domain
- **WordPress settings respected** - site title, tagline, icon, language, date/time format, timezone, reading settings
- **Custom post types & taxonomies** - anything registered in WP (CPT UI, `register_post_type`) gets archive and single routes
- **Comments** - threaded comments with moderation, respecting WP discussion settings
- **Search** - header search with live suggestions
- **Security** - Cloudflare Turnstile on public forms, rate limiting, safe redirects, secrets never reach the browser
- **Resilience** - request timeouts, circuit breaker, error caching, friendly error screens, `/api/health` and `/api/ready`
- **UI** - shadcn/ui (Base UI), Tailwind CSS 4, dark/light theme, responsive down to 320px, axe-checked a11y

## Supported WordPress plugins

| Plugin | What the frontend does |
| --- | --- |
| **WooCommerce** | Catalog, product pages, reviews, cart, checkout, customer account |
| **Advanced Custom Fields** | Options page fields and **Flexible Content** sections rendered by a layout → component registry |
| **Yoast SEO** | Metadata, Open Graph, JSON-LD, breadcrumbs, XML sitemaps |
| **Gravity Forms** | Forms rendered and submitted from Next.js (validation, confirmations) |
| **WPGraphQL** | Optional GraphQL data source |
| **Redirection** | URL redirects and 404/410 rules applied at the edge (proxy) |
| **Relevanssi** | Relevance search on the frontend |
| **Disable Comments / Disable Blog** | Comments and blog routes hidden exactly like in WordPress |
| **Custom Post Order** (Simple Custom Post Order, Post Types Order, Taxonomy Terms Order) | Manual ordering of posts and terms |

## Quick Start

```bash
git clone https://github.com/dk-wordpress/nextjs-wordpress-woocommerce-gravityforms-yoast-acf.git
cd nextjs-wordpress-woocommerce-gravityforms-yoast-acf
nvm use                      # Node 22 (.nvmrc)
npm install
cp .env.example .env.local   # then fill in the values
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Prerequisites

- **Node.js 22** (see `.nvmrc`; Tailwind 4 does not build on Node 20)
- **WordPress 6.4+** (tested up to 7.1), **PHP 7.4+**
- The **[Headless WP Helper](https://github.com/dk-wordpress/headless-wp-helper-plugin)** plugin installed and activated
- Optional: WooCommerce, ACF, Yoast SEO, Gravity Forms, WPGraphQL

## Environment Variables

Create a `.env.local` file in the root directory (template: [`.env.example`](.env.example)):

```bash
WP_URL="https://your-wordpress-site.com"   # WordPress address
WP_USER="apiuser"                          # API user (Subscriber is enough)
WP_APP_PASSWORD="xxxx xxxx xxxx xxxx"      # Application Password of that user
WP_API="rest"                              # Data source: rest | graphql
SITE_URL="http://localhost:3000"           # Public URL of this site (canonical, OG, JSON-LD)
REVALIDATE_SECRET=""                       # Same as "Webhook secret" in WP → Settings → Headless
NEXT_PUBLIC_TURNSTILE_SITE_KEY=""          # Cloudflare Turnstile site key (empty = off)
TURNSTILE_SECRET_KEY=""                    # Cloudflare Turnstile secret key
TRUSTED_IP_HEADER=""                       # Real client IP header set by your proxy: cf-connecting-ip, x-vercel-forwarded-for, x-real-ip (never raw x-forwarded-for)
STAFF_TOKEN_SECRET=""                      # Optional admin-bar secret (= HEADLESS_STAFF_SECRET in wp-config)
TURNSTILE_DISABLED=""                      # "true" to run production without Turnstile on purpose
PAYMENT_REDIRECT_HOSTS=""                  # Extra payment gateway hosts for the post-checkout redirect
```

Env vars are validated with zod at build time ([`src/lib/env.ts`](src/lib/env.ts)).

## WordPress Setup

1. Install and activate **[Headless WP Helper](https://github.com/dk-wordpress/headless-wp-helper-plugin)** (download the zip from the repo into `wp-content/plugins`). All its settings are described in [its README](https://github.com/dk-wordpress/headless-wp-helper-plugin#settings).
2. Add to `wp-config.php`:
   ```php
   define( 'HEADLESS_FRONTEND_URL', 'https://your-next-site.com' );
   define( 'HEADLESS_REVALIDATE_SECRET', 'same-value-as-REVALIDATE_SECRET' );
   ```
3. Create a user with the **Subscriber** role, generate an **Application Password** for it
   (Users → Profile) and put both into `.env.local`.
4. In **Settings → Headless** choose that user as the *Frontend API user* and enable the modules you need.
5. Assign menus to the **Next.js: Header / Mobile / Footer** locations.

The plugin closes the classic WordPress frontend (visitors are redirected to Next.js), adds menu locations,
exposes the needed endpoints under `headless/v1` and sends revalidation webhooks.

## Project Structure

```
nextjs-wordpress-woocommerce-gravityforms-yoast-acf/
├── src/
│   ├── app/
│   │   ├── (blog)/            # Home, pages/posts ([...path]), archives, search, CPT routes
│   │   ├── (shop)/            # Shop, product, cart, checkout
│   │   ├── (account)/         # My Account: login, register, orders, addresses…
│   │   ├── api/               # revalidate, health, ready, admin-bar, wp-session, search-suggest, og
│   │   ├── sitemaps/          # Yoast sitemaps proxied to the frontend domain
│   │   └── layout.tsx         # Root layout (header, footer, theme)
│   ├── components/
│   │   ├── site/              # Header, footer, navigation, hero, admin bar
│   │   ├── wp/                # Post/page views, lists, images, WP content
│   │   ├── shop/ cart/ checkout/ account/
│   │   ├── flexible/          # ACF Flexible Content layouts
│   │   ├── gravity-form/      # Gravity Forms renderer
│   │   └── ui/                # shadcn/ui components
│   ├── lib/
│   │   ├── wp/                # WordPress data layer (REST + GraphQL behind one interface)
│   │   ├── woo/               # WooCommerce Store API, cart, checkout, account
│   │   ├── routing/           # Permalink matching and redirects
│   │   ├── security/          # Turnstile, rate limit, safe paths, client IP
│   │   └── cache-tags.ts      # Cache tags shared with the plugin
│   ├── config/                # Menu locations and other config
│   └── proxy.ts               # Rewrites WP permalinks to internal routes, applies redirects
├── __tests__/                 # Vitest unit + contract tests
├── e2e/                       # Playwright: smoke, shop, account, a11y, 320px
├── Dockerfile, docker-compose.yml, railway.json
└── DEPLOY.md                  # Deployment guide
```

## Data Layer

Components import only from `@/lib/wp` and never know whether data came from REST or GraphQL.
Both implementations satisfy one TypeScript interface (`WpSource`); a contract test checks that they return
the same data.

```typescript
import { getPosts, getPage, getMenu, getSiteSettings } from "@/lib/wp";

const { data: posts } = await getPosts(1);       // WpResult<T>: { ok, data, error? }
const menu = await getMenu("header_menu");
```

Public data is cached with Next.js `'use cache'` + `cacheTag` + `cacheLife`; errors are returned
(`WpResult`), never thrown from cached functions, and are cached briefly.

## Cache Revalidation

1. An editor saves a post, product, menu or setting in WordPress.
2. The Headless WP Helper plugin sends `POST {SITE_URL}/api/revalidate` with the header `X-Headless-Secret`
   and the list of affected cache tags.
3. Next.js revalidates only those tags. Failed webhooks are retried by Action Scheduler (1 / 5 / 15 min).

## Deployment

- **Vercel** - click the button above, fill in the env vars, then set `HEADLESS_FRONTEND_URL` in WordPress.
- **Railway** - `railway.json` is included.
- **Docker / VPS** - `Dockerfile` and `docker-compose.yml` are included.

Details, secret rotation and a post-deploy checklist: [DEPLOY.md](DEPLOY.md).

## Testing

| Suite | What's tested |
| --- | --- |
| `npm test` (Vitest) | Data mappers, routing, permalinks, dates, security helpers, REST ≡ GraphQL contract |
| `npm run e2e` (Playwright) | Smoke, shop & cart, login/registration, axe accessibility, 320px layout |
| CI | `.github/workflows/ci.yml` on every push; nightly run against fresh WP/Woo/WPGraphQL/Yoast |

## Scripts

```bash
npm run dev        # Start development server
npm run build      # Production build
npm run start      # Start production server
npm run lint       # ESLint
npm run typecheck  # TypeScript
npm test           # Unit tests (Vitest)
npm run e2e        # End-to-end tests (Playwright, needs npm run dev)
npm run check      # typecheck + lint + test
```

## Troubleshooting

### CSS fails to build / `require() of ES Module` error
- You are on Node 20. Run `nvm use` (Node 22) and restart `npm run dev`.

### 401 / "Frontend API user" errors
- Check `WP_USER` / `WP_APP_PASSWORD` and that the user is selected in **Settings → Headless**.

### Changes in WordPress don't appear
- `REVALIDATE_SECRET` must equal `HEADLESS_REVALIDATE_SECRET`, and `HEADLESS_FRONTEND_URL` must point to this site.

### Images from a local WordPress (`*.local`, `*.test`) don't load
- Restart `npm run dev` after changing `WP_URL`; local hosts are allowed automatically.
