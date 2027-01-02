import { after } from "next/server";
import { dispatchSupportNotifications } from "@/lib/support-notifications";
import { rpcAccess } from "@/lib/portal-access";
import { hasCapability } from "@/lib/discord-policy";
import { authorizedPost, failure, reply } from "@/lib/results/http";
import { validSlug } from "@/lib/results/public";

const categories = ["account", "recruitment", "competition", "website", "other"];
const actions = ["list", "create", "thread", "reply", "staffThread", "staffReply"];
const uuid = (value: unknown): value is string => typeof value === "string" && validSlug.test(value);
const trim = (value: unknown, max: number) =>
  typeof value === "string" && value.trim().length > 0 && value.length <= max ? value.trim() : null;

export async function POST(request: Request) {
  return authorizedPost(request, async (admin, actor, body, access) => {
    const { action, id, subject, category, message, requestId } = body;
    if (typeof action !== "string" || !actions.includes(action)) return failure(400, "Invalid support action.");
    if (action.startsWith("staff") && !hasCapability(access, "support")) return failure(403, "Support staff required.");
    if (action !== "list" && !uuid(id)) return failure(400, "Invalid ticket ID.");
    const text = trim(message, 1500);
    const title = trim(subject, 80);
    if (action === "create" && (!title || typeof category !== "string" || !categories.includes(category) || !text))
      return failure(400, "Choose a category and enter a subject and description.");
    if (["reply", "staffReply"].includes(action) && (!text || !uuid(requestId))) return failure(400, "Enter a reply.");
    // All identity and role arguments come exclusively from the verified server session.
    const { data, error } = await admin.rpc("support_ticket_command", {
      p_access: rpcAccess(access), p_actor: actor, p_action: action, p_id: action === "list" ? null : id,
      p_subject: action === "create" ? title : null, p_category: action === "create" ? category : null,
      p_message: ["create", "reply", "staffReply"].includes(action) ? text : null,
      p_request: ["reply", "staffReply"].includes(action) ? requestId : null,
    });
    if (error) {
      if (error.code === "P0002") return failure(404, "Ticket unavailable.");
      if (error.code === "42501") return failure(403, "Access denied.");
      if (error.code === "P0429") return failure(429, "Ticket limit reached. You can have up to three open tickets. Wait before sending more messages.");
      if (error.code === "22023") return failure(400, "Check the ticket details.");
      if (error.code === "23505" || error.code === "P0001") return failure(409, "Ticket closed or changed. Refresh and try again.");
      return failure(503, "Support is temporarily unavailable.");
    }
    if (["create", "reply", "staffReply"].includes(action) && uuid(id)) {
      after(async () => { await dispatchSupportNotifications(id).catch(() => undefined); });
    }
    return reply(action === "list" ? { items: data } : data);
  }, "linkedAccount");
}
