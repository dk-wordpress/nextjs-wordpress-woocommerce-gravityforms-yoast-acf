import type { WpImage } from "@/lib/wp";

/**
 * Безопасное чтение полей секции. Данные приходят из ACF (их настраивает редактор), поэтому типы не гарантированы:
 * хелперы возвращают значение нужного типа или null — компонент просто не рисует пустое поле.
 *
 * Safe reading of section fields. Data comes from ACF (the editor configures it), so types aren't guaranteed:
 * the helpers return a value of the right type or null — the component simply skips an empty field.
 */
export type Data = Record<string, unknown>;

export const str = (d: Data, key: string): string | null => {
  const v = d[key];
  return typeof v === "string" && v.trim() !== "" ? v : null;
};

export const bool = (d: Data, key: string): boolean => d[key] === true;

export const image = (d: Data, key: string): WpImage | null => {
  const v = d[key] as Partial<WpImage> | null | undefined;
  return v && typeof v === "object" && typeof v.url === "string"
    ? { url: v.url, alt: v.alt ?? "", width: v.width ?? null, height: v.height ?? null }
    : null;
};

/** Поле «Ссылка» ACF: { url, title, target }. / The ACF "Link" field. */
export const link = (d: Data, key: string): { url: string; title: string; external: boolean } | null => {
  const v = d[key] as { url?: unknown; title?: unknown; target?: unknown } | null | undefined;
  if (!v || typeof v.url !== "string" || !v.url) return null;
  return {
    url: v.url,
    title: typeof v.title === "string" && v.title ? v.title : v.url,
    external: v.target === "_blank" || /^https?:\/\//.test(v.url),
  };
};

/** Связанная запись (post_object): { id, title, url, type }. / A related post. */
export const postRef = (d: Data, key: string): { title: string; url: string; type: string } | null => {
  const v = d[key] as { title?: unknown; url?: unknown; type?: unknown } | null | undefined;
  return v && typeof v.url === "string" && typeof v.title === "string"
    ? { title: v.title, url: v.url, type: typeof v.type === "string" ? v.type : "" }
    : null;
};

export const rows = (d: Data, key: string): Data[] =>
  Array.isArray(d[key]) ? (d[key] as unknown[]).filter((r): r is Data => Boolean(r && typeof r === "object")) : [];
