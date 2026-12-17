import { connection } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET() {
  await connection();
  const headers = { "Cache-Control": "no-store" };
  try {
    const { data, error } = await createAdminClient().from("league_controls")
      .select("enabled").eq("operation", "registration").eq("scope", "league").single();
    if (!error && typeof data?.enabled === "boolean") return Response.json({ open: data.enabled }, { headers });
  } catch { /* Never infer that registration is open. */ }
  return Response.json({ open: false }, { status: 503, headers });
}
