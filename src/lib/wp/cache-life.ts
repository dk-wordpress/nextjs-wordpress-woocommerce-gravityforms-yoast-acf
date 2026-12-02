// Время жизни кэша данных WP. Отдельный модуль без зависимостей — его импортируют index, gravity-forms и woo.
// WP data cache lifetime. A dependency-free module imported by index, gravity-forms and woo.
/**
 * Успешные данные WP живут долго: свежесть обеспечивает вебхук плагина (правка в WP → revalidateTag сразу),
 * а не таймер. С пресетом "minutes" страница пересобиралась раз в минуту, а при редком трафике (expire 1 ч)
 * посетитель ждал полную сборку с походами в WP. revalidate 1 ч — подстраховка, если вебхук не дошёл.
 * Successful WP data lives long: freshness comes from the plugin webhook (a WP edit → revalidateTag at once),
 * not from a timer. With the "minutes" preset a page was rebuilt every minute, and with low traffic (expire 1 h)
 * a visitor waited for a full build hitting WP. revalidate 1 h is a safety net in case a webhook is lost.
 */
export const CONTENT_CACHE = { stale: 300, revalidate: 3600, expire: 30 * 24 * 3600 };
