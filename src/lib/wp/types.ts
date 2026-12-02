// ─────────────────────────────────────────────────────────────
// Доменные типы — то, с чем работают наши компоненты.
// Они НЕ зависят от того, откуда пришли данные (REST или GraphQL).
// Каждая реализация (rest.ts / graphql.ts) обязана привести
// свой «сырой» ответ к этим типам.
//
// Domain types — what our components work with.
// They do NOT depend on where the data came from (REST or GraphQL).
// Each implementation (rest.ts / graphql.ts) must map
// its "raw" response to these types.
// ─────────────────────────────────────────────────────────────

/** Union-тип: переменная может быть только одной из этих строк. / Union type: the variable can only be one of these strings. */
export type WpApi = "rest" | "graphql";

/**
 * Локации меню (register_nav_menus): тема Twenty Twenty + локации плагина dk-headless.
 * Какую где показывать — в src/config/menus.ts.
 *
 * Menu locations (register_nav_menus): Twenty Twenty theme + dk-headless plugin locations.
 * Which one goes where — see src/config/menus.ts.
 */
export type MenuLocation =
  // Twenty Twenty
  | "primary"
  | "expanded"
  | "mobile"
  | "footer"
  | "social"
  // плагин dk-headless (Settings → Headless → «Register menu locations»)
  // dk-headless plugin (Settings → Headless → "Register menu locations")
  | "header_menu"
  | "header_menu_mobile"
  | "footer_menu";

export interface SiteSettings {
  /** «Название сайта» (Настройки → Общие → blogname). / "Site Title" (Settings → General → blogname). */
  title: string;
  /** «Краткое описание», tagline (blogdescription). / "Tagline" (blogdescription). */
  description: string;
  url: string;
  /**
   * «Значок сайта» (Внешний вид → Настроить → Свойства сайта).
   * `string | null` вместо `iconUrl?: string`: поле есть всегда,
   * а null явно говорит «в WP значок не задан».
   *
   * "Site Icon" (Appearance → Customize → Site Identity).
   * `string | null` instead of `iconUrl?: string`: the field is always present,
   * and null explicitly says "no icon set in WP".
   */
  iconUrl: string | null;
  /** «Формат даты» — PHP-формат, как в WP: "F j, Y". / "Date Format" — a PHP format as in WP. */
  dateFormat: string;
  /** «Формат времени»: "g:i a". / "Time Format". */
  timeFormat: string;
  /** «Часовой пояс»: "Europe/Kyiv" или смещение "+02:00". / "Timezone": a city zone or a UTC offset. */
  timeZone: string;
  /** «Язык сайта» в формате BCP 47: "en-US", "uk". / "Site Language" as BCP 47. */
  locale: string;
  /** «Неделя начинается с»: 0 — воскресенье, 1 — понедельник. / "Week Starts On": 0 — Sunday, 1 — Monday. */
  startOfWeek: number;
}

/**
 * Глобальные опции темы — ACF Options Page «Site Options».
 * Аналог get_field('...', 'option') в PHP-теме.
 *
 * Global theme options — ACF Options Page "Site Options".
 * Same as get_field('...', 'option') in a PHP theme.
 */
export interface ThemeOptions {
  /** HTML из WYSIWYG-поля footer_copyright_text; null — не заполнено. / HTML from the footer_copyright_text WYSIWYG field; null — empty. */
  footerCopyright: string | null;
}

/**
 * Настройки → Чтение (options-reading.php).
 * RSS-опции (posts_per_rss, rss_use_excerpt) сюда не входят — у фронта пока нет фида.
 *
 * Settings → Reading (options-reading.php).
 * RSS options (posts_per_rss, rss_use_excerpt) aren't included — the frontend has no feed yet.
 */
export interface ReadingSettings {
  /** «Your homepage displays»: последние записи или статическая страница. / "Your homepage displays": latest posts or a static page. */
  showOnFront: "posts" | "page";
  /** ID страницы для главной (только при showOnFront = "page"). / Homepage page ID (only when showOnFront = "page"). */
  pageOnFront: number | null;
  /** ID «страницы записей» — там выводится блог при статической главной. / "Posts page" ID — where the blog is shown with a static homepage. */
  pageForPosts: number | null;
  /** «Blog pages show at most». */
  postsPerPage: number;
  /** false — стоит галочка «Попросить поисковые системы не индексировать сайт». / false — "Discourage search engines from indexing this site" is checked. */
  blogPublic: boolean;
}

/** Картинка из медиатеки WP. width/height могут отсутствовать — тогда next/image в режиме fill. / Image from the WP media library. width/height may be missing — then next/image uses fill mode. */
export interface WpImage {
  url: string;
  alt: string;
  width: number | null;
  height: number | null;
}

/**
 * SEO-данные из Yoast, уже приведённые к фронту:
 * ссылки на домен WP заменены на адрес Next-сайта (кроме /wp-content/ — картинки живут в WP).
 *
 * SEO data from Yoast, already adapted for the frontend:
 * links to the WP domain are replaced with the Next site URL (except /wp-content/ — images live on WP).
 */
export interface SeoMeta {
  /** Полный title от Yoast («Запись - Demo»), шаблон layout к нему не применяем. / Full title from Yoast ("Post - Demo"), the layout template isn't applied to it. */
  title: string | null;
  description: string | null;
  /** Путь на фронте ("/about") — абсолютным его сделает metadataBase. / Frontend path ("/about") — metadataBase makes it absolute. */
  canonicalPath: string | null;
  noindex: boolean;
  nofollow: boolean;
  ogTitle: string | null;
  ogDescription: string | null;
  ogType: "article" | "website";
  ogImage: WpImage | null;
  twitterTitle: string | null;
  twitterDescription: string | null;
  /** Картинка для Twitter/X, если в Yoast задана отдельная (иначе берётся og:image). / Twitter/X image if Yoast has a separate one (otherwise og:image is used). */
  twitterImage: string | null;
  /** summary | summary_large_image. */
  twitterCard: string | null;
  /** @аккаунт сайта (Yoast → Социальные профили). / The site's @account (Yoast → Social profiles). */
  twitterSite: string | null;
  /** og:site_name и og:locale ("ru_RU") — из настроек сайта, Yoast их уже собрал. / og:site_name and og:locale ("en_US") — from site settings, Yoast already collected them. */
  siteName: string | null;
  locale: string | null;
  /** article:published_time / modified_time и автор — для записей. / article:published_time / modified_time and author — for posts. */
  publishedTime: string | null;
  modifiedTime: string | null;
  author: string | null;
  /** JSON-LD (schema.org graph) строкой. / JSON-LD (schema.org graph) as a string. */
  schema: string | null;
}

/** Запись в списке (карточка) — без контента, только то, что нужно превью. / Post in a list (card) — no content, only what the preview needs. */
export interface PostSummary {
  id: number;
  slug: string;
  /** «Прилепленная» запись (is_sticky): в ленте идёт первой. / A sticky post (is_sticky): goes first in the feed. */
  sticky: boolean;
  /** Чистый текст — для <title>, alt, aria-label. / Plain text — for <title>, alt, aria-label. */
  title: string;
  /** HTML из WP (the_title): бывает <em>, <sup>… — для вывода на странице. / HTML from WP (the_title): may contain <em>, <sup>… — for on-page output. */
  titleHtml: string;
  /** HTML отрывка для ленты: ручной отрывок, тизер до <!--more--> или автоматический. / Excerpt HTML for the feed: manual excerpt, teaser up to <!--more--> or automatic. */
  excerpt: string;
  /**
   * Откуда отрывок — от этого зависит вывод:
   * manual — поле «Отрывок» (показываем целиком, может содержать HTML);
   * more — контент до <!--more--> (+ ссылка «Продолжить чтение» на #more-ID);
   * auto — WP сам обрезал контент до 55 слов (обрезаем визуально).
   *
   * Where the excerpt comes from — it drives the output:
   * manual — the "Excerpt" field (shown in full, may contain HTML);
   * more — content up to <!--more--> (+ a "Continue reading" link to #more-ID);
   * auto — WP trimmed the content to 55 words itself (we clamp it visually).
   */
  excerptKind: "manual" | "more" | "auto";
  /** ISO-дата публикации. / ISO publish date. */
  date: string;
  /** Путь на фронте из WP-пермалинка (link): "/hello-world". / Frontend path from the WP permalink (link): "/hello-world". */
  href: string;
  image: WpImage | null;
  /** Рубрики и метки записи — как get_the_category() / get_the_tags(). / The post's categories and tags — like get_the_category() / get_the_tags(). */
  categories: TermLink[];
  tags: TermLink[];
  format: PostFormat;
  /** Медиа из контента для image/gallery/video/audio; null — нет или формат другой. / Content media for image/gallery/video/audio; null — none or a different format. */
  media: FormatMedia | null;
  /** Формат link: первая ссылка из контента. / Link format: the first link from the content. */
  linkUrl: string | null;
}

/**
 * Формат записи (Post Formats, add_theme_support('post-formats')).
 * "standard" — формат не задан (как get_post_format() === false).
 *
 * Post format (Post Formats, add_theme_support('post-formats')).
 * "standard" — no format set (like get_post_format() === false).
 * `as const` makes the array readonly with literal types instead of string[].
 */
export const POST_FORMATS = [
  "standard",
  "aside",
  "chat",
  "gallery",
  "link",
  "image",
  "quote",
  "status",
  "video",
  "audio",
] as const;
/** typeof POST_FORMATS[number] — тип-объединение из значений массива: "standard" | "aside" | … / a union type built from the array values: "standard" | "aside" | … */
export type PostFormat = (typeof POST_FORMATS)[number];

/**
 * Медиа для превью записи «медийного» формата, найденное в её контенте —
 * так темы WP показывают в ленте видео/галерею, даже без миниатюры.
 *
 * Preview media for a "media" format post, found in its content —
 * that's how WP themes show video/gallery in the feed even without a thumbnail.
 */
export type FormatMedia =
  | { kind: "images"; images: WpImage[] }
  /** HTML первого <iframe>/<video>/<audio> из контента (WP уже его санитизировал). / HTML of the first <iframe>/<video>/<audio> from the content (WP already sanitized it). */
  | { kind: "embed"; html: string };

/** Ссылка на рубрику/метку. / Category/tag link. */
export interface TermLink {
  id: number;
  name: string;
  /** Путь на фронте из ссылки WP: "/blog/category/markup". / Frontend path from the WP link: "/blog/category/markup". */
  href: string;
}

/** Термин в списке виджета (рубрики, облако меток): плюс число записей и родитель. / Term in a widget list (categories, tag cloud): plus post count and parent. */
export interface TermListItem extends TermLink {
  count: number;
  /** 0 — верхний уровень. / 0 — top level. */
  parentId: number;
}

/** Одиночная запись (single.php). / Single post (single.php). */
export interface WpPost {
  id: number;
  slug: string;
  /** Канонический путь на фронте. / Canonical frontend path. */
  path: string;
  /** Чистый текст — для <title>, alt, aria-label. / Plain text — for <title>, alt, aria-label. */
  title: string;
  /** HTML из WP (the_title): бывает <em>, <sup>… — для вывода на странице. / HTML from WP (the_title): may contain <em>, <sup>… — for on-page output. */
  titleHtml: string;
  /** HTML (the_content). / HTML (the_content). */
  content: string;
  date: string;
  image: WpImage | null;
  format: PostFormat;
  /**
   * Запись защищена паролем (post_password): WP отдаёт пустой контент, пока пароль не введён.
   * A password-protected post (post_password): WP returns empty content until the password is entered.
   */
  protected: boolean;
  seo: SeoMeta;
  /** Секции ACF Flexible Content (пусто, если их нет). / ACF Flexible Content sections (empty if none). */
  sections: FlexibleSection[];
  /** Все рубрики записи — the_category(). / All of the post's categories. */
  categories: TermLink[];
  /** Все метки записи — the_tags(). / All of the post's tags. */
  tags: TermLink[];
}

/**
 * Секция ACF Flexible Content: какой макет (layout) и его поля — как have_rows()/get_row_layout() в PHP.
 * An ACF Flexible Content section: which layout and its fields — like have_rows()/get_row_layout() in PHP.
 */
export interface FlexibleSection {
  /** Имя flexible-поля (в группе их может быть несколько). / The flexible field name. */
  field: string;
  layout: string;
  data: Record<string, unknown>;
}

/** Страница WP (post_type = page). / WP page (post_type = page). */
export interface WpPage {
  id: number;
  slug: string;
  /** Канонический путь на фронте: "/about/page-image-alignment" (у главной — "/"). / Canonical frontend path: "/about/page-image-alignment" ("/" for the homepage). */
  path: string;
  /** Чистый текст — для <title>, alt, aria-label. / Plain text — for <title>, alt, aria-label. */
  title: string;
  /** HTML из WP (the_title): бывает <em>, <sup>… — для вывода на странице. / HTML from WP (the_title): may contain <em>, <sup>… — for on-page output. */
  titleHtml: string;
  /** HTML (the_content). / HTML (the_content). */
  content: string;
  image: WpImage | null;
  seo: SeoMeta;
  /** Секции ACF Flexible Content (пусто, если их нет). / ACF Flexible Content sections (empty if none). */
  sections: FlexibleSection[];
}

/** Таксономии записей. Значения — как в WP (register_taxonomy). / Post taxonomies. Values as in WP (register_taxonomy). */
export type Taxonomy = "category" | "post_tag";

/** Рубрика или метка (WP_Term). / Category or tag (WP_Term). */
export interface WpTerm {
  id: number;
  taxonomy: Taxonomy;
  name: string;
  slug: string;
  /** HTML описания (term_description). / Description HTML (term_description). */
  description: string;
  /** Канонический путь на фронте: "/category/parent/child". / Canonical frontend path: "/category/parent/child". */
  path: string;
  /** Сколько записей (count). / Number of posts (count). */
  count: number;
  seo: SeoMeta;
}

/** Автор (пользователь WP) — для архива /blog/author/slug, как author.php. / An author (WP user) — for the /blog/author/slug archive, like author.php. */
export interface WpAuthor {
  id: number;
  name: string;
  slug: string;
  /** «Биографические сведения» из профиля (текст). / "Biographical Info" from the profile (plain text). */
  description: string;
  /** Gravatar 96px (учитывает настройки аватаров). / Gravatar 96px (respects avatar settings). */
  avatar: string | null;
  /** Канонический путь на фронте: "/blog/author/demo". / Canonical frontend path. */
  path: string;
  seo: SeoMeta;
}

/**
 * Фильтр списка записей — как аргументы WP_Query:
 * cat / tag_id / s. Union, а не объект с опциональными полями:
 * одновременно может быть только что-то одно — TS не даст передать и рубрику, и поиск.
 *
 * Post list filter — like WP_Query args:
 * cat / tag_id / s. A union, not an object with optional fields:
 * only one can be set at a time — TS won't let you pass both a category and a search.
 */
export type PostFilter =
  | { kind: "all" }
  | { kind: "category"; id: number }
  | { kind: "post_tag"; id: number }
  | { kind: "search"; query: string }
  // Архив по дате (/blog/2023/01): month/day необязательны. / Date archive: month/day are optional.
  | { kind: "date"; year: number; month?: number; day?: number }
  // Записи автора (WP_Query author=ID). / Posts by an author (WP_Query author=ID).
  | { kind: "author"; id: number }
  // Только прилепленные записи (для начала главной ленты). / Only sticky posts (for the top of the main feed).
  | { kind: "sticky" };

/**
 * Что лежит по адресу — как WP разбирает URL: сначала страница (с учётом иерархии), потом запись.
 * path — канонический путь объекта; если не совпал с запрошенным → 308 (как redirect_canonical).
 *
 * What lives at a URL — how WP parses a URL: page first (respecting hierarchy), then post.
 * path is the object's canonical path; if it differs from the requested one → 308 (like redirect_canonical).
 */
export interface PathTarget {
  type: "page" | "post";
  id: number;
  path: string;
}

/**
 * Одна страница списка записей + сколько их всего (для пагинации «1 2 3 … 10»,
 * как paginate_links). REST берёт total из заголовка X-WP-TotalPages, GraphQL считает сам.
 *
 * One page of the post list + the total count (for "1 2 3 … 10" pagination,
 * like paginate_links). REST takes the total from the X-WP-TotalPages header, GraphQL computes it.
 */
export interface PostList {
  posts: PostSummary[];
  page: number;
  totalPages: number;
  hasNextPage: boolean;
}

/** Пункт меню уже в виде дерева — так его удобно рендерить. / Menu item already as a tree — convenient to render. */
export interface MenuItem {
  id: number;
  label: string;
  /** Для внутренних ссылок — путь вида "/about", для внешних — полный URL. / Internal links — a path like "/about", external — a full URL. */
  href: string;
  external: boolean;
  target?: string;
  children: MenuItem[];
}

/**
 * Плоский пункт меню — общий «промежуточный» формат.
 * И REST, и GraphQL отдают меню плоским списком с parent-id,
 * поэтому обе реализации сначала приводят данные к этому виду,
 * а дерево строит одна общая функция buildMenuTree().
 *
 * Flat menu item — a shared "intermediate" format.
 * Both REST and GraphQL return menus as a flat list with parent ids,
 * so both implementations first map data to this shape,
 * and a single shared function buildMenuTree() builds the tree.
 */
export interface FlatMenuItem {
  id: number;
  parentId: number;
  order: number;
  label: string;
  url: string | null;
  target?: string | null;
}

// ── Комментарии (Настройки → Обсуждение) ─────────────────────
// ── Comments (Settings → Discussion) ─────────────────────

/** Опции обсуждения, которые влияют на фронт. Логику (закрытие старых записей и т.п.) считает WP. / Discussion options that affect the frontend. WP computes the logic (closing old posts etc.). */
export interface DiscussionSettings {
  /** «Автор комментария должен указать имя и e-mail». / "Comment author must fill out name and email". */
  requireNameEmail: boolean;
  /** «Пользователи должны быть зарегистрированы и авторизованы». / "Users must be registered and logged in to comment". */
  registration: boolean;
  /** «Разрешить древовидные комментарии». / "Enable threaded (nested) comments". */
  threaded: boolean;
  /** Глубина вложенности (1 — без веток). / Nesting depth (1 — no threads). */
  maxDepth: number;
  showAvatars: boolean;
  /** Показывать галочку «Сохранить имя, e-mail и сайт…». / Show the "Save my name, email, and website…" checkbox. */
  cookiesOptIn: boolean;
  /** wp-login.php с возвратом на запись — для режима «только для зарегистрированных». / wp-login.php redirecting back to the post — for "registered users only" mode. */
  loginUrl: string;
  /** Отзывы о товаре (WooCommerce → Настройки → Товары): звёзды включены / обязательны. / Product reviews (WooCommerce → Settings → Products): star ratings enabled / required. */
  reviewRatingEnabled: boolean;
  reviewRatingRequired: boolean;
  /** «Оставлять отзывы могут только подтверждённые покупатели» — гостю форму не показываем. / "Reviews can only be left by verified owners" — guests don't see the form. */
  reviewVerifiedOnly: boolean;
}

/** Комментарий в плоском списке — уже в порядке вывода, depth считает WP (как Walker_Comment). / Comment in a flat list — already in display order, depth computed by WP (like Walker_Comment). */
export interface WpComment {
  id: number;
  parentId: number;
  /** 1 — верхний уровень; не больше maxDepth. / 1 — top level; at most maxDepth. */
  depth: number;
  author: string;
  authorUrl: string | null;
  date: string;
  /** HTML после фильтров comment_text (wpautop, kses…). / HTML after comment_text filters (wpautop, kses…). */
  content: string;
  avatar: string | null;
}

/** Одна страница обсуждения записи — аналог comments_template(). / One page of a post's discussion — like comments_template(). */
export interface CommentThread {
  /** comments_open(): учитывает статус записи и «закрывать через N дней». / comments_open(): accounts for post status and "close after N days". */
  open: boolean;
  /** Всего одобренных комментариев. / Total approved comments. */
  count: number;
  page: number;
  totalPages: number;
  settings: DiscussionSettings;
  comments: WpComment[];
}

/** Данные формы комментария — как поля wp-comments-post.php. / Comment form data — like wp-comments-post.php fields. */
export interface CommentInput {
  postId: number;
  parentId: number;
  author: string;
  email: string;
  url: string;
  content: string;
  /** IP и User-Agent посетителя — нужны WP для защиты от флуда и спама. / Visitor IP and User-Agent — WP needs them for flood and spam protection. */
  authorIp: string;
  userAgent: string;
  /** Оценка 1–5 — только для отзыва о товаре. / Rating 1–5 — product reviews only. */
  rating?: number;
}

/** approved: false — комментарий ушёл на модерацию. / approved: false — the comment is awaiting moderation. */
export interface CommentSubmitResult {
  id: number;
  approved: boolean;
}

/**
 * Контракт источника данных. Обе реализации должны его соблюдать —
 * TypeScript не даст собрать проект, если в одной из них чего-то не хватает.
 * Добавляем новый метод сюда → компилятор сам покажет, где его дописать.
 *
 * Data source contract. Both implementations must satisfy it —
 * TypeScript won't build the project if one of them is missing something.
 * Add a new method here → the compiler shows you where to implement it.
 * (Like a PHP interface: `class Rest implements WpSource`.)
 */
export interface WpSource {
  readonly name: WpApi;
  getSiteSettings(): Promise<SiteSettings>;
  getMenu(location: MenuLocation): Promise<MenuItem[]>;
  getThemeOptions(): Promise<ThemeOptions>;
  getReadingSettings(): Promise<ReadingSettings>;
  getPosts(args: {
    page: number;
    perPage: number;
    filter: PostFilter;
  }): Promise<PostList>;
  /** null — страницы нет (или не опубликована). / null — no such page (or not published). */
  /** null — страницы нет (или не опубликована). path — "about/team", без слэшей по краям. / null — no such page (or not published). path — "about/team", no leading/trailing slashes. */
  getPage(by: { id: number } | { path: string }): Promise<WpPage | null>;
  getPost(path: string): Promise<WpPost | null>;
  /** path — часть URL после префикса таксономии: "parent/child". / path — the URL part after the taxonomy prefix: "parent/child". */
  getTerm(taxonomy: Taxonomy, path: string): Promise<WpTerm | null>;
  /** null — нет такого автора (или у него нет опубликованных записей). / null — no such author (or no published posts). */
  getAuthor(slug: string): Promise<WpAuthor | null>;
  /** Непустые термины таксономии (до 100) — для виджетов «Рубрики» и «Облако меток». / Non-empty taxonomy terms (up to 100) — for the "Categories" and "Tag Cloud" widgets. */
  getTerms(taxonomy: Taxonomy): Promise<TermListItem[]>;

  /** page = 0 → страница по умолчанию («newest»/«oldest» из настроек). null — записи нет. / page = 0 → default page ("newest"/"oldest" from settings). null — no such post. */
  getComments(postId: number, page: number): Promise<CommentThread | null>;
  /** Ошибку валидации WP (закрыто, дубль, флуд, нет e-mail…) бросает как WpRequestError. / Throws WP validation errors (closed, duplicate, flood, missing email…) as WpRequestError. */
  submitComment(input: CommentInput): Promise<CommentSubmitResult>;

  // ── Лёгкие проверки для Proxy (без контента) ──
  // ── Light checks for the Proxy (no content) ──
  /** null — по такому пути ничего не опубликовано. / null — nothing published at this path. */
  resolvePath(path: string): Promise<PathTarget | null>;
  /** Есть ли N-я страница в списке записей. / Whether page N of the post list exists. */
  postsPageExists(
    page: number,
    perPage: number,
    filter: PostFilter,
  ): Promise<boolean>;
}
