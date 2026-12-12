const utf8 = new TextEncoder();
export async function passwordProof(username, password) {
  if (password.length < 12 || password.length > 128)
    throw Error("Use a password of 12 to 128 characters.");
  const key = await crypto.subtle.importKey(
    "raw",
    utf8.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      iterations: 600000,
      salt: utf8.encode(
        "fielddesk.scalermail.com/v1/" + username.trim().toLowerCase(),
      ),
    },
    key,
    256,
  );
  return Array.from(new Uint8Array(bits), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}

export async function accountRequest(path, data) {
  const response = await fetch("/api/" + path, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-fielddesk": "1" },
    body: JSON.stringify(data),
  });
  if (!response.ok)
    throw Error((await response.json()).error || "Request failed.");
}
