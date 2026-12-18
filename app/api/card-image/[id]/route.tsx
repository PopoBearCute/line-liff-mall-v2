import { ImageResponse } from "next/og";
import { getDmItemById } from "@/lib/dm-server";
import { formatCommaPrice } from "@/lib/dm-types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const FONT_CACHE_MAX = 100;
const IMAGE_CACHE_MAX = 50;
const MAX_PRODUCT_IMAGE_BYTES = 2 * 1024 * 1024; // 2MB
const ALLOWED_IMAGE_MIMES = new Set(["image/jpeg", "image/jpg", "image/png"]);

const fontCache = new Map<string, ArrayBuffer>();
const imageCache = new Map<string, ArrayBuffer>();
const inFlightCache = new Map<string, Promise<ArrayBuffer | null>>();

const CACHE_HEADERS = {
  "Content-Type": "image/png",
  "Cache-Control":
    "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800",
};

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timeout (${ms}ms)`)), ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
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

    const rawType = res.headers.get("content-type") || "";
    const mime = rawType.split(";")[0].trim().toLowerCase();
    if (!ALLOWED_IMAGE_MIMES.has(mime)) return null;

    const contentLength = Number(res.headers.get("content-length") || 0);
    if (contentLength > MAX_PRODUCT_IMAGE_BYTES) return null;

    const arrayBuffer = await res.arrayBuffer();
    if (arrayBuffer.byteLength === 0 || arrayBuffer.byteLength > MAX_PRODUCT_IMAGE_BYTES) {
      return null;
    }

    const base64 = Buffer.from(arrayBuffer).toString("base64");
    return `data:${mime};base64,${base64}`;
  } catch {
    return null;
  }
}

async function renderCardPng(omoId: number): Promise<ArrayBuffer | null> {
  const item = await withTimeout(getDmItemById(omoId), 5000, "getDmItemById");
  if (!item) return null;

  const orig = Number(item.origin_price ?? 0);
  const price = Number(item.group_buy_price ?? 0);
  const saved = orig > price ? Math.round(orig - price) : 0;

  const origText = saved > 0 ? formatCommaPrice(orig) : "";
  const minusText = saved > 0 ? `-${formatCommaPrice(saved)}` : "";
  const priceText = formatCommaPrice(price);
  const unitSuffix = item.unit ? `/${item.unit}` : "";
  const priceLabel = "團購價";
  const fallbackImgLabel = "商品圖片";

  const priceFontSize =
    priceText.length >= 6 ? 104 : priceText.length >= 5 ? 124 : 156;

  const allText = [
    priceLabel,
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

  const imgRes = new ImageResponse(
    (
      <div
        style={{
          width: "1200px",
          height: "630px",
          display: "flex",
          flexDirection: "row",
          alignItems: "stretch",
          gap: "24px",
          backgroundColor: "#ffffff",
          border: "4px solid #c7c7c7",
          padding: "24px 36px",
          fontFamily: fonts.length > 0 ? "NotoSansTC, sans-serif" : "sans-serif",
        }}
      >
        {/* Left Column: Pure Big Product Photo */}
        <div
          style={{
            width: "590px",
            height: "100%",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {imgDataUri ? (
            <img
              src={imgDataUri}
              alt={item.name}
              style={{
                width: "570px",
                height: "570px",
                objectFit: "contain",
              }}
            />
          ) : (
            <div
              style={{
                width: "500px",
                height: "500px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                border: "2px solid #e2e8f0",
                color: "#64748b",
                fontSize: 32,
                fontWeight: 700,
              }}
            >
              {fallbackImgLabel}
            </div>
          )}
        </div>

        {/* Right Column: Giant Costco Vertical Subtraction Price Stack */}
        <div
          style={{
            flex: 1,
            height: "100%",
            display: "flex",
            flexDirection: "column",
            alignItems: "flex-end",
            justifyContent: "center",
            paddingRight: "16px",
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
                  fontSize: 82,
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
                  fontSize: 90,
                  color: "#d61f2c",
                  fontWeight: 900,
                  lineHeight: 1.0,
                  marginTop: "6px",
                }}
              >
                {minusText}
              </div>
              <div
                style={{
                  display: "flex",
                  width: "320px",
                  height: "7px",
                  backgroundColor: "#222222",
                  margin: "18px 0 14px",
                }}
              />
            </div>
          ) : (
            <div
              style={{
                display: "flex",
                fontSize: 48,
                color: "#d61f2c",
                fontWeight: 900,
                marginBottom: "14px",
              }}
            >
              {priceLabel}
            </div>
          )}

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
                fontSize: 68,
                fontWeight: 900,
                marginBottom: "46px",
                marginRight: "4px",
              }}
            >
              $
            </span>
            <span
              style={{
                fontSize: priceFontSize,
                fontWeight: 900,
                lineHeight: 0.88,
              }}
            >
              {priceText}
            </span>
            {unitSuffix ? (
              <span
                style={{
                  fontSize: 44,
                  color: "#333333",
                  fontWeight: 700,
                  marginBottom: "14px",
                  marginLeft: "6px",
                }}
              >
                {unitSuffix}
              </span>
            ) : null}
          </div>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      fonts: fonts.length > 0 ? fonts : undefined,
    }
  );

  return withTimeout(imgRes.arrayBuffer(), 8000, "ImageResponse");
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const omoId = Number(id);
  if (!Number.isFinite(omoId)) {
    return new Response("Invalid id", { status: 400 });
  }

  const version = new URL(request.url).searchParams.get("v") || "default";
  const cacheKey = `${omoId}:${version}`;

  const cachedPng = imageCache.get(cacheKey);
  if (cachedPng) {
    return new Response(cachedPng, { status: 200, headers: CACHE_HEADERS });
  }

  let task = inFlightCache.get(cacheKey);
  if (!task) {
    task = renderCardPng(omoId).finally(() => {
      inFlightCache.delete(cacheKey);
    });
    inFlightCache.set(cacheKey, task);
  }

  try {
    const pngBuffer = await task;
    if (!pngBuffer) {
      return new Response("Not found", { status: 404 });
    }

    if (imageCache.size >= IMAGE_CACHE_MAX) {
      const oldestKey = imageCache.keys().next().value;
      if (oldestKey) imageCache.delete(oldestKey);
    }
    imageCache.set(cacheKey, pngBuffer);

    return new Response(pngBuffer, { status: 200, headers: CACHE_HEADERS });
  } catch (err) {
    console.error(`[card-image] failed for id=${omoId}:`, err);
    return new Response("Image generation failed", { status: 504 });
  }
}
