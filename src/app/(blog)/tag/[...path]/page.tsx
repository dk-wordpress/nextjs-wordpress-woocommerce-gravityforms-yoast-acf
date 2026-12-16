import type { Metadata } from "next";

import { TermArchive, termArchiveMetadata } from "@/components/wp/term-archive";
import { getTermParams } from "@/lib/route-params";

/**
 * /tag/… — архив метки (tag.php). Вся логика — в TermArchive.
 *
 * /tag/… — tag archive (tag.php). All the logic lives in TermArchive.
 */

export function generateStaticParams() {
  return getTermParams("post_tag");
}

export function generateMetadata(props: PageProps<"/tag/[...path]">): Promise<Metadata> {
  return termArchiveMetadata("post_tag", props.params);
}

export default function Page(props: PageProps<"/tag/[...path]">) {
  return <TermArchive taxonomy="post_tag" params={props.params} />;
}
