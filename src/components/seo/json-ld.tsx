/**
 * Разметка schema.org (JSON-LD) от Yoast — её Google читает для rich results.
 * Next рекомендует выводить её обычным <script> в разметке страницы.
 * Замена "<" на \u003c — защита: строка из WP не сможет закрыть </script> и внедрить HTML.
 *
 * schema.org markup (JSON-LD) from Yoast — Google reads it for rich results.
 * Next recommends outputting it as a regular <script> in the page markup.
 * Replacing "<" with \u003c is a safeguard: a string from WP can't close </script> and inject HTML.
 */
export function JsonLd({ json }: { json: string | null }) {
  if (!json) return null;
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: json.replace(/</g, "\\u003c") }}
    />
  );
}
