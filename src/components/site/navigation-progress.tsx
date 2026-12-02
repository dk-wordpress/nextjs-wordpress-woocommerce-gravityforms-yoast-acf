"use client";

import { LoaderCircleIcon } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";

import { navigationProgress } from "@/lib/navigation-progress";

/**
 * Адрес без #якоря: переход по #comments — не загрузка страницы.
 *
 * URL without the #anchor: jumping to #comments is not a page load.
 */
const withoutHash = (url: URL) => url.pathname + url.search;

/**
 * Плашка «Загрузка…» в правом нижнем углу на время перехода между страницами:
 * записи, страницы, пагинация, фильтры магазина, поиск.
 *
 * Как узнаём о начале перехода (одним слушателем на весь сайт — event delegation):
 *   • клик по внутренней ссылке <a> (next/link рендерит обычный <a>);
 *   • отправка GET-формы на свой сайт (поиск через next/form);
 *   • программный router.push — компоненты сами вызывают navigationProgress.start().
 * Конец — смена URL: App Router меняет адрес, когда новая страница уже показана.
 *
 * A "Loading…" pill in the bottom-right corner while navigating between pages:
 * posts, pages, pagination, shop filters, search.
 *
 * How we detect the start of navigation (one listener for the whole site — event delegation):
 *   • a click on an internal <a> link (next/link renders a plain <a>);
 *   • submitting a GET form to our own site (search via next/form);
 *   • a programmatic router.push — components call navigationProgress.start() themselves.
 * The end is a URL change: App Router updates the address once the new page is shown.
 */
export function NavigationProgress() {
  const pending = useSyncExternalStore(
    navigationProgress.subscribe,
    navigationProgress.isPending,
    () => false, // на сервере перехода нет / there is no navigation on the server
  );
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // URL сменился → переход завершён. Это не setState компонента, а сигнал внешнему store.
  // URL changed → navigation finished. This is not a component setState but a signal to the external store.
  useEffect(() => {
    navigationProgress.done();
  }, [pathname, searchParams]);

  useEffect(() => {
    const current = () => withoutHash(new URL(location.href));

    const onClick = (e: MouseEvent) => {
      // Ctrl/Cmd/Shift-клик, средняя кнопка — открытие в новой вкладке: здесь ничего не грузится.
      // Ctrl/Cmd/Shift-click, middle button — opens in a new tab: nothing loads here.
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = (e.target as Element | null)?.closest?.("a");
      if (!link || !link.href || link.target === "_blank" || link.hasAttribute("download")) return;
      const url = new URL(link.href, location.href);
      // Чужой сайт или тот же адрес (в т.ч. только #якорь) — клиентского перехода не будет.
      // Another site or the same URL (incl. only an #anchor) — there will be no client navigation.
      if (url.origin !== location.origin || withoutHash(url) === current()) return;
      navigationProgress.start();
    };

    const onSubmit = (e: SubmitEvent) => {
      const form = e.target as HTMLFormElement;
      // Только GET-формы на свой сайт (поиск). POST — это Server Actions со своим pending.
      // Only GET forms to our own site (search). POST means Server Actions with their own pending state.
      if (e.defaultPrevented || form.method.toLowerCase() !== "get") return;
      const url = new URL(form.action, location.href);
      if (url.origin === location.origin) navigationProgress.start();
    };

    // capture: true — узнаём о клике раньше, чем кто-то остановит всплытие.
    // capture: true — we learn about the click before anyone stops propagation.
    document.addEventListener("click", onClick, true);
    document.addEventListener("submit", onSubmit, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("submit", onSubmit, true);
    };
  }, []);

  return (
    // role="status" + aria-live: скринридер скажет «Загрузка страницы…».
    // role="status" + aria-live: a screen reader will announce "Loading page…".
    <div role="status" aria-live="polite" className="pointer-events-none fixed right-4 bottom-4 z-50">
      {pending && (
        <div
          className={
            // Появляется с задержкой 150 мс (fill-mode both держит opacity 0 до старта):
            // быстрые переходы проскакивают без «мигания» плашки.
            // Appears with a 150 ms delay (fill-mode both keeps opacity 0 until start):
            // fast navigations slip through without the pill "flashing".
            "flex items-center gap-2 rounded-full border bg-background/90 px-4 py-2 text-sm font-medium shadow-lg backdrop-blur " +
            "animate-in fade-in slide-in-from-bottom-2 fill-mode-both delay-150 duration-300 " +
            "motion-reduce:animate-none"
          }
        >
          <LoaderCircleIcon className="size-4 animate-spin text-primary motion-reduce:animate-none" aria-hidden />
          Loading page…
        </div>
      )}
    </div>
  );
}
