import type { Metadata } from "next";

import { TermArchive, termArchiveMetadata } from "@/components/wp/term-archive";
import { getTermParams } from "@/lib/route-params";

/**
 * /category/… — архив рубрики (category.php). Вся логика — в TermArchive.
 *
 * /category/… — category archive (category.php). All the logic lives in TermArchive.
 */

export function generateStaticParams() {
  return getTermParams("category");
}

export function generateMetadata(props: PageProps<"/category/[...path]">): Promise<Metadata> {
  return termArchiveMetadata("category", props.params);
}

export default function Page(props: PageProps<"/category/[...path]">) {
  return <TermArchive taxonomy="category" params={props.params} />;
}
