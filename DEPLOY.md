# Деплой фронта

Три варианта, как у next-wp: **Vercel**, **Railway**, **Docker** (любой VPS). WordPress живёт отдельно —
на нём должен стоять плагин **Headless** ([dk-wordpress/headless-wp-helper-plugin](https://github.com/dk-wordpress/headless-wp-helper-plugin)).

## Переменные окружения

| Переменная | Что это |
|---|---|
| `WP_URL` | адрес WordPress, `https://cms.example.com` |
| `WP_USER`, `WP_APP_PASSWORD` | пользователь WP (роль Subscriber) и его Application Password |
| `WP_API` | `rest` или `graphql` |
| `SITE_URL` | публичный адрес фронта — для canonical, OpenGraph, sitemap |
| `REVALIDATE_SECRET` | секрет вебхука, тот же, что в WP → Настройки → Headless |

Переменные нужны **и при сборке** (`next build` пререндерит страницы из WordPress), **и при запуске**.

## Vercel

1. Импортировать репозиторий, Framework — Next.js, команды по умолчанию.
2. Project → Settings → Environment Variables — переменные из таблицы.
3. В WP → Настройки → Headless: «Frontend URL» = адрес на Vercel, секрет = `REVALIDATE_SECRET`.

## Railway

`railway.json` уже в репозитории (сборка Railpack: `npm run build`, запуск `npm start`, healthcheck `/api/health`).
New Project → Deploy from GitHub → Variables — переменные из таблицы. Дальше как в Vercel, шаг 3.

## Docker (VPS, свой сервер)

```bash
docker compose up --build -d
```

- Сборка: `Dockerfile` (multi-stage, `output: "standalone"`, запуск не от root).
- `.env.local` попадает в сборку как BuildKit-секрет — в слои образа пароль **не** записывается.
- Кэш Next (`.next/cache`) — в volume `next-cache`, переживает перезапуск контейнера.
- Перед контейнером — любой reverse proxy с HTTPS (Caddy, nginx, Traefik).

Без compose:

```bash
docker build --secret id=env,src=.env.local -t headless-front .
docker run -d -p 3000:3000 --env-file .env.local -v next-cache:/app/.next/cache headless-front
```

> Один контейнер — один кэш. Если запускать несколько копий за балансировщиком, вебхук сбросит
> кэш только в той, куда попал запрос: нужен общий `cacheHandler` (Redis и т.п.).

## Секреты и их ротация

Секретов три, все — только на сервере (env платформы / BuildKit-секрет в Docker), в git и в образ не попадают:

| Секрет | Где | Как сменить без простоя |
|---|---|---|
| `WP_APP_PASSWORD` | WP → Пользователи → API-пользователь → «Пароли приложений» | 1) создать **второй** пароль приложения; 2) прописать его в env фронта и задеплоить; 3) проверить `/api/ready` = 200; 4) отозвать старый пароль в WP. |
| `REVALIDATE_SECRET` | WP → Настройки → Headless (или константа `HEADLESS_REVALIDATE_SECRET`) | 1) сгенерировать новый (≥ 16 символов); 2) задеплоить фронт с ним; 3) сразу сменить в WP. Пока они различаются, вебхуки получают 401 и уходят в повтор (1/5/15 мин) — ничего не теряется. |
| `TURNSTILE_SECRET_KEY` | Cloudflare → Turnstile | В Cloudflare — «Rotate secret»: старый ключ работает ещё 2 часа; за это время задеплоить новый. |

Когда менять: при уходе человека с доступом, при подозрении на утечку (логи, скриншоты env), плановo — раз в полгода.
Доступ фронта к WP — **только** через «Frontend API user» (Настройки → Headless): без него все маршруты `headless/v1` закрыты.
Пароль приложения API-пользователя — ни у кого из админов, только в env фронта.

## Мониторинг

- `GET /api/health` — процесс жив (для healthcheck Docker/Railway, WP не трогает).
- `GET /api/ready` — готовность: WP отвечает, контракт с плагином совпадает (версия API, кэш-теги, базы URL), circuit breaker закрыт.
  503 + список `problems` — повод для алерта (UptimeRobot/Better Stack и т. п.).
- Логи сервера — JSON-строки (`instrumentation.ts`): ошибки рендера с `digest`, таймауты WP с `requestId`.
- Sentry/OpenTelemetry подключаются в `src/instrumentation.ts` (`register()` / `onRequestError`), когда появится DSN.

## После деплоя — проверить

- `https://фронт/robots.txt` — есть строка `Sitemap:`;
- `https://фронт/sitemap_index.xml` — карты Yoast с адресами фронта;
- WP → Настройки → Headless → «Test the connection» — зелёная плашка «Last webhook: OK».
