import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { DmItem, getTaipeiToday } from "@/lib/dm-types";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const idsParam = searchParams.get("ids");

  const supabaseUrl =
    process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const supabaseKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SERVICE_KEY;

  if (!supabaseUrl || !supabaseKey) {
    return NextResponse.json(
      { success: false, error: "伺服器缺少 Supabase 連線設定" },
      { status: 500 }
    );
  }

  try {
    const supabase = createClient(supabaseUrl, supabaseKey);
    const today = getTaipeiToday();

    let query = supabase
      .from("groupbuy_dm_items")
      .select("*")
      .eq("is_active", true)
      .lte("campaign_start", today)
      .gte("campaign_end", today)
      .order("campaign_start", { ascending: false })
      .order("campaign_end", { ascending: false })
      .order("omo_id", { ascending: false });

    let requestedIds: number[] | null = null;
    if (idsParam) {
      requestedIds = idsParam
        .split(",")
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isInteger(n) && n > 0);

      if (requestedIds.length === 0) {
        return NextResponse.json({
          success: true,
          today,
          lastSyncedAt: null,
          items: [],
        });
      }
      query = query.in("omo_id", requestedIds);
    }

    const { data, error } = await query;
    if (error) throw error;

    let items = (data || []) as DmItem[];
    if (requestedIds) {
      const orderMap = new Map(requestedIds.map((id, idx) => [id, idx]));
      items = items.sort(
        (a, b) => (orderMap.get(a.omo_id) ?? 9999) - (orderMap.get(b.omo_id) ?? 9999)
      );
    }

    const lastSyncedAt =
      items.reduce<string | null>((latest, item) => {
        if (!item.synced_at) return latest;
        return !latest || item.synced_at > latest ? item.synced_at : latest;
      }, null) || null;

    return NextResponse.json({
      success: true,
      today,
      lastSyncedAt,
      items,
    });
  } catch (err) {
    console.error("[API dm-items] Failed:", err);
    const message = err instanceof Error ? err.message : "資料讀取失敗";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
