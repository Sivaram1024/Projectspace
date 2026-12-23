import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '@/context/auth-context';
import { supabase } from '@/lib/supabase';
import { queryClient } from '@/lib/query-client';
import { PlaceTrackLogo } from '@/components/auth/placetrack-logo';
import { PlaceTrackIllustration } from '@/components/ui3d/CareerIllustrations';
import { cn } from '@/lib/utils';

interface ResetPasswordPageProps {
  onRedirectToLogin: () => void;
}

interface PasswordRule {
  id: string;
  label: string;
  test: (pw: string) => boolean;
}

const PASSWORD_RULES: PasswordRule[] = [
  { id: 'length', label: '8+ characters', test: (pw) => pw.length >= 8 },
  { id: 'upper', label: 'Uppercase', test: (pw) => /[A-Z]/.test(pw) },
  { id: 'lower', label: 'Lowercase', test: (pw) => /[a-z]/.test(pw) },
  { id: 'number', label: 'Number', test: (pw) => /[0-9]/.test(pw) },
  { id: 'special', label: 'Special char', test: (pw) => /[^A-Za-z0-9]/.test(pw) },
];

export function ResetPasswordPage({ onRedirectToLogin }: ResetPasswordPageProps) {
  const {
    user,
    session,
    loading: authLoading,
    isConfigured,
    isRecoverySession,
    authError,
    clearAuthError,
    clearRecoverySession,
    updatePassword,
  } = useAuth();

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [shakeCount, setShakeCount] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isValidatingSession, setIsValidatingSession] = useState(true);
  const [sessionValid, setSessionValid] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [verifiedEmail, setVerifiedEmail] = useState<string | null>(null);

  const [isTabHidden, setIsTabHidden] = useState<boolean>(
    typeof document !== 'undefined' ? document.hidden : false
  );
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
    return false;
  });

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleVisibility = () => setIsTabHidden(document.hidden);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handleChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  // Validate recovery session against Supabase Auth
  useEffect(() => {
    let cancelled = false;

    if (isSuccess) {
      setIsValidatingSession(false);
      return;
    }

    if (authLoading) {
      setIsValidatingSession(true);
      return;
    }

    if (!isConfigured || !session || !isRecoverySession) {
      setSessionValid(false);
      setIsValidatingSession(false);
      return;
    }

    const verifyRecoveryUser = async () => {
      setIsValidatingSession(true);
      try {
        const { data, error } = await supabase.auth.getUser();
        if (cancelled) return;

        if (error || !data?.user) {
          setSessionValid(false);
          setFormError(error?.message || 'Your password recovery session is invalid or has expired.');
        } else {
          setSessionValid(true);
          setVerifiedEmail(data.user.email || user?.email || null);
          if (typeof window !== 'undefined' && (window.location.search || window.location.hash)) {
            try {
              window.history.replaceState(null, '', `${window.location.pathname}#/reset-password`);
            } catch {
              window.location.hash = '#/reset-password';
            }
          }
        }
      } catch {
        if (!cancelled) {
          setSessionValid(false);
          setFormError('Unable to validate your password recovery session.');
        }
      } finally {
        if (!cancelled) {
          setIsValidatingSession(false);
        }
      }
    };

    verifyRecoveryUser();

    return () => {
      cancelled = true;
    };
  }, [authLoading, isConfigured, session, isRecoverySession, isSuccess, user?.email]);

  const passedRulesCount = PASSWORD_RULES.filter((r) => r.test(newPassword)).length;
  const isStrongPassword = passedRulesCount === PASSWORD_RULES.length;
  const passwordsMatch = Boolean(confirmPassword) && newPassword === confirmPassword;

  const strengthLabel =
    !newPassword
      ? ''
      : passedRulesCount <= 2
        ? 'Weak'
        : passedRulesCount <= 4
          ? 'Good'
          : 'Strong';

  const strengthColor =
    passedRulesCount <= 2
      ? 'bg-red-500'
      : passedRulesCount <= 4
        ? 'bg-amber-500'
        : 'bg-emerald-500';

  const triggerFormError = (msg: string) => {
    setFormError(msg);
    setShakeCount((c) => c + 1);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (authError) clearAuthError();

    if (!isStrongPassword) {
      const msg =
        'Password must be at least 8 characters and include uppercase, lowercase, number, and special character.';
      triggerFormError(msg);
      toast.error(msg);
      return;
    }

    if (newPassword !== confirmPassword) {
      const msg = 'Passwords do not match. Please confirm your new password.';
      triggerFormError(msg);
      toast.error(msg);
      return;
    }

    setIsSubmitting(true);
    try {
      const { error } = await updatePassword(newPassword);
      if (error) {
        triggerFormError(error.message);
        return;
      }

      setIsSuccess(true);
      await clearRecoverySession();
      queryClient.clear();
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoToSignIn = async () => {
    clearAuthError();
    setFormError(null);
    await clearRecoverySession();
    queryClient.clear();
    onRedirectToLogin();
  };

  const handleReturnToLogin = async () => {
    clearAuthError();
    if (isRecoverySession) {
      await clearRecoverySession();
      queryClient.clear();
    }
    onRedirectToLogin();
  };

  const displayError = formError || authError;

  return (
    <div className={cn('auth-page', isTabHidden && 'auth-paused')}>
      {/* Left Branding Panel */}
      <section className="auth-left-panel" aria-label="PlaceTrack overview">
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          <div
            className="auth-grid-drift absolute inset-0 opacity-15"
            style={{
              backgroundImage: 'radial-gradient(rgba(240, 198, 113, 0.22) 1px, transparent 1px)',
              backgroundSize: '26px 26px',
            }}
          />
          <div className="auth-orb-drift absolute -top-28 -right-20 h-80 w-80 rounded-full bg-[#F0C671]/16 blur-3xl" />
          <div className="auth-orb-drift absolute -bottom-28 -left-20 h-80 w-80 rounded-full bg-[#C39340]/16 blur-3xl" />
        </div>

        <div className="relative z-10 flex flex-col gap-2.5 lg:gap-3.5">
          <PlaceTrackLogo variant="light" size="md" showTagline />
          <div className="space-y-1.5 lg:space-y-2.5">
            <h1 className="auth-branding-heading">
              Your Skills.{' '}
              <span className="bg-gradient-to-r from-[#FFE1A4] via-[#F0C671] to-[#C39340] bg-clip-text text-transparent">
                Your Career.
              </span>{' '}
              Your Future.
            </h1>
            <p className="auth-branding-copy">
              Bridge the gap between academic learning and career opportunities with intelligent placement analytics and personalized skill development.
            </p>
          </div>
        </div>

        <div className="relative z-10 my-1 flex flex-1 min-h-0 items-center justify-center">
          <div className="pt-glass-card rounded-2xl p-6 flex flex-col items-center text-center max-w-sm">
            <PlaceTrackIllustration
              concept={isSuccess ? 'reset-success' : 'recovery'}
              className="w-60 h-44 pt-float-gentle"
              label={isSuccess ? 'Password Reset Successful' : 'Account Recovery Security'}
            />
            <p className="mt-2 text-xs font-medium text-[#F3F5F8]/85">
              {isSuccess
                ? 'Credentials updated with encrypted Supabase Auth'
                : 'Protected token verification & zero-leak session handling'}
            </p>
          </div>
        </div>

        <div className="relative z-10 hidden lg:flex items-center gap-3.5 text-xs font-medium text-[#B2B9C5]">
          <span className="inline-flex items-center gap-1.5 text-[#FFE1A4]">
            <Sparkles className="h-3.5 w-3.5 text-[#F0C671]" />
            AI-Assisted Resume Review
          </span>
          <span aria-hidden="true" className="text-[#F3F5F8]/20">•</span>
          <span>Real-Time Drive Eligibility</span>
          <span aria-hidden="true" className="text-[#F3F5F8]/20">•</span>
          <span>Unified Campus Portal</span>
        </div>
      </section>

      {/* Right Panel: Recovery Validation & Password Update */}
      <main className="auth-right-panel pt-dot-grid">
        <div className="auth-form-container">
          <div className="w-fit">
            <PlaceTrackLogo variant="dark" size="sm" />
          </div>

          {isValidatingSession ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-[#F3F5F8]/12 bg-[#151920] p-8 text-center shadow-sm">
              <Loader2 className="h-8 w-8 animate-spin text-[#F0C671]" />
              <h2 className="mt-4 font-display text-lg font-semibold text-[#F3F5F8]">
                Validating Recovery Session
              </h2>
              <p className="mt-1 text-sm text-[#B2B9C5]">
                Verifying your secure password reset link with Supabase Auth...
              </p>
            </div>
          ) : isSuccess ? (
            <motion.div
              initial={reducedMotion ? false : { opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.35, ease: 'easeOut' }}
              className="space-y-4 rounded-2xl border border-emerald-500/35 bg-emerald-950/35 p-6 text-center shadow-sm"
            >
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <div className="space-y-1.5">
                <h2 className="font-display text-2xl font-bold text-[#F3F5F8]">
                  Password Reset Successful
                </h2>
                <p className="text-sm text-[#B2B9C5]">
                  Your password has been updated securely. You can now sign in to your PlaceTrack account using your new password.
                </p>
              </div>
              <button
                type="button"
                onClick={handleGoToSignIn}
                className="auth-signin-btn group inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Go to Sign In</span>
                <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
              </button>
            </motion.div>
          ) : !sessionValid ? (
            <div className="space-y-4 rounded-2xl border border-rose-500/35 bg-rose-950/35 p-6 text-center shadow-sm">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-500/20 text-rose-400">
                <AlertTriangle className="h-6 w-6" />
              </div>
              <div className="space-y-1.5">
                <h2 className="font-display text-xl font-bold text-[#F3F5F8]">
                  Invalid or Expired Recovery Link
                </h2>
                <p className="text-sm text-[#B2B9C5]">
                  {displayError ||
                    'This password recovery link is invalid, already used, or has expired. Please request a new recovery email from the login page.'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleReturnToLogin}
                className="auth-signin-btn group inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Return to Sign In</span>
                <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
              </button>
            </div>
          ) : (
            <>
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-[#191D25] px-2.5 py-0.5 text-xs font-medium text-[#FFE1A4] ring-1 ring-[#F0C671]/35">
                  <KeyRound className="h-3 w-3 text-[#F0C671]" />
                  <span>Recovery Verified</span>
                </div>
                <h2 className="auth-heading pt-1">Create New Password</h2>
                <p className="auth-subheading">
                  {verifiedEmail
                    ? `Set a strong new password for ${verifiedEmail}.`
                    : 'Create and confirm a strong new password for your account.'}
                </p>
              </div>

              {displayError && (
                <div
                  key={shakeCount}
                  role="alert"
                  className="auth-shake flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-950/50 px-3.5 py-2.5 text-xs sm:text-sm text-rose-200"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                  <span>{displayError}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} noValidate className="auth-form">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label htmlFor="reset-new-password" className="block text-[13px] font-medium text-[#F3F5F8]">
                      New Password
                    </label>
                    {strengthLabel && (
                      <span
                        className={cn(
                          'text-xs font-semibold',
                          passedRulesCount <= 2
                            ? 'text-rose-400'
                            : passedRulesCount <= 4
                              ? 'text-amber-400'
                              : 'text-emerald-400'
                        )}
                      >
                        {strengthLabel}
                      </span>
                    )}
                  </div>
                  <div className="auth-input-wrap">
                    <Lock className="auth-input-icon pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2" />
                    <input
                      id="reset-new-password"
                      type={showNewPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      placeholder="Create a strong password"
                      className={cn(
                        'auth-input w-full pl-10 pr-11',
                        displayError && !isStrongPassword && 'auth-input-error'
                      )}
                      value={newPassword}
                      onChange={(e) => {
                        if (formError) setFormError(null);
                        setNewPassword(e.target.value);
                      }}
                      disabled={isSubmitting}
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword((prev) => !prev)}
                      aria-label={showNewPassword ? 'Hide new password' : 'Show new password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-[#B2B9C5] transition-colors hover:text-[#FFE1A4] focus:outline-none focus:ring-2 focus:ring-[#F0C671]/40 cursor-pointer"
                    >
                      {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>

                  {/* Password strength meter + compact checklist */}
                  <div className="space-y-1.5 pt-0.5">
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#191D25]">
                      <div
                        className={cn('h-full rounded-full transition-all duration-300', strengthColor)}
                        style={{ width: `${(passedRulesCount / PASSWORD_RULES.length) * 100}%` }}
                      />
                    </div>
                    <div className="flex flex-wrap gap-x-3 gap-y-1">
                      {PASSWORD_RULES.map((rule) => {
                        const ok = rule.test(newPassword);
                        return (
                          <span
                            key={rule.id}
                            className={cn(
                              'inline-flex items-center gap-1 text-[11px] transition-colors',
                              ok ? 'font-medium text-emerald-400' : 'text-[#B2B9C5]'
                            )}
                          >
                            <Check className="h-3 w-3" />
                            {rule.label}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="reset-confirm-password" className="block text-[13px] font-medium text-[#F3F5F8]">
                    Confirm Password
                  </label>
                  <div className="auth-input-wrap">
                    <Lock className="auth-input-icon pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2" />
                    <input
                      id="reset-confirm-password"
                      type={showConfirmPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      placeholder="Confirm your new password"
                      className={cn(
                        'auth-input w-full pl-10 pr-16',
                        displayError && !passwordsMatch && 'auth-input-error'
                      )}
                      value={confirmPassword}
                      onChange={(e) => {
                        if (formError) setFormError(null);
                        setConfirmPassword(e.target.value);
                      }}
                      disabled={isSubmitting}
                    />
                    {passwordsMatch && (
                      <CheckCircle2
                        aria-hidden="true"
                        className="pointer-events-none absolute right-10 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-400"
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-[#B2B9C5] transition-colors hover:text-[#FFE1A4] focus:outline-none focus:ring-2 focus:ring-[#F0C671]/40 cursor-pointer"
                    >
                      {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  className="auth-signin-btn group mt-1 inline-flex items-center justify-center gap-2 cursor-pointer"
                  disabled={isSubmitting}
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Updating password...</span>
                    </>
                  ) : (
                    <>
                      <span>Update Password</span>
                      <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
                    </>
                  )}
                </button>
              </form>

              <p className="text-center text-xs text-[#B2B9C5]">
                <button
                  type="button"
                  onClick={handleReturnToLogin}
                  disabled={isSubmitting}
                  className="auth-link-btn font-medium text-[#F0C671] hover:text-[#FFE1A4] cursor-pointer"
                >
                  Cancel &amp; Back to Sign In
                </button>
              </p>
            </>
          )}

          <footer className="pt-0.5 text-center text-[11px] text-[#B2B9C5]">
            Aditya University &bull; Placement Cell &bull; Protected by{' '}
            <span className="font-medium text-[#F0C671]">Supabase Auth</span>
          </footer>
        </div>
      </main>
    </div>
  );
}
