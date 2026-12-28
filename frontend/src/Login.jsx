import React, { useEffect, useState } from "react";
import api from "./api";

const titles = {
  login: "Sign in",
  change: "Change password",
  forgot: "Forgot password?",
};
function Password({ label, name, autoComplete }) {
  const [shown, toggle] = useState(false);
  return (
    <label>
      {label}
      <div className="password-field">
        <input
          name={name}
          required
          type={shown ? "text" : "password"}
          autoComplete={autoComplete}
          minLength={autoComplete === "new-password" ? 15 : 1}
        />
        <button
          type="button"
          className="link"
          aria-label={(shown ? "Hide " : "Show ") + label}
          onClick={() => toggle(!shown)}
        >
          {shown ? "Hide" : "Show"}
        </button>
      </div>
    </label>
  );
}
export default function Login({ enter, children }) {
  const [purpose, mode] = useState("login"),
    [email, address] = useState(""),
    [ticket, setTicket] = useState(null);
  const [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [notice, notify] = useState("");
  const [seconds, count] = useState(0);
  useEffect(() => {
    if (!seconds) return;
    const timer = setTimeout(() => count(seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds]);
  function switchMode(next) {
    mode(next);
    setTicket(null);
    fail("");
    notify("");
  }
  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    const form = Object.fromEntries(new FormData(e.currentTarget));
    if (ticket && purpose !== "login" && form.newPassword !== form.confirm) {
      fail("The passwords do not match.");
      return;
    }
    wait(true);
    fail("");
    notify("");
    try {
      if (!ticket) {
        const { data } = await api.post("/auth/" + purpose, {
          email,
          password: form.password,
        });
        if (!data.challenge) throw Error("Refresh this page and try again.");
        setTicket(data.challenge);
        count(60);
      } else {
        const { data } = await api.post("/auth/verify", {
          challenge: ticket,
          purpose,
          email,
          code: form.code,
          newPassword: form.newPassword,
        });
        if (purpose === "login" && data.token) {
          localStorage.setItem("token", data.token);
          enter();
        } else {
          switchMode("login");
          notify(data.message);
        }
      }
    } catch (err) {
      fail(
        err.response?.data?.message ||
          "Unable to complete verification. Please try again.",
      );
    } finally {
      wait(false);
    }
  }
  const reset = purpose !== "login";
  return (
    <div className="login">
      <form className="panel" onSubmit={submit} key={ticket || purpose}>
        {children}
        <h1>
          {ticket
            ? reset
              ? "Set a new password"
              : "Check your email"
            : titles[purpose]}
        </h1>
        {notice && <span role="status">{notice}</span>}
        {!ticket ? (
          <>
            <small>
              {purpose === "forgot"
                ? "Enter your registered email to request a reset code."
                : "We’ll email you a verification code after checking your password."}
            </small>
            <label>
              Email address
              <input
                type="email"
                name="email"
                autoComplete="username"
                value={email}
                onChange={(e) => address(e.target.value)}
                required
              />
            </label>
            {purpose !== "forgot" && (
              <Password
                label={reset ? "Current password" : "Password"}
                name="password"
                autoComplete="current-password"
              />
            )}
          </>
        ) : (
          <>
            <small>
              {purpose === "forgot"
                ? "If registered, check the inbox for "
                : "Enter the code sent to "}
              <strong>{email}</strong>. It expires in 10 minutes.
            </small>
            <label>
              6-digit code
              <input
                className="otp"
                name="code"
                type="text"
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                autoComplete="one-time-code"
                autoFocus
                required
              />
            </label>
            {reset && (
              <>
                <Password
                  label="New password"
                  name="newPassword"
                  autoComplete="new-password"
                />
                <small>Use at least 15 characters.</small>
                <Password
                  label="Confirm new password"
                  name="confirm"
                  autoComplete="new-password"
                />
              </>
            )}
          </>
        )}
        {error && <span role="alert">{error}</span>}
        <button disabled={busy}>
          {busy
            ? "Please wait…"
            : ticket
              ? reset
                ? "Update password"
                : "Verify and sign in"
              : "Send verification code"}
        </button>
        {ticket && (
          <button
            type="button"
            disabled={busy || seconds > 0}
            className="link"
            onClick={() => switchMode(purpose)}
          >
            {seconds
              ? "Request another code in " + seconds + "s"
              : "Request another code"}
          </button>
        )}
        {!ticket && purpose === "login" ? (
          <div className="auth-links">
            <button
              className="link"
              disabled={busy}
              type="button"
              onClick={() => switchMode("forgot")}
            >
              Forgot password?
            </button>
            <button
              className="link"
              disabled={busy}
              type="button"
              onClick={() => switchMode("change")}
            >
              Change password
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={busy}
            className="link"
            onClick={() => switchMode("login")}
          >
            Back to sign in
          </button>
        )}
      </form>
    </div>
  );
}
