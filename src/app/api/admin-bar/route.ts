import { cookies } from "next/headers";
import { type NextRequest } from "next/server";

import { matchTaxonomy, segmentsOf } from "@/lib/routing/route-check";
import { STAFF_COOKIE, verifyStaffToken } from "@/lib/security/staff-token";
import { productIdBySlug } from "@/lib/woo/store-api";
import { getReadingSettings, getRouting } from "@/lib/wp";
import { WP_URL } from "@/lib/wp/config";
import { getRawSource } from "@/lib/wp/source";

/**
 * GET /api/admin-bar?path=/blog/hello — данные админ-бара для текущей страницы: кто вошёл, ссылки в wp-admin
 * и «Редактировать …» для того, что открыто (запись, страница, рубрика, метка, автор, товар). Нет cookie — 204.
 * Права — из подписанного токена: ссылку «Редактировать» видит только тот, кто может это править.
 *
 * GET /api/admin-bar?path=/blog/hello — admin bar data for the current page: who's logged in, wp-admin links
 * and "Edit …" for what's open (post, page, category, tag, author, product). No cookie — 204.
 * Rights come from the signed token: only someone who can edit it sees the "Edit" link.
 */
type Edit = { label: string; url: string } | null;

const admin = (path: string) => `${WP_URL}/wp-admin/${path}`;

async function editLink(path: string, caps: Record<string, boolean>): Promise<Edit> {
  const segments = path.split("/").filter(Boolean).map(decodeURIComponent);
  const source = getRawSource();
  const [routing, { data: reading }] = await Promise.all([getRouting(), getReadingSettings()]);

  if (segments.length === 0) {
    return reading.showOnFront === "page" && reading.pageOnFront && caps.pages
      ? { label: "Edit Page", url: admin(`post.php?post=${reading.pageOnFront}&action=edit`) }
      : null;
  }
  if (segments[0] === "shop" && caps.products) return { label: "Edit Products", url: admin("edit.php?post_type=product") };

  const product = segmentsOf(routing.product);
  if (product.every((p, i) => segments[i] === p) && segments.length === product.length + 1) {
    const id = caps.products ? await productIdBySlug(segments.at(-1)!) : null;
    return id ? { label: "Edit Product", url: admin(`post.php?post=${id}&action=edit`) } : null;
  }

  const tax = matchTaxonomy(segments, routing);
  if (tax) {
    const rest = tax.rest.at(-2) === "page" ? tax.rest.slice(0, -2) : tax.rest;
    const term = caps.terms ? await source.getTerm(tax.taxonomy, rest.join("/")) : null;
    return term
      ? { label: tax.taxonomy === "category" ? "Edit Category" : "Edit Tag", url: admin(`term.php?taxonomy=${tax.taxonomy}&tag_ID=${term.id}`) }
      : null;
  }

  const author = segmentsOf(routing.author);
  if (author.every((p, i) => segments[i] === p) && segments.length > author.length) {
    const user = caps.users ? await source.getAuthor(segments[author.length]) : null;
    return user ? { label: "Edit User", url: admin(`user-edit.php?user_id=${user.id}`) } : null;
  }

  // Запись или страница; /post/2 — страница многостраничной записи. / A post or page; /post/2 — a multi-page post's page.
  const plain = /^\d+$/.test(segments.at(-1)!) && segments.length > 1 ? segments.slice(0, -1) : segments;
  const target = (await source.resolvePath(segments.join("/"))) ?? (await source.resolvePath(plain.join("/")));
  if (!target) return null;
  const allowed = target.type === "page" ? caps.pages : caps.posts;
  return allowed
    ? { label: target.type === "page" ? "Edit Page" : "Edit Post", url: admin(`post.php?post=${target.id}&action=edit`) }
    : null;
}

export async function GET(request: NextRequest) {
  const staff = verifyStaffToken((await cookies()).get(STAFF_COOKIE)?.value);
  if (!staff) return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });

  const path = request.nextUrl.searchParams.get("path") ?? "/";
  const edit = await editLink(path, staff.caps).catch(() => null);
  return Response.json(
    {
      name: staff.name,
      avatar: staff.avatar,
      edit,
      dashboard: staff.admin,
      profile: staff.profile,
      logout: `/api/wp-session/logout?next=${encodeURIComponent(staff.logout)}`,
      hide: "/api/wp-session/logout",
      new: [
        staff.caps.posts && { label: "Post", url: admin("post-new.php") },
        staff.caps.pages && { label: "Page", url: admin("post-new.php?post_type=page") },
        staff.caps.products && { label: "Product", url: admin("post-new.php?post_type=product") },
        staff.caps.users && { label: "User", url: admin("user-new.php") },
      ].filter(Boolean),
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
