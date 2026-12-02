import { cacheLife } from "next/cache";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { MENUS } from "@/config/menus";
import { getActiveApi, getMenu, getSiteSettings, getThemeOptions } from "@/lib/wp";

export async function SiteFooter() {
  const [settingsResult, footerMenuResult, optionsResult] = await Promise.all([
    getSiteSettings(),
    MENUS.footer ? getMenu(MENUS.footer) : null,
    getThemeOptions(),
  ]);
  // Деструктуризация с переименованием: берём .data и называем удобно.
  // Destructuring with renaming: take .data and give it a handy name.
  const { data: settings } = settingsResult;
  const footerMenu = footerMenuResult?.data ?? [];
  const { footerCopyright } = optionsResult.data;
  const api = getActiveApi();

  return (
    <footer className="mt-auto border-t">
      <div className="container mx-auto grid gap-6 px-4 py-8">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div>
            <Link href="/" className="font-semibold hover:underline">
              {settings.title}
            </Link>
            {settings.description && (
              <p className="text-sm text-muted-foreground">{settings.description}</p>
            )}
          </div>

          {footerMenu.length > 0 && (
            <nav>
              <ul className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
                {footerMenu.map((item) => (
                  <li key={item.id}>
                    {item.external ? (
                      <a href={item.href} target="_blank" rel="noopener noreferrer" className="hover:underline">
                        {item.label}
                      </a>
                    ) : (
                      <Link href={item.href} className="hover:underline">
                        {item.label}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </nav>
          )}
        </div>

        <Separator />

        <div className="flex items-center justify-between text-sm text-muted-foreground">
          {footerCopyright ? (
            <CopyrightHtml html={footerCopyright} />
          ) : (
            // Запасной текст: поле в ACF пустое или WP не ответил.
            // Fallback text: the ACF field is empty or WP didn't respond.
            <p>
              © <CurrentYear /> {settings.title}
            </p>
          )}
          {/* Учебная плашка: видно, через какой API пришли данные */}
          {/* Learning badge: shows which API the data came through */}
          <Badge variant="outline">Data: {api === "rest" ? "REST API" : "GraphQL"}</Badge>
        </div>
      </div>
    </footer>
  );
}

/**
 * HTML из WYSIWYG-поля ACF. React экранирует любые строки, поэтому
 * чтобы вставить разметку как есть, нужен dangerouslySetInnerHTML —
 * аналог `echo get_field(...)` без esc_html(). Название специально пугающее:
 * доверяем HTML только потому, что его пишут наши же админы в WP.
 *
 * Плейсхолдер {year} в тексте заменяем на текущий год — чтобы не править
 * копирайт в админке каждый январь. 'use cache' — по той же причине, что в CurrentYear.
 *
 * Классы [&_p]:… и [&_a]:… — arbitrary variants Tailwind: стили для вложенных
 * <p> и <a>, которые мы не контролируем (они пришли из WP).
 *
 * HTML from an ACF WYSIWYG field. React escapes all strings, so
 * to insert markup as-is you need dangerouslySetInnerHTML —
 * the equivalent of `echo get_field(...)` without esc_html(). The name is scary on purpose:
 * we trust this HTML only because our own admins write it in WP.
 *
 * The {year} placeholder in the text is replaced with the current year — so we don't have to edit
 * the copyright in the admin every January. 'use cache' — for the same reason as in CurrentYear.
 *
 * The [&_p]:… and [&_a]:… classes are Tailwind arbitrary variants: styles for nested
 * <p> and <a> we don't control (they come from WP).
 */
async function CopyrightHtml({ html }: { html: string }) {
  "use cache";
  cacheLife("days");
  const withYear = html.replaceAll("{year}", String(new Date().getFullYear()));
  return (
    <div
      className="[&_a]:underline [&_a]:underline-offset-4 [&_a:hover]:text-foreground [&_p]:m-0"
      dangerouslySetInnerHTML={{ __html: withYear }}
    />
  );
}

/**
 * С cacheComponents Next не даёт просто так вызвать new Date() при рендере:
 * непонятно, «заморозить» время при сборке или считать на каждый запрос.
 * 'use cache' явно говорит: результат можно закэшировать (на день — для года хватит).
 *
 * With cacheComponents Next won't let you just call new Date() during render:
 * it's unclear whether to "freeze" the time at build or compute it per request.
 * 'use cache' says explicitly: the result can be cached (for a day — enough for a year).
 */
async function CurrentYear() {
  "use cache";
  cacheLife("days");
  return <>{new Date().getFullYear()}</>;
}
