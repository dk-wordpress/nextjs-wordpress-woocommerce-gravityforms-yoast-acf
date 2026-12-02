import type { ComponentType } from "react";

import type { FlexibleSection } from "@/lib/wp";

import type { Data } from "./fields";
import {
  CardsSection,
  CtaSection,
  FaqSection,
  HeroSection,
  MediaTextSection,
  TextSection,
} from "./layouts";

/**
 * Реестр макетов ACF Flexible Content: имя макета (layout name в ACF) → React-компонент.
 * Аналог цикла while ( have_rows( 'sections' ) ) : the_row(); get_template_part( … get_row_layout() ).
 * Макет без компонента: в разработке — заметная подсказка, в проде — пропускаем (страница не ломается).
 *
 * The ACF Flexible Content layout registry: the ACF layout name → a React component.
 * The equivalent of while ( have_rows( 'sections' ) ) : the_row(); get_template_part( … get_row_layout() ).
 * A layout without a component: a visible hint in development, skipped in production (the page doesn't break).
 */
const LAYOUTS: Record<string, ComponentType<{ data: Data; first: boolean }>> = {
  hero: HeroSection,
  text: TextSection,
  media_text: MediaTextSection,
  cards: CardsSection,
  faq: FaqSection,
  cta: CtaSection,
};

export function FlexibleSections({ sections }: { sections: FlexibleSection[] }) {
  if (sections.length === 0) return null;
  return (
    <div className="mt-10 grid gap-14">
      {sections.map((section, i) => {
        const Layout = LAYOUTS[section.layout];
        if (!Layout) {
          return process.env.NODE_ENV === "development" ? (
            <p key={i} className="rounded-lg border border-dashed border-amber-500/60 p-4 text-sm text-amber-600 dark:text-amber-400">
              No component for the ACF layout “{section.layout}” (field “{section.field}”). Add it to
              src/components/flexible/flexible-sections.tsx.
            </p>
          ) : null;
        }
        return <Layout key={i} data={section.data} first={i === 0} />;
      })}
    </div>
  );
}
