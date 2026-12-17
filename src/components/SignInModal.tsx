import { useState, type FormEvent } from "react";
import { supabase } from "../lib/supabase";

type Props = {
  reason?: string;
  onClose: () => void;
};

export function SignInModal({ reason, onClose }: Props) {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState("");

  const redirectTo = window.location.origin;

  async function signInWithGoogle() {
    if (!supabase) return;
    setError("");
    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo },
    });
    if (oauthError) setError(oauthError.message);
  }

  async function sendMagicLink(event: FormEvent) {
    event.preventDefault();
    if (!supabase) return;
    const address = email.trim();
    if (!address) {
      setError("Enter your email address.");
      return;
    }
    setError("");
    setStatus("sending");
    const { error: otpError } = await supabase.auth.signInWithOtp({
      email: address,
      options: { emailRedirectTo: redirectTo, shouldCreateUser: true },
    });
    if (otpError) {
      setStatus("idle");
      setError(otpError.message);
      return;
    }
    setStatus("sent");
  }

  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="credit-modal signin-modal" role="dialog" aria-modal="true" aria-labelledby="signin-title">
        <button className="modal-close" onClick={onClose} aria-label="Close sign in">×</button>
        <span className="modal-sparkle">✦</span>
        <div className="eyebrow">WELCOME TO THE WORKSHOP</div>
        <h2 id="signin-title">{status === "sent" ? "Check your email" : "Sign in to continue"}</h2>

        {status === "sent" ? (
          <p className="modal-intro">
            We sent a magic sign-in link to <strong>{email.trim()}</strong>. Open it on this device and you'll be
            signed in. No password needed.
          </p>
        ) : (
          <>
            <p className="modal-intro">
              {reason || "Your Santa videos and credits are saved to your account, so they're safe on any device."}
            </p>

            <button type="button" className="signin-google" onClick={signInWithGoogle}>
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 48 48">
                <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
                <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
                <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
                <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C36.9 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
              </svg>
              Continue with Google
            </button>

            <div className="signin-divider"><span>or</span></div>

            <form className="signin-form" onSubmit={sendMagicLink}>
              <label className="field-label" htmlFor="signin-email">Email address</label>
              <input
                id="signin-email"
                className="text-input"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                disabled={status === "sending"}
              />
              <button className="generate-button" type="submit" disabled={status === "sending"}>
                {status === "sending" ? "Sending…" : "Email me a sign-in link"}
              </button>
            </form>
          </>
        )}

        {error && <p className="signin-error" role="alert">{error}</p>}
        <p className="demo-checkout">We only use your email to sign you in and send your receipts.</p>
      </section>
    </div>
  );
}
