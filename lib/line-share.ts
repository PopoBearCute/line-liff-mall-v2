import {
  DmItem,
  formatCommaPrice,
  formatShortDate,
  splitBrandAndTitle,
} from "./dm-types";

export const PUBLIC_SITE_ORIGIN = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://cpcmall.shop"
).replace(/\/+$/, "");

interface LiffWindowBridge {
  isInClient?: () => boolean;
  openWindow?: (params: { url: string; external?: boolean }) => void;
}

declare global {
  interface Window {
    liff?: LiffWindowBridge;
  }
}

export function isMobileUserAgent(ua: string, maxTouchPoints = 0): boolean {
  if (!ua) return false;
  if (/Android|iPhone|iPad|iPod|Line\//i.test(ua)) return true;
  return maxTouchPoints > 1 && /Macintosh/i.test(ua);
}

export function isMobileDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  return isMobileUserAgent(navigator.userAgent, navigator.maxTouchPoints);
}

export function buildProductSharePageUrl(omoId: number): string {
  return `${PUBLIC_SITE_ORIGIN}/p/${omoId}`;
}

export function buildProductCardImageUrl(
  item: Pick<DmItem, "omo_id" | "synced_at">
): string {
  return `/api/card-image/${item.omo_id}?v=${encodeURIComponent(
    item.synced_at || "1"
  )}`;
}

export function buildLineShareText(
  item: DmItem,
  options?: { includeUrl?: boolean }
): string {
  const price = Number(item.group_buy_price ?? 0);
  const orig = Number(item.origin_price ?? 0);
  const saved = orig > price ? Math.round(orig - price) : 0;
  const unit = item.unit ? `/${item.unit}` : "";
  const { title } = splitBrandAndTitle(item.name);

  const line1 =
    saved > 0
      ? `🔥 團購價 $${formatCommaPrice(price)}${unit}（原價 $${formatCommaPrice(orig)}，省 $${formatCommaPrice(saved)}）`
      : `🔥 團購價 $${formatCommaPrice(price)}${unit}`;
  const line2 = title;
  const line3 = `活動至 ${formatShortDate(item.campaign_end)} 止，點連結直接下單👇`;

  if (options?.includeUrl === false) {
    return [line1, line2, line3].join("\n");
  }

  return [line1, line2, line3, buildProductSharePageUrl(item.omo_id)].join(
    "\n"
  );
}

export function buildLineNativeShareUrl(
  item: DmItem,
  isMobile: boolean
): string {
  if (isMobile) {
    const text = buildLineShareText(item, { includeUrl: true });
    return `https://line.me/R/share?text=${encodeURIComponent(text)}`;
  }

  const sharePageUrl = buildProductSharePageUrl(item.omo_id);
  const text = buildLineShareText(item, { includeUrl: false });
  return `https://social-plugins.line.me/lineit/share?url=${encodeURIComponent(
    sharePageUrl
  )}&text=${encodeURIComponent(text)}`;
}

/** Synchronously trigger zero-login native LINE share without blocking popups. */
export function triggerLineShare(item: DmItem): {
  mode: "mobile" | "desktop";
  url: string;
} {
  const mobile = isMobileDevice();
  const url = buildLineNativeShareUrl(item, mobile);

  if (mobile) {
    window.location.href = url;
    return { mode: "mobile", url };
  }

  const win = window.open(url, "_blank", "noopener,noreferrer");
  if (!win) {
    window.location.href = url;
  }
  return { mode: "desktop", url };
}

/** Break out of LINE WebView when opening printable PDF URLs on mobile. */
export function openExternalIfInLine(pathOrUrl: string): void {
  if (typeof window === "undefined") return;
  const absUrl = pathOrUrl.startsWith("http")
    ? pathOrUrl
    : `${window.location.origin}${pathOrUrl}`;

  if (window.liff?.isInClient?.() && window.liff.openWindow) {
    window.liff.openWindow({ url: absUrl, external: true });
    return;
  }
  window.location.href = pathOrUrl;
}
