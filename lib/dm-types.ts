export interface DmItem {
  omo_id: number;
  sku: string | null;
  name: string;
  product_name: string | null;
  multi_spec: string | null;
  unit: string | null;
  origin_price: number | null;
  group_buy_price: number;
  min_qty: number | null;
  is_box_shipment: boolean | null;
  image_url: string;
  share_url: string;
  select_start: string | null;
  select_end: string | null;
  campaign_start: string;
  campaign_end: string;
  status: string;
  is_active: boolean;
  synced_at: string;
}

/** Return today's YYYY-MM-DD in Asia/Taipei (UTC+8). */
export function getTaipeiToday(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const y = parts.find((p) => p.type === "year")?.value ?? "";
  const m = parts.find((p) => p.type === "month")?.value ?? "";
  const d = parts.find((p) => p.type === "day")?.value ?? "";
  return `${y}-${m}-${d}`;
}

/** Format YYYY-MM-DD as MM/DD. */
export function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const m = iso.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return iso;
  return `${m[2]}/${m[3]}`;
}

/** Format price cleanly without trailing .00. */
export function formatPrice(n: number | string | null | undefined): string {
  const num = Number(n ?? 0);
  if (Number.isNaN(num)) return "0";
  return Number.isInteger(num) ? String(num) : num.toFixed(0);
}

/** Compute integer discount percentage (e.g. 23 for 23% off), or 0 if none. */
export function calcDiscountPct(
  orig: number | null | undefined,
  price: number | string | null | undefined
): number {
  const o = Number(orig ?? 0);
  const p = Number(price ?? 0);
  if (!o || !p || o <= p) return 0;
  return Math.round((1 - p / o) * 100);
}
