"use client";

import { useEffect, useMemo, useState } from "react";
import { FileText, Search, X, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { DmItem, formatShortDate } from "@/lib/dm-types";
import { openExternalIfInLine, triggerLineShare } from "@/lib/line-share";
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

  const handleShareItem = (item: DmItem) => {
    triggerLineShare(item);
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
    </div>
  );
}
