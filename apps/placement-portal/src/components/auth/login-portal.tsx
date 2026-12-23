import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import gsap from 'gsap';
import { ScrollToPlugin } from 'gsap/ScrollToPlugin';
import { toast } from 'sonner';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  Shield,
  ShieldAlert,
  UserCircle,
} from 'lucide-react';
import { useAuth } from '@/context/auth-context';
import { ShieldCheck } from 'lucide-react';
import { evaluatePasswordSecurity } from '@/components/auth/password-validation';
import {
  checkEmailAvailability,
  isValidEmailFormat,
  normalizeEmail,
  type EmailAvailabilityStatus,
} from '@/lib/email-validation';
import { useLaptopShell } from '@/components/workspace/PersistentLaptopShell';
import {
  ImpastoManifestoReveal,
  ImpastoPedestalFooter,
  ImpastoSignatureModules,
  ImpastoStackingMethod,
} from '@/components/impasto/ImpastoMotionPrimitives';
import { useMotionAndViewport } from '@/components/ui3d/use-reduced-motion-visibility';
import { cn } from '@/lib/utils';

gsap.registerPlugin(ScrollToPlugin);

export type AuthUserRole = 'student' | 'admin';

interface LoginPortalProps {
  onLogin: (role: AuthUserRole) => void;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function LoginPortal({ onLogin }: LoginPortalProps) {
  const { signIn, signUp, resendVerification, signInWithGoogle, resetPassword, isConfigured, authError, clearAuthError } =
    useAuth();
  const { scrollContainerRef, isAppMode } = useLaptopShell();
  const { reducedMotion } = useMotionAndViewport();

  const [selectedRole, setSelectedRole] = useState<AuthUserRole>('student');
  const [authMode, setAuthMode] = useState<'login' | 'signup' | 'forgot-password'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [honeypot, setHoneypot] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [signupInlineNotice, setSignupInlineNotice] = useState<string | null>(null);
  const [hasAttemptedSignup, setHasAttemptedSignup] = useState(false);
  const [emailCheckStatus, setEmailCheckStatus] = useState<EmailAvailabilityStatus>('idle');
  const [emailCheckMessage, setEmailCheckMessage] = useState<string | null>(null);
  const [signupSuccessMessage, setSignupSuccessMessage] = useState<string | null>(null);
  const [signupSuccessEmail, setSignupSuccessEmail] = useState<string | null>(null);
  const [resendLoading, setResendLoading] = useState(false);
  const [resendCooldownSeconds, setResendCooldownSeconds] = useState(0);
  const [resendFeedback, setResendFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [recoverySentMessage, setRecoverySentMessage] = useState<string | null>(null);
  const [shakeCount, setShakeCount] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [isScrollingToSignIn, setIsScrollingToSignIn] = useState(false);

  const emailInputRef = useRef<HTMLInputElement>(null);
  const scrollTweenRef = useRef<gsap.core.Tween | null>(null);
  const cleanupInterruptRef = useRef<(() => void) | null>(null);
  const emailCheckSeqRef = useRef(0);
  const emailCheckAbortRef = useRef<AbortController | null>(null);
  const lastCheckedEmailRef = useRef('');
  const lastCheckedStatusRef = useRef<EmailAvailabilityStatus>('idle');

  useEffect(() => {
    return () => {
      if (scrollTweenRef.current) {
        scrollTweenRef.current.kill();
        scrollTweenRef.current = null;
      }
      if (cleanupInterruptRef.current) {
        cleanupInterruptRef.current();
        cleanupInterruptRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (authError && typeof sessionStorage !== 'undefined') {
      const pendingRole = sessionStorage.getItem('placetrack_oauth_role');
      if (pendingRole === 'student' || pendingRole === 'admin') {
        setSelectedRole(pendingRole);
        sessionStorage.removeItem('placetrack_oauth_role');
      }
      setShakeCount((c) => c + 1);
    }
  }, [authError]);

  const activeError = validationError || authError;
  const trimmedEmail = normalizeEmail(email);
  const isEmailValid = isValidEmailFormat(trimmedEmail);

  const passwordEval = useMemo(
    () => evaluatePasswordSecurity(password, trimmedEmail),
    [password, trimmedEmail]
  );

  const hasPasswordMismatch =
    authMode === 'signup' &&
    (confirmPassword.length > 0 || hasAttemptedSignup) &&
    confirmPassword !== password;

  const isEmailKnownDuplicate =
    emailCheckStatus === 'registered_verified' || emailCheckStatus === 'registered_unverified';

  const isSignupReady =
    isEmailValid &&
    emailCheckStatus !== 'checking' &&
    !isEmailKnownDuplicate &&
    passwordEval.allRulesMet &&
    passwordEval.isStrongEnough &&
    confirmPassword.length > 0 &&
    confirmPassword === password;

  const cancelPendingEmailCheck = useCallback(() => {
    emailCheckSeqRef.current += 1;
    if (emailCheckAbortRef.current) {
      emailCheckAbortRef.current.abort();
      emailCheckAbortRef.current = null;
    }
  }, []);

  const runEmailAvailabilityCheck = useCallback(
    async (rawEmail: string, force = false) => {
      const targetEmail = normalizeEmail(rawEmail);

      if (!targetEmail) {
        cancelPendingEmailCheck();
        lastCheckedEmailRef.current = '';
        lastCheckedStatusRef.current = 'idle';
        setEmailCheckStatus('idle');
        setEmailCheckMessage('Enter your email address.');
        return;
      }

      if (!isValidEmailFormat(targetEmail)) {
        cancelPendingEmailCheck();
        lastCheckedEmailRef.current = '';
        lastCheckedStatusRef.current = 'invalid';
        setEmailCheckStatus('invalid');
        setEmailCheckMessage('Please enter a valid email address.');
        return;
      }

      if (
        !force &&
        lastCheckedEmailRef.current === targetEmail &&
        (lastCheckedStatusRef.current === 'available' ||
          lastCheckedStatusRef.current === 'registered_verified' ||
          lastCheckedStatusRef.current === 'registered_unverified')
      ) {
        return;
      }

      cancelPendingEmailCheck();
      const seq = ++emailCheckSeqRef.current;
      const controller = new AbortController();
      emailCheckAbortRef.current = controller;

      lastCheckedStatusRef.current = 'checking';
      setEmailCheckStatus('checking');
      setEmailCheckMessage('Checking email address...');

      try {
        const result = await checkEmailAvailability(targetEmail, controller.signal);
        if (seq !== emailCheckSeqRef.current) return;

        if (
          result.status === 'available' ||
          result.status === 'registered_verified' ||
          result.status === 'registered_unverified'
        ) {
          lastCheckedEmailRef.current = targetEmail;
        } else {
          lastCheckedEmailRef.current = '';
        }

        lastCheckedStatusRef.current = result.status;
        setEmailCheckStatus(result.status);
        setEmailCheckMessage(result.message);
      } catch (err: any) {
        if (err?.name === 'AbortError' || seq !== emailCheckSeqRef.current) return;
        lastCheckedEmailRef.current = '';
        lastCheckedStatusRef.current = 'error';
        setEmailCheckStatus('error');
        setEmailCheckMessage("We couldn't verify your email address. Please try again.");
      } finally {
        if (emailCheckAbortRef.current === controller) {
          emailCheckAbortRef.current = null;
        }
      }
    },
    [cancelPendingEmailCheck]
  );

  // Cooldown timer for Resend Verification Email
  useEffect(() => {
    if (resendCooldownSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldownSeconds]);

  // Debounced (680ms) email availability check while in Create Account mode
  useEffect(() => {
    if (authMode !== 'signup') {
      cancelPendingEmailCheck();
      return;
    }

    if (!trimmedEmail) {
      cancelPendingEmailCheck();
      lastCheckedEmailRef.current = '';
      lastCheckedStatusRef.current = 'idle';
      setEmailCheckStatus('idle');
      setEmailCheckMessage(null);
      return;
    }

    if (!isEmailValid) {
      cancelPendingEmailCheck();
      lastCheckedEmailRef.current = '';
      const invalidTimer = window.setTimeout(() => {
        lastCheckedStatusRef.current = 'invalid';
        setEmailCheckStatus('invalid');
        setEmailCheckMessage('Please enter a valid email address.');
      }, 650);
      return () => window.clearTimeout(invalidTimer);
    }

    if (
      lastCheckedEmailRef.current === trimmedEmail &&
      (lastCheckedStatusRef.current === 'available' ||
        lastCheckedStatusRef.current === 'registered_verified' ||
        lastCheckedStatusRef.current === 'registered_unverified')
    ) {
      return;
    }

    const timer = window.setTimeout(() => {
      runEmailAvailabilityCheck(trimmedEmail);
    }, 680);

    return () => window.clearTimeout(timer);
  }, [authMode, trimmedEmail, isEmailValid, cancelPendingEmailCheck, runEmailAvailabilityCheck]);

  useEffect(() => {
    return () => {
      cancelPendingEmailCheck();
    };
  }, [cancelPendingEmailCheck]);

  const resetErrors = () => {
    setValidationError(null);
    setSignupInlineNotice(null);
    setRecoverySentMessage(null);
    setResendFeedback(null);
    if (authError) clearAuthError();
  };

  const triggerError = (msg: string) => {
    setValidationError(msg);
    setShakeCount((c) => c + 1);
  };

  const handleModeChange = (mode: 'login' | 'signup' | 'forgot-password', prefillEmail?: string) => {
    cancelPendingEmailCheck();
    resetErrors();
    setHasAttemptedSignup(false);
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setShowConfirmPassword(false);
    setSignupSuccessMessage(null);
    setSignupSuccessEmail(null);
    lastCheckedEmailRef.current = '';
    lastCheckedStatusRef.current = 'idle';
    setEmailCheckStatus('idle');
    setEmailCheckMessage(null);
    if (typeof prefillEmail === 'string') {
      setEmail(normalizeEmail(prefillEmail));
    }
    setAuthMode(mode);
  };

  const handleResendVerification = async (targetRawEmail: string) => {
    const target = normalizeEmail(targetRawEmail);
    if (!target || resendLoading || resendCooldownSeconds > 0) return;

    setResendLoading(true);
    setResendFeedback(null);
    try {
      const outcome = await resendVerification(target);
      if (outcome.sent) {
        setResendCooldownSeconds(outcome.cooldownSeconds || 60);
        setResendFeedback({ tone: 'success', text: outcome.message });
      } else {
        if (outcome.alreadyVerified) {
          lastCheckedEmailRef.current = target;
          lastCheckedStatusRef.current = 'registered_verified';
          setEmailCheckStatus('registered_verified');
          setEmailCheckMessage(
            'This email address is already registered with PlaceTrack. Please sign in to your existing account.'
          );
        }
        if (outcome.retryAfterSeconds) {
          setResendCooldownSeconds(outcome.retryAfterSeconds);
        }
        setResendFeedback({ tone: 'error', text: outcome.message });
      }
    } finally {
      setResendLoading(false);
    }
  };

  /**
   * Reusable smooth reverse-scroll navigation controller using GSAP ScrollToPlugin.
   * Switches to the requested auth mode ('login' or 'signup'), smoothly scrolls back
   * to the first authentication section without jumping, prevents overlapping tweens,
   * allows manual user interruption, and focuses the email field.
   */
  const scrollToAuthMode = useCallback(
    (targetMode: 'login' | 'signup') => {
      handleModeChange(targetMode);

      const scroller = scrollContainerRef.current;
      const targetY = 0;
      const currentY = scroller ? scroller.scrollTop : window.scrollY || 0;
      const distance = Math.abs(currentY - targetY);

      if (distance < 36) {
        requestAnimationFrame(() => {
          emailInputRef.current?.focus({ preventScroll: true });
        });
        return;
      }

      if (scrollTweenRef.current) return;

      if (reducedMotion) {
        if (scroller) scroller.scrollTo({ top: targetY, behavior: 'auto' });
        else window.scrollTo({ top: targetY, behavior: 'auto' });
        emailInputRef.current?.focus({ preventScroll: true });
        return;
      }

      const duration = Math.min(1.6, Math.max(0.65, distance / 1350));
      setIsScrollingToSignIn(true);

      const stopOnUserInput = (ev?: Event) => {
        if (ev && ev.type === 'keydown') {
          const key = (ev as KeyboardEvent).key;
          if (!['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(key)) {
            return;
          }
        }
        if (scrollTweenRef.current) {
          scrollTweenRef.current.kill();
          scrollTweenRef.current = null;
        }
        if (cleanupInterruptRef.current) {
          cleanupInterruptRef.current();
          cleanupInterruptRef.current = null;
        }
        setIsScrollingToSignIn(false);
      };

      window.addEventListener('wheel', stopOnUserInput, { passive: true });
      window.addEventListener('touchstart', stopOnUserInput, { passive: true });
      window.addEventListener('keydown', stopOnUserInput);

      cleanupInterruptRef.current = () => {
        window.removeEventListener('wheel', stopOnUserInput);
        window.removeEventListener('touchstart', stopOnUserInput);
        window.removeEventListener('keydown', stopOnUserInput);
      };

      scrollTweenRef.current = gsap.to(scroller ?? window, {
        duration,
        scrollTo: { y: targetY, autoKill: true },
        ease: 'power3.inOut',
        onComplete: () => {
          if (cleanupInterruptRef.current) {
            cleanupInterruptRef.current();
            cleanupInterruptRef.current = null;
          }
          scrollTweenRef.current = null;
          setIsScrollingToSignIn(false);
          emailInputRef.current?.focus({ preventScroll: true });
        },
      });
    },
    [reducedMotion, authError, scrollContainerRef]
  );

  const scrollToSignIn = useCallback(() => {
    scrollToAuthMode('login');
  }, [scrollToAuthMode]);

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    resetErrors();

    if (!trimmedEmail) {
      if (authMode === 'signup') {
        setHasAttemptedSignup(true);
        lastCheckedStatusRef.current = 'idle';
        setEmailCheckStatus('idle');
        return;
      }
      const msg = 'Please enter your email address.';
      triggerError(msg);
      return;
    }

    if (!isEmailValid) {
      if (authMode === 'signup') {
        setHasAttemptedSignup(true);
        lastCheckedStatusRef.current = 'invalid';
        setEmailCheckStatus('invalid');
        setEmailCheckMessage('Please enter a valid email address.');
        return;
      }
      const msg = 'Please enter a valid email address.';
      triggerError(msg);
      return;
    }

    if (authMode === 'signup') {
      setHasAttemptedSignup(true);
      setSignupSuccessMessage(null);

      if (emailCheckStatus === 'checking') {
        setSignupInlineNotice('Checking email address...');
        return;
      }

      if (isEmailKnownDuplicate) {
        setSignupInlineNotice(
          emailCheckStatus === 'registered_unverified'
            ? 'An account already exists with this email address. Please verify your email to continue.'
            : 'This email address is already registered with PlaceTrack. Please sign in to your existing account.'
        );
        return;
      }

      if (!passwordEval.allRulesMet) {
        setSignupInlineNotice('Your password must meet all the security requirements below.');
        return;
      }
      if (!passwordEval.isStrongEnough) {
        setSignupInlineNotice('Choose a stronger password to help protect your account.');
        return;
      }
      if (confirmPassword !== password) {
        setSignupInlineNotice('Passwords do not match. Please re-enter your password.');
        return;
      }

      if (isSubmitting) return;
      cancelPendingEmailCheck();
      setIsSubmitting(true);
      try {
        const result = await signUp(trimmedEmail, password, honeypot);
        if (result.created) {
          lastCheckedEmailRef.current = trimmedEmail;
          lastCheckedStatusRef.current = 'registered_unverified';
          setEmailCheckStatus('registered_unverified');
          setEmailCheckMessage(null);
          setSignupSuccessEmail(trimmedEmail);
          setSignupSuccessMessage(
            result.message || 'Account created successfully. Please check your email to verify your account.'
          );
          setPassword('');
          setConfirmPassword('');
          setHasAttemptedSignup(false);
          setResendCooldownSeconds(60);
        } else if (
          result.code === 'EMAIL_ALREADY_REGISTERED' ||
          result.code === 'EMAIL_REGISTERED_UNVERIFIED'
        ) {
          const dupStatus =
            result.code === 'EMAIL_REGISTERED_UNVERIFIED'
              ? 'registered_unverified'
              : 'registered_verified';
          lastCheckedEmailRef.current = trimmedEmail;
          lastCheckedStatusRef.current = dupStatus;
          setEmailCheckStatus(dupStatus);
          setEmailCheckMessage(
            dupStatus === 'registered_unverified'
              ? 'An account already exists with this email address. Please verify your email to continue.'
              : 'This email address is already registered with PlaceTrack. Please sign in to your existing account.'
          );
          setSignupInlineNotice(null);
        } else if (result.error) {
          setSignupInlineNotice(
            result.message || "We couldn't create your account. Please review your information and try again."
          );
        }
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (authMode !== 'forgot-password' && !password) {
      const msg = 'Please enter your password.';
      triggerError(msg);
      return;
    }

    setIsSubmitting(true);
    try {
      if (authMode === 'login') {
        const { error } = await signIn(trimmedEmail, password);
        if (error) {
          triggerError(error.message);
        } else if (onLogin) {
          onLogin(selectedRole || 'student');
        }
      } else if (authMode === 'forgot-password') {
        const { error } = await resetPassword(trimmedEmail);
        if (error) {
          triggerError(error.message);
        } else {
          setRecoverySentMessage(
            `Recovery link sent to ${trimmedEmail}. Please check your inbox and open the link to reset your password.`
          );
        }
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    if (isGoogleLoading || isSubmitting) return;
    resetErrors();
    setIsGoogleLoading(true);

    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem('placetrack_oauth_role', selectedRole);
    }

    try {
      const { error } = await signInWithGoogle();
      if (error) {
        if (typeof sessionStorage !== 'undefined') {
          sessionStorage.removeItem('placetrack_oauth_role');
        }
        setIsGoogleLoading(false);
      }
    } catch {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.removeItem('placetrack_oauth_role');
      }
      setIsGoogleLoading(false);
    }
  };

  const strengthColor =
    passwordEval.strength === 'Very Strong'
      ? 'text-emerald-400'
      : passwordEval.strength === 'Strong'
      ? 'text-emerald-300'
      : passwordEval.strength === 'Fair'
      ? 'text-[#F0C671]'
      : 'text-amber-300';

  const strengthBarColor = (idx: number) => {
    if (idx >= passwordEval.strengthSegments) return 'bg-[#F3F5F8]/12';
    if (passwordEval.strength === 'Very Strong') return 'bg-emerald-400';
    if (passwordEval.strength === 'Strong') return 'bg-emerald-500';
    if (passwordEval.strength === 'Fair') return 'bg-[#F0C671]';
    return 'bg-amber-400';
  };

  return (
    <div className={cn('impasto-canvas w-full selection:bg-[#F0C671]/30 selection:text-[#F3F5F8]', isAppMode ? 'min-h-full' : 'h-full overflow-hidden')}>
      {/* Primary PlaceTrack Portal Screen (occupies 100% of visible laptop display during approach) */}
      <section
        id="impasto-hero"
        className={cn(
          'workspace-fullscreen-stage relative flex w-full items-center justify-center px-5 py-10 sm:px-10 sm:py-12',
          isAppMode ? 'min-h-[100svh]' : 'h-full overflow-hidden'
        )}
        style={{
          background:
            'radial-gradient(ellipse at 50% 42%, rgba(44, 38, 28, 0.34), transparent 62%), radial-gradient(ellipse at 78% 92%, rgba(234, 181, 78, 0.06), transparent 44%), linear-gradient(180deg, #090B0F 0%, #0D1016 65%, #090B10 100%)',
        }}
      >
        <div className="grid w-full max-w-[1160px] items-center gap-8 lg:grid-cols-[1.05fr_minmax(350px,432px)] lg:gap-12">
          {/* Left editorial headline inside the laptop screen matching the 3D screen preview */}
          <div className="hidden lg:flex flex-col items-start gap-5 pr-4">
            <p className="sp-kicker">Placement intelligence</p>
            <h1 className="font-editorial text-5xl xl:text-6xl leading-[1.06] tracking-[-0.04em] text-[#F3F5F8]">
              Know your
              <br />
              <span className="text-[#F0C671]">readiness.</span>
            </h1>
            <p className="max-w-md text-base leading-relaxed text-[#B2B9C5]">
              Analyze your resume, identify skill gaps, and find campus drives that match your profile.
            </p>
            <div className="h-[2px] w-36 bg-gradient-to-r from-[#F0C671] to-transparent" aria-hidden="true" />
            <p className="text-xs tracking-wide text-[#B2B9C5]/75">
              Aditya University · Supabase Auth
            </p>
          </div>

          <main id="auth-panel" className="w-full max-w-[432px] mx-auto lg:mx-0 lg:justify-self-end">
            <div className="impasto-auth-card w-full rounded-3xl space-y-4">
              <div className="sp-access">
                <ShieldCheck size={16} aria-hidden="true" />
                <span>
                  {authMode === 'login' ? 'Portal access' : authMode === 'signup' ? 'New account' : 'Recovery'}
                </span>
              </div>

              {/* Smooth Animated Form Transition between Sign In, Create Account & Recovery */}
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={authMode}
                  initial={reducedMotion ? false : { opacity: 0, x: 14, scale: 0.985 }}
                  animate={{ opacity: 1, x: 0, scale: 1 }}
                  exit={reducedMotion ? undefined : { opacity: 0, x: -14, scale: 0.985 }}
                  transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                  className="space-y-4"
                >
                  <div className="space-y-1">
                    <h2 className="font-editorial text-3xl leading-tight text-[#F3F5F8]">
                      {authMode === 'login' && (
                        <>
                          Welcome back
                        </>
                      )}
                      {authMode === 'signup' && (
                        <>
                          Create account
                        </>
                      )}
                      {authMode === 'forgot-password' && (
                        <>
                          Reset password
                        </>
                      )}
                    </h2>
                    <p className="text-xs text-[#B2B9C5]">
                      {authMode === 'login' && 'Sign in to your placement dashboard.'}
                      {authMode === 'signup' && 'Register for your placement workspace.'}
                      {authMode === 'forgot-password' && 'Enter your email address to receive a recovery link.'}
                    </p>
                  </div>

                  {/* Portal Segmented Control */}
                  {authMode !== 'forgot-password' && (
                    <div
                      role="tablist"
                      aria-label="Portal selection"
                      className="grid grid-cols-2 gap-1.5 rounded-full border border-[#F3F5F8]/12 bg-[#090B0F] p-1"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={selectedRole === 'student'}
                        disabled={isSubmitting || isGoogleLoading}
                        onClick={() => {
                          resetErrors();
                          setSelectedRole('student');
                        }}
                        className={cn(
                          'flex items-center justify-center gap-1.5 rounded-full py-2 text-xs font-medium transition-all cursor-pointer',
                          selectedRole === 'student'
                            ? 'bg-[#FFE1A4] text-[#090B0F] font-semibold shadow-sm'
                            : 'text-[#B2B9C5] hover:text-[#F3F5F8]'
                        )}
                      >
                        <UserCircle className="h-3.5 w-3.5" />
                        <span>Student</span>
                      </button>

                      <button
                        type="button"
                        role="tab"
                        aria-selected={selectedRole === 'admin'}
                        disabled={isSubmitting || isGoogleLoading}
                        onClick={() => {
                          resetErrors();
                          setSelectedRole('admin');
                        }}
                        className={cn(
                          'flex items-center justify-center gap-1.5 rounded-full py-2 text-xs font-medium transition-all cursor-pointer',
                          selectedRole === 'admin'
                            ? 'bg-[#F0C671] text-[#090B0F] font-semibold shadow-sm'
                            : 'text-[#B2B9C5] hover:text-[#F3F5F8]'
                        )}
                      >
                        <Shield className="h-3.5 w-3.5" />
                        <span>Admin</span>
                      </button>
                    </div>
                  )}

                  {/* Inline Login / Recovery Errors (Sign Up uses calm inline field validation below inputs) */}
                  {activeError && authMode !== 'signup' && (
                    <div
                      key={shakeCount}
                      role="alert"
                      className="auth-shake flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-950/35 px-3.5 py-2.5 text-xs text-rose-200"
                    >
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                      <span>{activeError}</span>
                    </div>
                  )}

                  {recoverySentMessage && !activeError && (
                    <div
                      role="status"
                      className="flex items-start gap-2 rounded-xl border border-emerald-500/40 bg-emerald-950/45 px-3.5 py-2.5 text-xs text-emerald-200"
                    >
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                      <span>{recoverySentMessage}</span>
                    </div>
                  )}

                  {/* Authentication Form */}
                  <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
                    {/* Hidden anti-bot honeypot field */}
                    <div className="sr-only" aria-hidden="true">
                      <label htmlFor="auth-company-site">Website</label>
                      <input
                        id="auth-company-site"
                        name="website"
                        type="text"
                        tabIndex={-1}
                        autoComplete="off"
                        value={honeypot}
                        onChange={(e) => setHoneypot(e.target.value)}
                      />
                    </div>

                    {authMode === 'signup' && signupSuccessMessage && (
                      <div
                        role="status"
                        className="space-y-2.5 rounded-2xl border border-emerald-500/40 bg-emerald-950/35 px-3.5 py-3 text-xs text-emerald-100"
                      >
                        <div className="flex items-start gap-2">
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                          <span>{signupSuccessMessage}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 pl-6">
                          <button
                            type="button"
                            onClick={() => handleModeChange('login', signupSuccessEmail || trimmedEmail)}
                            className="font-semibold text-[#FFE1A4] underline underline-offset-2 hover:text-[#F0C671] cursor-pointer"
                          >
                            Sign In
                          </button>
                          {signupSuccessEmail && (
                            <>
                              <span aria-hidden="true" className="text-emerald-200/40">•</span>
                              <button
                                type="button"
                                disabled={resendLoading || resendCooldownSeconds > 0}
                                onClick={() => handleResendVerification(signupSuccessEmail)}
                                className="font-semibold text-emerald-300 hover:text-emerald-200 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                              >
                                {resendLoading
                                  ? 'Sending...'
                                  : resendCooldownSeconds > 0
                                  ? `Resend Verification (${resendCooldownSeconds}s)`
                                  : 'Resend Verification Email'}
                              </button>
                            </>
                          )}
                        </div>
                        {resendFeedback && (
                          <p
                            className={cn(
                              'pl-6 text-[11px]',
                              resendFeedback.tone === 'success' ? 'text-emerald-300' : 'text-amber-300'
                            )}
                          >
                            {resendFeedback.text}
                          </p>
                        )}
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <label htmlFor="auth-email" className="block text-[11px] font-medium tracking-[0.14em] uppercase text-[#F3F5F8]/75">
                        Email address
                      </label>
                      <div className="relative">
                        <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#B2B9C5]" />
                        <input
                          ref={emailInputRef}
                          id="auth-email"
                          type="email"
                          autoComplete="email"
                          placeholder={selectedRole === 'student' ? 'student@college.edu' : 'admin@college.edu'}
                          className={cn(
                            'h-11 w-full rounded-xl border bg-[#090B0F] pl-10 pr-9 text-sm text-[#F3F5F8] placeholder:text-[#969FAD] transition-colors focus:outline-none focus:border-[#F0C671]',
                            authMode === 'signup'
                              ? emailCheckStatus === 'registered_verified' || emailCheckStatus === 'registered_unverified'
                                ? 'border-[#F0C671]/75'
                                : emailCheckStatus === 'invalid' || (hasAttemptedSignup && !isEmailValid)
                                  ? 'border-amber-400/70'
                                  : emailCheckStatus === 'available'
                                    ? 'border-emerald-500/60'
                                    : 'border-[#F3F5F8]/14'
                              : (activeError || hasAttemptedSignup) && !isEmailValid
                                ? 'border-amber-400/70'
                                : 'border-[#F3F5F8]/14'
                          )}
                          value={email}
                          onChange={(e) => {
                            if (activeError || signupInlineNotice) resetErrors();
                            if (authMode === 'signup') {
                              cancelPendingEmailCheck();
                              lastCheckedEmailRef.current = '';
                              lastCheckedStatusRef.current = 'idle';
                              setEmailCheckStatus('idle');
                              setEmailCheckMessage(null);
                              setSignupSuccessMessage(null);
                              setSignupSuccessEmail(null);
                              setResendFeedback(null);
                            }
                            setEmail(e.target.value);
                          }}
                          onBlur={() => {
                            if (authMode === 'signup') {
                              runEmailAvailabilityCheck(email);
                            }
                          }}
                          disabled={isSubmitting || isGoogleLoading}
                        />
                        {authMode === 'signup' ? (
                          emailCheckStatus === 'checking' ? (
                            <Loader2
                              aria-hidden="true"
                              className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-[#F0C671]"
                            />
                          ) : emailCheckStatus === 'available' ? (
                            <CheckCircle2
                              aria-hidden="true"
                              className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-400"
                            />
                          ) : emailCheckStatus === 'registered_verified' || emailCheckStatus === 'registered_unverified' ? (
                            <AlertTriangle
                              aria-hidden="true"
                              className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#F0C671]"
                            />
                          ) : null
                        ) : (
                          isEmailValid &&
                          !activeError && (
                            <CheckCircle2
                              aria-hidden="true"
                              className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-400"
                            />
                          )
                        )}
                      </div>

                      {/* Real-time Email Availability & Duplicate Guidance (Create Account) */}
                      {authMode === 'signup' && !signupSuccessMessage && (
                        <div className="pt-0.5" aria-live="polite">
                          {emailCheckStatus === 'checking' && (
                            <p className="flex items-center gap-1.5 text-[11px] text-[#F0C671]">
                              <Loader2 className="h-3 w-3 animate-spin" />
                              <span>Checking email address...</span>
                            </p>
                          )}

                          {emailCheckStatus === 'invalid' && (
                            <p className="text-[11px] text-amber-300/95">
                              Please enter a valid email address.
                            </p>
                          )}

                          {emailCheckStatus === 'available' && (
                            <p className="flex items-center gap-1.5 text-[11px] text-emerald-400">
                              <CheckCircle2 className="h-3 w-3 shrink-0" />
                              <span>This email address is available for registration.</span>
                            </p>
                          )}

                          {emailCheckStatus === 'error' && (
                            <div className="flex items-center justify-between gap-2 text-[11px] text-amber-300/95">
                              <span>{emailCheckMessage || "We couldn't verify your email address. Please try again."}</span>
                              <button
                                type="button"
                                onClick={() => runEmailAvailabilityCheck(email, true)}
                                className="shrink-0 font-semibold text-[#F0C671] hover:text-[#F3F5F8] cursor-pointer"
                              >
                                Retry
                              </button>
                            </div>
                          )}

                          {emailCheckStatus === 'registered_verified' && (
                            <div
                              role="alert"
                              className="mt-1 space-y-2 rounded-xl border border-[#F0C671]/45 bg-[#191D25] p-3 text-xs text-[#F3F5F8]"
                            >
                              <div className="flex items-start gap-2">
                                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#F0C671]" />
                                <span className="leading-snug">
                                  This email address is already registered with PlaceTrack. Please sign in to your existing account.
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-3 pl-5">
                                <button
                                  type="button"
                                  onClick={() => handleModeChange('login', trimmedEmail)}
                                  className="font-semibold text-[#FFE1A4] underline underline-offset-2 hover:text-[#F0C671] transition-colors cursor-pointer"
                                >
                                  Sign In
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleModeChange('forgot-password', trimmedEmail)}
                                  className="font-medium text-[#F0C671] hover:text-[#F3F5F8] transition-colors cursor-pointer"
                                >
                                  Forgot Password?
                                </button>
                              </div>
                            </div>
                          )}

                          {emailCheckStatus === 'registered_unverified' && (
                            <div
                              role="alert"
                              className="mt-1 space-y-2 rounded-xl border border-amber-500/45 bg-[#191D25] p-3 text-xs text-[#F3F5F8]"
                            >
                              <div className="flex items-start gap-2">
                                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                                <span className="leading-snug">
                                  An account already exists with this email address. Please verify your email to continue.
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pl-5">
                                <button
                                  type="button"
                                  disabled={resendLoading || resendCooldownSeconds > 0}
                                  onClick={() => handleResendVerification(trimmedEmail)}
                                  className="font-semibold text-[#FFE1A4] underline underline-offset-2 hover:text-[#F0C671] disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                                >
                                  {resendLoading
                                    ? 'Sending verification...'
                                    : resendCooldownSeconds > 0
                                    ? `Resend in ${resendCooldownSeconds}s`
                                    : 'Resend Verification Email'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleModeChange('login', trimmedEmail)}
                                  className="font-medium text-[#F0C671] hover:text-[#F3F5F8] transition-colors cursor-pointer"
                                >
                                  Sign In
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleModeChange('forgot-password', trimmedEmail)}
                                  className="font-medium text-[#B2B9C5] hover:text-[#F3F5F8] transition-colors cursor-pointer"
                                >
                                  Forgot Password?
                                </button>
                              </div>
                              {resendFeedback && (
                                <p
                                  className={cn(
                                    'pl-5 text-[11px]',
                                    resendFeedback.tone === 'success' ? 'text-emerald-400' : 'text-amber-300'
                                  )}
                                >
                                  {resendFeedback.text}
                                </p>
                              )}
                            </div>
                          )}

                          {emailCheckStatus === 'idle' && !trimmedEmail && (
                            <p className="text-[11px] text-[#B2B9C5]">
                              {hasAttemptedSignup ? 'Please enter a valid email address.' : 'Enter your email address.'}
                            </p>
                          )}
                        </div>
                      )}
                    </div>

                    {authMode !== 'forgot-password' && (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <label htmlFor="auth-password" className="block text-[11px] font-medium tracking-[0.14em] uppercase text-[#F3F5F8]/75">
                            Password
                          </label>
                          {authMode === 'login' && (
                            <button
                              type="button"
                              onClick={() => handleModeChange('forgot-password')}
                              className="text-xs font-medium text-[#F0C671] hover:text-[#F3F5F8] transition-colors cursor-pointer"
                            >
                              Forgot password?
                            </button>
                          )}
                        </div>
                        <div className="relative">
                          <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#B2B9C5]" />
                          <input
                            id="auth-password"
                            type={showPassword ? 'text' : 'password'}
                            autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'}
                            placeholder={authMode === 'signup' ? 'Create a strong password' : 'Enter your password'}
                            className={cn(
                              'h-11 w-full rounded-xl border bg-[#090B0F] pl-10 pr-10 text-sm text-[#F3F5F8] placeholder:text-[#969FAD] transition-colors focus:outline-none focus:border-[#F0C671]',
                              authMode === 'signup' && password.length > 0
                                ? passwordEval.isStrongEnough
                                  ? 'border-emerald-500/55'
                                  : 'border-[#F0C671]/60'
                                : activeError && !password
                                  ? 'border-rose-500/65'
                                  : 'border-[#F3F5F8]/14'
                            )}
                            value={password}
                            onChange={(e) => {
                              if (activeError || signupInlineNotice) resetErrors();
                              setPassword(e.target.value);
                            }}
                            disabled={isSubmitting || isGoogleLoading}
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((prev) => !prev)}
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                            aria-pressed={showPassword}
                            className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-[#B2B9C5] hover:text-[#F3F5F8] cursor-pointer"
                          >
                            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </button>
                        </div>

                        {/* Professional Inline Password Validation & Real Strength Meter (Create Account) */}
                        {authMode === 'signup' && (
                          <div className="mt-2 rounded-2xl border border-[#F3F5F8]/10 bg-[#090B0F]/90 p-3 space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[10px] font-medium tracking-[0.16em] uppercase text-[#B2B9C5]">
                                Password strength
                              </span>
                              <span className={cn('text-[11px] font-semibold', password ? strengthColor : 'text-[#B2B9C5]')}>
                                {password ? passwordEval.strength : 'Not entered'}
                              </span>
                            </div>
                            <div className="grid grid-cols-4 gap-1.5" aria-hidden="true">
                              {[0, 1, 2, 3].map((idx) => (
                                <span
                                  key={idx}
                                  className={cn(
                                    'h-1.5 rounded-full transition-colors duration-300',
                                    strengthBarColor(idx)
                                  )}
                                />
                              ))}
                            </div>

                            {/* Live inline validation status message */}
                            {(password.length > 0 || hasAttemptedSignup) && (
                              <p
                                className={cn(
                                  'text-[11px] leading-snug',
                                  passwordEval.feedbackTone === 'valid'
                                    ? 'text-emerald-400'
                                    : passwordEval.feedbackTone === 'warning'
                                    ? 'text-amber-300'
                                    : 'text-[#F0C671]'
                                )}
                              >
                                {passwordEval.feedbackMessage}
                              </p>
                            )}

                            <div className="space-y-1">
                              <p className="text-[10px] font-medium tracking-[0.14em] uppercase text-[#B2B9C5]">
                                Password requirements
                              </p>
                              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-2 gap-y-1">
                                {passwordEval.rules.map((rule) => (
                                  <li
                                    key={rule.id}
                                    className={cn(
                                      'flex items-center gap-1.5 text-[11px] transition-colors',
                                      rule.met ? 'text-emerald-400' : 'text-[#B2B9C5]'
                                    )}
                                  >
                                    {rule.met ? (
                                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                                    ) : (
                                      <span
                                        aria-hidden="true"
                                        className="h-3 w-3 shrink-0 rounded-full border border-[#B2B9C5]/60"
                                      />
                                    )}
                                    <span>{rule.label}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Confirm Password Field on Create Account */}
                    {authMode === 'signup' && (
                      <div className="space-y-1.5">
                        <label htmlFor="auth-confirm-password" className="block text-[11px] font-medium tracking-[0.14em] uppercase text-[#F3F5F8]/75">
                          Confirm Password
                        </label>
                        <div className="relative">
                          <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#B2B9C5]" />
                          <input
                            id="auth-confirm-password"
                            type={showConfirmPassword ? 'text' : 'password'}
                            autoComplete="new-password"
                            placeholder="Re-enter your password"
                            className={cn(
                              'h-11 w-full rounded-xl border bg-[#090B0F] pl-10 pr-10 text-sm text-[#F3F5F8] placeholder:text-[#969FAD] transition-colors focus:outline-none focus:border-[#F0C671]',
                              hasPasswordMismatch
                                ? 'border-amber-400/70'
                                : confirmPassword.length > 0 && confirmPassword === password
                                  ? 'border-emerald-500/55'
                                  : 'border-[#F3F5F8]/14'
                            )}
                            value={confirmPassword}
                            onChange={(e) => {
                              if (signupInlineNotice) setSignupInlineNotice(null);
                              setConfirmPassword(e.target.value);
                            }}
                            disabled={isSubmitting || isGoogleLoading}
                          />
                          <button
                            type="button"
                            onClick={() => setShowConfirmPassword((prev) => !prev)}
                            aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                            aria-pressed={showConfirmPassword}
                            className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-[#B2B9C5] hover:text-[#F3F5F8] cursor-pointer"
                          >
                            {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </button>
                        </div>
                        {hasPasswordMismatch && (
                          <p className="text-[11px] text-amber-300/95">
                            Passwords do not match. Please re-enter your password.
                          </p>
                        )}
                        {confirmPassword.length > 0 && !hasPasswordMismatch && passwordEval.isStrongEnough && (
                          <p className="text-[11px] text-emerald-400">Passwords match.</p>
                        )}
                      </div>
                    )}

                    {/* Calm Inline Account Creation Submission Feedback */}
                    {authMode === 'signup' && signupInlineNotice && (
                      <p role="alert" className="text-xs text-amber-300 leading-snug pt-0.5">
                        {signupInlineNotice}
                      </p>
                    )}

                    <button
                      type="submit"
                      className="impasto-pill-btn w-full h-11 text-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                      disabled={
                        isSubmitting ||
                        isGoogleLoading ||
                        (authMode === 'signup' && !isSignupReady)
                      }
                    >
                      {isSubmitting ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>
                            {authMode === 'login'
                              ? 'SIGNING IN...'
                              : authMode === 'signup'
                              ? 'Creating your account...'
                              : 'SENDING LINK...'}
                          </span>
                        </>
                      ) : (
                        <>
                          <span>
                            {authMode === 'login'
                              ? 'Sign In'
                              : authMode === 'signup'
                              ? 'Create Account'
                              : 'Send Recovery Link'}
                          </span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </>
                      )}
                    </button>

                    {authMode !== 'forgot-password' && (
                      <>
                        <div className="relative flex items-center py-0.5">
                          <span className="w-full border-t border-[#F3F5F8]/12" />
                          <span className="px-2.5 text-[10px] font-medium uppercase tracking-[0.2em] text-[#B2B9C5]">
                            or
                          </span>
                          <span className="w-full border-t border-[#F3F5F8]/12" />
                        </div>

                        <button
                          type="button"
                          className="flex h-10 w-full items-center justify-center gap-2.5 rounded-full border border-[#F3F5F8]/16 bg-[#090B0F]/85 text-xs font-medium text-[#F3F5F8] transition-all hover:border-[#F0C671]/60 hover:bg-[#242933] cursor-pointer disabled:opacity-60"
                          disabled={isGoogleLoading || isSubmitting}
                          onClick={handleGoogleSignIn}
                        >
                          {isGoogleLoading ? (
                            <>
                              <Loader2 className="h-4 w-4 animate-spin text-[#F0C671]" />
                              <span>Connecting to Google...</span>
                            </>
                          ) : (
                            <>
                              <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                                <path
                                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                                  fill="#4285F4"
                                />
                                <path
                                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                                  fill="#34A853"
                                />
                                <path
                                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                                  fill="#FBBC05"
                                />
                                <path
                                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                                  fill="#EA4335"
                                />
                              </svg>
                              <span>Continue with Google</span>
                            </>
                          )}
                        </button>
                      </>
                    )}

                    {authMode === 'forgot-password' && (
                      <button
                        type="button"
                        onClick={() => handleModeChange('login')}
                        className="flex h-10 w-full items-center justify-center rounded-full border border-[#F3F5F8]/16 bg-[#090B0F]/85 text-xs font-medium text-[#F3F5F8] hover:border-[#F0C671]/60 cursor-pointer"
                      >
                        Back to Sign In
                      </button>
                    )}
                  </form>

                  {authMode !== 'forgot-password' && (
                    <p className="text-center text-xs text-[#B2B9C5]">
                      {authMode === 'login' ? (
                        <>
                          Don&apos;t have an account?{' '}
                          <button
                            type="button"
                            onClick={() => handleModeChange('signup')}
                            className="font-semibold text-[#F0C671] hover:text-[#F3F5F8] transition-colors cursor-pointer"
                          >
                            Create account
                          </button>
                        </>
                      ) : (
                        <>
                          Already have an account?{' '}
                          <button
                            type="button"
                            onClick={() => handleModeChange('login')}
                            className="font-semibold text-[#F0C671] hover:text-[#F3F5F8] transition-colors cursor-pointer"
                          >
                            Sign in
                          </button>
                        </>
                      )}
                    </p>
                  )}
                </motion.div>
              </AnimatePresence>

              {!isConfigured ? (
                <div className="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-950/50 px-3 py-2 text-[11px] text-amber-200">
                  <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                  <span>
                    Configure <code className="font-mono font-semibold">VITE_SUPABASE_URL</code> in <code className="font-mono">.env</code>.
                  </span>
                </div>
              ) : (
                <p className="sp-trust">
                  <Lock size={12} aria-hidden="true" /> Aditya University · Supabase Auth
                </p>
              )}
            </div>
          </main>
        </div>
      </section>

      {/* Below-the-fold sections remain hidden during the cinematic camera approach so only
          the Sign In portal appears inside the laptop screen. Revealed seamlessly once inside App Mode. */}
      {isAppMode && (
        <>
          <ImpastoManifestoReveal />
          <ImpastoStackingMethod />
          <ImpastoSignatureModules
            onSelectAction={scrollToSignIn}
            isScrollingToSignIn={isScrollingToSignIn}
          />
          <ImpastoPedestalFooter
            onStartClick={scrollToSignIn}
            isScrollingToSignIn={isScrollingToSignIn}
          />
        </>
      )}
    </div>
  );
}
