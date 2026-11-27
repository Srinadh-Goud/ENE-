import { useState, type FormEvent } from 'react';
import { TUTOR_PROFILES } from '../../shared/personalization.mjs';
import { EneLogo } from '../components/ui/EneLogo.tsx';
import { EyeIcon, EyeOffIcon, ShieldIcon } from '../components/ui/Icons.tsx';
import { Badge, Button, Card, FieldLabel, TextInput } from '../components/ui/Primitives.tsx';
import { TutorPortrait } from '../components/voice/TutorPortrait.tsx';
import { isGoogleOAuthEnabled, isSupabaseConfigured, supabase } from '../lib/supabaseClient.ts';

export type AuthViewMode = 'login' | 'register' | 'forgot' | 'reset';

interface AuthPageProps {
  initialMode?: AuthViewMode;
  onContinueAsGuest: () => void;
  onBackToLanding: () => void;
  onPasswordResetComplete: () => void;
}

export function AuthPage({
  initialMode = 'login',
  onContinueAsGuest,
  onBackToLanding,
  onPasswordResetComplete,
}: AuthPageProps) {
  const [mode, setMode] = useState<AuthViewMode>(initialMode);
  const [preferredName, setPreferredName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const resetMessages = () => {
    setErrorMsg(null);
    setInfoMsg(null);
  };

  const switchMode = (next: AuthViewMode) => {
    resetMessages();
    setShowPassword(false);
    setShowConfirmPassword(false);
    setMode(next);
  };

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    resetMessages();
    if (!supabase) {
      setErrorMsg('Account sign-in is unavailable right now. You can continue as a Guest.');
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) {
        setErrorMsg(error.message);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    resetMessages();
    if (!supabase) {
      setErrorMsg('Account registration is unavailable right now. You can continue as a Guest.');
      return;
    }
    if (password.length < 8) {
      setErrorMsg('Use at least 8 characters for your password.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const cleanName = preferredName.trim();
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo: window.location.origin,
          data: cleanName ? { preferred_name: cleanName } : undefined,
        },
      });
      if (error) {
        setErrorMsg(error.message);
        return;
      }
      if (!data.session) {
        setInfoMsg(
          'Account created. Check your inbox and open the verification link before signing in.'
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const handleForgotPassword = async (e: FormEvent) => {
    e.preventDefault();
    resetMessages();
    if (!supabase) {
      setErrorMsg('Password reset is unavailable right now.');
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: window.location.origin,
      });
      if (error) {
        setErrorMsg(error.message);
        return;
      }
      setInfoMsg(
        'If an account matches that email, a password reset link has been sent to your inbox.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleResetPassword = async (e: FormEvent) => {
    e.preventDefault();
    resetMessages();
    if (!supabase) {
      setErrorMsg('Password update is unavailable right now.');
      return;
    }
    if (password.length < 8) {
      setErrorMsg('Use at least 8 characters for your new password.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        setErrorMsg(error.message);
        return;
      }
      setInfoMsg('Password updated successfully.');
      onPasswordResetComplete();
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleLogin = async () => {
    resetMessages();
    if (!supabase || !isGoogleOAuthEnabled) return;
    setBusy(true);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.origin,
        },
      });
      if (error) {
        setErrorMsg(error.message);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col bg-[#F9F7F3] text-[#172335]">
      <header className="border-b border-[#E0DCD5] bg-[#FFFFFF]">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
          <button type="button" onClick={onBackToLanding} className="text-left">
            <EneLogo size="sm" showFullName />
          </button>
          <Button variant="ghost" size="sm" onClick={onContinueAsGuest}>
            Continue as Guest
          </Button>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 items-center px-4 py-4 sm:px-6 lg:py-5">
        <div className="grid w-full grid-cols-1 items-center gap-6 lg:grid-cols-12 lg:gap-8">
          {/* Compact Editorial Intro */}
          <div className="space-y-3.5 lg:col-span-5">
            <Badge tone="cyan">Think freely. Speak confidently.</Badge>
            <h1 className="font-editorial text-[clamp(1.5rem,2.5vw,2.15rem)] font-semibold leading-[1.18] text-[#172335]">
              Your calm space to speak English naturally.
            </h1>
            <p className="text-sm leading-relaxed text-[#657080]">
              Save your tutor preferences, learning goals, and consented conversation history across
              sessions—or start right away in Guest Mode.
            </p>

            {/* Compact 2x2 Tutor Preview */}
            <Card className="p-3">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#657080]">
                AI Tutor Companions
              </p>
              <div className="grid grid-cols-2 gap-2">
                {TUTOR_PROFILES.map((tutor) => (
                  <div
                    key={tutor.id}
                    className="flex min-w-0 items-center gap-2.5 rounded-xl border border-[#E0DCD5] bg-[#F9F7F3] px-2.5 py-2"
                  >
                    <TutorPortrait tutor={tutor} size="sm" />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[#172335]">{tutor.name}</p>
                      <p className="truncate text-[11px] text-[#007D80]">{tutor.title}</p>
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            <div className="flex items-start gap-2.5 rounded-xl border border-[#E0DCD5] bg-[#FFFFFF] px-3.5 py-2.5 text-xs leading-snug text-[#657080]">
              <ShieldIcon className="mt-0.5 h-4 w-4 shrink-0 text-[#007D80]" />
              <span>
                Private account storage with Row Level Security. Microphone audio and camera video
                are never recorded.
              </span>
            </div>
          </div>

          {/* Compact Auth Card */}
          <div className="w-full lg:col-span-7">
            <Card className="mx-auto w-full max-w-md p-5 sm:p-6">
              {(mode === 'login' || mode === 'register') && (
                <div
                  className="mb-4 grid grid-cols-2 rounded-xl border border-[#E0DCD5] bg-[#F5F2EC] p-1"
                  role="tablist"
                  aria-label="Authentication mode"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'login'}
                    onClick={() => switchMode('login')}
                    className={`rounded-lg py-1.5 text-xs font-semibold transition ${
                      mode === 'login'
                        ? 'bg-[#FFFFFF] text-[#172335] shadow-xs'
                        : 'text-[#657080] hover:text-[#172335]'
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'register'}
                    onClick={() => switchMode('register')}
                    className={`rounded-lg py-1.5 text-xs font-semibold transition ${
                      mode === 'register'
                        ? 'bg-[#FFFFFF] text-[#172335] shadow-xs'
                        : 'text-[#657080] hover:text-[#172335]'
                    }`}
                  >
                    Create Account
                  </button>
                </div>
              )}

              <div className="mb-3.5">
                <h2 className="font-editorial text-xl font-semibold text-[#172335]">
                  {mode === 'login' && 'Welcome back'}
                  {mode === 'register' && 'Create your account'}
                  {mode === 'forgot' && 'Reset your password'}
                  {mode === 'reset' && 'Set a new password'}
                </h2>
                <p className="mt-0.5 text-xs text-[#657080]">
                  {mode === 'login' && 'Sign in to continue with your saved tutor and history.'}
                  {mode === 'register' && 'Personalize your tutor and keep your progress.'}
                  {mode === 'forgot' && 'Enter your email to receive a password reset link.'}
                  {mode === 'reset' && 'Choose a new password for your account.'}
                </p>
              </div>

              {!isSupabaseConfigured && (
                <div className="mb-3.5 rounded-xl border border-[#F2D59F] bg-[#FEF8EC] px-3.5 py-2.5 text-xs text-[#94580A]">
                  Account sign-in is currently unavailable on this server. You can start
                  immediately using <strong>Continue as Guest</strong> below.
                </div>
              )}

              {errorMsg && (
                <div
                  role="alert"
                  className="mb-3 rounded-xl border border-[#F3C2C7] bg-[#FDF1F2] px-3.5 py-2.5 text-xs text-[#A42534]"
                >
                  {errorMsg}
                </div>
              )}

              {infoMsg && (
                <div
                  role="status"
                  className="mb-3 rounded-xl border border-[#BBE5CE] bg-[#ECF8F1] px-3.5 py-2.5 text-xs text-[#15693F]"
                >
                  {infoMsg}
                </div>
              )}

              {mode === 'login' && (
                <form onSubmit={handleLogin} className="space-y-3">
                  <FieldLabel label="Email address">
                    <TextInput
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                    />
                  </FieldLabel>

                  <FieldLabel label="Password">
                    <div className="relative">
                      <TextInput
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Your password"
                        className="pr-10"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute inset-y-0 right-2 flex items-center px-1.5 text-[#657080] hover:text-[#172335]"
                      >
                        {showPassword ? (
                          <EyeOffIcon className="h-4 w-4" />
                        ) : (
                          <EyeIcon className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </FieldLabel>

                  <div className="flex items-center justify-end text-xs">
                    <button
                      type="button"
                      onClick={() => switchMode('forgot')}
                      className="font-medium text-[#007D80] hover:underline"
                    >
                      Forgot password?
                    </button>
                  </div>

                  <Button
                    type="submit"
                    size="md"
                    className="w-full"
                    disabled={busy || !isSupabaseConfigured}
                  >
                    {busy ? 'Signing in...' : 'Sign In'}
                  </Button>
                </form>
              )}

              {mode === 'register' && (
                <form onSubmit={handleRegister} className="space-y-2.5">
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <FieldLabel label="Preferred Name">
                      <TextInput
                        maxLength={50}
                        value={preferredName}
                        onChange={(e) => setPreferredName(e.target.value)}
                        placeholder="Optional"
                      />
                    </FieldLabel>

                    <FieldLabel label="Email address">
                      <TextInput
                        type="email"
                        required
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                      />
                    </FieldLabel>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <FieldLabel label="Password (8+ chars)">
                      <div className="relative">
                        <TextInput
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={8}
                          autoComplete="new-password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Create password"
                          className="pr-9"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute inset-y-0 right-1.5 flex items-center px-1 text-[#657080] hover:text-[#172335]"
                        >
                          {showPassword ? (
                            <EyeOffIcon className="h-4 w-4" />
                          ) : (
                            <EyeIcon className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </FieldLabel>

                    <FieldLabel label="Confirm Password">
                      <div className="relative">
                        <TextInput
                          type={showConfirmPassword ? 'text' : 'password'}
                          required
                          minLength={8}
                          autoComplete="new-password"
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="Repeat password"
                          className="pr-9"
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPassword((v) => !v)}
                          aria-label={
                            showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'
                          }
                          className="absolute inset-y-0 right-1.5 flex items-center px-1 text-[#657080] hover:text-[#172335]"
                        >
                          {showConfirmPassword ? (
                            <EyeOffIcon className="h-4 w-4" />
                          ) : (
                            <EyeIcon className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </FieldLabel>
                  </div>

                  <Button
                    type="submit"
                    size="md"
                    className="w-full"
                    disabled={busy || !isSupabaseConfigured}
                  >
                    {busy ? 'Creating account...' : 'Create Account'}
                  </Button>
                </form>
              )}

              {mode === 'forgot' && (
                <form onSubmit={handleForgotPassword} className="space-y-3">
                  <FieldLabel label="Account email">
                    <TextInput
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                    />
                  </FieldLabel>

                  <Button
                    type="submit"
                    size="md"
                    className="w-full"
                    disabled={busy || !isSupabaseConfigured}
                  >
                    {busy ? 'Sending link...' : 'Send Reset Link'}
                  </Button>

                  <p className="text-center text-xs text-[#657080]">
                    <button
                      type="button"
                      onClick={() => switchMode('login')}
                      className="font-medium text-[#007D80] hover:underline"
                    >
                      Back to Sign In
                    </button>
                  </p>
                </form>
              )}

              {mode === 'reset' && (
                <form onSubmit={handleResetPassword} className="space-y-3">
                  <FieldLabel label="New Password (8+ chars)">
                    <div className="relative">
                      <TextInput
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={8}
                        autoComplete="new-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="pr-9"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute inset-y-0 right-1.5 flex items-center px-1 text-[#657080] hover:text-[#172335]"
                      >
                        {showPassword ? (
                          <EyeOffIcon className="h-4 w-4" />
                        ) : (
                          <EyeIcon className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </FieldLabel>

                  <FieldLabel label="Confirm New Password">
                    <TextInput
                      type={showConfirmPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                    />
                  </FieldLabel>

                  <Button
                    type="submit"
                    size="md"
                    className="w-full"
                    disabled={busy || !isSupabaseConfigured}
                  >
                    {busy ? 'Updating...' : 'Update Password'}
                  </Button>
                </form>
              )}

              {(mode === 'login' || mode === 'register') && (
                <>
                  <div className="my-3.5 flex items-center gap-3 text-[11px] text-[#657080]">
                    <div className="h-px flex-1 bg-[#E0DCD5]" />
                    <span>or</span>
                    <div className="h-px flex-1 bg-[#E0DCD5]" />
                  </div>

                  <div className="space-y-2">
                    {isGoogleOAuthEnabled && (
                      <Button
                        variant="secondary"
                        size="md"
                        className="w-full"
                        disabled={busy}
                        onClick={() => void handleGoogleLogin()}
                      >
                        Continue with Google
                      </Button>
                    )}

                    <Button
                      variant="secondary"
                      size="md"
                      className="w-full"
                      onClick={onContinueAsGuest}
                    >
                      Continue as Guest
                    </Button>
                  </div>

                  <p className="mt-2.5 text-center text-[11px] text-[#657080]">
                    Guest mode includes live voice and local camera preview; history stays on this
                    device until you sign in.
                  </p>
                </>
              )}
            </Card>
          </div>
        </div>
      </main>
    </div>
  );
}
