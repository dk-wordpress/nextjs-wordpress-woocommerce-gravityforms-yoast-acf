import type { Metadata } from "next";

import { TermArchive, termArchiveMetadata } from "@/components/wp/term-archive";
import { getTermParams } from "@/lib/route-params";
import { termPaths } from "@/lib/prerender";

/**
 * /tag/… — архив метки (tag.php). Вся логика — в TermArchive.
 *
 * /tag/… — tag archive (tag.php). All the logic lives in TermArchive.
 */

// Все непустые архивы — при сборке (см. lib/prerender.ts); запасной вариант — если WP не ответил.
// All non-empty archives at build time (see lib/prerender.ts); the fallback is for when WP didn't answer.
export async function generateStaticParams() {
  const paths = await termPaths("post_tag");
  return paths.length ? paths.map((path) => ({ path })) : getTermParams("post_tag");
}

export function generateMetadata(props: PageProps<"/tag/[...path]">): Promise<Metadata> {
  return termArchiveMetadata("post_tag", props.params);
}

export default function Page(props: PageProps<"/tag/[...path]">) {
  return <TermArchive taxonomy="post_tag" params={props.params} />;
}
