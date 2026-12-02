"use client"; // Error boundary обязан быть клиентским компонентом / An error boundary must be a client component

import { ErrorScreen } from "@/components/site/error-screen";

// Ловит непредвиденные ошибки в страницах (page.tsx) и вложенных layout.
// Хедер и футер из корневого layout остаются на месте.
// Catches unexpected errors in pages (page.tsx) and nested layouts.
// The header and footer from the root layout stay in place.
// retry() заново пробует отрендерить сегмент — как React Error Boundary с кнопкой «ещё раз».
// retry() tries to re-render the segment — like a React Error Boundary with a "try again" button.
export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErrorScreen error={error} retry={retry} />;
}
