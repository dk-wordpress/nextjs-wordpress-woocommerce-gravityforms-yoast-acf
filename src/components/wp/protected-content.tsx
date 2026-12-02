import { navigation } from "next/cache";
import { cookies } from "next/headers";
import type { ReactNode } from "react";

import { openPostPassword, postPassCookie } from "@/lib/wp/post-password";
import { fetchProtectedContent } from "@/lib/wp/rest";

import { PostPasswordForm } from "./post-password-form";

/**
 * Контент записи с паролем — аналог post_password_required(): есть верный пароль в cookie →
 * children получают контент, иначе — форма. cookies() делает блок динамическим, поэтому он
 * рендерится внутри <Suspense> (страница вокруг остаётся статической).
 *
 * Content of a password-protected post — like post_password_required(): a valid password in the cookie →
 * children get the content, otherwise — the form. cookies() makes the block dynamic, so it renders
 * inside <Suspense> (the page around it stays static).
 */
export async function ProtectedContent({
  postId,
  path,
  children,
}: {
  postId: number;
  path: string;
  /** Render-prop: что показать с полученным контентом. / Render prop: what to show with the fetched content. */
  children: (html: string) => ReactNode;
}) {
  // navigation(): этот блок зависит от посетителя (cookie / ?cpage) — откладываем его до перехода.
  // Тогда предзагрузка ссылки (prefetch) берётся из статического кэша CDN, а не считается на сервере.
  // navigation(): this block depends on the visitor (cookie / ?cpage) — defer it to the navigation,
  // so a link prefetch comes from the static CDN cache instead of a server render.
  await navigation();
  const password = openPostPassword(postId, (await cookies()).get(postPassCookie(postId))?.value) ?? undefined;
  const html = password ? await fetchProtectedContent(postId, password) : null;
  if (html === null) return <PostPasswordForm postId={postId} path={path} />;
  return children(html);
}
