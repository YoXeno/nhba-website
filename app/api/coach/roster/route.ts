import { getPortalAccess } from "@/lib/portal-access";
import { coachAction, getCoachRoster, RosterError } from "@/lib/roster/service";

function respond(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

async function authorize() {
  const access = await getPortalAccess();
  if (!access.signedIn) return respond({ error: "Sign in to the coach portal." }, 401);
  if (!access.isCoach || !access.isHeadCoach || !access.school || !access.discordId) {
    return respond({ error: "An active coaching assignment is required." }, 403);
  }
  return access;
}

export async function GET() {
  try {
    const coach = await authorize();
    if (coach instanceof Response) return coach;
    const { players, applications, headCoach, issues, canManage, recruitmentOpen, releaseOpen } = await getCoachRoster(coach);
    return respond({
      school: coach.school, headCoach, canManage, recruitmentOpen, releaseOpen, issues,
      players: players.map(({ id, name, releaseGranted, syncPending }) => ({
        id, name, releaseGranted, syncPending,
      })),
      applications: applications.map(({ id, name, grade, position, pendingOffer }) => ({ id, name, grade, position, pendingOffer })),
    });
  } catch {
    return respond({ error: "Roster unavailable. Try again shortly." }, 503);
  }
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  const url = new URL(request.url);
  const site = request.headers.get("sec-fetch-site");
  if (request.headers.get("origin") !== url.origin || (site && site !== "same-origin")) {
    return respond({ error: "Request not allowed." }, 403);
  }
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return respond({ error: "Expected a JSON request." }, 415);
  }
  if (Number(request.headers.get("content-length")) > 1024) {
    return respond({ error: "Request too large." }, 413);
  }

  try {
    const coach = await authorize();
    if (coach instanceof Response) return coach;

    const body: unknown = await request.json().catch(() => null);
    if (
      url.search || !body || typeof body !== "object" || Array.isArray(body) ||
      Object.keys(body).length !== 3 || !("school" in body) || body.school !== coach.school || !("action" in body) || !("id" in body) ||
      (body.action !== "revoke" && body.action !== "release" && body.action !== "retry" && body.action !== "offer") ||
      typeof body.id !== "string" || !uuid.test(body.id)
    ) {
      return respond({ error: "Invalid roster action." }, 400);
    }
    const message = await coachAction(coach, body.action, body.id);
    return respond({ message });
  } catch (error) {
    if (error instanceof RosterError) return respond({ error: error.message }, 409);
    return respond({ error: "Couldn’t confirm the action. Refresh the roster before trying again." }, 503);
  }
}
