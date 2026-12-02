import Image from "next/image";
import { navigation } from "next/cache";
import Link from "next/link";

import { WpDataAlert } from "@/components/site/wp-data-alert";
import { Button } from "@/components/ui/button";
import { WpContent } from "@/components/wp/wp-content";
import { getComments, type CommentThread, type WpComment, getDateFormatter } from "@/lib/wp";

import { CommentFormSlot } from "./comment-form";
import { ReplyButton, ReplyProvider } from "./reply-context";

/**
 * «3 комментария», «5 комментариев» — Intl.PluralRules знает правила русского языка.
 *
 * "1 comment", "5 comments" — Intl.PluralRules knows each language's plural rules
 * (English has only "one" and "other"; Russian also has "few" and "many").
 */
const plural = new Intl.PluralRules("en-US");
const WORDS: Partial<Record<Intl.LDMLPluralRule, string>> = {
  one: "comment",
  other: "comments",
};
const countLabel = (n: number) => `${n} ${WORDS[plural.select(n)] ?? "comments"}`;

/**
 * ?cpage=2 → 2; нет или мусор → 0 («страница по умолчанию» из настроек).
 *
 * ?cpage=2 → 2; missing or garbage → 0 (the "default page" from settings).
 */
function parseCpage(raw: string | string[] | undefined): number {
  const n = Number(Array.isArray(raw) ? raw[0] : raw);
  return Number.isInteger(n) && n > 0 ? n : 0;
}

/**
 * Обсуждение записи/страницы — аналог comments_template() + comments.php темы.
 * Что показывать, решают настройки WP:
 *   • открыто → список + форма;
 *   • закрыто, но комментарии есть → список + «Комментарии закрыты»;
 *   • закрыто и пусто → ничего (как в стандартных темах).
 * searchParams — Promise: читаем его здесь, внутри <Suspense>, чтобы только этот блок был динамическим.
 *
 * Post/page discussion — the counterpart of comments_template() + the theme's comments.php.
 * WP settings decide what to show:
 *   • open → list + form;
 *   • closed but has comments → list + "Comments are closed";
 *   • closed and empty → nothing (like default themes).
 * searchParams is a Promise: we read it here, inside <Suspense>, so only this block is dynamic.
 */
export async function CommentsSection({
  postId,
  path,
  searchParams,
}: {
  postId: number;
  path: string;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // navigation(): этот блок зависит от посетителя (cookie / ?cpage) — откладываем его до перехода.
  // Тогда предзагрузка ссылки (prefetch) берётся из статического кэша CDN, а не считается на сервере.
  // navigation(): this block depends on the visitor (cookie / ?cpage) — defer it to the navigation,
  // so a link prefetch comes from the static CDN cache instead of a server render.
  await navigation();
  const page = parseCpage((await searchParams).cpage);
  const result = await getComments(postId, page);
  if (!result.ok) {
    return <WpDataAlert results={[result]} title="Could not load comments" className="mt-12" />;
  }
  const thread = result.data;
  if (!thread || (!thread.open && thread.count === 0)) return null;

  return (
    // grid-cols-[minmax(0,1fr)]: колонка не шире контейнера, даже если в комментарии широкая таблица или код.
    // grid-cols-[minmax(0,1fr)]: the column never exceeds the container, even with a wide table or code in a comment.
    <section id="comments" className="mt-12 grid grid-cols-[minmax(0,1fr)] gap-6 border-t pt-8">
      <ReplyProvider postId={postId} settings={thread.settings}>
        {thread.count > 0 && (
          <>
            <h2 className="text-2xl font-semibold tracking-tight">{countLabel(thread.count)}</h2>
            <ol className="grid grid-cols-[minmax(0,1fr)] gap-6">
              {thread.comments.map((c) => (
                <CommentItem key={c.id} comment={c} thread={thread} />
              ))}
            </ol>
            <CommentsPagination thread={thread} path={path} />
          </>
        )}
        {thread.open ? (
          thread.settings.registration ? (
            // «Только зарегистрированные»: войти можно только в WP — наш фронт гостевой.
            // "Users must be registered": login is only possible in WP — our frontend is guest-only.
            <p className="text-sm text-muted-foreground">
              You must be{" "}
              <a href={thread.settings.loginUrl} className="underline underline-offset-4">
                logged in
              </a>
              {" "}to post a comment.
            </p>
          ) : (
            <CommentFormSlot parentId={0} />
          )
        ) : (
          <p className="text-sm text-muted-foreground">Comments are closed.</p>
        )}
      </ReplyProvider>
    </section>
  );
}

async function CommentItem({ comment: c, thread }: { comment: WpComment; thread: CommentThread }) {
  // Формат даты/времени, часовой пояс и язык — из «Настройки → Общие» WP. / From WP Settings → General.
  const dates = await getDateFormatter();
  const { settings } = thread;
  // Ответить можно, пока не достигнута максимальная глубина (как в WP).
  // Replying is allowed until the max depth is reached (like WP).
  const canReply = thread.open && !settings.registration && settings.threaded && c.depth < settings.maxDepth;
  const date = dates.dateTime(c.date);

  return (
    // Плоский список: отступ по depth. Ветки считает WP, фронту остаётся только сдвинуть.
    // Flat list: indent by depth. WP builds the threads; the frontend only shifts them.
    <li id={`comment-${c.id}`} className="flex scroll-mt-24 gap-3" style={{ marginInlineStart: `min(${c.depth - 1} * 2rem, ${c.depth - 1} * 6vw)` }}>
      {c.avatar && (
        // unoptimized: Gravatar сам отдаёт нужный размер (?s=96), прокси-оптимизация Next не нужна,
        // и не надо прописывать каждый хост аватарок в remotePatterns.
        // unoptimized: Gravatar already serves the right size (?s=96), Next's proxy optimization isn't needed,
        // and we don't have to list every avatar host in remotePatterns.
        <Image src={c.avatar} alt="" width={40} height={40} unoptimized className="size-10 shrink-0 rounded-full" />
      )}
      <div className="min-w-0 flex-1">
        {/* gap-y-1 + py-0.5: при переносе строки ссылки «автор» и «дата» не слипаются — удобно попадать пальцем (WCAG 2.5.8). */}
        {/* gap-y-1 + py-0.5: when the line wraps, the "author" and "date" links don't stick together — easy to tap (WCAG 2.5.8). */}
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm">
          {c.authorUrl ? (
            // ugc — ссылка от пользователя (так же размечает WP).
            // ugc — a user-generated link (WP marks it the same way).
            <a href={c.authorUrl} rel="external nofollow ugc" className="inline-block py-0.5 font-semibold hover:underline">
              {c.author}
            </a>
          ) : (
            <span className="font-semibold">{c.author}</span>
          )}
          {date && (
            <a href={`#comment-${c.id}`} className="inline-block py-0.5 text-muted-foreground hover:underline">
              <time dateTime={c.date}>{date}</time>
            </a>
          )}
        </div>
        <WpContent html={c.content} className="mt-1 text-sm" />
        {canReply && (
          <>
            <ReplyButton id={c.id} author={c.author} />
            {/* Сюда «переезжает» форма при ответе на этот комментарий. */}
            {/* The form "moves" here when replying to this comment. */}
            <div className="mt-3 empty:hidden">
              <CommentFormSlot parentId={c.id} />
            </div>
          </>
        )}
      </div>
    </li>
  );
}

/**
 * «Разбивать комментарии на страницы» — ссылки ?cpage=N (в WP: /comment-page-N/).
 *
 * "Break comments into pages" — ?cpage=N links (in WP: /comment-page-N/).
 */
function CommentsPagination({ thread, path }: { thread: CommentThread; path: string }) {
  if (thread.totalPages <= 1) return null;
  const href = (n: number) => `${path}?cpage=${n}#comments`;
  return (
    <nav aria-label="Comments navigation" className="flex justify-between gap-4">
      {thread.page > 1 ? (
        <Button variant="outline" size="sm" nativeButton={false} render={<Link href={href(thread.page - 1)} />}>
          ← Older Comments
        </Button>
      ) : (
        <span />
      )}
      {thread.page < thread.totalPages && (
        <Button variant="outline" size="sm" nativeButton={false} render={<Link href={href(thread.page + 1)} />}>
          Newer Comments →
        </Button>
      )}
    </nav>
  );
}
