import {
  CloudAlertIcon,
  LockKeyholeIcon,
  SearchXIcon,
  ServerCrashIcon,
  TriangleAlertIcon,
  WifiOffIcon,
  type LucideIcon,
} from "lucide-react";

import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { getErrorKind, type WpErrorInfo, type WpErrorKind, type WpResult } from "@/lib/wp";

import { RefreshButton } from "./refresh-button";

// Record<WpErrorKind, …> — TS проверит, что для КАЖДОГО типа ошибки есть иконка и подсказка.
// Record<WpErrorKind, …> — TS checks that EVERY error kind has an icon and a hint.
const KIND_UI: Record<WpErrorKind, { icon: LucideIcon; hint: string }> = {
  network: {
    icon: WifiOffIcon,
    hint: "The WordPress site is not responding. Check WP_URL and that the site is reachable.",
  },
  auth: {
    icon: LockKeyholeIcon,
    hint: "Access denied. Check WP_USER / WP_APP_PASSWORD and the user's capabilities in WP.",
  },
  "not-found": {
    icon: SearchXIcon,
    hint: "Endpoint not found: activate the dk-headless plugin in WordPress and enable the module in Settings → Headless.",
  },
  server: {
    icon: ServerCrashIcon,
    hint: "WordPress returned a server error. Check debug.log on the WP side.",
  },
  unknown: {
    icon: TriangleAlertIcon,
    hint: "Unexpected response. See the terminal running npm run dev for details.",
  },
};

type FailedResult = Extract<WpResult<unknown>, { ok: false }>;

interface WpDataAlertProps {
  /** Любые результаты из @/lib/wp; успешные просто игнорируются. / Any results from @/lib/wp; successful ones are simply ignored. */
  results: WpResult<unknown>[];
  title?: string;
  className?: string;
}

/**
 * Красивая плашка «данные не загрузились».
 * dev — подробный разбор по каждой ошибке; production — короткий вежливый текст.
 *
 * A nice "data failed to load" banner.
 * dev — a detailed breakdown of each error; production — a short polite message.
 */
export function WpDataAlert({
  results,
  title = "Could not load data from WordPress",
  className,
}: WpDataAlertProps) {
  const failed = results.filter((r): r is FailedResult => !r.ok);
  if (failed.length === 0) return null;

  // Одна и та же ошибка могла прийти из хедера и футера — убираем дубли по label.
  // The same error may come from both header and footer — dedupe by label.
  const errors = [...new Map(failed.map(({ error }) => [error.label, error])).values()];
  const isDev = process.env.NODE_ENV !== "production";

  // Все ошибки одного типа → его иконка; разные типы → общая «облако с !».
  // All errors of one kind → its icon; mixed kinds → a generic "cloud with !".
  const kinds = new Set(errors.map(getErrorKind));
  // Одна причина у всех ошибок → одна подсказка внизу, а не в каждой строке.
  // One cause for all errors → one hint at the bottom instead of one per row.
  const sharedKind = kinds.size === 1 ? [...kinds][0] : undefined;
  const MainIcon = sharedKind ? KIND_UI[sharedKind].icon : CloudAlertIcon;

  return (
    <Alert className={cn("border-amber-500/40 bg-amber-50 text-amber-950 dark:bg-amber-950/30 dark:text-amber-100", className)}>
      <MainIcon className="text-amber-600 dark:text-amber-400" />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription className="text-amber-900/80 dark:text-amber-100/80">
        {isDev ? (
          <>
            <ul className="mt-2 grid gap-2">
              {errors.map((error) => (
                <ErrorRow key={error.label} error={error} showHint={!sharedKind} />
              ))}
            </ul>
            {sharedKind && <p className="mt-3 text-xs font-medium">{KIND_UI[sharedKind].hint}</p>}
          </>
        ) : (
          <p>Some content is temporarily unavailable. Please try refreshing the page a little later.</p>
        )}
      </AlertDescription>
      <AlertAction>
        <RefreshButton />
      </AlertAction>
    </Alert>
  );
}

function ErrorRow({ error, showHint }: { error: WpErrorInfo; showHint: boolean }) {
  const { icon: Icon, hint } = KIND_UI[getErrorKind(error)];

  return (
    <li className="flex gap-2">
      <Icon className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
      <div className="grid gap-0.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-medium text-amber-950 dark:text-amber-50">{error.label}</span>
          <Badge variant="outline" className="border-amber-500/40 font-mono">
            {error.status ?? "no response"}
          </Badge>
          <Badge variant="outline" className="border-amber-500/40">
            {error.api === "rest" ? "REST" : "GraphQL"}
          </Badge>
        </div>
        {error.endpoint && <code className="text-xs break-all opacity-80">{error.endpoint}</code>}
        {showHint && <span className="text-xs">{hint}</span>}
      </div>
    </li>
  );
}
