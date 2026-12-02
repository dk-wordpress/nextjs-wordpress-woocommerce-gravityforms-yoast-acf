import { Fragment, Suspense } from "react";

import { GravityForm } from "@/components/gravity-form/gravity-form";
import { LoadingHold } from "@/components/site/loading-fallback";
import { getGravityForm } from "@/lib/wp/gravity-forms";

import { WpContent } from "./wp-content";

/**
 * Контент WP с «живыми» вставками. плагин dk-headless (модуль GravityForms) заменяет блок/шорткод
 * Gravity Forms на метку <div data-gravity-form="1" …></div>; здесь режем HTML по меткам
 * и ставим на их место нашу форму. Как do_shortcode(), только на стороне Next.
 *
 * WP content with "live" embeds. The dk-headless plugin (GravityForms module) replaces the Gravity Forms
 * block/shortcode with a marker <div data-gravity-form="1" …></div>; here we split the HTML by markers
 * and put our form in their place. Like do_shortcode(), but on the Next side.
 */
const FORM_RE =
  /<div data-gravity-form="(\d+)" data-title="([01])" data-description="([01])"><\/div>/g;

export function WpRichContent({
  html,
  className,
}: {
  html: string;
  className?: string;
}) {
  // split с группами в регулярке: [html, id, title, desc, html, id, …]
  // split with capture groups in the regex: [html, id, title, desc, html, id, …]
  const parts = html.split(FORM_RE);
  if (parts.length === 1)
    return <WpContent html={html} className={className} />;

  const nodes = [];
  for (let i = 0; i < parts.length; i += 4) {
    if (parts[i].trim())
      nodes.push(
        <WpContent key={`html-${i}`} html={parts[i]} className={className} />,
      );
    if (parts[i + 1]) {
      nodes.push(
        // Форма грузится своим запросом — не задерживаем остальной контент страницы.
        // The form loads with its own request — don't hold back the rest of the page content.
        // <Suspense> — граница стриминга: пока форма грузится, показываем fallback.
        // <Suspense> is a streaming boundary: while the form loads, the fallback is shown.
        <Suspense
          key={`form-${i}`}
          fallback={
            <div className="h-64 animate-pulse rounded-xl bg-muted">
              <LoadingHold />
            </div>
          }
        >
          <GravityFormBlock
            id={Number(parts[i + 1])}
            showTitle={parts[i + 2] === "1"}
            showDescription={parts[i + 3] === "1"}
          />
        </Suspense>,
      );
    }
  }
  return (
    <div className="grid gap-6">
      {nodes.map((n, i) => (
        <Fragment key={i}>{n}</Fragment>
      ))}
    </div>
  );
}

async function GravityFormBlock({
  id,
  showTitle,
  showDescription,
}: {
  id: number;
  showTitle: boolean;
  showDescription: boolean;
}) {
  const form = await getGravityForm(id).catch((err: Error) => {
    console.warn(`[gravity-forms] form #${id} failed to load:`, err.message);
    return null;
  });
  if (!form) {
    return (
      <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
        This form is temporarily unavailable.
      </p>
    );
  }
  return (
    <GravityForm
      form={form}
      showTitle={showTitle}
      showDescription={showDescription}
    />
  );
}
