import { auth, currentUser, send } from "./auth.js";
import { desk } from "./desk.js";

export default {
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
