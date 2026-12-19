import { useState, type FormEvent } from "react";
import { supabase } from "../lib/supabase";
import { MIN_PASSWORD_LENGTH, friendlyAuthError } from "./SignInModal";

type Props = {
  onDone: () => void;
  onClose: () => void;
};

/** Shown after the user opens a password-reset link (Supabase PASSWORD_RECOVERY event). */
export function SetPasswordModal({ onDone, onClose }: Props) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!supabase || busy) return;
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`Use at least ${MIN_PASSWORD_LENGTH} characters for your password.`);
      return;
    }
    if (password !== confirm) {
      setError("The two passwords don't match.");
      return;
    }
    setError("");
    setBusy(true);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (updateError) {
      setError(friendlyAuthError(updateError.message));
      return;
    }
    onDone();
  }

  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="credit-modal signin-modal" role="dialog" aria-modal="true" aria-labelledby="set-password-title">
        <button className="modal-close" onClick={onClose} aria-label="Close">×</button>
        <span className="modal-sparkle">✦</span>
        <div className="eyebrow">ALMOST THERE</div>
        <h2 id="set-password-title">Choose a new password</h2>
        <p className="modal-intro">You'll use this with your email to sign in from now on.</p>

        <form className="signin-form" onSubmit={handleSubmit} noValidate>
          <label className="field-label" htmlFor="new-password">New password</label>
          <input
            id="new-password"
            className="text-input"
            type="password"
            autoComplete="new-password"
            placeholder={`At least ${MIN_PASSWORD_LENGTH} characters`}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            disabled={busy}
          />
          <label className="field-label" htmlFor="confirm-password">Confirm password</label>
          <input
            id="confirm-password"
            className="text-input"
            type="password"
            autoComplete="new-password"
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            disabled={busy}
          />
          <button className="generate-button" type="submit" disabled={busy}>
            {busy ? "Saving…" : "Save password"}
          </button>
        </form>

        {error && <p className="signin-error" role="alert">{error}</p>}
      </section>
    </div>
  );
}
