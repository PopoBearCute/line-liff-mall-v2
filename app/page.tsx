"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, FileText, Search, Share2, X, Copy, Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  DmItem,
  calcDiscountPct,
  formatPrice,
  formatShortDate,
} from "@/lib/dm-types";
import {
  LIFF_ID,
  PENDING_SHARE_KEY,
  ensureLiffInit,
  openExternalIfInLine,
  shareProductToLine,
} from "@/lib/liff-share";

interface CampaignGroup {
  key: string;
  label: string;
  campaignEnd: string;
  items: DmItem[];
}

function formatSyncTime(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("zh-TW", {
    timeZone: "Asia/Taipei",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
}

export default function MinimalDmHomePage() {
  const [items, setItems] = useState<DmItem[]>([]);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [sharingId, setSharingId] = useState<number | null>(null);
  const [qrFallbackItem, setQrFallbackItem] = useState<DmItem | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch(`/api/dm-items?t=${Date.now()}`);
        const data = await res.json();
        if (!active) return;
        if (!res.ok || !data.success) {
          setError(data.error || "資料載入失敗");
        } else {
          setItems(data.items || []);
          setLastSyncedAt(data.lastSyncedAt || null);
        }
      } catch {
        if (active) setError("無法連線至伺服器");
      } finally {
        if (active) setIsLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Non-blocking background LIFF init when inside LINE or returning from LINE login redirect
  useEffect(() => {
    if (typeof window === "undefined") return;
    const ua = navigator.userAgent || "";
    const qs = window.location.search;
    const shouldInit =
      ua.includes("Line") ||
      qs.includes("code=") ||
      qs.includes("liff.state=") ||
      Boolean(sessionStorage.getItem(PENDING_SHARE_KEY));
    if (shouldInit) {
      void ensureLiffInit();
    }
  }, []);

  // Resume share flow automatically if returning from LINE login redirect
  useEffect(() => {
    if (isLoading || items.length === 0) return;
    const pendingId = sessionStorage.getItem(PENDING_SHARE_KEY);
    if (!pendingId) return;
    sessionStorage.removeItem(PENDING_SHARE_KEY);
    const target = items.find((i) => String(i.omo_id) === pendingId);
    if (target) {
      void (async () => {
        await ensureLiffInit();
        await handleShareItem(target);
      })();
    }
  }, [isLoading, items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) =>
      [item.name, item.multi_spec || "", item.sku || ""]
        .join(" ")
        .toLowerCase()
        .includes(q)
    );
  }, [items, searchQuery]);

  const groups = useMemo<CampaignGroup[]>(() => {
    const map = new Map<string, CampaignGroup>();
    for (const item of filteredItems) {
      const key = `${item.campaign_start}~${item.campaign_end}`;
      let grp = map.get(key);
      if (!grp) {
        grp = {
          key,
          label: `${formatShortDate(item.campaign_start)} ～ ${formatShortDate(item.campaign_end)}`,
          campaignEnd: item.campaign_end,
          items: [],
        };
        map.set(key, grp);
      }
      grp.items.push(item);
    }
    return Array.from(map.values()).sort((a, b) =>
      a.campaignEnd.localeCompare(b.campaignEnd)
    );
  }, [filteredItems]);

  const allFilteredSelected =
    filteredItems.length > 0 &&
    filteredItems.every((i) => selectedIds.has(i.omo_id));

  const toggleItem = (id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleGroup = (groupItems: DmItem[]) => {
    const allSelected = groupItems.every((i) => selectedIds.has(i.omo_id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        groupItems.forEach((i) => next.delete(i.omo_id));
      } else {
        groupItems.forEach((i) => next.add(i.omo_id));
      }
      return next;
    });
  };

  const toggleAllFiltered = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) {
        filteredItems.forEach((i) => next.delete(i.omo_id));
      } else {
        filteredItems.forEach((i) => next.add(i.omo_id));
      }
      return next;
    });
  };

  const handleExportPdf = () => {
    if (selectedIds.size === 0) {
      toast.error("請先勾選至少 1 件商品");
      return;
    }
    // Preserve display order from items list
    const orderedIds = items
      .filter((i) => selectedIds.has(i.omo_id))
      .map((i) => i.omo_id);
    const dmPath = `/dm?ids=${orderedIds.join(",")}`;
    openExternalIfInLine(dmPath);
  };

  const handleShareItem = async (item: DmItem) => {
    setSharingId(item.omo_id);
    try {
      const res = await shareProductToLine(item);
      if (res.status === "shared") {
        toast.success("已送出 LINE 團購圖卡！");
      } else if (res.status === "cancelled") {
        toast.info("已取消分享");
      } else if (res.status === "need_mobile_qr") {
        setQrFallbackItem(item);
      } else if (res.status === "error") {
        toast.error(res.message);
      }
    } finally {
      setSharingId(null);
    }
  };

  const liffEntryUrl = `https://liff.line.me/${LIFF_ID}`;
  const liffQrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(liffEntryUrl)}`;

  const handleCopyLiffLink = async () => {
    try {
      await navigator.clipboard.writeText(liffEntryUrl);
      toast.success("已複製手機分享入口網址");
    } catch {
      toast.error("複製失敗，請手動複製");
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-28">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200 shadow-xs">
        <div className="max-w-5xl mx-auto px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <img
                src="/mall-icon.png"
                alt="中油行動商城"
                className="w-8 h-8 rounded-lg object-cover border border-slate-200"
              />
              <div>
                <h1 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">
                  中油行動商城｜當期團購 DM
                </h1>
                <p className="text-xs text-slate-500">
                  當期活動中 {items.length} 件
                  {lastSyncedAt ? ` · 更新於 ${formatSyncTime(lastSyncedAt)}` : ""}
                </p>
              </div>
            </div>

            {filteredItems.length > 0 && (
              <button
                type="button"
                onClick={toggleAllFiltered}
                className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                {allFilteredSelected ? "取消全選" : "全選目前顯示"}
              </button>
            )}
          </div>

          {/* Search Bar */}
          <div className="mt-2.5 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜尋商品名稱、口味或貨號..."
              className="w-full pl-9 pr-9 py-2 text-sm bg-slate-100 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-blue-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="清除搜尋"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-5xl mx-auto px-4 py-4">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-20 text-slate-500">
            <Loader2 className="w-7 h-7 animate-spin text-blue-600 mb-2" />
            <p className="text-sm">正在載入當期團購商品...</p>
          </div>
        ) : error ? (
          <div className="bg-white border border-red-200 rounded-xl p-6 text-center text-red-600">
            <p className="font-semibold">資料載入失敗</p>
            <p className="text-sm mt-1 text-slate-500">{error}</p>
          </div>
        ) : groups.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-slate-500">
            <p className="font-semibold text-slate-700">
              {searchQuery ? "找不到符合條件的商品" : "目前沒有進行中的團購活動"}
            </p>
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="mt-3 text-sm text-blue-600 font-medium underline cursor-pointer"
              >
                清除搜尋條件
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-6">
            {groups.map((group) => {
              const groupAllSelected = group.items.every((i) =>
                selectedIds.has(i.omo_id)
              );
              return (
                <section key={group.key}>
                  <div className="flex items-center justify-between mb-2.5 px-1">
                    <div className="flex items-center gap-2">
                      <span className="inline-block w-1.5 h-4 rounded-full bg-blue-600" />
                      <h2 className="text-sm font-bold text-slate-800">
                        活動期間 {group.label}（{group.items.length} 件）
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleGroup(group.items)}
                      className="text-xs font-medium text-blue-600 hover:text-blue-700 px-2 py-1 rounded hover:bg-blue-50 cursor-pointer"
                    >
                      {groupAllSelected ? "取消本檔" : "全選本檔"}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {group.items.map((item) => {
                      const isSelected = selectedIds.has(item.omo_id);
                      const discountPct = calcDiscountPct(
                        item.origin_price,
                        item.group_buy_price
                      );
                      const isSharing = sharingId === item.omo_id;

                      return (
                        <div
                          key={item.omo_id}
                          onClick={() => toggleItem(item.omo_id)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === " " || e.key === "Enter") {
                              e.preventDefault();
                              toggleItem(item.omo_id);
                            }
                          }}
                          className={`group flex flex-col bg-white rounded-xl border transition-all cursor-pointer select-none overflow-hidden ${
                            isSelected
                              ? "border-blue-600 ring-2 ring-blue-600/20 shadow-sm"
                              : "border-slate-200 hover:border-slate-300 shadow-2xs"
                          }`}
                        >
                          <div className="flex gap-3 p-3">
                            {/* Thumbnail */}
                            <div className="relative w-24 h-24 shrink-0 rounded-lg bg-slate-100 border border-slate-100 overflow-hidden">
                              <img
                                src={item.image_url}
                                alt={item.name}
                                loading="lazy"
                                className="w-full h-full object-contain bg-white"
                              />
                              {discountPct > 0 && (
                                <span className="absolute top-1 left-1 bg-red-600 text-white text-[10px] font-bold px-1.5 py-0.5 rounded">
                                  省 {discountPct}%
                                </span>
                              )}
                            </div>

                            {/* Info */}
                            <div className="flex-1 min-w-0 flex flex-col justify-between">
                              <div>
                                <div className="flex items-start justify-between gap-2">
                                  <h3 className="text-sm font-bold text-slate-900 line-clamp-2 leading-snug">
                                    {item.name}
                                  </h3>
                                  <span
                                    className={`w-5 h-5 shrink-0 rounded-md border flex items-center justify-center mt-0.5 ${
                                      isSelected
                                        ? "bg-blue-600 border-blue-600 text-white"
                                        : "border-slate-300 bg-white text-transparent"
                                    }`}
                                  >
                                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                                  </span>
                                </div>

                                {item.multi_spec && (
                                  <p className="text-[11px] text-slate-500 truncate mt-1">
                                    規格：{item.multi_spec}
                                  </p>
                                )}
                              </div>

                              <div className="mt-2">
                                <div className="flex items-baseline gap-1.5 flex-wrap">
                                  <span className="text-lg font-extrabold text-red-600 leading-none">
                                    ${formatPrice(item.group_buy_price)}
                                  </span>
                                  {item.unit && (
                                    <span className="text-xs font-medium text-slate-600">
                                      /{item.unit}
                                    </span>
                                  )}
                                  {item.origin_price !== null &&
                                    Number(item.origin_price) >
                                      Number(item.group_buy_price) && (
                                      <span className="text-xs text-slate-400 line-through">
                                        ${formatPrice(item.origin_price)}
                                      </span>
                                    )}
                                </div>

                                <p className="text-[11px] text-slate-500 mt-1">
                                  活動至 {formatShortDate(item.campaign_end)} 止
                                  {item.min_qty ? ` · ${item.min_qty}${item.unit || "件"}成團` : ""}
                                </p>
                              </div>
                            </div>
                          </div>

                          {/* Share Button Footer */}
                          <div className="px-3 pb-3 pt-0 mt-auto">
                            <button
                              type="button"
                              disabled={isSharing}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleShareItem(item);
                              }}
                              className="w-full py-2 px-3 rounded-lg bg-[#06C755] hover:bg-[#05b34c] active:scale-[0.99] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-60"
                            >
                              {isSharing ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Share2 className="w-3.5 h-3.5" />
                              )}
                              分享至 LINE
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </main>

      {/* Sticky Bottom Action Bar */}
      <div className="fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur border-t border-slate-200 shadow-lg">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="text-sm font-bold text-slate-800">
              已勾選{" "}
              <span className="text-blue-600 text-base">{selectedIds.size}</span>{" "}
              件
            </span>
            {selectedIds.size > 0 && (
              <button
                type="button"
                onClick={() => setSelectedIds(new Set())}
                className="text-xs text-slate-500 hover:text-slate-800 underline cursor-pointer"
              >
                清空
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={handleExportPdf}
            disabled={selectedIds.size === 0}
            className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400 text-white text-sm font-bold flex items-center gap-2 transition-colors cursor-pointer disabled:cursor-not-allowed"
          >
            <FileText className="w-4 h-4" />
            輸出紙本 PDF
          </button>
        </div>
      </div>

      {/* Desktop / Non-LINE QR Fallback Modal */}
      {qrFallbackItem && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => setQrFallbackItem(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold text-slate-900">
                請用手機 LINE 掃碼分享圖卡
              </h3>
              <button
                type="button"
                onClick={() => setQrFallbackItem(null)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-center gap-3 mb-4">
              <img
                src={qrFallbackItem.image_url}
                alt={qrFallbackItem.name}
                className="w-14 h-14 rounded-lg object-contain bg-white border border-slate-100 shrink-0"
              />
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-800 line-clamp-2">
                  {qrFallbackItem.name}
                </p>
                <p className="text-sm font-extrabold text-red-600 mt-0.5">
                  ${formatPrice(qrFallbackItem.group_buy_price)}
                  {qrFallbackItem.unit ? `/${qrFallbackItem.unit}` : ""}
                </p>
              </div>
            </div>

            <div className="flex flex-col items-center">
              <a
                href={liffEntryUrl}
                className="mb-3 w-full py-2.5 rounded-xl bg-[#06C755] hover:bg-[#05b34c] text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors"
              >
                <Share2 className="w-4 h-4" />
                在 LINE App 中開啟
              </a>
              <img
                src={liffQrUrl}
                alt="LIFF 分享入口 QR Code"
                className="w-44 h-44 border border-slate-200 rounded-xl p-1 bg-white"
              />
              <p className="text-xs text-slate-500 text-center mt-2">
                若目前環境無法直接喚起分享，請點擊上方綠色按鈕或用手機 LINE 掃描此 QR Code。
              </p>
            </div>

            <button
              type="button"
              onClick={handleCopyLiffLink}
              className="mt-4 w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              複製分享入口網址
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
