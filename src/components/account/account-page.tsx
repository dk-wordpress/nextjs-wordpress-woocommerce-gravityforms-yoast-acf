import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";

import { PageFallback } from "@/components/site/loading-fallback";

/**
 * Общие метаданные: личный кабинет поисковикам не нужен.
 *
 * Shared metadata: search engines don't need the account area.
 */
export const accountMetadata = (title: string): Metadata => ({
  title,
  robots: { index: false, follow: false },
});

/**
 * Обёртка страниц «Моего аккаунта»: заголовок сразу (статический каркас),
 * содержимое — внутри Suspense (читает cookie входа → данные запроса).
 *
 * Wrapper for "My account" pages: the heading renders immediately (static shell),
 * the content goes inside Suspense (reads the login cookie → request-time data).
 */
export function AccountPage({ children }: { children: ReactNode }) {
  return (
    <div className="container mx-auto grid gap-8 px-4 py-8">
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
        My account
      </h1>
      <Suspense fallback={<PageFallback className="px-0" variant="plain" />}>
        {children}
      </Suspense>
    </div>
  );
}
