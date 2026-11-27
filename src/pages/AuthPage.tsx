import { useState, type FormEvent } from 'react';
import { TUTOR_PROFILES } from '../../shared/personalization.mjs';
import { EneLogo } from '../components/ui/EneLogo.tsx';
import { ShieldIcon } from '../components/ui/Icons.tsx';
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
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const resetMessages = () => {
    setErrorMsg(null);
    setInfoMsg(null);
  };

  const switchMode = (next: AuthViewMode) => {
    resetMessages();
    setMode(next);
  };

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    resetMessages();
    if (!supabase) {
      setErrorMsg('Supabase Auth is not configured in .env yet.');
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
      setErrorMsg('Supabase Auth is not configured in .env yet.');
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
          'Account created. Check your email inbox and click the verification link before signing in.'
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
      setErrorMsg('Supabase Auth is not configured in .env yet.');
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
        'If an account exists for that email, a password reset link has been sent. Open it in this browser to set a new password.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleResetPassword = async (e: FormEvent) => {
    e.preventDefault();
    resetMessages();
    if (!supabase) {
      setErrorMsg('Supabase Auth is not configured in .env yet.');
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
    if (!supabase || !isGoogleOAuthEnabled) {
      setErrorMsg(
        'Google OAuth is not enabled in environment configuration. Enable it in Supabase Auth and set VITE_SUPABASE_GOOGLE_OAUTH_ENABLED=true.'
      );
      return;
    }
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
    <div className="min-h-screen bg-[#F9F7F3] text-[#172335]">
      <header className="border-b border-[#E0DCD5] bg-[#FFFFFF]">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4 sm:px-8">
          <button type="button" onClick={onBackToLanding} className="text-left">
            <EneLogo size="md" showFullName />
          </button>
          <Button variant="ghost" size="sm" onClick={onContinueAsGuest}>
            Continue as Guest
          </Button>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl grid-cols-1 items-start gap-10 px-5 py-10 sm:px-8 lg:grid-cols-12 lg:py-14">
        {/* Editorial Left Panel */}
        <div className="space-y-6 lg:col-span-6">
          <Badge tone="cyan">Think freely. Speak confidently.</Badge>
          <h1 className="font-editorial text-3xl font-semibold leading-tight text-[#172335] sm:text-4xl">
            Your personal English communication space.
          </h1>
          <p className="max-w-lg text-sm leading-relaxed text-[#657080]">
            Sign in to save your tutor preferences, learning goals, and consented conversation
            transcripts securely across sessions—or try Guest Mode right away without registering.
          </p>

          <Card className="p-5">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-[#657080]">
              Meet your AI Tutors
            </p>
            <div className="grid grid-cols-2 gap-3">
              {TUTOR_PROFILES.map((tutor) => (
                <div
                  key={tutor.id}
                  className="flex items-center gap-3 rounded-xl border border-[#E0DCD5] bg-[#F9F7F3] p-2.5"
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

          <div className="flex items-start gap-3 rounded-2xl border border-[#E0DCD5] bg-[#FFFFFF] p-4 text-xs leading-relaxed text-[#657080]">
            <ShieldIcon className="mt-0.5 h-4 w-4 shrink-0 text-[#007D80]" />
            <span>
              Authentication uses Supabase Auth with Row Level Security so your profile and saved
              transcripts remain private to your account. Raw microphone audio and camera video are
              never stored.
            </span>
          </div>
        </div>

        {/* Auth Form Card */}
        <div className="lg:col-span-6">
          <Card className="p-6 sm:p-8">
            {!isSupabaseConfigured && (
              <div className="mb-5 rounded-xl border border-[#F2D59F] bg-[#FEF8EC] px-4 py-3 text-xs leading-relaxed text-[#94580A]">
                <p className="font-semibold">Supabase credentials not configured</p>
                <p className="mt-1">
                  Account sign-in and registration require <code>VITE_SUPABASE_URL</code> and{' '}
                  <code>VITE_SUPABASE_ANON_KEY</code> in <code>.env</code>. You can still use{' '}
                  <strong>Continue as Guest</strong> below to practice with the live voice & camera
                  tutor.
                </p>
              </div>
            )}

            <div className="mb-6 flex items-center justify-between border-b border-[#E0DCD5] pb-4">
              <div>
                <h2 className="font-editorial text-2xl font-semibold text-[#172335]">
                  {mode === 'login' && 'Welcome back'}
                  {mode === 'register' && 'Create your account'}
                  {mode === 'forgot' && 'Reset your password'}
                  {mode === 'reset' && 'Choose a new password'}
                </h2>
                <p className="mt-1 text-xs text-[#657080]">
                  {mode === 'login' && 'Sign in to access your saved tutor profile and history.'}
                  {mode === 'register' && 'Save your preferences and consented transcripts across sessions.'}
                  {mode === 'forgot' && 'Enter your account email to receive a recovery link.'}
                  {mode === 'reset' && 'Enter a new password for your ENE account.'}
                </p>
              </div>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="mb-4 rounded-xl border border-[#F3C2C7] bg-[#FDF1F2] px-4 py-3 text-xs text-[#A42534]"
              >
                {errorMsg}
              </div>
            )}

            {infoMsg && (
              <div
                role="status"
                className="mb-4 rounded-xl border border-[#BBE5CE] bg-[#ECF8F1] px-4 py-3 text-xs text-[#15693F]"
              >
                {infoMsg}
              </div>
            )}

            {mode === 'login' && (
              <form onSubmit={handleLogin} className="space-y-4">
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
                  <TextInput
                    type="password"
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Your password"
                  />
                </FieldLabel>

                <div className="flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => switchMode('forgot')}
                    className="font-medium text-[#007D80] hover:underline"
                  >
                    Forgot password?
                  </button>
                  <button
                    type="button"
                    onClick={() => switchMode('register')}
                    className="font-medium text-[#172335] hover:text-[#007D80]"
                  >
                    Create account
                  </button>
                </div>

                <Button type="submit" size="lg" className="w-full" disabled={busy || !isSupabaseConfigured}>
                  {busy ? 'Signing in...' : 'Sign In'}
                </Button>
              </form>
            )}

            {mode === 'register' && (
              <form onSubmit={handleRegister} className="space-y-4">
                <FieldLabel label="Preferred Name (Optional)">
                  <TextInput
                    maxLength={50}
                    value={preferredName}
                    onChange={(e) => setPreferredName(e.target.value)}
                    placeholder="How your tutor should greet you"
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

                <FieldLabel label="Password" hint="Minimum 8 characters">
                  <TextInput
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Create a strong password"
                  />
                </FieldLabel>

                <FieldLabel label="Confirm Password">
                  <TextInput
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repeat password"
                  />
                </FieldLabel>

                <Button type="submit" size="lg" className="w-full" disabled={busy || !isSupabaseConfigured}>
                  {busy ? 'Creating account...' : 'Create Account'}
                </Button>

                <p className="text-center text-xs text-[#657080]">
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="font-medium text-[#007D80] hover:underline"
                  >
                    Sign in
                  </button>
                </p>
              </form>
            )}

            {mode === 'forgot' && (
              <form onSubmit={handleForgotPassword} className="space-y-4">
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

                <Button type="submit" size="lg" className="w-full" disabled={busy || !isSupabaseConfigured}>
                  {busy ? 'Sending link...' : 'Send Password Reset Link'}
                </Button>

                <p className="text-center text-xs text-[#657080]">
                  Remembered your password?{' '}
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
              <form onSubmit={handleResetPassword} className="space-y-4">
                <FieldLabel label="New Password" hint="Minimum 8 characters">
                  <TextInput
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </FieldLabel>

                <FieldLabel label="Confirm New Password">
                  <TextInput
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                  />
                </FieldLabel>

                <Button type="submit" size="lg" className="w-full" disabled={busy || !isSupabaseConfigured}>
                  {busy ? 'Updating...' : 'Update Password'}
                </Button>
              </form>
            )}

            {(mode === 'login' || mode === 'register') && (
              <>
                <div className="my-5 flex items-center gap-3 text-xs text-[#657080]">
                  <div className="h-px flex-1 bg-[#E0DCD5]" />
                  <span>or</span>
                  <div className="h-px flex-1 bg-[#E0DCD5]" />
                </div>

                <div className="space-y-2.5">
                  <Button
                    variant="secondary"
                    size="md"
                    className="w-full"
                    disabled={busy || !isGoogleOAuthEnabled}
                    onClick={() => void handleGoogleLogin()}
                    title={
                      isGoogleOAuthEnabled
                        ? 'Continue with Google'
                        : 'Configure Google OAuth in Supabase & set VITE_SUPABASE_GOOGLE_OAUTH_ENABLED=true'
                    }
                  >
                    {isGoogleOAuthEnabled
                      ? 'Continue with Google'
                      : 'Google Sign-In (Configure OAuth in .env)'}
                  </Button>

                  <Button variant="ghost" size="md" className="w-full" onClick={onContinueAsGuest}>
                    Continue as Guest (No account required)
                  </Button>
                </div>

                <p className="mt-3 text-center text-[11px] leading-relaxed text-[#657080]">
                  Guest sessions support full live voice & camera preview with server-side rate
                  limits; history stays only in this browser until you create an account.
                </p>
              </>
            )}
          </Card>
        </div>
      </main>
    </div>
  );
}
