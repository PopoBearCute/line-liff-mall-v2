import { DmItem, formatPrice, formatShortDate } from "./dm-types";

export const LIFF_ID =
  process.env.NEXT_PUBLIC_LIFF_ID || "2008798234-72bJqeYx";

export const PENDING_SHARE_KEY = "pending_share_omo_id";

interface LiffSdk {
  init: (config: { liffId: string }) => Promise<void>;
  isLoggedIn: () => boolean;
  login: (loginConfig?: { redirectUri?: string }) => void;
  logout: () => void;
  getProfile: () => Promise<{
    userId: string;
    displayName: string;
    pictureUrl?: string;
  }>;
  getIDToken: () => string | null;
  getContext: () => Record<string, unknown> | null;
  getOS: () => string;
  getLanguage: () => string;
  getVersion: () => string;
  isInClient: () => boolean;
  getDecodedIDToken: () => unknown;
  isApiAvailable: (name: string) => boolean;
  shareTargetPicker: (messages: unknown[]) => Promise<unknown>;
  openWindow?: (params: { url: string; external?: boolean }) => void;
}

declare global {
  interface Window {
    liff?: LiffSdk;
  }
}

let liffInitPromise: Promise<boolean> | null = null;
let liffReady = false;

export function isLiffReady(): boolean {
  return liffReady;
}

export function isMobileDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  if (/Android|iPhone|iPad|iPod|Line\//i.test(navigator.userAgent)) return true;
  return navigator.maxTouchPoints > 1 && /Macintosh/i.test(navigator.userAgent);
}

export function buildLiffShareUrl(omoId?: number): string {
  return omoId
    ? `https://liff.line.me/${LIFF_ID}?share=${omoId}`
    : `https://liff.line.me/${LIFF_ID}`;
}

export function extractShareItemId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const direct = params.get("share");
    if (direct) return direct;
    const liffState = params.get("liff.state");
    if (liffState) {
      const queryPart = liffState.includes("?")
        ? liffState.slice(liffState.indexOf("?"))
        : liffState.startsWith("share=")
          ? `?${liffState}`
          : "";
      if (queryPart) {
        return new URLSearchParams(queryPart).get("share");
      }
    }
  } catch {
    // ignore malformed URL
  }
  return null;
}

export function cleanShareQueryParam(): void {
  if (typeof window === "undefined") return;
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.has("share")) {
      url.searchParams.delete("share");
      window.history.replaceState({}, "", url.toString());
    }
  } catch {
    // ignore invalid URL
  }
}

function cleanOAuthQueryParams(): void {
  try {
    const url = new URL(window.location.href);
    const oauthKeys = ["code", "state", "liffClientId", "liffRedirectUri", "liff.state"];
    let changed = false;
    for (const k of oauthKeys) {
      if (url.searchParams.has(k)) {
        url.searchParams.delete(k);
        changed = true;
      }
    }
    if (changed) {
      window.history.replaceState({}, "", url.toString());
    }
  } catch {
    // ignore invalid URL
  }
}

async function waitForLiffGlobal(timeoutMs = 1500): Promise<boolean> {
  if (typeof window === "undefined") return false;
  if (window.liff) return true;
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    await new Promise((r) => setTimeout(r, 100));
    if (window.liff) return true;
  }
  return false;
}

/** Lazily initialize LIFF without blocking initial page rendering. */
export async function ensureLiffInit(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  if (liffReady) return true;
  if (liffInitPromise) return liffInitPromise;

  liffInitPromise = (async () => {
    const ready = await waitForLiffGlobal(6000);
    if (!ready || !window.liff) {
      liffInitPromise = null;
      return false;
    }
    try {
      await window.liff.init({ liffId: LIFF_ID });
      liffReady = true;
      cleanOAuthQueryParams();
      return true;
    } catch (err) {
      console.warn("[LIFF] Lazy init failed:", err);
      liffInitPromise = null;
      return false;
    }
  })();

  return liffInitPromise;
}

/** Build minimalist LINE Flex bubble with image, name, price, deadline, and direct order button. */
export function buildMinimalProductFlex(item: DmItem) {
  const cleanName = (item.name || "團購精選商品")
    .replace(/[\x00-\x1F\x7F]/g, "")
    .trim()
    .slice(0, 60);
  const priceText = `$${formatPrice(item.group_buy_price)}${item.unit ? ` / ${item.unit}` : ""}`;
  const hasOrig =
    item.origin_price !== null &&
    Number(item.origin_price) > Number(item.group_buy_price);

  const priceRowContents: Record<string, unknown>[] = [
    {
      type: "text",
      text: `團購價 ${priceText}`,
      weight: "bold",
      size: "lg",
      color: "#DC2626",
      flex: 0,
    },
  ];

  if (hasOrig) {
    priceRowContents.push({
      type: "text",
      text: `原價 $${formatPrice(item.origin_price)}`,
      size: "xs",
      color: "#94A3B8",
      decoration: "line-through",
      gravity: "bottom",
      margin: "md",
      flex: 0,
    });
  }

  return {
    type: "flex",
    altText: `${cleanName} 團購價 $${formatPrice(item.group_buy_price)}`,
    contents: {
      type: "bubble",
      size: "mega",
      hero: {
        type: "image",
        url: item.image_url,
        size: "full",
        aspectRatio: "1:1",
        aspectMode: "fit",
        backgroundColor: "#FFFFFF",
      },
      body: {
        type: "box",
        layout: "vertical",
        spacing: "sm",
        contents: [
          {
            type: "text",
            text: cleanName,
            weight: "bold",
            size: "md",
            wrap: true,
            maxLines: 2,
            color: "#0F172A",
          },
          {
            type: "box",
            layout: "baseline",
            contents: priceRowContents,
          },
          {
            type: "text",
            text: `活動至 ${formatShortDate(item.campaign_end)} 止`,
            size: "xs",
            color: "#64748B",
          },
        ],
      },
      footer: {
        type: "box",
        layout: "vertical",
        contents: [
          {
            type: "button",
            style: "primary",
            height: "sm",
            color: "#E63946",
            action: {
              type: "uri",
              label: "立即下單",
              uri: item.share_url,
            },
          },
        ],
      },
    },
  };
}

export type ShareResult =
  | { status: "shared" }
  | { status: "cancelled" }
  | { status: "redirecting" }
  | { status: "need_mobile_qr" }
  | { status: "error"; message: string };

/** Share a single item to LINE using shareTargetPicker when available, or signal QR fallback. */
export async function shareProductToLine(item: DmItem): Promise<ShareResult> {
  if (!liffReady) {
    await ensureLiffInit();
  }

  const liff = window.liff;
  const inClient = Boolean(liffReady && liff?.isInClient?.());

  // Mobile external/in-app browsers (Safari, Chrome, LINE standard WebView):
  // Hand off directly to liff.line.me so LINE opens the native LIFF container,
  // avoiding iOS blank popups and Android shareTargetPicker Promise hangs.
  if (isMobileDevice() && !inClient) {
    window.location.href = buildLiffShareUrl(item.omo_id);
    return { status: "redirecting" };
  }

  if (!liffReady || !liff) {
    return { status: "need_mobile_qr" };
  }

  if (inClient) {
    if (!liff.isLoggedIn()) {
      sessionStorage.setItem(PENDING_SHARE_KEY, String(item.omo_id));
      const cleanRedirectUri = `${window.location.origin}${window.location.pathname}`;
      liff.login({ redirectUri: cleanRedirectUri });
      return { status: "redirecting" };
    }

    if (!liff.isApiAvailable("shareTargetPicker")) {
      return { status: "error", message: "請將 LINE 更新至最新版本後再試" };
    }

    try {
      const flexMsg = buildMinimalProductFlex(item);
      const res = await liff.shareTargetPicker([flexMsg]);
      return res ? { status: "shared" } : { status: "cancelled" };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.toLowerCase().includes("cancel")) {
        return { status: "cancelled" };
      }
      return { status: "error", message: msg || "分享失敗" };
    }
  }

  // Desktop external browser
  if (!liff.isLoggedIn()) {
    sessionStorage.setItem(PENDING_SHARE_KEY, String(item.omo_id));
    const cleanRedirectUri = `${window.location.origin}${window.location.pathname}`;
    liff.login({ redirectUri: cleanRedirectUri });
    return { status: "redirecting" };
  }

  if (!liff.isApiAvailable("shareTargetPicker")) {
    return { status: "need_mobile_qr" };
  }

  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  try {
    const flexMsg = buildMinimalProductFlex(item);
    const pickerOutcome = await Promise.race([
      liff.shareTargetPicker([flexMsg]).then((res) =>
        res ? ({ status: "shared" } as const) : ({ status: "cancelled" } as const)
      ),
      new Promise<ShareResult>((resolve) => {
        timeoutId = setTimeout(() => resolve({ status: "need_mobile_qr" }), 25000);
      }),
    ]);
    return pickerOutcome;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.toLowerCase().includes("cancel")) {
      return { status: "cancelled" };
    }
    return { status: "error", message: msg || "分享失敗" };
  } finally {
    if (timeoutId !== undefined) clearTimeout(timeoutId);
  }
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
