@AGENTS.md

# Headless WordPress + Next.js — учебный проект

Учебный проект Дмитрия (senior WordPress-разработчик, 15+ лет PHP/WP/WooCommerce) для изучения **Next.js, React и TypeScript**.
Данные берём из WordPress по API, фронт — Next.js + shadcn/ui. Цель на будущее — WooCommerce (headless-магазин).

## Как работаем (важно)

- **Язык общения — русский.** Никогда не отвечать по-украински, даже если пользователь пишет по-украински.
- **Режим ментора:** делаем маленькими шагами, после каждого шага объясняем, *почему* так сделано
  (Next.js, React, TypeScript — особенно то, что отличается от WordPress/PHP). Аналогии с WP приветствуются
  (`layout.tsx` ≈ header.php+footer.php, `[slug]/page.tsx` ≈ single.php, `'use cache'` ≈ transients).
- Не уходить на следующий шаг, пока пользователь не готов. Отвечать на вопросы по ходу.
- В коде — короткие поясняющие комментарии на русском там, где есть учебная ценность.
- После правок обязательно: `npx tsc --noEmit`, `npm run lint` и `npm test` (Vitest, `__tests__/`). Для серьёзных изменений — `npm run build`.
- Пользователь обычно держит запущенным `npm run dev` на :3000 — **не убивать его процесс**.
  Для своих проверок поднимать копию проекта на другом порту или использовать `next build` в копии.

## Стек и версии

- **Next.js 16.4** (App Router, Turbopack), **React 19.3**, **TypeScript 5**, **Tailwind 4**
- `cacheComponents: true` и `partialPrefetching: true` в `next.config.ts` — **новая модель кэша** (`'use cache'` + `cacheLife`),
  не `fetch(..., { next: { revalidate } })`. Документация к установленной версии: `node_modules/next/dist/docs/` — читать её, а не память.
- **shadcn/ui, пресет `base-nova` — на Base UI, НЕ на Radix.** Вместо `asChild` используется проп `render`:
  `<Button render={<Link href="/" />}>…</Button>`. Утилита `cn` — из пакета `cn` (re-export в `@/lib/utils`).
- `next-themes` — тёмная тема по умолчанию (`defaultTheme="dark"`, `enableSystem={false}`), переключатель в хедере.
- Пакетный менеджер — **npm** (pnpm через corepack у пользователя падает).

## Окружение (особенности машины пользователя)

- **Node 22** (`.nvmrc`, `engines`): по умолчанию в шелле Node 20.12 — для vitest/Vite он слишком старый.
  Команды запускать с `export PATH=$HOME/.nvm/versions/node/v22.23.4/bin:$PATH` (или `nvm use`).
- В шелле пользователя глобально выставлен **`NODE_ENV=production`** → npm пропускает devDependencies.
  В проекте лежит `.npmrc` с `include=dev`. Команды запускать с `unset NODE_ENV`.
- В домашней папке есть свои `package-lock.json` и `node_modules` → в `next.config.ts` задан `turbopack.root: __dirname`.
- `.env.local` (в git не попадает, **не читать и не выводить его содержимое** — там пароль):
  `WP_URL`, `WP_USER`, `WP_APP_PASSWORD` (Application Password пользователя-Subscriber), `WP_API=rest|graphql`.
  Шаблон — `.env.example`.

## WordPress-сторона

- Сайт сейчас — **WP Engine: https://bilberrrydevs.wpengine.com** (dev-сайт Bilberrry, тема Twenty Twenty, пермалинки `/%postname%/`).
  **Продакшен фронта — Vercel: https://nextjs-wordpress-beta.vercel.app** (проект `nextjs-wordpress`, Vercel CLI залогинен как
  `dk-wordpress`; env Production: `WP_URL`, `WP_USER`, `WP_APP_PASSWORD`, `REVALIDATE_SECRET`, `WP_API`, `SITE_URL`, Turnstile).
  После смены env нужен redeploy (`vercel redeploy <dpl> --target production`): `next build` пререндерит страницы из WP.
  В zsh не класть команду в переменную (`V="npx vercel"` не сработает) — использовать функцию.
  Devs настроен **как demo.wpimportexport.com** (прежний источник продакшена): `dk-headless` 1.0.2 — `frontendUrl` = Vercel,
  редирект фронта WP 302 на Vercel, модули redirects/search выключены; форма GF «Contact Form» (многостраничная, 22 поля) —
  **на devs это форма №3** (№1 «Test» — чужая); страница /contacts как на demo; меню «Main Menu» → `header_menu` +
  `header_menu_mobile`, «Footer Menu» → `footer_menu`; плагины WPGraphQL, WPGraphQL SEO, CPT UI, Redirection, ordering-плагины.
  Пользователь API — `apiuser` (Subscriber), пароли приложений «Next.js frontend» (локальный `.env.local`) и «Vercel production».
  Контент devs переимпортирован 06.12.2026 (прежний импорт был битый: `post_content` = "0", заголовки в нижнем регистре):
  Theme Unit Test (WXR, `wp import`) + WooCommerce `sample-data/sample_products.csv` (18 товаров + 7 вариаций, импорт через
  `WC_Product_CSV_Importer` кусками — он сам останавливается через ~20 с). Страница Contacts не трогалась.
  Бэкап базы до переимпорта: `~/sites/bilberrrydevs/_wpeprivate/before-reimport-20261206-1817.sql`.
  На WP Engine фоновые процессы (`nohup`) умирают вместе с SSH-сессией — долгие команды гонять синхронно.
- Доступ к WP Engine: SSH Gateway `ssh bilberrrydevs@bilberrrydevs.ssh.wpengine.net` (ключ пользователя), WP-CLI в
  `~/sites/bilberrrydevs`. Шлюз ломает кавычки в команде → передавать скрипт: `ssh … 'bash -s' < script.sh`.
  `scp` не работает, `rsync -e ssh` — работает (деплой плагина: rsync `~/headless-wp-helper-plugin` с `--exclude-from=.distignore`
  в `sites/bilberrrydevs/wp-content/plugins/dk-headless/`).
- Локальный сайт **http://headless.local** (Local by Flywheel, `~/Local Sites/headless`, WP 7.1) остаётся как запасной:
  его значения — в `.env.local.headless-local` (не читать — там пароль; чтобы вернуться, скопировать поверх `.env.local`).
  Сайт на Hostinger (demo.wpimportexport.com) — прежний источник продакшена, жив; значения в `.env.local.hostinger`.
- WP-CLI для Local: PHP и сокет MySQL Local (`~/Library/Application Support/Local/run/RuaOboLJv/…`),
  `wp-cli.phar` из `/Applications/Local.app/…/bin/wp-cli`. Плагин `dk-headless` на сайте — копия из `~/headless-wp-helper-plugin` (отдельный репозиторий github.com/dk-wordpress/headless-wp-helper-plugin; синхронизировать rsync с `--exclude-from=.distignore`).
- Пермалинки: локально `/blog/%postname%/`, на WP Engine `/%postname%/` (фронт берёт их из `headless/v1/meta`). `toHref()` в `src/lib/wp/utils.ts` срезает `/index.php` (для «некрасивых» ссылок).
- Картинки с локального WP: `next.config.ts` сам грузит `.env*` (`loadEnvConfig`) и для *.local/*.test включает `dangerouslyAllowLocalIP`.
- Тема WP — Twenty Twenty (локации `primary`, `expanded`, `mobile`, `footer`, `social`); плагин добавляет
  `header_menu`, `header_menu_mobile`, `footer_menu`. Фронт берёт ТОЛЬКО локации плагина (в админке «Next.js: …»), см. `src/config/menus.ts`. В GraphQL — enum в UPPER_CASE.
- PHP-код для WP — **плагин в отдельном репозитории `~/headless-wp-helper-plugin`** (github.com/dk-wordpress/headless-wp-helper-plugin) (заменил прежние mu-plugins и тему; фронт WP закрывается при любой теме).
  ООП как в stop-search-spam: `headless.php` (автозагрузчик, `headless()`), `App/App.php` (синглтон, список модулей),
  `App/Settings.php` (опция `headless_settings`: `register_setting` + `show_in_rest`),
  `App/Controller/SettingsPage.php` (Настройки → Headless; React на `@wordpress/components`, сборка `npm run build` в папке плагина).
  `App/Module/*` — включаемые модули: Frontend (закрыть фронт WP, локации меню, robots), RestAuth, Menus, Reading,
  AcfOptions, Comments, Checkout, Account, GravityForms, Revalidate. Константы wp-config: `HEADLESS_FRONTEND_URL`, `HEADLESS_REVALIDATE_SECRET`.
  - Account разбит: `Module/Account.php` — только маршруты со схемами `args`; обработчики — `Module/Account/{Auth,Profile,Orders}.php`;
    общие сервисы — `Support/CustomerSession.php` (токен покупателя, `permission()` для маршрутов «Мой аккаунт»)
    и `Support/RateLimiter.php` (wp_cache_incr при объектном кэше, иначе transient).
  - Store API (корзина/checkout) с заголовком `X-Customer-Token` выполняется от имени покупателя (фильтр
    `determine_current_user` в Account) — заказ сразу его, привязка заказа задним числом не нужна.
  - Ревалидация: вебхук после `fastcgi_finish_request()`, при сбое — повтор через Action Scheduler (1/5/15 мин);
    остаток → только `product-{slug}`, статус наличия → `woo`; опции WC — белый список `WOO_OPTIONS`.
  - Ревалидация: плагин шлёт `POST {frontend}/api/revalidate` (`X-Headless-Secret` = `REVALIDATE_SECRET`) с тегами
    из `src/lib/cache-tags.ts`. Новый `cacheTag` на фронте → добавить событие в `Revalidate.php`.
- SEO: метаданные, OG, JSON-LD, крошки — из Yoast; карты Yoast отдаются с домена фронта (`app/sitemaps/[file]` + rewrites).
- Деплой: `DEPLOY.md` (Vercel, Railway, Docker — `Dockerfile`, `docker-compose.yml`).

## Архитектура данных — `src/lib/wp/`

Компоненты импортируют **только из `@/lib/wp`** и не знают, REST там или GraphQL.

- `types.ts` — доменные типы (`SiteSettings`, `MenuItem`, `MenuLocation`, `WpApi`) и интерфейс **`WpSource`** — контракт,
  который реализуют обе стороны. Новый метод → добавить в `WpSource` → TS покажет, где дописать (rest + graphql).
- `rest.ts` / `graphql.ts` — реализации; приводят «сырые» ответы к доменным типам. Ошибки — `WpRequestError`.
- `config.ts` — env, переключатель `WP_API`, `authHeaders()`; `import "server-only"`.
- `errors.ts` — `WpRequestError`, `WpErrorInfo`, **`WpResult<T>`** (discriminated union: `{ok:true,data}` | `{ok:false,data:fallback,error}`),
  `getErrorKind()` (network / auth / not-found / server / unknown).
- `index.ts` — публичный API (`getSiteSettings()`, `getMenu(location)` → `Promise<WpResult<T>>`) + кэш.

### Правила кэша и ошибок (выстрадано)

- Ошибки **не бросать** из функции с `'use cache'`: в проде Next вырезает message, свой класс теряется.
  Ловить внутри (`attempt()`) и **возвращать** `WpResult`.
- Время жизни по результату: успех → `cacheLife("minutes")`, ошибка → `cacheLife(ERROR_CACHE)`
  (`{ stale: 30, revalidate: 10, expire: 300 }`). Пресет `"seconds"` нельзя — `expire < 5 мин` выкидывает блок
  из пререндера и требует `<Suspense>`.
- `cacheLife(cond ? "a" : "b")` не компилируется (перегрузки по литералам) — использовать `if/else`.
- В кэш-ключ передаём `api` аргументом, чтобы REST и GraphQL не смешивались.
- **Конвенция ошибок по слоям:** публичные кэшируемые данные (`lib/wp`, каталог `lib/woo`, настройки checkout) —
  `WpResult` (ошибку нельзя бросать из `'use cache'`). Личные данные посетителя (`lib/woo/cart.ts`, `account.ts`) —
  не кэшируются, бросают `WpRequestError`/`AccountError`; ловит Server Action или компонент. Одиночная страница/запись
  не загрузилась → throw (error.tsx); список → плашка `WpDataAlert`.
- Ожидаемые ошибки логируем `console.warn` (не `console.error` — в dev он становится «Issue» в оверлее).

## Маршруты — `src/app/`

Группы маршрутов (папки в скобках) **не входят в URL** — только упорядочивают код и позволяют дать зоне свой `layout.tsx`:
`(blog)` — главная, `[...path]` (страницы/записи), архивы `category`/`tag`/`author`/`date`, `search`;
`(shop)` — `shop`, `product`, `cart`, `checkout`; `(account)` — `my-account`.
В корне `app/` — общий `layout.tsx`, `error`/`global-error`/`not-found`, `robots.ts`, `api/`, `sitemaps/`.

## Безопасность — `src/lib/security/`

`safe-path.ts` (safePath, secureCookies), `client-ip.ts` (IP по TRUSTED_IP_HEADER), `rate-limit.ts` + `limit-action.ts`
(лимит в памяти), `turnstile.ts` (Cloudflare Turnstile, виджет — `components/security/turnstile-field.tsx`).
Аргументы Server Actions (включая `.bind()`) — пользовательский ввод: проверять в рантайме.

## UI — `src/components/site/`

- `site-header.tsx` (server) → `desktop-nav.tsx`, `mobile-nav.tsx` (client, Sheet), `theme-toggle.tsx`.
- `site-footer.tsx` (server) — плашка «Данные: REST API / GraphQL» для обучения.
- `site-data-status.tsx` + `wp-data-alert.tsx` — общая плашка под шапкой, если данные не загрузились
  (иконка по типу ошибки, подсказка, кнопка «Обновить» → `router.refresh()`; детали только в dev).
- `src/app/error.tsx`, `global-error.tsx` → `error-screen.tsx`. В Next 16.4 пропсы: `{ error: unknown, retry }`.
- Клиентские компоненты импортируют только **типы** из `@/lib/wp/types` (index — server-only).

## Прогресс

- [x] Шаг 1 — create-next-app, shadcn/ui
- [x] Шаг 2 — хедер/футер с меню из WP, переключатель REST/GraphQL, обработка ошибок, тёмная тема
- [x] WP: mu-plugin меню, headless-тема
- [ ] **Открыто:** headless-тема + плагин **WPS Hide Login** на сервере → 500 на любой запрос с заголовком `Authorization`
  (без заголовка всё ок). На чистом WP (Playground) с той же темой, mu-plugin и WPS Hide Login не воспроизводится —
  на сервере есть ещё фактор (плагин-ограничитель REST, бывший JWT-плагин, WooCommerce, LiteSpeed, PHP 8.5).
  Плагин нужен (скрыть URL админки). Следующий шаг: включить `WP_DEBUG_LOG`, включить WPS Hide Login,
  сделать запрос с авторизацией, прочитать `PHP Fatal error` в `wp-content/debug.log` и подружить тему с плагином.
- [ ] **Аудиты (сделать дома):** поставить плагины из каталога и прогнать проект:
  1) **OWASP Security Audit** (OWASP Top 10:2025), 2) **finecomb** (подробный код-ревью/секьюрити чек-лист).
  Уже сделано: встроенный `security-review`, Cloudflare Turnstile на публичных формах.
- [ ] Шаг 3 — список постов на главной: `getPosts()` в `WpSource` (rest + graphql), карточки shadcn, пагинация,
  пустое состояние через `WpDataAlert`
- [ ] Шаг 4 — single post `app/posts/[slug]/page.tsx`, `generateMetadata`, `generateStaticParams`, `notFound()`
- [ ] Дальше — категории, поиск, страницы WP, SEO, затем WooCommerce (WooGraphQL / Store API)

## Устойчивость и контракт с плагином

- Все запросы к WP — через `wpFetch` (`src/lib/wp/http.ts`): таймаут (8 с чтение / 15 с запись), circuit breaker
  (5 сбоев → 30 с fail fast), `X-Request-Id`. В нём **нельзя** звать `Date.now()`/`random` без нужды — Next 16 ругается
  при пререндере («unstable value»). Proxy ждёт проверку маршрута не дольше 2 с, потом fail open.
- `GET headless/v1/meta` (плагин, `Controller/Meta.php`): версия API, модули, словарь кэш-тегов, базы URL из WP.
  `src/lib/wp/contract.ts` сверяет с фронтом; результат — в `/api/ready` и в логе при старте (`instrumentation.ts`).
  Новый кэш-тег → добавить в `cache-tags.ts` **и** `Revalidate::TAGS` (тест `__tests__/lib/contract.test.ts` следит; ищет плагин в `../headless-wp-helper-plugin`, иначе пропускается).
- `/api/health` (liveness) и `/api/ready` (WP + контракт + автомат). Секреты и ротация — `DEPLOY.md`.
- Без «Frontend API user» в настройках плагина все `headless/v1` закрыты (запасного «любой админ» больше нет).
- Ночной CI `.github/workflows/nightly-wp.yml`: wp-env со свежими WP/Woo/WPGraphQL/Yoast → PHPUnit integration,
  контракт REST ≡ GraphQL на живых данных, сборка Next + `/api/ready`.

## Настройки WP, которые учитывает фронт

- **Постоянные ссылки:** структура записей (в т.ч. с датами), префиксы рубрик/меток, база товара WooCommerce —
  из `headless/v1/meta` (`getRouting()`, `src/lib/wp/routing.ts`); proxy переписывает свои URL на внутренние маршруты.
  Константы в `config.ts` — только запасной вариант при недоступном WP. Смена настроек → вебхук сбрасывает кэш.
- **Общие:** название, описание, значок, формат даты/времени, часовой пояс (город или UTC±N), язык (`<html lang>`,
  названия месяцев) — `getSiteSettings()`; даты выводим через `getDateFormatter()` (PHP-формат → `wp-date.ts`).
  Даты WP без пояса (`post_date`) — это время сайта, не UTC.
- **Чтение:** главная/страница записей, записей на странице, «не индексировать».

## Поддержка плагинов WP (по нашим сайтам)

- **ACF Flexible Content** — модуль `AcfFlexible`: секции записей/страниц (`headless_sections` / `headlessSections`),
  значения нормализованы (картинки, ссылки, записи, термины). Фронт: `components/flexible/` — реестр «имя макета →
  компонент» (`flexible-sections.tsx`), поля читаются хелперами `fields.ts`. Новый макет = компонент + строка в реестре.
  Демо: страница `/flexible-demo`, группа полей «Page Sections» (hero, text, media_text, cards, faq, cta).
- **Redirection** — модуль `Redirects` (`headless/v1/redirects`): правила «только URL» (редиректы и 404/410) применяет
  proxy фронта первым делом (`lib/routing/redirects.ts`). Условия по входу/роли/referrer не поддерживаются.
- **Disable Comments** — в модуле `Comments`: выключено → нет секции; «показывать существующие» → только чтение.
- **Ручной порядок** (Simple Custom Post Order, Post Types Order, Taxonomy Terms Order) — `Controller/CustomOrder.php`
  переключает запросы фронта на `menu_order` / `term_order`. Simple Taxonomy Ordering работает сам.
- **Relevanssi** — модуль `Search` (`headless/v1/search`): Relevanssi сам выключается на REST, поэтому ищем через
  `relevanssi_do_query()`; без плагина — поиск ядра. GraphQL — флаг запроса `relevanssi`.
- **Свои типы записей и таксономии** (CPT UI, `register_post_type`) — `meta.routing.types/taxonomies`; данные всегда
  через REST `/wp/v2/{rest_base}` (`fetchContentItem/List`, `fetchCustomTerm`). Proxy: `/work` → `/cpt/portfolio/archive/1`,
  `/work/x` → `/cpt/portfolio/item/x`, `/skill/design` → `/cpt-tax/skill/design/page/1` (с проверкой существования).
  Демо: тип «Portfolio» (`/work`), таксономия «Skill» (`/skill`).
- Тестовые страницы: `/gutenberg-blocks` (все блоки ядра), `/flexible-demo` (ACF).
- **Disable Blog** — флаг `blog` в `meta`/`getRouting()`: записи и их архивы → 301 на главную, как в WP.

## Админ-бар на фронте (редактор и выше)

Cookie входа WP на фронт не попадают (другой домен). Плагин (`Support/StaffToken.php`, `Controller/StaffBar.php`)
подписывает короткоживущий токен (HMAC от `REVALIDATE_SECRET`) и добавляет его в «Перейти на сайт» / «Просмотреть».
Фронт: `/api/wp-session` (проверка → httpOnly-cookie), `/api/admin-bar` (ссылка «Редактировать» для текущего пути),
`components/site/admin-bar.tsx` (клиентский, страницы остаются статическими). Токен доступа к данным не даёт.

## Проверки качества

- `npm test` — Vitest (юнит), `npm run e2e` — Playwright (смоук, магазин, вход, axe a11y, 320px) против `npm run dev` на :3000;
  тестовый покупатель — `test-accounts.local.json` или `E2E_USER`/`E2E_PASSWORD`.
- CI — `.github/workflows/ci.yml` (tsc, lint, vitest; E2E — при `vars.E2E_ENABLED`).
- `src/lib/env.ts` (zod) проверяет env в `next.config.ts`; `src/instrumentation.ts` — лог серверных ошибок (JSON).
- Плагин — PHPUnit (`~/headless-wp-helper-plugin/tests`, свой CI в репозитории плагина): `composer test` — unit (Brain Monkey, без WP, в CI на PHP 7.4/8.3);
  `WP_LOAD_PATH=…/wp-load.php composer test:integration` — матрица прав REST на настоящем WP (локально — PHP и сокет MySQL от Local,
  как в обёртке wp-cli). Тестовые пользователи создаются и удаляются самим тестом.
- Плагин: `phpcs.xml.dist` (WPCS 3, 0 замечаний), `.distignore` — что не кладём в zip; Plugin Check — чисто.

## Полезное для проверок

- WordPress Playground CLI для локальной проверки PHP: `npx @wp-playground/cli@latest server --mount=<host>:<vfs> --blueprint=...`
  (с активным WPS Hide Login шаг `activateTheme` надо ставить ДО установки плагина).
- Встроенный браузер/скриншоты — для проверки UI на http://localhost:3000.
