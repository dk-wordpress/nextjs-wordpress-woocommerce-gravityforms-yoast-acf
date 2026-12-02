"use client";

import { RotateCwIcon, ServerCrashIcon } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface ErrorScreenProps {
  error: unknown;
  retry: () => void;
}

/**
 * Общий экран ошибки для app/error.tsx и app/global-error.tsx.
 *
 * Shared error screen for app/error.tsx and app/global-error.tsx.
 */
export function ErrorScreen({ error, retry }: ErrorScreenProps) {
  // error: unknown — TS заставляет сначала проверить тип, прежде чем читать поля.
  // error: unknown — TS forces you to check the type before reading its fields.
  const digest =
    error instanceof Error && "digest" in error && typeof error.digest === "string"
      ? error.digest
      : undefined;
  const message = error instanceof Error ? error.message : String(error);
  const isDev = process.env.NODE_ENV !== "production";

  return (
    <div className="flex flex-1 items-center justify-center p-8">
      <Card className="w-full max-w-md">
        <CardHeader>
          <ServerCrashIcon className="mb-2 size-8 text-destructive" />
          <CardTitle>Something went wrong</CardTitle>
          <CardDescription>
            The page could not be loaded. The content server may be temporarily unavailable.
          </CardDescription>
        </CardHeader>
        {(isDev || digest) && (
          <CardContent>
            <pre className="overflow-x-auto rounded-md bg-muted p-3 text-xs text-muted-foreground">
              {isDev ? message : `Error code: ${digest}`}
            </pre>
          </CardContent>
        )}
        <CardFooter className="gap-2">
          <Button variant="cta" onClick={() => retry()}>
            <RotateCwIcon data-icon="inline-start" />
            Try again
          </Button>
          <Button variant="outline" nativeButton={false} render={<Link href="/" />}>
            Go to homepage
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
