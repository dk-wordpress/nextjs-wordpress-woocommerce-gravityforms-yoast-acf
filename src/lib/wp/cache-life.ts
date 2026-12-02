// Время жизни кэша данных WP. Отдельный модуль без зависимостей — его импортируют index, gravity-forms и woo.
// WP data cache lifetime. A dependency-free module imported by index, gravity-forms and woo.
/**
 * Успешные данные WP живут долго: свежесть обеспечивает вебхук плагина (правка в WP → revalidateTag сразу),
 * а не таймер. С пресетом "minutes" страница пересобиралась раз в минуту, а при редком трафике (expire 1 ч)
 * посетитель ждал полную сборку с походами в WP. Срок — год: данные меняются только по вебхуку (или новым деплоем).
 * Successful WP data lives long: freshness comes from the plugin webhook (a WP edit → revalidateTag at once),
 * not from a timer. With the "minutes" preset a page was rebuilt every minute, and with low traffic (expire 1 h)
 * a visitor waited for a full build hitting WP. Lifetime is a year: data changes only via the webhook (or a new deploy).
 */
const YEAR = 365 * 24 * 3600;
export const CONTENT_CACHE = { stale: 300, revalidate: YEAR, expire: YEAR };
