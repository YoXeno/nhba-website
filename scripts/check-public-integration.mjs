// Run against a local Next server. No cookies, redirect following or response body logging.
const port = Number(process.argv[2] ?? "3000");
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("Provide a valid local port.");
}
// Next normalizes loopback IPs to localhost in the Route Handler request URL.
const origin = `http://localhost:${port}`;
const emptyPost = { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" };

async function check(path, expected, options = {}, verify = () => true) {
  const label = `${options.method ?? "GET"} ${path}`;
  try {
    const response = await fetch(origin + path, {
      ...options,
      redirect: "manual",
      signal: AbortSignal.timeout(20000),
    });
    if (response.status !== expected || !(await verify(response))) {
      console.error(`FAIL ${label} (HTTP ${response.status}, expected ${expected} and a valid response)`);
      process.exitCode = 1;
      return;
    }
    console.log(`PASS ${label} (HTTP ${response.status})`);
  } catch {
    console.error(`FAIL ${label} (request failed or unreadable response)`);
    process.exitCode = 1;
  }
}

function redirectedTo(pathname, parameter, expected) {
  return (response) => {
    const location = response.headers.get("location");
    if (!location) return false;
    const url = new URL(location, origin);
    return url.pathname === pathname && (!parameter || url.searchParams.get(parameter) === expected);
  };
}

await check("/api/schools", 200, {}, async (response) => {
  const { schools } = await response.json();
  if (!Array.isArray(schools)) return false;
  console.log(`Directory returned ${schools.length} active schools`);
  return new Set(schools.map((school) => school.slug)).size === schools.length &&
    schools.every((school) => ["id", "name", "region", "division", "slug"].every(
      (field) => typeof school[field] === "string" && school[field].trim().length > 0,
    ));
});
await check("/api/account/status", 200, {}, async (response) => {
  const account = await response.json();
  return response.headers.get("cache-control")?.includes("no-store") &&
    account.signedIn === false && account.verified === false && account.roleSynced === false;
});
await check("/api/staff/management", 403);
await check("/api/staff/management", 403, emptyPost);
await check("/api/player-applications", 400, emptyPost);
await check("/api/discord/interactions", 401, emptyPost);
await check("/api/discord/verify", 403, emptyPost);
await check("/api/auth/discord", 307, {}, (response) =>
  redirectedTo("/auth/v1/authorize", "provider", "discord")(response) &&
  new URL(response.headers.get("location")).searchParams.has("code_challenge") &&
  response.headers.has("set-cookie")
);
await check("/auth/callback", 307, {}, redirectedTo("/register", "account_error", "discord"));
await check("/api/roblox", 307, {}, redirectedTo("/api/auth/discord"));
await check("/api/roblox/callback", 307, {}, redirectedTo("/register", "roblox_result", "state_error"));

await check("/api/recruitment",401);
await check("/api/recruitment",403,emptyPost);
await check("/api/coach/roster",401);
await check("/api/coach/roster",403,emptyPost);
await check("/auth/callback?next=//example.org",307,{},response => new URL(response.headers.get("location")).pathname==="/register");

const sameOrigin = { ...emptyPost, headers: { ...emptyPost.headers, origin } };
await check("/api/coach/roster",401,sameOrigin);
await check("/api/results",401,sameOrigin);
await check("/api/competition",401,sameOrigin);
await check("/api/staff/management",403,sameOrigin);
// These pages stream a redirect in the React response after the layout is sent.
for (const portal of ["coach", "staff"]) {
  await check("/" + portal, 200, {}, async response => {
    const html = await response.text();
    return html.includes("NEXT_REDIRECT;replace;/" + portal + "/login;307;") &&
      !html.includes("Head coach requests") && !html.includes("Assigned School");
  });
}

for (const path of ["/staff/login","/coach/login"]) {
  await check(path,200,{},async response => {
    const html = await response.text();
    return html.includes("Continue with Discord") && !html.includes("NEXT_REDIRECT");
  });
}
await check("/api/registration",200,{},async response =>
  response.headers.get("cache-control")?.includes("no-store") && typeof (await response.json()).open === "boolean");
for (const path of ["/register", "/legal", "/legal/terms", "/legal/privacy"]) {
  await check(path,200,{},async response=>(await response.text()).includes("<h1"));
}
