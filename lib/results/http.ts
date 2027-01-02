import "server-only";
import { getPortalAccess, type PortalAccess } from "@/lib/portal-access";
import { createAdminClient } from "@/lib/supabase/admin";
import { InvalidResult } from "./box-score";

export function reply(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

export function failure(status: number, error: string) {
  return reply({ error }, status);
}

export function databaseError(error: { code: string }) {
  switch (error.code) {
    case "42501": return failure(403, "Access denied.");
    case "P0002": return failure(404, "Game unavailable.");
    case "22023": return failure(400, "Invalid decision or incomplete evidence.");
    case "P0429": return failure(429, "Please wait before trying again.");
    case "23505":
    case "P0001":
    case "40001": return failure(409, "Conflict or incomplete prerequisites. Refresh and review the game.");
    default: return failure(503, "League service unavailable.");
  }
}

type Handler = (admin: ReturnType<typeof createAdminClient>, actor: string,
  body: Record<string, unknown>, access: PortalAccess) => Promise<Response>;

export async function authorizedPost(request: Request, run: Handler, scope: "staffOrCoach" | "linkedAccount" = "staffOrCoach") {
  const origin = request.headers.get("origin");
  if (origin !== new URL(request.url).origin ||
      request.headers.get("sec-fetch-site") === "cross-site") return failure(403, "Invalid origin.");
  if (request.headers.get("content-type")?.split(";")[0].toLowerCase() !== "application/json") {
    return failure(415, "Use application/json.");
  }
  const limit = scope === "linkedAccount" ? 16 * 1024 : 320 * 1024;
  if (Number(request.headers.get("content-length")) > limit) return failure(413, "Request too large.");
  try {
    const access = await getPortalAccess();
    if (!access.signedIn) return failure(401, "Sign in required.");
    if (!access.authId || (scope === "linkedAccount" ? !access.discordId : (!access.isStaff && !access.isHeadCoach))) return failure(403, "Access denied.");
    const reader = request.body?.getReader();
    if (!reader) return failure(400, "Missing JSON.");
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        return failure(413, "Request too large.");
      }
      chunks.push(value);
    }
    const body = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks)));
    if (!body || typeof body !== "object" || Array.isArray(body)) return failure(400, "Invalid JSON.");
    return await run(createAdminClient(), access.authId, body, access);
  } catch (e) {
    if (e instanceof SyntaxError) return failure(400, "Invalid JSON.");
    if (e instanceof InvalidResult) return failure(422, e.message);
    return failure(503, "League service unavailable.");
  }
}
