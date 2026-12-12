import { auth, currentUser, send } from "./auth.js";
import { desk } from "./desk.js";

import { cleanPhotos } from "./persistence.js";
const worker = {
  async scheduled(event, env) {
    await cleanPhotos(env);
    const metrics = await env.DB.prepare(
      `SELECT
      (SELECT count(*) FROM photo_cleanup) AS cleanupBacklog,
      (SELECT count(*) FROM records WHERE key GLOB 'live:*' AND json_extract(body,'$.kind')='report' AND json_extract(body,'$.review')='Pending') AS pendingReviews`,
    ).first();
    console.info("fielddesk_health", metrics);
  },
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (
      url.protocol !== "https:" &&
      !["localhost", "127.0.0.1"].includes(url.hostname)
    )
      return Response.redirect("https://" + url.host + "/", 308);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(request);
    if (request.method === "POST") {
      if (
        request.headers.get("origin") !== url.origin ||
        request.headers.get("x-fielddesk") !== "1"
      )
        return send({ error: "Invalid request." }, 403);
    } else if (request.method !== "GET" || url.pathname !== "/api/desk") {
      return send({ error: "Unsupported request." }, 405);
    }
    try {
      if (url.pathname !== "/api/desk")
        return await auth(request, env, url.pathname);
      const user = await currentUser(request, env.DB);
      if (!user) return send({ error: "Sign in to access FieldDesk." }, 401);
      return await desk(request, env, user, ctx);
    } catch {
      return send({ error: "Request failed. Please try again." }, 500);
    }
  },
};

export default worker;
