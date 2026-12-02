import { ArrowRightIcon, ChevronDownIcon } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { WpContent } from "@/components/wp/wp-content";
import { WpImage } from "@/components/wp/wp-image";
import { cn } from "@/lib/utils";

import { type Data, bool, image, link, postRef, rows, str } from "./fields";

/**
 * Компоненты макетов ACF Flexible Content — аналог get_template_part( 'sections/' . get_row_layout() ).
 * Имя макета в ACF = ключ в реестре (flexible-sections.tsx). Новый макет: компонент здесь + строка в реестре.
 *
 * ACF Flexible Content layout components — like get_template_part( 'sections/' . get_row_layout() ).
 * The ACF layout name = the registry key (flexible-sections.tsx). A new layout: a component here + a registry line.
 */

/** Кнопка из поля «Ссылка»: внутренняя — <Link>, внешняя — <a target>. / A button from a Link field. */
function LinkButton({ data, field, variant = "cta" }: { data: Data; field: string; variant?: "cta" | "secondary" }) {
  const l = link(data, field);
  if (!l) return null;
  return l.external ? (
    <Button variant={variant} nativeButton={false} render={<a href={l.url} target="_blank" rel="noopener noreferrer" />}>
      {l.title}
    </Button>
  ) : (
    <Button variant={variant} nativeButton={false} render={<Link href={l.url} />}>
      {l.title}
    </Button>
  );
}

export function HeroSection({ data, first }: { data: Data; first: boolean }) {
  const img = image(data, "image");
  return (
    <section className="grid items-center gap-8 rounded-2xl border bg-card/50 p-6 sm:p-10 md:grid-cols-2">
      <div className="grid content-center justify-items-start gap-4">
        {str(data, "eyebrow") && (
          <p className="text-sm font-medium tracking-wide text-muted-foreground uppercase">{str(data, "eyebrow")}</p>
        )}
        {str(data, "title") && (
          <h2 className="text-3xl font-bold tracking-tight text-balance sm:text-4xl">{str(data, "title")}</h2>
        )}
        {str(data, "text") && <p className="text-pretty text-muted-foreground">{str(data, "text")}</p>}
        <LinkButton data={data} field="button" />
      </div>
      {img && (
        <WpImage image={img} sizes="(min-width: 768px) 50vw, 100vw" preload={first} className="overflow-hidden rounded-xl" />
      )}
    </section>
  );
}

export function TextSection({ data }: { data: Data }) {
  const body = str(data, "body");
  return body ? <WpContent html={body} className="mx-auto w-full max-w-3xl" /> : null;
}

export function MediaTextSection({ data }: { data: Data }) {
  const img = image(data, "image");
  return (
    <section className="grid items-center gap-8 md:grid-cols-2">
      {img && (
        <WpImage
          image={img}
          sizes="(min-width: 768px) 50vw, 100vw"
          className={cn("overflow-hidden rounded-xl", bool(data, "image_right") && "md:order-2")}
        />
      )}
      <div className="grid gap-3">
        {str(data, "title") && <h2 className="text-2xl font-semibold tracking-tight">{str(data, "title")}</h2>}
        {str(data, "body") && <WpContent html={str(data, "body")!} />}
      </div>
    </section>
  );
}

export function CardsSection({ data }: { data: Data }) {
  const items = rows(data, "items");
  if (items.length === 0) return null;
  return (
    <section className="grid gap-6">
      {str(data, "title") && <h2 className="text-2xl font-semibold tracking-tight">{str(data, "title")}</h2>}
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item, i) => {
          const target = postRef(item, "link");
          return (
            <li key={i} className="relative grid content-start gap-2 rounded-xl border p-5 transition-colors hover:bg-card">
              <h3 className="font-semibold">
                {target ? (
                  // Растянутая ссылка: кликается вся карточка. / A stretched link: the whole card is clickable.
                  <Link href={target.url} className="after:absolute after:inset-0 after:content-['']">
                    {str(item, "title") ?? target.title}
                  </Link>
                ) : (
                  str(item, "title")
                )}
              </h3>
              {str(item, "text") && <p className="text-sm text-muted-foreground">{str(item, "text")}</p>}
              {target && (
                <span className="mt-1 inline-flex items-center gap-1 text-sm font-medium">
                  {target.title}
                  <ArrowRightIcon className="size-3.5" aria-hidden />
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function FaqSection({ data }: { data: Data }) {
  const items = rows(data, "items").filter((i) => str(i, "question"));
  if (items.length === 0) return null;
  // Разметка FAQPage для Google — как делает Yoast-блок FAQ. / FAQPage markup for Google, like Yoast's FAQ block.
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((i) => ({
      "@type": "Question",
      name: str(i, "question"),
      acceptedAnswer: { "@type": "Answer", text: str(i, "answer") ?? "" },
    })),
  };
  return (
    <section className="mx-auto grid w-full max-w-3xl gap-4">
      {str(data, "title") && <h2 className="text-2xl font-semibold tracking-tight">{str(data, "title")}</h2>}
      <div className="divide-y rounded-xl border">
        {items.map((item, i) => (
          // <details> — раскрытие без JS и доступно с клавиатуры. / <details>: no JS needed, keyboard accessible.
          <details key={i} className="group px-5 py-4">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">
              {str(item, "question")}
              <ChevronDownIcon className="size-4 shrink-0 transition-transform group-open:rotate-180" aria-hidden />
            </summary>
            {str(item, "answer") && <WpContent html={str(item, "answer")!} className="mt-3 text-muted-foreground" />}
          </details>
        ))}
      </div>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
    </section>
  );
}

export function CtaSection({ data }: { data: Data }) {
  return (
    <section className="grid justify-items-center gap-4 rounded-2xl bg-primary px-6 py-12 text-center text-primary-foreground">
      {str(data, "title") && <h2 className="text-3xl font-bold tracking-tight text-balance">{str(data, "title")}</h2>}
      {str(data, "text") && <p className="max-w-xl text-pretty opacity-90">{str(data, "text")}</p>}
      <LinkButton data={data} field="button" variant="secondary" />
    </section>
  );
}
