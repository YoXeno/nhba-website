import { getPublicRoster } from "@/lib/roster/service";

const headers = { "Cache-Control": "no-store" };

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!/^[a-z0-9_-]{1,160}$/i.test(slug)) {
    return Response.json({ error: "Invalid school." }, { status: 400, headers });
  }

  try {
    const roster = await getPublicRoster(slug);
    if (!roster) return Response.json({ error: "School not found." }, { status: 404, headers });

    // Keep the public payload independent of any private fields added to the service.
    const players = roster.players
      .filter((player) => player.school?.slug === slug)
      .map(({ slug, displayName, jerseyNumber, position, school }) => ({
        slug, displayName, jerseyNumber, position,
        school: school && { slug: school.slug, name: school.name },
      }));
    return Response.json({ headCoach: roster.headCoach, players }, { headers });
  } catch {
    return Response.json({ error: "Roster unavailable." }, { status: 503, headers });
  }
}
