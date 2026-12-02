import { createClient } from "@supabase/supabase-js";
import { DmItem } from "./dm-types";

export function getCanonicalSiteOrigin(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || "https://cpcmall.shop").replace(
    /\/+$/,
    ""
  );
}

/** Look up a DM product item by omo_id on the server without filtering campaign dates. */
export async function getDmItemById(omoId: number): Promise<DmItem | null> {
  if (!Number.isInteger(omoId) || omoId <= 0) {
    return null;
  }

  const supabaseUrl =
    process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const supabaseKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_KEY;

  if (!supabaseUrl || !supabaseKey) {
    return null;
  }

  const supabase = createClient(supabaseUrl, supabaseKey);
  const { data, error } = await supabase
    .from("groupbuy_dm_items")
    .select("*")
    .eq("omo_id", omoId)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  return data as DmItem;
}
