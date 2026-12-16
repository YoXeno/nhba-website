
import { createServerClient } from "../../../lib/supabase/server";

export async function GET() {
  const supabase = await createServerClient();

  const { data, error } = await supabase
    .from("schools")
    .select("id, name, slug, city, state, region, division")
    .eq("is_active", true)
    .order("name");

  if (error) {
    console.error("Schools API error:", error.message);

    return Response.json(
      { error: "Unable to load schools." },
      { status: 500 }
    );
  }

  return Response.json({ schools: data });
}

