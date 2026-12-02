import type { WpApi } from "./types";

/**
 * Своя ошибка с подробностями. Наследуемся от Error, чтобы работали
 * stack trace и `instanceof WpRequestError`.
 *
 * Custom error with details. Extends Error so that the stack trace
 * and `instanceof WpRequestError` work.
 */
export class WpRequestError extends Error {
  override readonly name = "WpRequestError";
  readonly api: WpApi;
  readonly endpoint: string;
  readonly status?: number;

  constructor(
    message: string,
    details: { api: WpApi; endpoint: string; status?: number },
  ) {
    super(message);
    this.api = details.api;
    this.endpoint = details.endpoint;
    this.status = details.status;
  }
}

/**
 * Простой объект без методов — его можно передавать в клиентские компоненты.
 *
 * A plain object without methods — safe to pass to client components
 * (props crossing the server → client boundary must be serializable).
 */
export interface WpErrorInfo {
  api: WpApi;
  /** Что именно не загрузилось — человеческим языком: «Меню «primary»». / What failed to load, in plain words: "Menu 'primary'". */
  label: string;
  message: string;
  endpoint?: string;
  status?: number;
}

/**
 * Discriminated union («размеченное объединение»): по полю `ok` TS понимает,
 * какой вариант перед ним. После `if (!result.ok)` внутри доступно `result.error`.
 *
 * `data` есть в обоих вариантах: при ошибке там безопасный fallback
 * (пустое меню, дефолтные настройки) — компонент рендерится как обычно.
 *
 * Discriminated union: TS uses the `ok` field to tell which variant it has.
 * After `if (!result.ok)`, `result.error` is available inside.
 *
 * `data` exists in both variants: on error it holds a safe fallback
 * (empty menu, default settings) — the component renders as usual.
 */
export type WpResult<T> =
  { ok: true; data: T } | { ok: false; data: T; error: WpErrorInfo };

export function toErrorInfo(
  err: unknown,
  api: WpApi,
  label: string,
): WpErrorInfo {
  if (err instanceof WpRequestError) {
    return {
      api: err.api,
      label,
      message: err.message,
      endpoint: err.endpoint,
      status: err.status,
    };
  }
  // fetch падает с TypeError при проблемах сети/DNS/TLS
  // fetch throws a TypeError on network/DNS/TLS problems
  if (err instanceof Error) return { api, label, message: err.message };
  return { api, label, message: String(err) };
}

/** Тип ошибки — от него зависят иконка и подсказка в UI. / Error kind — drives the icon and hint in the UI. */
export type WpErrorKind =
  "network" | "auth" | "not-found" | "server" | "unknown";

export function getErrorKind(error: WpErrorInfo): WpErrorKind {
  const { status } = error;
  if (status === undefined)
    return error.message.includes("fetch failed") ? "network" : "unknown";
  if (status === 401 || status === 403) return "auth";
  if (status === 404) return "not-found";
  if (status >= 500) return "server";
  return "unknown";
}
