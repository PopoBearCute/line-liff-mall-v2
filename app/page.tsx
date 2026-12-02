"use client";

import { useEffect, useMemo, useState } from "react";
import { FileText, Search, Share2, X, Copy, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { DmItem, formatPrice, formatShortDate } from "@/lib/dm-types";
import {
  PENDING_SHARE_KEY,
  buildLiffShareUrl,
  cleanShareQueryParam,
  ensureLiffInit,
  extractShareItemId,
  openExternalIfInLine,
  shareProductToLine,
} from "@/lib/liff-share";
import { HomeItemCard } from "./_components/HomeItemCard";

interface CampaignGroup {
  key: string;
  label: string;
  campaignStart: string;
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
  const [pendingShareParam, setPendingShareParam] = useState<string | null>(null);
  const [quickShareItem, setQuickShareItem] = useState<DmItem | null>(null);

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

  // Capture ?share=<id> (or liff.state) once on mount before ensureLiffInit cleans query params,
  // and clear any stuck share spinner when returning from redirect/background.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const initialShareId = extractShareItemId();
    if (initialShareId) {
      setPendingShareParam(initialShareId);
    }
    void ensureLiffInit();

    const resetSharingOnReturn = () => {
      if (document.visibilityState === "visible") {
        setSharingId(null);
      }
    };
    const resetSharingImmediate = () => setSharingId(null);

    window.addEventListener("pageshow", resetSharingImmediate);
    document.addEventListener("visibilitychange", resetSharingOnReturn);
    return () => {
      window.removeEventListener("pageshow", resetSharingImmediate);
      document.removeEventListener("visibilitychange", resetSharingOnReturn);
    };
  }, []);

  // When handed off via liff.line.me/{id}?share=<omo_id>, open a 1-tap Quick Share modal inside native LIFF
  useEffect(() => {
    if (isLoading || items.length === 0 || !pendingShareParam) return;
    const targetId = pendingShareParam;
    setPendingShareParam(null);
    void (async () => {
      await ensureLiffInit();
      cleanShareQueryParam();
      const target = items.find((i) => String(i.omo_id) === targetId);
      if (!target) return;
      const el = document.getElementById(`dm-item-${target.omo_id}`);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      if (window.liff?.isInClient?.()) {
        setQuickShareItem(target);
      } else {
        toast.info("請使用手機 LINE App 開啟此連結以直接分享圖卡");
      }
    })();
  }, [isLoading, items, pendingShareParam]);

  // After LINE login redirect, scroll to & highlight target card (user taps again to avoid popup/about:blank)
  useEffect(() => {
    if (isLoading || items.length === 0) return;
    const pendingId = sessionStorage.getItem(PENDING_SHARE_KEY);
    if (!pendingId) return;
    sessionStorage.removeItem(PENDING_SHARE_KEY);
    const target = items.find((i) => String(i.omo_id) === pendingId);
    if (target) {
      void (async () => {
        await ensureLiffInit();
        const el = document.getElementById(`dm-item-${target.omo_id}`);
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "center" });
          el.classList.add("ring-4", "ring-[#06C755]/60");
          setTimeout(() => el.classList.remove("ring-4", "ring-[#06C755]/60"), 2500);
        }
        toast.info("LINE 登入完成！請再點一次【分享至 LINE】");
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
          campaignStart: item.campaign_start,
          campaignEnd: item.campaign_end,
          items: [],
        };
        map.set(key, grp);
      }
      grp.items.push(item);
    }
    return Array.from(map.values()).sort((a, b) => {
      const startDiff = b.campaignStart.localeCompare(a.campaignStart);
      if (startDiff !== 0) return startDiff;
      const countDiff = b.items.length - a.items.length;
      if (countDiff !== 0) return countDiff;
      return b.campaignEnd.localeCompare(a.campaignEnd);
    });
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
    let navigating = false;
    try {
      const res = await shareProductToLine(item);
      if (res.status === "shared") {
        setQuickShareItem(null);
        toast.success("已送出 LINE 團購圖卡！");
      } else if (res.status === "cancelled") {
        toast.info("已取消分享");
      } else if (res.status === "redirecting") {
        navigating = true;
        toast.info("正在切換至 LINE 分享視窗...");
        setTimeout(() => setSharingId(null), 1500);
      } else if (res.status === "need_mobile_qr") {
        setQrFallbackItem(item);
      } else if (res.status === "error") {
        toast.error(res.message);
      }
    } finally {
      if (!navigating) {
        setSharingId(null);
      }
    }
  };

  const liffEntryUrl = buildLiffShareUrl(qrFallbackItem?.omo_id);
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
    <div className="min-h-screen pb-28 bg-[#f2f2f3] text-[#111]">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200 border-t-4 border-t-[#b81d33] shadow-xs">
        <div className="max-w-5xl mx-auto px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src="/mall-icon.png"
                alt="中油行動商城"
                className="w-8 h-8 shrink-0 rounded-none object-cover border border-slate-200"
              />
              <div className="min-w-0">
                <h1 className="truncate text-[15px] sm:text-lg font-bold text-slate-900 leading-tight">
                  中油行動商城｜當期團購 DM
                </h1>
                <p className="text-xs text-slate-500 truncate">
                  當期活動中 {items.length} 件
                  {lastSyncedAt ? ` · 更新於 ${formatSyncTime(lastSyncedAt)}` : ""}
                </p>
              </div>
            </div>

            {filteredItems.length > 0 && (
              <button
                type="button"
                onClick={toggleAllFiltered}
                className="shrink-0 whitespace-nowrap text-xs font-semibold px-3 py-1.5 rounded-none border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                {allFilteredSelected ? (
                  "取消全選"
                ) : (
                  <>
                    全選<span className="hidden sm:inline">目前顯示</span>
                  </>
                )}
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
              className="w-full pl-9 pr-9 py-2 text-sm bg-slate-100 border border-slate-200 rounded-none focus:outline-none focus:bg-white focus:border-[#005eb8]"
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
            <Loader2 className="w-7 h-7 animate-spin text-[#005eb8] mb-2" />
            <p className="text-sm">正在載入當期團購商品...</p>
          </div>
        ) : error ? (
          <div className="bg-white border border-red-200 rounded-none p-6 text-center text-red-600">
            <p className="font-semibold">資料載入失敗</p>
            <p className="text-sm mt-1 text-slate-500">{error}</p>
          </div>
        ) : groups.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-none p-10 text-center text-slate-500">
            <p className="font-semibold text-slate-700">
              {searchQuery ? "找不到符合條件的商品" : "目前沒有進行中的團購活動"}
            </p>
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="mt-3 text-sm text-[#005eb8] font-medium underline cursor-pointer"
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
                  <div className="bg-[#b81d33] text-white px-3 py-1.5 mb-2.5 flex items-center justify-between gap-2">
                    <h2 className="text-sm font-black tracking-wide">
                      活動期間 {group.label}（{group.items.length} 件）
                    </h2>
                    <button
                      type="button"
                      onClick={() => toggleGroup(group.items)}
                      className="border border-white/70 bg-white/10 hover:bg-white hover:text-[#b81d33] text-white text-xs font-bold px-2.5 py-0.5 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {groupAllSelected ? "取消本檔" : "全選本檔"}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {group.items.map((item) => (
                      <HomeItemCard
                        key={item.omo_id}
                        item={item}
                        isSelected={selectedIds.has(item.omo_id)}
                        isSharing={sharingId === item.omo_id}
                        onToggle={toggleItem}
                        onShare={handleShareItem}
                      />
                    ))}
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
              <span className="text-base text-[#005eb8]">
                {selectedIds.size}
              </span>{" "}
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
            className="px-5 py-2.5 rounded-none bg-[#005eb8] hover:bg-[#004c96] disabled:bg-slate-200 disabled:text-slate-400 text-white text-sm font-bold flex items-center gap-2 transition-colors cursor-pointer disabled:cursor-not-allowed"
          >
            <FileText className="w-4 h-4" />
            輸出紙本 PDF
          </button>
        </div>
      </div>

      {/* Native LIFF 1-Tap Quick Share Modal (after mobile handoff) */}
      {quickShareItem && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          onClick={() => setQuickShareItem(null)}
        >
          <div
            className="bg-white rounded-none border-[1.5px] border-[#c7c7c7] border-t-4 border-t-[#b81d33] max-w-sm w-full p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-black text-[#111]">
                確認分享此團購商品
              </h3>
              <button
                type="button"
                onClick={() => setQuickShareItem(null)}
                aria-label="關閉"
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-[#f8f9fa] border border-[#d4d4d8] p-3 flex items-center gap-3 mb-4">
              <img
                src={quickShareItem.image_url}
                alt={quickShareItem.name}
                className="w-16 h-16 object-contain bg-white border border-slate-200 shrink-0"
              />
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#111] line-clamp-2 leading-snug">
                  {quickShareItem.name}
                </p>
                <p className="text-base font-black text-[#d61f2c] mt-1">
                  ${formatPrice(quickShareItem.group_buy_price)}
                  {quickShareItem.unit ? ` / ${quickShareItem.unit}` : ""}
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={sharingId === quickShareItem.omo_id}
              onClick={() => handleShareItem(quickShareItem)}
              className="w-full py-3 rounded-none bg-[#06C755] hover:bg-[#05b34c] text-white text-sm font-black flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
            >
              {sharingId === quickShareItem.omo_id ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Share2 className="w-4 h-4" />
              )}
              選擇 LINE 群組／好友送出
            </button>

            <button
              type="button"
              onClick={() => setQuickShareItem(null)}
              className="mt-2.5 w-full py-2 rounded-none border border-[#c7c7c7] bg-white hover:bg-slate-100 text-slate-600 text-xs font-bold cursor-pointer"
            >
              先瀏覽其他商品
            </button>
          </div>
        </div>
      )}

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
