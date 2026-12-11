import Link from "next/link";
import type { ReactNode } from "react";

import { WpDataAlert } from "@/components/site/wp-data-alert";
import { getTerms, type TermListItem } from "@/lib/wp";

import { SearchForm } from "./search-form";

/**
 * Сайдбар блога — аналог sidebar.php + виджеты «Поиск», «Рубрики», «Облако меток».
 * Серверный компонент: данные берём из кэша (getTerms → 'use cache'), в браузер JS не уходит.
 * Оба списка грузим параллельно — Promise.all, как два независимых WP_Term_Query.
 *
 * Blog sidebar — the equivalent of sidebar.php + the "Search", "Categories", "Tag Cloud" widgets.
 * Server component: data comes from the cache (getTerms → 'use cache'), no JS is sent to the browser.
 * Both lists are loaded in parallel — Promise.all, like two independent WP_Term_Query calls.
 */
export async function BlogSidebar() {
  const [categories, tags] = await Promise.all([getTerms("category"), getTerms("post_tag")]);

  return (
    <aside aria-label="Sidebar" className="grid content-start gap-8">
      <Widget title="Search">
        <SearchForm placeholder="Search the blog…" />
      </Widget>

      <WpDataAlert results={[categories, tags]} title="Widgets failed to load" />

      {categories.data.length > 0 && (
        <Widget title="Categories">
          {/* Рубрик бывает много (на демо 60+) — список с прокруткой, чтобы сайдбар не тянулся на километр. */}
          {/* There can be many categories (60+ on the demo) — a scrollable list so the sidebar doesn't stretch for miles. */}
          <div className="max-h-80 overflow-y-auto overscroll-contain pr-1">
            <CategoryTree items={categories.data} parentId={0} />
          </div>
        </Widget>
      )}

      {tags.data.length > 0 && (
        <Widget title="Tags">
          <TagCloud tags={tags.data} />
        </Widget>
      )}
    </aside>
  );
}

function Widget({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-3">
      <h2 className="text-sm font-semibold tracking-wide text-muted-foreground uppercase">{title}</h2>
      {children}
    </section>
  );
}

/**
 * Рубрики деревом, как wp_list_categories( hierarchical=1, show_count=1 ).
 * Рекурсивный компонент: рисует детей parentId и для каждого — себя же уровнем ниже.
 *
 * Categories as a tree, like wp_list_categories( hierarchical=1, show_count=1 ).
 * Recursive component: renders the children of parentId and, for each, itself one level deeper.
 */
function CategoryTree({ items, parentId }: { items: TermListItem[]; parentId: number }) {
  const level = items.filter((c) => c.parentId === parentId);
  if (level.length === 0) return null;

  return (
    <ul className={parentId === 0 ? "grid gap-0.5" : "mt-0.5 ml-3 grid gap-0.5 border-l pl-3"}>
      {level.map((cat) => (
        <li key={cat.id}>
          <Link prefetch={true}
            href={cat.href}
            className="flex items-center justify-between gap-2 rounded-md px-2 py-1 text-sm transition-colors hover:bg-muted"
          >
            <span className="truncate">{cat.name}</span>
            <span className="shrink-0 rounded-full bg-muted px-1.5 text-xs text-muted-foreground tabular-nums">
              {cat.count}
            </span>
          </Link>
          <CategoryTree items={items} parentId={cat.id} />
        </li>
      ))}
    </ul>
  );
}

/**
 * Облако меток, как wp_tag_cloud(): 45 самых популярных, по алфавиту,
 * размер шрифта линейно от числа записей (smallest → largest).
 *
 * Tag cloud, like wp_tag_cloud(): the 45 most popular, alphabetical,
 * font size scales linearly with the post count (smallest → largest).
 */
const CLOUD_LIMIT = 45;
const SMALLEST = 0.75; // rem
const LARGEST = 1.375; // rem

function TagCloud({ tags }: { tags: TermListItem[] }) {
  // tags уже отсортированы по count desc — берём топ и сортируем по имени.
  // tags are already sorted by count desc — take the top ones and sort by name.
  const top = tags
    .slice(0, CLOUD_LIMIT)
    .toSorted((a, b) => a.name.localeCompare(b.name, "en"));
  const counts = top.map((t) => t.count);
  const min = Math.min(...counts);
  const spread = Math.max(...counts) - min || 1;

  return (
    <ul className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
      {top.map((tag) => (
        <li key={tag.id}>
          <Link prefetch={true}
            href={tag.href}
            // Размер считается из данных — поэтому inline style, а не класс Tailwind.
            // The size is computed from data — hence an inline style, not a Tailwind class.
            style={{ fontSize: `${SMALLEST + ((tag.count - min) / spread) * (LARGEST - SMALLEST)}rem` }}
            className="leading-snug text-muted-foreground transition-colors hover:text-primary"
            aria-label={`${tag.name} (${tag.count})`}
          >
            {tag.name}
          </Link>
        </li>
      ))}
    </ul>
  );
}
