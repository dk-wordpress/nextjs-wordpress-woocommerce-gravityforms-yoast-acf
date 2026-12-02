"use client";

import "./globals.css";

import { ErrorScreen } from "@/components/site/error-screen";

// Последний рубеж: ошибка в САМОМ корневом layout.tsx.
// Корневой layout в этот момент не отрендерился, поэтому <html> и <body> — свои.
// Last line of defense: an error in the root layout.tsx ITSELF.
// The root layout didn't render at this point, so <html> and <body> are our own.
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body className="flex min-h-svh flex-col font-sans antialiased">
        <ErrorScreen error={error} retry={retry} />
      </body>
    </html>
  );
}
