import Form from "next/form";
import { SearchIcon } from "lucide-react";
import { useId } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Форма поиска — аналог get_search_form().
 * next/form: обычная <form method="get">, но переход на /search?s=… делается
 * клиентской навигацией (без полной перезагрузки), а без JS — работает как обычная форма.
 * Серверный компонент: своего состояния нет, value хранит сам <input>.
 *
 * size: "sm" — компактная (шапка, сайдбар), "lg" — крупная «героическая» (вверху блога).
 *
 * Search form — the equivalent of get_search_form().
 * next/form: a regular <form method="get">, but going to /search?s=… is done via
 * client-side navigation (no full reload), and without JS it works as a normal form.
 * Server component: it has no state of its own, the value is kept by the <input> itself.
 *
 * size: "sm" — compact (header, sidebar), "lg" — large "hero" one (at the top of the blog).
 */
export function SearchForm({
  defaultValue,
  autoFocus,
  size = "sm",
  placeholder = "Search…",
  className,
}: {
  defaultValue?: string;
  autoFocus?: boolean;
  size?: "sm" | "lg";
  placeholder?: string;
  className?: string;
}) {
  // useId — уникальный id для связки label↔input: форм на странице может быть несколько.
  // useId — a unique id to link label↔input: there may be several forms on a page.
  const id = useId();

  if (size === "lg") {
    return (
      <Form
        action="/search"
        role="search"
        className={cn(
          // focus-within — подсветка всей «капсулы», когда фокус в поле внутри.
          // focus-within — highlights the whole "pill" when the field inside has focus.
          "flex items-center gap-2 rounded-full border bg-background p-1.5 pl-5 shadow-sm transition",
          "focus-within:border-primary/50 focus-within:ring-4 focus-within:ring-primary/10",
          className,
        )}
      >
        <SearchIcon className="size-5 shrink-0 text-muted-foreground" aria-hidden />
        <label htmlFor={id} className="sr-only">
          Search posts
        </label>
        <input
          id={id}
          name="s"
          type="search"
          required
          defaultValue={defaultValue}
          autoFocus={autoFocus}
          placeholder={placeholder}
          className="h-10 w-full min-w-0 bg-transparent text-base outline-none placeholder:text-muted-foreground"
        />
        <Button type="submit" size="lg" variant="cta" className="rounded-full px-5">
          Search
        </Button>
      </Form>
    );
  }

  return (
    <Form action="/search" role="search" className={cn("flex gap-2", className)}>
      <label htmlFor={id} className="sr-only">
        Search the site
      </label>
      <input
        id={id}
        name="s"
        type="search"
        required
        defaultValue={defaultValue}
        autoFocus={autoFocus}
        placeholder={placeholder}
        className="h-9 w-full min-w-0 rounded-md border bg-transparent px-3 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
      />
      <Button type="submit" size="icon" variant="outline" aria-label="Search">
        <SearchIcon />
      </Button>
    </Form>
  );
}
