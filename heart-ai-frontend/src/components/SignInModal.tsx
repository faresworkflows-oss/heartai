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
                {status === "sending" ? "Sending…" : "Email me a magic link"}
              </button>
            </form>
            <p className="signin-note">New here? The same link creates your account. No password needed.</p>
          </>
        )}

        {error && <p className="signin-error" role="alert">{error}</p>}
        <p className="demo-checkout">We only use your email to sign you in and send your receipts.</p>
      </section>
    </div>
  );
}
