import { useState, type FormEvent } from "react";
import { supabase } from "../lib/supabase";
import { PasswordInput } from "./PasswordInput";

type Props = {
  reason?: string;
  onClose: () => void;
};

type Mode = "signin" | "signup" | "forgot" | "magic";

export const MIN_PASSWORD_LENGTH = 8;

const TITLES: Record<Mode, string> = {
  signin: "Sign in to continue",
  signup: "Create your account",
  forgot: "Reset your password",
  magic: "Sign in with a link",
};

/** Turns Supabase's technical messages into friendly ones. */
export function friendlyAuthError(message: string) {
  const text = message.toLowerCase();
  if (text.includes("invalid login credentials")) {
    return "That email and password don't match. Try again, or reset your password.";
  }
  if (text.includes("email not confirmed")) {
    return "Please confirm your email first. Check your inbox for the link we sent.";
  }
  if (text.includes("rate limit") || text.includes("security purposes")) {
    return "Too many attempts. Please wait a minute and try again.";
  }
  if (text.includes("password")) return message;
  return "Something went wrong. Please try again.";
}

export function SignInModal({ reason, onClose }: Props) {
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<null | "confirm" | "reset" | "magic">(null);
  const [error, setError] = useState("");

  const redirectTo = window.location.origin;

  function switchMode(next: Mode) {
    setMode(next);
    setError("");
    setPassword("");
    setConfirm("");
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!supabase || busy) return;
    const address = email.trim();
    if (!address) {
      setError("Enter your email address.");
      return;
    }
    if ((mode === "signin" || mode === "signup") && !password) {
      setError("Enter your password.");
      return;
    }
    if (mode === "signup" && password.length < MIN_PASSWORD_LENGTH) {
      setError(`Use at least ${MIN_PASSWORD_LENGTH} characters for your password.`);
      return;
    }
    if (mode === "signup" && password !== confirm) {
      setError("The two passwords don't match.");
      return;
    }

    setError("");
    setBusy(true);
    try {
      if (mode === "signin") {
        const { error: authError } = await supabase.auth.signInWithPassword({ email: address, password });
        if (authError) throw authError;
        // On success the SIGNED_IN listener in App closes this window.
      } else if (mode === "signup") {
        const { data, error: authError } = await supabase.auth.signUp({
          email: address,
          password,
          options: { emailRedirectTo: redirectTo },
        });
        if (authError) throw authError;
        if (!data.session) setSent("confirm");
      } else if (mode === "forgot") {
        const { error: authError } = await supabase.auth.resetPasswordForEmail(address, { redirectTo });
        if (authError) throw authError;
        setSent("reset");
      } else {
        const { error: authError } = await supabase.auth.signInWithOtp({
          email: address,
          options: { emailRedirectTo: redirectTo, shouldCreateUser: true },
        });
        if (authError) throw authError;
        setSent("magic");
      }
    } catch (caught) {
      setError(friendlyAuthError(caught instanceof Error ? caught.message : String(caught)));
    } finally {
      setBusy(false);
    }
  }

  const sentText = {
    confirm: "We sent a confirmation link to",
    reset: "We sent a password reset link to",
    magic: "We sent a magic sign-in link to",
  };

  const submitLabel = {
    signin: "Sign in",
    signup: "Create account",
    forgot: "Email me a reset link",
    magic: "Email me a magic link",
  }[mode];

  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="credit-modal signin-modal" role="dialog" aria-modal="true" aria-labelledby="signin-title">
        <button className="modal-close" onClick={onClose} aria-label="Close sign in">×</button>
        <span className="modal-sparkle">✦</span>
        <div className="eyebrow">WELCOME TO THE WORKSHOP</div>
        <h2 id="signin-title">{sent ? "Check your email" : TITLES[mode]}</h2>

        {sent ? (
          <>
            <p className="modal-intro">
              {sentText[sent]} <strong>{email.trim()}</strong>. Open it on this device to continue.
              It can take a minute; check your spam folder too.
            </p>
            <button type="button" className="signin-link" onClick={() => { setSent(null); switchMode("signin"); }}>
              Back to sign in
            </button>
          </>
        ) : (
          <>
            <p className="modal-intro">
              {mode === "forgot"
                ? "Enter your email and we'll send you a link to choose a new password."
                : mode === "magic"
                  ? "No password needed. We'll email you a link that signs you in."
                  : reason || "Your Santa videos and credits are saved to your account, so they're safe on any device."}
            </p>

            <form className="signin-form" onSubmit={handleSubmit} noValidate>
              <label className="field-label" htmlFor="signin-email">Email address</label>
              <input
                id="signin-email"
                className="text-input"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                disabled={busy}
              />

              {(mode === "signin" || mode === "signup") && (
                <>
                  <div className="signin-label-row">
                    <label className="field-label" htmlFor="signin-password">Password</label>
                    {mode === "signin" && (
                      <button type="button" className="signin-link" onClick={() => switchMode("forgot")}>
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <PasswordInput
                    id="signin-password"
                    autoComplete={mode === "signup" ? "new-password" : "current-password"}
                    placeholder={mode === "signup" ? `At least ${MIN_PASSWORD_LENGTH} characters` : "Your password"}
                    value={password}
                    onChange={setPassword}
                    disabled={busy}
                  />
                  {mode === "signup" && (
                    <>
                      <label className="field-label" htmlFor="signin-confirm">Repeat password</label>
                      <PasswordInput
                        id="signin-confirm"
                        autoComplete="new-password"
                        placeholder="Type it again"
                        value={confirm}
                        onChange={setConfirm}
                        disabled={busy}
                      />
                    </>
                  )}
                </>
              )}

              <button className="generate-button" type="submit" disabled={busy}>
                {busy ? "Please wait…" : submitLabel}
              </button>
            </form>

            <div className="signin-switch">
              {mode === "signin" && (
                <>
                  <p>New here? <button type="button" className="signin-link" onClick={() => switchMode("signup")}>Create an account</button></p>
                  <p><button type="button" className="signin-link" onClick={() => switchMode("magic")}>Email me a sign-in link instead</button></p>
                </>
              )}
              {mode === "signup" && (
                <p>Already have an account? <button type="button" className="signin-link" onClick={() => switchMode("signin")}>Sign in</button></p>
              )}
              {(mode === "forgot" || mode === "magic") && (
                <p><button type="button" className="signin-link" onClick={() => switchMode("signin")}>Back to sign in with a password</button></p>
              )}
            </div>
          </>
        )}

        {error && <p className="signin-error" role="alert">{error}</p>}
        <p className="demo-checkout">We only use your email to sign you in and send your receipts.</p>
      </section>
    </div>
  );
}
