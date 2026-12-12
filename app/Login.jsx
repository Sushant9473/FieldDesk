import { useState } from "react";
import { Eye, EyeOff, ArrowRight } from "lucide-react";
import { accountRequest, passwordProof } from "./password";

export function ChangePassword({ username, done }) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function change(e) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      if (form.get("next") !== form.get("confirm"))
        throw Error("Passwords do not match.");
      await accountRequest("password", {
        username,
        proof: await passwordProof(username, form.get("current")),
        next: await passwordProof(username, form.get("next")),
      });
      done();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <details>
      <summary>Change password</summary>
      <form className="stack" onSubmit={change}>
        <input hidden readOnly autoComplete="username" value={username} />
        <label className="field">
          Current password
          <input
            name="current"
            type="password"
            autoComplete="current-password"
            required
          />
        </label>
        <label className="field">
          New password (12–128 characters)
          <input
            name="next"
            type="password"
            autoComplete="new-password"
            minLength={12}
            maxLength={128}
            required
          />
        </label>
        <label className="field">
          Confirm new password
          <input
            name="confirm"
            type="password"
            autoComplete="new-password"
            required
          />
        </label>
        {error && (
          <p className="authError" role="alert">
            {error}
          </p>
        )}
        <button className="btn primary" disabled={busy}>
          Update password
        </button>
      </form>
    </details>
  );
}

export default function Login({ code }) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [show, reveal] = useState(false);
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const form = new FormData(e.currentTarget);
      const username = form.get("username").trim().toLowerCase();
      const password = form.get("password");
      if (code && form.get("confirm") !== password)
        throw Error("Passwords do not match.");
      await accountRequest(code ? "setup" : "login", {
        username,
        proof: await passwordProof(username, password),
        code: code || undefined,
      });
      location.replace("/");
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }
  return (
    <main className="splash loginScreen">
      <form onSubmit={submit} className="loginCard">
        <div className="row">
          <img src="/favicon.svg" width="38" height="38" alt="" />
          <b>FieldDesk</b>
        </div>
        <div>
          <h1>{code ? "Set up your owner account" : "Sign in"}</h1>
          <p>
            {code
              ? "Choose your login to open the private demo."
              : "Enter your FieldDesk username and password."}
          </p>
        </div>
        <label className="field">
          Username
          <input
            required
            name="username"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            pattern="[A-Za-z0-9][A-Za-z0-9._\-]{2,31}"
            title="3–32 characters, starting with a letter or number"
            placeholder={code ? "Choose a username" : "Your username"}
          />
        </label>
        <div className="field">
          <label htmlFor="password">Password</label>
          <div className="passwordBox">
            <input
              id="password"
              name="password"
              type={show ? "text" : "password"}
              required
              minLength={12}
              maxLength={128}
              autoComplete={code ? "new-password" : "current-password"}
              placeholder={code ? "At least 12 characters" : "Your password"}
            />
            <button
              type="button"
              aria-label={show ? "Hide password" : "Show password"}
              onClick={() => reveal(!show)}
            >
              {show ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
        </div>
        {code && (
          <label className="field">
            Confirm password
            <input
              name="confirm"
              type="password"
              required
              autoComplete="new-password"
            />
          </label>
        )}
        {error && (
          <p className="authError" role="alert">
            {error}
          </p>
        )}
        <button className="btn primary" disabled={busy}>
          {busy ? "Please wait…" : code ? "Create owner account" : "Sign in"}
          <ArrowRight size={17} />
        </button>
        {!code && <small>Need access? Contact your team owner.</small>}
      </form>
    </main>
  );
}
