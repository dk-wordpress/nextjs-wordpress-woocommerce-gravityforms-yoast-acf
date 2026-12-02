"use client";

import { FileTextIcon, LoaderCircleIcon, NewspaperIcon, SearchIcon, ShoppingBagIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";

import { cn } from "@/lib/utils";

/**
 * Поиск в шапке с подсказками по мере ввода (как живой поиск в темах WP / WooCommerce Product Search).
 * Combobox по WAI-ARIA: стрелки ↑/↓ выбирают, Enter открывает, Escape закрывает; без выбора Enter → /search.
 * Запросы — с задержкой 250 мс (debounce) и отменой устаревших (AbortController): печатая «hello»,
 * пользователь не отправляет пять запросов, и ответ на «hel» не перебьёт ответ на «hello».
 *
 * Header search with as-you-type suggestions (like live search in WP themes / WooCommerce Product Search).
 * A WAI-ARIA combobox: ↑/↓ select, Enter opens, Escape closes; Enter with nothing selected → /search.
 * Requests are debounced by 250 ms and stale ones are aborted (AbortController): typing "hello"
 * doesn't send five requests, and the answer for "hel" can't overwrite the one for "hello".
 */
interface Item {
  id: number;
  title: string;
  href: string;
  image: string | null;
  type: "Post" | "Page" | "Product";
}

const ICON = { Post: NewspaperIcon, Page: FileTextIcon, Product: ShoppingBagIcon };

export function HeaderSearch({ className }: { className?: string }) {
  const id = useId();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [loading, setLoading] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true);
      fetch(`/api/search-suggest?q=${encodeURIComponent(term)}`, { signal: controller.signal })
        .then((r) => r.json() as Promise<{ items: Item[] }>)
        .then((d) => {
          setItems(d.items);
          setActive(-1);
          setOpen(true);
        })
        .catch(() => {})
        .finally(() => setLoading(false));
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q]);

  // Клик вне поиска закрывает список. / A click outside closes the list.
  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const go = (href: string) => {
    setOpen(false);
    router.push(href);
  };
  const showList = open && q.trim().length >= 2;
  const allHref = `/search?s=${encodeURIComponent(q.trim())}`;

  return (
    <div ref={boxRef} className={cn("relative", className)}>
      <form
        role="search"
        action="/search"
        onSubmit={(e) => {
          e.preventDefault();
          if (active >= 0 && items[active]) go(items[active].href);
          else if (q.trim()) go(allHref);
        }}
        className="flex h-9 w-full items-center gap-2 rounded-md border bg-transparent px-2.5 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 dark:bg-input/30"
      >
        <label htmlFor={id} className="sr-only">
          Search the site
        </label>
        {loading ? (
          <LoaderCircleIcon className="size-4 shrink-0 animate-spin text-muted-foreground" aria-hidden />
        ) : (
          <SearchIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        )}
        <input
          id={id}
          name="s"
          type="search"
          role="combobox"
          aria-expanded={showList}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? `${id}-opt-${active}` : undefined}
          autoComplete="off"
          placeholder="Search…"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            if (e.target.value.trim().length < 2) setItems([]);
          }}
          onFocus={() => items.length && setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setOpen(true);
              setActive((a) => Math.min(a + 1, items.length - 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => Math.max(a - 1, -1));
            } else if (e.key === "Escape") {
              setOpen(false);
            }
          }}
          className="h-full w-full min-w-0 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
        />
      </form>

      {showList && (
        <div className="absolute top-full right-0 z-50 mt-2 w-80 overflow-hidden rounded-xl border bg-popover text-popover-foreground shadow-xl">
          {items.length === 0 && !loading ? (
            <p className="px-4 py-3 text-sm text-muted-foreground">No results for “{q.trim()}”.</p>
          ) : (
            <ul id={`${id}-list`} role="listbox" aria-label="Search suggestions" className="max-h-96 overflow-y-auto py-1">
              {items.map((item, i) => {
                const Icon = ICON[item.type];
                return (
                  <li key={item.id} id={`${id}-opt-${i}`} role="option" aria-selected={i === active}>
                    <Link
                      href={item.href}
                      onClick={() => setOpen(false)}
                      onMouseEnter={() => setActive(i)}
                      className={cn("flex items-center gap-3 px-3 py-2 text-sm", i === active && "bg-accent text-accent-foreground")}
                    >
                      {item.image ? (
                        // Миниатюра из WP — маленькая, next/image тут не нужен. / A tiny WP thumbnail — next/image isn't needed.
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={item.image} alt="" width={32} height={32} className="size-8 shrink-0 rounded object-cover" />
                      ) : (
                        <span className="grid size-8 shrink-0 place-items-center rounded bg-muted">
                          <Icon className="size-4 text-muted-foreground" aria-hidden />
                        </span>
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{item.title}</span>
                        <span className="text-xs text-muted-foreground">{item.type}</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
          <Link
            href={allHref}
            onClick={() => setOpen(false)}
            className="block border-t px-4 py-2.5 text-sm font-medium text-primary hover:bg-accent"
          >
            See all results for “{q.trim()}” →
          </Link>
        </div>
      )}
    </div>
  );
}
