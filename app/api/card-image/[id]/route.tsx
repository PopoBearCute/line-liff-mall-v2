import { ImageResponse } from "next/og";
import { getDmItemById } from "@/lib/dm-server";
import {
  formatCommaPrice,
  formatShortDate,
  splitBrandAndTitle,
} from "@/lib/dm-types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const FONT_CACHE_MAX = 100;
const fontCache = new Map<string, ArrayBuffer>();

function truncateText(text: string, maxChars: number): string {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (cleaned.length <= maxChars) return cleaned;
  return `${cleaned.slice(0, maxChars - 1)}…`;
}

async function loadNotoSansTcSubset(
  weight: 700 | 900,
  uniqueChars: string
): Promise<ArrayBuffer | null> {
  const cacheKey = `${weight}:${uniqueChars}`;
  const cached = fontCache.get(cacheKey);
  if (cached) return cached;

  try {
    const cssUrl = `https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@${weight}&text=${encodeURIComponent(
      uniqueChars
    )}`;
    const cssRes = await fetch(cssUrl, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (BB10; Touch) AppleWebKit/537.1+ (KHTML, like Gecko) Version/10.0.0.1337 Mobile Safari/537.1+",
      },
      signal: AbortSignal.timeout(5000),
    });
    if (!cssRes.ok) return null;

    const css = await cssRes.text();
    const match = css.match(/src:\s*url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/);
    if (!match?.[1]) return null;

    const fontRes = await fetch(match[1], {
      signal: AbortSignal.timeout(5000),
    });
    if (!fontRes.ok) return null;

    const buffer = await fontRes.arrayBuffer();
    if (fontCache.size >= FONT_CACHE_MAX) {
      const oldestKey = fontCache.keys().next().value;
      if (oldestKey) fontCache.delete(oldestKey);
    }
    fontCache.set(cacheKey, buffer);
    return buffer;
  } catch {
    return null;
  }
}

async function fetchProductImageDataUri(imageUrl: string): Promise<string | null> {
  if (!imageUrl) return null;
  try {
    const res = await fetch(imageUrl, {
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const rawType = res.headers.get("content-type") || "image/jpeg";
    const mime = rawType.split(";")[0].trim() || "image/jpeg";
    const arrayBuffer = await res.arrayBuffer();
    const base64 = Buffer.from(arrayBuffer).toString("base64");
    return `data:${mime};base64,${base64}`;
  } catch {
    return null;
  }
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const omoId = Number(id);
  const item = await getDmItemById(omoId);

  if (!item) {
    return new Response("Not found", { status: 404 });
  }

  const hasExplicitBrand = /^[^\w\u4e00-\u9fa5【\[]*【([^】]+)】\s*(.+)$/.test(
    item.name.trim()
  );
  const { brand, title } = splitBrandAndTitle(item.name);
  const displayBrand = hasExplicitBrand ? truncateText(brand, 20) : "";
  const displayTitle = truncateText(title, 32);
  const displaySpec = item.multi_spec
    ? truncateText(`規格：${item.multi_spec}`, 46)
    : "";

  const orig = Number(item.origin_price ?? 0);
  const price = Number(item.group_buy_price ?? 0);
  const saved = orig > price ? Math.round(orig - price) : 0;
  const endDate = formatShortDate(item.campaign_end);
  const unitLabel = item.unit || "件";

  const stampLine1 = `活動至 ${endDate} 止`;
  const stampLine2 = `— ${item.min_qty || 1}${unitLabel}成團 —`;
  const origText = saved > 0 ? formatCommaPrice(orig) : "";
  const minusText = saved > 0 ? `-${formatCommaPrice(saved)}` : "";
  const priceText = formatCommaPrice(price);
  const unitSuffix = item.unit ? `/${item.unit}` : "";
  const fallbackImgLabel = "商品圖片";

  const priceFontSize =
    priceText.length >= 6 ? 76 : priceText.length >= 5 ? 88 : 106;

  const allText = [
    displayBrand,
    displayTitle,
    displaySpec,
    stampLine1,
    stampLine2,
    origText,
    minusText,
    "$",
    priceText,
    unitSuffix,
    fallbackImgLabel,
  ].join("");

  const uniqueChars = Array.from(new Set(Array.from(allText)))
    .sort()
    .join("");

  const [font700, font900Raw, imgDataUri] = await Promise.all([
    loadNotoSansTcSubset(700, uniqueChars),
    loadNotoSansTcSubset(900, uniqueChars),
    fetchProductImageDataUri(item.image_url),
  ]);

  const font900 = font900Raw || font700;
  const fonts: {
    name: string;
    data: ArrayBuffer;
    style: "normal";
    weight: 700 | 900;
  }[] = [];

  if (font700) {
    fonts.push({
      name: "NotoSansTC",
      data: font700,
      style: "normal",
      weight: 700,
    });
  }
  if (font900) {
    fonts.push({
      name: "NotoSansTC",
      data: font900,
      style: "normal",
      weight: 900,
    });
  }

  return new ImageResponse(
    (
      <div
        style={{
          width: "1200px",
          height: "630px",
          display: "flex",
          flexDirection: "row",
          alignItems: "stretch",
          gap: "34px",
          backgroundColor: "#ffffff",
          border: "4px solid #c7c7c7",
          padding: "28px 38px",
          fontFamily: fonts.length > 0 ? "NotoSansTC, sans-serif" : "sans-serif",
        }}
      >
        {/* Left Column: Full-Height Product Image */}
        <div
          style={{
            width: "524px",
            height: "100%",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {imgDataUri ? (
            <img
              src={imgDataUri}
              alt={displayTitle}
              style={{
                width: "520px",
                height: "520px",
                objectFit: "contain",
              }}
            />
          ) : (
            <div
              style={{
                width: "460px",
                height: "460px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                border: "2px solid #e2e8f0",
                color: "#64748b",
                fontSize: 28,
                fontWeight: 700,
              }}
            >
              {fallbackImgLabel}
            </div>
          )}
        </div>

        {/* Right Column: Top Typographic Block + Bottom Stamp & Price Math */}
        <div
          style={{
            flex: 1,
            height: "100%",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            padding: "8px 0",
          }}
        >
          {/* Top Typographic Block */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
            }}
          >
            {hasExplicitBrand ? (
              <div
                style={{
                  display: "flex",
                  fontSize: 28,
                  color: "#444444",
                  fontWeight: 700,
                  lineHeight: 1.2,
                }}
              >
                {displayBrand}
              </div>
            ) : null}
            <div
              style={{
                display: "flex",
                fontSize: 48,
                color: "#111111",
                fontWeight: 900,
                lineHeight: 1.22,
                marginTop: hasExplicitBrand ? "8px" : "0px",
              }}
            >
              {displayTitle}
            </div>
            {displaySpec ? (
              <div
                style={{
                  display: "flex",
                  fontSize: 23,
                  color: "#444444",
                  fontWeight: 700,
                  lineHeight: 1.35,
                  marginTop: "12px",
                }}
              >
                {displaySpec}
              </div>
            ) : null}
          </div>

          {/* Bottom Row: Blue Stamp + Costco Vertical Subtraction Price */}
          <div
            style={{
              display: "flex",
              flexDirection: "row",
              alignItems: "flex-end",
              justifyContent: "space-between",
              gap: "16px",
            }}
          >
            <div
              style={{
                border: "2.5px solid #5b84b1",
                color: "#3a6491",
                backgroundColor: "#ffffff",
                padding: "8px 16px",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                fontSize: 21,
                fontWeight: 700,
                lineHeight: 1.3,
              }}
            >
              <div>{stampLine1}</div>
              <div>{stampLine2}</div>
            </div>

            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "flex-end",
              }}
            >
              {saved > 0 ? (
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "flex-end",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      fontSize: 54,
                      color: "#111111",
                      fontWeight: 700,
                      lineHeight: 1.0,
                    }}
                  >
                    {origText}
                  </div>
                  <div
                    style={{
                      display: "flex",
                      fontSize: 58,
                      color: "#d61f2c",
                      fontWeight: 900,
                      lineHeight: 1.0,
                      marginTop: "4px",
                    }}
                  >
                    {minusText}
                  </div>
                  <div
                    style={{
                      display: "flex",
                      width: "220px",
                      height: "5px",
                      backgroundColor: "#222222",
                      margin: "10px 0 8px",
                    }}
                  />
                </div>
              ) : null}

              <div
                style={{
                  display: "flex",
                  flexDirection: "row",
                  alignItems: "flex-end",
                  color: "#111111",
                }}
              >
                <span
                  style={{
                    fontSize: 48,
                    fontWeight: 900,
                    marginBottom: "32px",
                    marginRight: "2px",
                  }}
                >
                  $
                </span>
                <span
                  style={{
                    fontSize: priceFontSize,
                    fontWeight: 900,
                    lineHeight: 0.9,
                  }}
                >
                  {priceText}
                </span>
                {unitSuffix ? (
                  <span
                    style={{
                      fontSize: 32,
                      color: "#333333",
                      fontWeight: 700,
                      marginBottom: "10px",
                      marginLeft: "4px",
                    }}
                  >
                    {unitSuffix}
                  </span>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      fonts: fonts.length > 0 ? fonts : undefined,
      headers: {
        "Content-Type": "image/png",
        "Cache-Control":
          "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800",
      },
    }
  );
}
