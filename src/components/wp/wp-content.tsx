import { cn } from "@/lib/utils";

/**
 * HTML из WordPress (the_content / the_excerpt) как есть.
 * Все стили контента — в src/styles/wp-content.css под классом .wp-content:
 * типографика, классы классического редактора (alignleft, wp-caption, gallery…)
 * и блоков Гутенберга (wp-block-*, alignwide, has-*-font-size…).
 * Это аналог style.css темы + wp-block-library в обычном WP.
 *
 * HTML from WordPress (the_content / the_excerpt) as-is.
 * All content styles live in src/styles/wp-content.css under the .wp-content class:
 * typography, classic editor classes (alignleft, wp-caption, gallery…)
 * and Gutenberg blocks (wp-block-*, alignwide, has-*-font-size…).
 * The equivalent of a theme's style.css + wp-block-library in regular WP.
 * dangerouslySetInnerHTML — React иначе экранирует строку; доверяем HTML, потому что его чистит WP (kses).
 * dangerouslySetInnerHTML — otherwise React escapes the string; we trust the HTML because WP sanitizes it (kses).
 */
export function WpContent({ html, className }: { html: string; className?: string }) {
  return <div className={cn("wp-content", className)} dangerouslySetInnerHTML={{ __html: html }} />;
}

/**
 * Заголовок записи как HTML — аналог the_title(): в WP заголовок может содержать
 * <em>, <b>, <sup> и сущности (&#8220;). Строка уже пропущена через kses/wptexturize в WP.
 * span (а не div) — чтобы класть внутрь <h1>/<a>.
 *
 * Post title as HTML — the equivalent of the_title(): in WP a title may contain
 * <em>, <b>, <sup> and entities (&#8220;). The string has already gone through kses/wptexturize in WP.
 * span (not div) — so it can go inside <h1>/<a>.
 */
export function WpTitle({ html, className }: { html: string; className?: string }) {
  return <span className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}
