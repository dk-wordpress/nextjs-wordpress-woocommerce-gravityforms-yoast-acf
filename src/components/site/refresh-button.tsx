"use client";

import { RefreshCwIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * router.refresh() заново рендерит серверные компоненты текущей страницы
 * БЕЗ перезагрузки браузера (состояние клиентских компонентов сохраняется).
 * useTransition даёт флаг isPending — крутим иконку, пока идёт запрос.
 *
 * router.refresh() re-renders the current page's server components
 * WITHOUT a browser reload (client component state is preserved).
 * useTransition provides an isPending flag — we spin the icon while the request runs.
 */
export function RefreshButton({ className }: { className?: string }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  return (
    <Button
      variant="outline"
      size="sm"
      className={className}
      disabled={isPending}
      onClick={() => startTransition(() => router.refresh())}
    >
      <RefreshCwIcon data-icon="inline-start" className={cn(isPending && "animate-spin")} />
      {isPending ? "Refreshing…" : "Refresh"}
    </Button>
  );
}
