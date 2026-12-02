import { ImageResponse } from "next/og";

import { getSiteSettings } from "@/lib/wp";

/**
 * Картинка Open Graph по умолчанию (1200×630) — для страниц, где Yoast не задал свою:
 * главная, магазин, архивы. Рисуется из JSX через next/og (Satori), название берётся из WP.
 * Не app/opengraph-image.tsx: файловая метадата важнее generateMetadata и перебила бы картинки Yoast.
 *
 * Default Open Graph image (1200×630) — for pages where Yoast didn't set one:
 * home, shop, archives. Drawn from JSX via next/og (Satori), the name comes from WP.
 * Not app/opengraph-image.tsx: file-based metadata wins over generateMetadata and would override Yoast images.
 */
export async function GET() {
  const { data: site } = await getSiteSettings();
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: 80,
          background: "linear-gradient(135deg, #0a0a0a 0%, #1f2937 100%)",
          color: "#fafafa",
        }}
      >
        <div style={{ fontSize: 76, fontWeight: 700, letterSpacing: -2 }}>{site.title}</div>
        {site.description && <div style={{ marginTop: 24, fontSize: 36, color: "#a1a1aa" }}>{site.description}</div>}
      </div>
    ),
    {
      width: 1200,
      height: 630,
      // Браузеры и соцсети могут держать картинку день. / Browsers and social networks may keep it for a day.
      headers: { "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800" },
    },
  );
}
