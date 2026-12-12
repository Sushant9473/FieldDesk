// Offline break-glass procedure. Generates a recovery file only.
import { writeFileSync, readFileSync } from "node:fs";
import { createHmac } from "node:crypto";
import { passwordProof } from "../app/password.js";

const [username, file] = process.argv.slice(2);
if (
  !process.env.AUTH_KEY ||
  !/^[a-z0-9][a-z0-9._-]{2,31}$/.test(username || "") ||
  !file ||
  process.stdin.isTTY
)
  throw Error(
    "Use AUTH_KEY, the existing owner username, a new output path and a password piped from a secret manager.",
  );
const proof = await passwordProof(
  username,
  readFileSync(0, "utf8").replace(/\r?\n$/, ""),
);
const verifier = createHmac("sha256", process.env.AUTH_KEY)
  .update(username + ":" + proof)
  .digest("hex");
writeFileSync(
  file,
  "UPDATE accounts SET verifier='" +
    verifier +
    "',revision=revision+1 WHERE id='owner' AND active=1 AND username='" +
    username +
    "';\n",
  { flag: "wx", mode: 0o600 },
);
