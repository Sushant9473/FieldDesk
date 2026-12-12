import { india } from "../app/model.js";

const utf8 = new TextEncoder();
const hex = (bytes) =>
  Array.from(new Uint8Array(bytes), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
export async function digest(value) {
  return hex(await crypto.subtle.digest("SHA-256", utf8.encode(value)));
}
const validProof = (value) =>
  typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
const equal = (a, b) =>
  validProof(a) &&
  validProof(b) &&
  crypto.subtle.timingSafeEqual(utf8.encode(a), utf8.encode(b));

// The browser stretches the password. Keep the additional HMAC key outside D1.
export async function verifier(env, username, proof) {
  if (!env.AUTH_KEY || !validProof(proof))
    throw Error("Invalid login configuration");
  const key = await crypto.subtle.importKey(
    "raw",
    utf8.encode(env.AUTH_KEY),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return hex(
    await crypto.subtle.sign("HMAC", key, utf8.encode(username + ":" + proof)),
  );
}

export const send = (body, status = 200, headers = {}) =>
  Response.json(body, {
    status,
    headers: { "Cache-Control": "private,no-store", ...headers },
  });
const unauthorized = () =>
  send({ error: "Incorrect username or password." }, 401);
const lifetime = 12 * 3600;
function cookie(token) {
  return (
    "__Host-fielddesk=" +
    token +
    "; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=" +
    (token ? lifetime : 0)
  );
}
async function sessionDigest(request) {
  const token = request.headers
    .get("cookie")
    ?.match(/(?:^|;\s*)__Host-fielddesk=([0-9a-f]{64})(?:;|$)/)?.[1];
  return token ? digest(token) : null;
}
export async function currentUser(request, db) {
  const hash = await sessionDigest(request);
  if (!hash) return null;
  return db
    .prepare(
      `SELECT a.id, a.username, a.revision FROM sessions s JOIN accounts a
    ON s.account=a.id AND a.revision=s.revision
    WHERE s.digest=? AND s.expires>? AND a.active=1`,
    )
    .bind(hash, Date.now())
    .first();
}

export async function auth(request, env, path) {
  const db = env.DB;
  if (path === "/api/logout") {
    const hash = await sessionDigest(request);
    if (hash)
      await db.prepare("DELETE FROM sessions WHERE digest=?").bind(hash).run();
    return send({ ok: true }, 200, { "Set-Cookie": cookie("") });
  }
  if (
    path !== "/api/login" &&
    path !== "/api/setup" &&
    path !== "/api/password"
  )
    return send({ error: "Unknown endpoint." }, 404);
  const ip = request.headers.get("CF-Connecting-IP") || "local";
  if (!(await env.AUTH_LIMIT.limit({ key: "ip:" + ip })).success)
    return send({ error: "Please wait a minute before trying again." }, 429);
  if (Number(request.headers.get("content-length")) > 2048)
    return send({ error: "Invalid request." }, 400);
  const reader = request.body?.getReader();
  if (!reader) return unauthorized();
  let raw = "";
  const decoder = new TextDecoder();
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    raw += decoder.decode(value, { stream: true });
    if (raw.length > 2048) {
      await reader.cancel();
      return send({ error: "Invalid request." }, 400);
    }
  }
  let data;
  try {
    data = JSON.parse(raw + decoder.decode());
  } catch {
    return unauthorized();
  }
  if (
    !data ||
    typeof data.username !== "string" ||
    !/^[a-z0-9][a-z0-9._-]{2,31}$/.test(data.username) ||
    !validProof(data.proof)
  )
    return unauthorized();
  const { username, proof } = data;
  if (!(await env.AUTH_LIMIT.limit({ key: "name:" + username })).success)
    return send({ error: "Please wait a minute before trying again." }, 429);
  const check = await verifier(env, username, proof);
  let account;
  if (path === "/api/setup") {
    if (
      !validProof(data.code) ||
      !equal(await digest(data.code), env.SETUP_HASH) ||
      (await db.prepare("SELECT id FROM accounts WHERE id='owner'").first())
    )
      return send(
        { error: "This setup link is invalid or already used." },
        403,
      );
    // Two simultaneous claims cannot both succeed. No public first-user registration.
    await db.batch([
      db
        .prepare(
          "INSERT INTO accounts(id,username,verifier,active) VALUES('owner',?,?,1)",
        )
        .bind(username, check),
      db.prepare("INSERT INTO records(key,body) VALUES('owner',?)").bind(
        JSON.stringify({
          day: india(),
          live: false,
          company: "FieldDesk",
        }),
      ),
    ]);
    account = { id: "owner", revision: 1 };
  } else {
    account = await db
      .prepare(
        "SELECT id,verifier,revision FROM accounts WHERE username=? AND active=1",
      )
      .bind(username)
      .first();
    if (!equal(check, account?.verifier ?? "0".repeat(64)) || !account)
      return unauthorized();
    if (path === "/api/password") {
      const user = await currentUser(request, db);
      if (
        user?.id !== account.id ||
        !validProof(data.next) ||
        data.next === proof
      )
        return send(
          { error: "Check your session and use a different new password." },
          400,
        );
      const result = await db
        .prepare(
          "UPDATE accounts SET verifier=?,revision=revision+1 WHERE id=? AND revision=?",
        )
        .bind(
          await verifier(env, username, data.next),
          account.id,
          account.revision,
        )
        .run();
      if (!result.meta.changes) return unauthorized();
      account.revision++;
    }
  }
  const token = hex(crypto.getRandomValues(new Uint8Array(32)));
  await db.batch([
    db.prepare("DELETE FROM sessions WHERE expires<=?").bind(Date.now()),
    db
      .prepare(
        "INSERT INTO sessions(digest,account,revision,expires) VALUES(?,?,?,?)",
      )
      .bind(
        await digest(token),
        account.id,
        account.revision,
        Date.now() + lifetime * 1000,
      ),
  ]);
  return send({ ok: true }, 200, { "Set-Cookie": cookie(token) });
}

// Batch account changes with the business record. Never include secrets in history.
export async function memberStatement(env, person, previous, proof) {
  const { id, username, active } = person;
  if (proof) {
    if (!validProof(proof)) throw Error("Invalid password.");
    return env.DB.prepare(
      `INSERT INTO accounts(id,username,verifier,active) VALUES(?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET username=excluded.username,verifier=excluded.verifier,
      active=excluded.active,revision=accounts.revision+1`,
    ).bind(id, username, await verifier(env, username, proof), Number(active));
  }
  if (!previous || username !== previous.username)
    throw Error("Set a password for this username.");
  return env.DB.prepare(
    "UPDATE accounts SET active=?,revision=revision+1 WHERE id=?",
  ).bind(Number(active), id);
}

// A session alone cannot authorize workspace removal.
export async function confirmOwner(env, user, proof) {
  if (user.id !== "owner" || !validProof(proof)) return false;
  if (!(await env.AUTH_LIMIT.limit({ key: "name:" + user.username })).success)
    throw Error("Please wait a minute before trying again.");
  const account = await env.DB.prepare(
    "SELECT verifier FROM accounts WHERE id='owner' AND revision=? AND active=1",
  )
    .bind(user.revision)
    .first();
  return equal(await verifier(env, user.username, proof), account?.verifier);
}
