import type { Metadata } from "next";

import { TermArchive, termArchiveMetadata } from "@/components/wp/term-archive";
import { getTermParams } from "@/lib/route-params";
import { termPaths } from "@/lib/prerender";

/**
 * /category/… — архив рубрики (category.php). Вся логика — в TermArchive.
 *
 * /category/… — category archive (category.php). All the logic lives in TermArchive.
 */

// Все непустые архивы — при сборке (см. lib/prerender.ts); запасной вариант — если WP не ответил.
// All non-empty archives at build time (see lib/prerender.ts); the fallback is for when WP didn't answer.
export async function generateStaticParams() {
  const paths = await termPaths("category");
  return paths.length ? paths.map((path) => ({ path })) : getTermParams("category");
}

export function generateMetadata(props: PageProps<"/category/[...path]">): Promise<Metadata> {
  return termArchiveMetadata("category", props.params);
}

export default function Page(props: PageProps<"/category/[...path]">) {
  return <TermArchive taxonomy="category" params={props.params} />;
}
