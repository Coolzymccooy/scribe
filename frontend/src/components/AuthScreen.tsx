import React, { useEffect, useMemo, useState } from "react";
import scribeAiLogo from "../assets/scribeai-logo.png";

type AuthMode = "signin" | "signup" | "reset";

type AuthScreenProps = {
  isBusy: boolean;
  error: string | null;
  notice: string | null;
  verificationHint?: string | null;
  firebaseConfigured: boolean;
  onGoogleSignIn: () => void;
  onEmailSignIn: (email: string, password: string) => Promise<void>;
  onEmailSignUp: (email: string, password: string) => Promise<void>;
  onResetPassword: (email: string) => Promise<void>;
  onResendVerification: (email: string, password: string) => Promise<void>;
};

const GoogleIcon: React.FC = () => (
  <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true">
    <path
      fill="#EA4335"
      d="M12 10.2v3.9h5.4c-.2 1.2-1.4 3.6-5.4 3.6-3.2 0-5.9-2.7-5.9-6s2.7-6 5.9-6c1.8 0 3.1.8 3.8 1.5l2.6-2.5C16.9 3.4 14.7 2.5 12 2.5 6.9 2.5 2.8 6.6 2.8 11.7s4.1 9.2 9.2 9.2c5.3 0 8.8-3.7 8.8-9 0-.6-.1-1.1-.2-1.7H12z"
    />
    <path fill="#34A853" d="M2.8 16.5l3-2.3c.8 1.8 2.6 3.1 4.9 3.1 3 0 4.8-2 5.4-3.6h4.2v2.7c-1.8 2.8-4.8 4.5-8.3 4.5-3.6 0-6.8-2-8.3-4.4z" />
    <path fill="#4A90E2" d="M20.8 11.7c0-.6-.1-1.1-.2-1.7H12v3.9h5.4c-.2 1.2-.9 2.2-1.8 2.8l2.9 2.2c1.7-1.6 2.3-3.9 2.3-7.2z" />
    <path fill="#FBBC05" d="M2.8 7.1c-.6 1.3-.9 2.8-.9 4.6s.3 3.3.9 4.6l3-2.3c-.2-.6-.3-1.2-.3-2.3s.1-1.8.3-2.3l-3-2.3z" />
  </svg>
);

const AuthScreen: React.FC<AuthScreenProps> = ({
  isBusy,
  error,
  notice,
  verificationHint,
  firebaseConfigured,
  onGoogleSignIn,
  onEmailSignIn,
  onEmailSignUp,
  onResetPassword,
  onResendVerification,
}) => {
  const [mode, setMode] = useState<AuthMode>("signin");
  useEffect(()=>{const dark=localStorage.getItem('scribeai_theme')==='dark';document.documentElement.classList.toggle('dark',dark);document.documentElement.classList.toggle('light',!dark);document.documentElement.dataset.theme=dark?'dark':'light';},[]);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  const modeLabel = useMemo(() => {
    if (mode === "signup") return "Create your account";
    if (mode === "reset") return "Reset your password";
    return "Welcome back";
  }, [mode]);

  const submitLabel = useMemo(() => {
    if (mode === "signup") return "Create account";
    if (mode === "reset") return "Send reset email";
    return "Sign in";
  }, [mode]);

  const disabled = isBusy || !firebaseConfigured;

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLocalError(null);

    const normalizedEmail = email.trim();
    if (!normalizedEmail) {
      setLocalError("Email is required.");
      return;
    }

    if (mode === "reset") {
      await onResetPassword(normalizedEmail);
      return;
    }

    if (!password.trim()) {
      setLocalError("Password is required.");
      return;
    }

    if (mode === "signup") {
      if (password.length < 6) {
        setLocalError("Password must be at least 6 characters.");
        return;
      }
      if (password !== confirmPassword) {
        setLocalError("Passwords do not match.");
        return;
      }
      await onEmailSignUp(normalizedEmail, password);
      return;
    }

    await onEmailSignIn(normalizedEmail, password);
  };

  return (
    <div className="auth-screen auth-layout">
      <header className="auth-brand-row"><button type="button" className="premium-brand" aria-label="Return to sign in" onClick={() => { setMode("signin"); setLocalError(null); }}><img src={scribeAiLogo} alt="" /><span><strong>ScribeAI</strong><small>by Tiwaton</small></span></button></header>
      <main className="auth-main">
        <section className="auth-form" aria-labelledby="auth-title">
          <div className="auth-mode-tabs" aria-label="Account options">
            {([['signin','Sign in'],['signup','Create account'],['reset','Reset']] as const).map(([key,label]) => <button key={key} type="button" aria-pressed={mode === key} disabled={isBusy} onClick={() => { setMode(key); setLocalError(null); }}>{label}</button>)}
          </div>
          <header><h1 id="auth-title">{modeLabel}</h1><p>{mode === 'reset' ? "We'll email you a password reset link." : 'Your conversations, organised and easy to return to.'}</p></header>
          <form onSubmit={handleSubmit}>
            <label htmlFor="auth-email">Email address</label>
            <input id="auth-email" type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@company.com" disabled={disabled} />
            {mode !== 'reset' && <><label htmlFor="auth-password">Password</label><input id="auth-password" type="password" autoComplete={mode==='signup'?'new-password':'current-password'} value={password} onChange={e=>setPassword(e.target.value)} placeholder="Enter your password" disabled={disabled}/></>}
            {mode === 'signup' && <><label htmlFor="auth-confirm">Confirm password</label><input id="auth-confirm" type="password" autoComplete="new-password" value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)} placeholder="Re-enter your password" disabled={disabled}/></>}
            {mode==='signin' && <button type="button" className="auth-forgot" onClick={()=>setMode('reset')} disabled={isBusy}>Forgot password?</button>}
            {mode==='signin' && verificationHint && <div className="auth-verification"><strong>Email verification required</strong><p>{verificationHint}</p><button type="button" disabled={disabled || !email.trim() || !password.trim()} onClick={async()=>{setLocalError(null);try{await onEmailSignIn(email.trim(),password);}catch(err){setLocalError(err instanceof Error ? err.message:'Could not continue.');}}}>I've verified - continue</button><button type="button" disabled={disabled || !email.trim() || !password.trim()} onClick={async()=>{setLocalError(null);try{await onResendVerification(email.trim(),password);}catch(err){setLocalError(err instanceof Error ? err.message:'Could not resend verification.');}}}>Re-send verification</button></div>}
            <button type="submit" className="premium-primary auth-submit" disabled={disabled}>{isBusy?'Please wait...':submitLabel}</button>
          </form>
          <div className="auth-divider"><span>or</span></div>
          <button type="button" className="auth-google" disabled={disabled} onClick={onGoogleSignIn}><GoogleIcon/>Continue with Google</button>
          {!firebaseConfigured && <p className="auth-feedback" role="status">Sign-in is unavailable: Firebase configuration is missing.</p>}
          {(localError || error) && <p className="auth-feedback error" role="alert">{localError || error}</p>}
          {notice && <p className="auth-feedback" role="status">{notice}</p>}
          <p className="auth-storage">Signed-in recordings attempt automatic cloud upload after local save. Upload and processing are separate and can fail.</p>
        </section>
        <aside className="auth-context"><span className="premium-eyebrow">A clearer record</span><h2>Be present.<br/>Keep the details.</h2><p>Capture conversations, review transcripts and return to decisions in one calm workspace.</p><div><strong>Record with control</strong><p>Test your microphone and share meeting audio separately.</p></div><div><strong>Pick up where you left off</strong><p>Recover available local chunks after an interruption.</p></div><small>Record only with appropriate consent.</small></aside>
      </main>
      <footer className="auth-footer">ScribeAI by Tiwaton</footer>
    </div>
  );
};
export default AuthScreen;
