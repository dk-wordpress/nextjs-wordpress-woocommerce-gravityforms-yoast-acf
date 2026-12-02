/**
 * Глобальное состояние «идёт переход на другую страницу».
 *
 * В App Router нет событий роутера (как routeChangeStart в Pages Router или
 * хуков вроде 'wp_ajax_*'), а useLinkStatus работает только внутри своего <Link>.
 * Поэтому — крошечный внешний store (как мини-Redux без библиотек):
 *   start() — переход начался (клик по ссылке, отправка формы, router.push);
 *   done()  — URL сменился, новая страница на экране.
 * React читает его через useSyncExternalStore (см. NavigationProgress).
 *
 * Файл без "use client" и без React — обычный модуль, его можно вызывать откуда угодно на клиенте.
 *
 * Global "navigating to another page" state.
 *
 * The App Router has no router events (like routeChangeStart in the Pages Router or
 * hooks like 'wp_ajax_*'), and useLinkStatus only works inside its own <Link>.
 * Hence a tiny external store (like a mini Redux without a library):
 *   start() — navigation started (link click, form submit, router.push);
 *   done()  — the URL changed, the new page is on screen.
 * React reads it via useSyncExternalStore (see NavigationProgress).
 *
 * A file without "use client" and without React — a plain module, callable from anywhere on the client.
 */

type Listener = () => void;

/** Идёт переход (клик/submit/router.push), URL ещё не сменился. / Navigation in progress (click/submit/router.push), URL not changed yet. */
let navigating = false;
/** Сколько «держателей» на экране: заглушки <Suspense>, пока догружается контент. / How many "holders" are on screen: <Suspense> fallbacks while content loads. */
let holds = 0;
let pending = false;
let safetyTimer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<Listener>();

/** Индикатор горит, пока идёт переход ИЛИ на экране есть хоть одна заглушка загрузки. / The indicator is on while navigating OR while at least one loading fallback is on screen. */
function update() {
  const value = navigating || holds > 0;
  if (pending === value) return;
  pending = value;
  listeners.forEach((l) => l());
}

function set(value: boolean) {
  navigating = value;
  update();
}

export const navigationProgress = {
  start() {
    set(true);
    // Страховка: если переход отменили (ошибка сети, preventDefault) — не крутимся вечно.
    // Safety net: if navigation was cancelled (network error, preventDefault) — don't spin forever.
    clearTimeout(safetyTimer);
    safetyTimer = setTimeout(() => set(false), 15_000);
  },
  done() {
    clearTimeout(safetyTimer);
    set(false);
  },
  /**
   * «Подержать» индикатор, пока что-то грузится (заглушка Suspense на экране).
   * Возвращает функцию «отпустить» — удобно прямо из useEffect.
   * Нужно потому, что App Router меняет URL, когда готов статический каркас,
   * а динамические части страницы ещё стримятся.
   *
   * "Hold" the indicator while something loads (a Suspense fallback on screen).
   * Returns a "release" function — handy to return straight from useEffect.
   * Needed because the App Router changes the URL once the static shell is ready,
   * while dynamic parts of the page are still streaming.
   */
  hold() {
    holds++;
    update();
    let released = false;
    return () => {
      if (released) return; // StrictMode вызывает эффекты дважды — не уходим в минус / StrictMode runs effects twice — don't go negative
      released = true;
      holds--;
      update();
    };
  },
  subscribe(listener: Listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  /** Снимок для useSyncExternalStore. / Snapshot for useSyncExternalStore. */
  isPending: () => pending,
};
