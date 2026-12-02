"use client";

import { Turnstile, type TurnstileInstance } from "@marsidev/react-turnstile";
import { useTheme } from "next-themes";
import { useEffect, useRef, useSyncExternalStore } from "react";

/**
 * Виджет Cloudflare Turnstile для <form>. Сам добавляет скрытое поле `cf-turnstile-response`,
 * которое Server Action проверяет через verifyTurnstile(). Без site key ничего не рендерит.
 * resetKey: меняется после каждой отправки (state из useActionState) — токен одноразовый,
 * поэтому после ошибки нужен новый.
 *
 * Cloudflare Turnstile widget for a <form>. It adds the hidden `cf-turnstile-response` field
 * that the Server Action checks with verifyTurnstile(). Renders nothing without a site key.
 * resetKey: changes after every submit (state from useActionState) — tokens are single-use,
 * so after an error a fresh one is needed.
 */
const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

// Виджет «flexible» не уже 300px — на телефонах ≤ 360px внутри карточки он вылезает за экран,
// там берём компактный (150px). useSyncExternalStore — подписка на media query без useEffect.
// The "flexible" widget is at least 300px wide — on phones ≤ 360px inside a card it overflows,
// so there we use the compact one (150px). useSyncExternalStore subscribes to a media query without useEffect.
const NARROW = "(max-width: 360px)";
const subscribeNarrow = (cb: () => void) => {
  const mq = window.matchMedia(NARROW);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};

export function TurnstileField({ resetKey }: { resetKey?: unknown }) {
  const narrow = useSyncExternalStore(subscribeNarrow, () => window.matchMedia(NARROW).matches, () => false);
  const ref = useRef<TurnstileInstance>(null);
  const { resolvedTheme } = useTheme();
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    ref.current?.reset();
  }, [resetKey]);

  if (!SITE_KEY) return null;
  return (
    <Turnstile
      key={narrow ? "compact" : "flexible"}
      ref={ref}
      siteKey={SITE_KEY}
      options={{
        theme: resolvedTheme === "light" ? "light" : "dark",
        size: narrow ? "compact" : "flexible",
        // Токен истёк, пока человек заполнял форму, — обновить молча.
        // Token expired while the person was filling in the form — refresh silently.
        refreshExpired: "auto",
      }}
    />
  );
}
