import { randomBytes, createHash } from "node:crypto";
import { writeFileSync, existsSync } from "node:fs";
const path = "cloudflare/.dev.vars";
if (existsSync(path)) {
  console.log(
    "Local configuration already exists. Existing secrets have been preserved.",
  );
} else {
  const code = randomBytes(32).toString("hex");
  const hash = createHash("sha256").update(code).digest("hex");
  writeFileSync(
    path,
    "AUTH_KEY=" +
      randomBytes(32).toString("hex") +
      "\nSETUP_HASH=" +
      hash +
      "\n",
    { flag: "wx", mode: 0o600 },
  );
  console.log(
    "Save this private local setup URL. Start npm run dev and open it once.\nhttp://127.0.0.1:8790/#setup=" +
      code,
  );
}
