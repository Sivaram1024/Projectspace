import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

type ActionType = 'check-email' | 'register' | 'resend-verification';

interface AuthRegisterBody {
  action?: ActionType;
  email?: string;
  password?: string;
  redirectTo?: string;
  honeypot?: string;
  captchaToken?: string;
}

const EMAIL_FORMAT_REGEX =
  /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;

const WEAK_SUBSTRINGS = [
  'password',
  'qwerty',
  'welcome',
  'admin123',
  'placetrack',
  'student',
  'letmein',
  '12345',
  '123456',
  'abcdef',
];

const SEQUENTIAL_RUNS = [
  '0123',
  '1234',
  '2345',
  '3456',
  '4567',
  '5678',
  '6789',
  'abcd',
  'bcde',
  'cdef',
  'defg',
  'qwer',
  'wert',
  'asdf',
  'sdfg',
  'zxcv',
];

function jsonResponse(payload: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  });
}

function normalizeEmail(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().toLowerCase();
}

function isValidEmailFormat(email: string): boolean {
  if (!email || email.length > 254) return false;
  if (/\s/.test(email)) return false;
  const parts = email.split('@');
  if (parts.length !== 2) return false;
  const [local, domain] = parts;
  if (!local || local.length > 64 || local.startsWith('.') || local.endsWith('.') || local.includes('..')) {
    return false;
  }
  if (!domain || domain.includes('..')) return false;
  const tld = domain.split('.').pop() || '';
  if (tld.length < 2) return false;
  return EMAIL_FORMAT_REGEX.test(email);
}

function validatePasswordComplexity(password: unknown, normalizedEmail: string): { ok: boolean; message?: string } {
  if (typeof password !== 'string' || password.length < 8) {
    return { ok: false, message: 'Your password must meet all the security requirements below.' };
  }
  if (password.length > 128) {
    return { ok: false, message: 'Password must not exceed 128 characters.' };
  }
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const hasSpecial = /[^A-Za-z0-9]/.test(password);

  if (!hasUpper || !hasLower || !hasNumber || !hasSpecial) {
    return { ok: false, message: 'Your password must meet all the security requirements below.' };
  }

  const lower = password.toLowerCase();
  const emailLocal = normalizedEmail.split('@')[0]?.trim().toLowerCase() || '';
  const hasRepeatedRun = /(.)\1{2,}/.test(password);
  const hasWeakDictionary = WEAK_SUBSTRINGS.some((token) => lower.includes(token));
  const hasSequentialRun = SEQUENTIAL_RUNS.some((seq) => lower.includes(seq));
  const overlapsEmail = emailLocal.length >= 3 && lower.includes(emailLocal);
  const uniqueChars = new Set(password).size;

  if (hasRepeatedRun || hasWeakDictionary || hasSequentialRun || overlapsEmail || uniqueChars < 6) {
    return { ok: false, message: 'Choose a stronger password to help protect your account.' };
  }

  return { ok: true };
}

function resolveSafeRedirectUrl(rawRedirect: unknown, req: Request): string {
  const originHeader = req.headers.get('origin') || '';
  const candidate = typeof rawRedirect === 'string' && rawRedirect.trim() ? rawRedirect.trim() : originHeader;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'https:' || (parsed.protocol === 'http:' && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1'))) {
      return parsed.origin;
    }
  } catch {
    // Fall back safely below
  }
  try {
    if (originHeader) {
      return new URL(originHeader).origin;
    }
  } catch {
    // Ignore malformed origin header
  }
  return 'http://localhost:5173';
}

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 32);
}

function extractClientIp(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for') || '';
  const firstIp = forwarded.split(',')[0]?.trim();
  return (
    req.headers.get('cf-connecting-ip') ||
    firstIp ||
    req.headers.get('x-real-ip') ||
    'unknown-ip'
  );
}

async function enforceRateLimit(
  supabaseAdmin: any,
  key: string,
  windowSeconds: number,
  maxHits: number
): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  try {
    const { data, error } = await supabaseAdmin.rpc('consume_auth_rate_limit', {
      p_key: key,
      p_window_seconds: windowSeconds,
      p_max_hits: maxHits,
    });
    if (error || !Array.isArray(data) || data.length === 0) {
      console.warn('[auth-register] Rate limit RPC notice:', error?.message);
      return { allowed: true, retryAfterSeconds: 0 };
    }
    const row = data[0];
    return {
      allowed: Boolean(row.allowed),
      retryAfterSeconds: Number(row.retry_after_seconds) || windowSeconds,
    };
  } catch (err) {
    console.warn('[auth-register] Rate limit check warning:', err);
    return { allowed: true, retryAfterSeconds: 0 };
  }
}

async function verifyOptionalCaptcha(captchaToken: string | undefined, remoteIp: string): Promise<boolean> {
  const turnstileSecret = Deno.env.get('TURNSTILE_SECRET_KEY') || '';
  if (!turnstileSecret) return true;
  if (!captchaToken) return false;

  try {
    const form = new URLSearchParams();
    form.set('secret', turnstileSecret);
    form.set('response', captchaToken);
    if (remoteIp && remoteIp !== 'unknown-ip') {
      form.set('remoteip', remoteIp);
    }
    const resp = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: form,
    });
    const outcome = await resp.json();
    return Boolean(outcome?.success);
  } catch {
    return false;
  }
}

async function checkEmailInAuth(
  supabaseAdmin: any,
  normalizedEmail: string
): Promise<{ existsInAuth: boolean; isVerified: boolean }> {
  const { data, error } = await supabaseAdmin.rpc('check_auth_email_status', {
    p_email: normalizedEmail,
  });

  if (error) {
    throw new Error(error.message || 'Database check failed');
  }

  if (Array.isArray(data) && data.length > 0) {
    return {
      existsInAuth: Boolean(data[0].exists_in_auth),
      isVerified: Boolean(data[0].is_verified),
    };
  }

  return { existsInAuth: false, isVerified: false };
}

function isDuplicateSignupError(error: { message?: string; code?: string; status?: number } | null): boolean {
  if (!error) return false;
  const msg = (error.message || '').toLowerCase();
  const code = (error.code || '').toLowerCase();
  return (
    code === 'user_already_exists' ||
    code === 'email_exists' ||
    code === '23505' ||
    msg.includes('already registered') ||
    msg.includes('already exists') ||
    msg.includes('duplicate key')
  );
}

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ code: 'METHOD_NOT_ALLOWED', message: 'Method not allowed.' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  const publicKey =
    Deno.env.get('SUPABASE_ANON_KEY') ||
    (Deno.env.get('SUPABASE_PUBLISHABLE_KEYS') || '').split(',')[0]?.trim() ||
    req.headers.get('apikey') ||
    '';

  if (!supabaseUrl || !serviceRoleKey || !publicKey) {
    return jsonResponse(
      { code: 'SERVER_MISCONFIGURED', message: 'Authentication service is temporarily unavailable.' },
      500
    );
  }

  let body: AuthRegisterBody;
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ code: 'INVALID_JSON', message: 'Invalid request payload.' }, 400);
  }

  // Bot trap: hidden honeypot field must remain empty for legitimate users
  if (typeof body.honeypot === 'string' && body.honeypot.trim().length > 0) {
    return jsonResponse({ code: 'BOT_BLOCKED', message: 'Request rejected by security policy.' }, 400);
  }

  const action: ActionType | undefined = body.action;
  if (action !== 'check-email' && action !== 'register' && action !== 'resend-verification') {
    return jsonResponse({ code: 'INVALID_ACTION', message: 'Unsupported registration action.' }, 400);
  }

  const normalizedEmail = normalizeEmail(body.email);
  if (!isValidEmailFormat(normalizedEmail)) {
    return jsonResponse(
      { code: 'INVALID_EMAIL', status: 'invalid', message: 'Please enter a valid email address.' },
      400
    );
  }

  const clientIp = extractClientIp(req);
  const userAgent = req.headers.get('user-agent') || '';
  const clientHash = await sha256Hex(`${clientIp}|${userAgent.slice(0, 80)}`);
  const emailHash = await sha256Hex(normalizedEmail);

  const captchaOk = await verifyOptionalCaptcha(body.captchaToken, clientIp);
  if (!captchaOk) {
    return jsonResponse(
      { code: 'CAPTCHA_FAILED', message: 'Security verification failed. Please try again.' },
      403
    );
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const supabasePublic = createClient(supabaseUrl, publicKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  try {
    if (action === 'check-email') {
      const minuteLimit = await enforceRateLimit(supabaseAdmin, `chk:m:${clientHash}`, 60, 15);
      if (!minuteLimit.allowed) {
        return jsonResponse(
          {
            code: 'RATE_LIMITED',
            retryAfterSeconds: minuteLimit.retryAfterSeconds,
            message: 'We couldn\'t verify your email address right now. Please wait a moment and try again.',
          },
          429
        );
      }

      const hourLimit = await enforceRateLimit(supabaseAdmin, `chk:h:${clientHash}`, 3600, 60);
      if (!hourLimit.allowed) {
        return jsonResponse(
          {
            code: 'RATE_LIMITED',
            retryAfterSeconds: hourLimit.retryAfterSeconds,
            message: 'Too many verification checks. Please try again later.',
          },
          429
        );
      }

      const authStatus = await checkEmailInAuth(supabaseAdmin, normalizedEmail);
      if (authStatus.existsInAuth) {
        return jsonResponse({
          status: authStatus.isVerified ? 'registered_verified' : 'registered_unverified',
        });
      }

      return jsonResponse({
        status: 'available',
      });
    }

    if (action === 'resend-verification') {
      const cooldown = await enforceRateLimit(supabaseAdmin, `resend:cd:${emailHash}`, 60, 1);
      if (!cooldown.allowed) {
        return jsonResponse(
          {
            code: 'RESEND_COOLDOWN',
            retryAfterSeconds: cooldown.retryAfterSeconds,
            message: `Please wait ${cooldown.retryAfterSeconds} seconds before requesting another verification email.`,
          },
          429
        );
      }

      const ipHourly = await enforceRateLimit(supabaseAdmin, `resend:ip:${clientHash}`, 3600, 10);
      if (!ipHourly.allowed) {
        return jsonResponse(
          {
            code: 'RATE_LIMITED',
            retryAfterSeconds: ipHourly.retryAfterSeconds,
            message: 'Too many verification email requests. Please try again later.',
          },
          429
        );
      }

      const authStatus = await checkEmailInAuth(supabaseAdmin, normalizedEmail);
      if (!authStatus.existsInAuth) {
        return jsonResponse(
          { code: 'ACCOUNT_NOT_FOUND', message: 'No pending account found for this email address.' },
          404
        );
      }

      if (authStatus.isVerified) {
        return jsonResponse(
          {
            code: 'EMAIL_ALREADY_VERIFIED',
            status: 'registered_verified',
            message: 'This email address is already verified with PlaceTrack. Please sign in to your existing account.',
          },
          409
        );
      }

      const safeRedirectTo = resolveSafeRedirectUrl(body.redirectTo, req);
      const { error: resendError } = await supabasePublic.auth.resend({
        type: 'signup',
        email: normalizedEmail,
        options: { emailRedirectTo: safeRedirectTo },
      });

      if (resendError) {
        return jsonResponse(
          {
            code: 'RESEND_FAILED',
            message: resendError.message || 'Unable to resend verification email right now. Please try again shortly.',
          },
          400
        );
      }

      return jsonResponse({
        sent: true,
        cooldownSeconds: 60,
        message: 'Verification email sent! Please check your inbox and spam folder.',
      });
    }

    // action === 'register'
    const regIpLimit = await enforceRateLimit(supabaseAdmin, `reg:ip:${clientHash}`, 900, 8);
    if (!regIpLimit.allowed) {
      return jsonResponse(
        {
          code: 'RATE_LIMITED',
          retryAfterSeconds: regIpLimit.retryAfterSeconds,
          message: 'Too many registration attempts. Please wait a few minutes and try again.',
        },
        429
      );
    }

    const regEmailLimit = await enforceRateLimit(supabaseAdmin, `reg:em:${emailHash}`, 900, 5);
    if (!regEmailLimit.allowed) {
      return jsonResponse(
        {
          code: 'RATE_LIMITED',
          retryAfterSeconds: regEmailLimit.retryAfterSeconds,
          message: 'Too many registration attempts for this email. Please wait before retrying.',
        },
        429
      );
    }

    const pwCheck = validatePasswordComplexity(body.password, normalizedEmail);
    if (!pwCheck.ok) {
      return jsonResponse(
        { code: 'WEAK_PASSWORD', message: pwCheck.message },
        400
      );
    }

    // 1. Authoritative check against auth.users before signUp()
    const preCheck = await checkEmailInAuth(supabaseAdmin, normalizedEmail);
    if (preCheck.existsInAuth) {
      return jsonResponse(
        {
          created: false,
          code: preCheck.isVerified ? 'EMAIL_ALREADY_REGISTERED' : 'EMAIL_REGISTERED_UNVERIFIED',
          status: preCheck.isVerified ? 'registered_verified' : 'registered_unverified',
          message: preCheck.isVerified
            ? 'This email address is already registered with PlaceTrack. Please sign in to your existing account.'
            : 'An account already exists with this email address. Please verify your email to continue.',
        },
        409
      );
    }

    // 2. Create account via Supabase Auth signUp() so native verification email & hashing execute securely
    const safeRedirectTo = resolveSafeRedirectUrl(body.redirectTo, req);
    const { data: signUpData, error: signUpError } = await supabasePublic.auth.signUp({
      email: normalizedEmail,
      password: body.password as string,
      options: {
        emailRedirectTo: safeRedirectTo,
      },
    });

    if (signUpError) {
      const postConflictStatus = await checkEmailInAuth(supabaseAdmin, normalizedEmail);
      if (postConflictStatus.existsInAuth || isDuplicateSignupError(signUpError)) {
        const isVerified = postConflictStatus.existsInAuth ? postConflictStatus.isVerified : true;
        return jsonResponse(
          {
            created: false,
            code: isVerified ? 'EMAIL_ALREADY_REGISTERED' : 'EMAIL_REGISTERED_UNVERIFIED',
            status: isVerified ? 'registered_verified' : 'registered_unverified',
            message: isVerified
              ? 'This email address is already registered with PlaceTrack. Please sign in to your existing account.'
              : 'An account already exists with this email address. Please verify your email to continue.',
          },
          409
        );
      }

      return jsonResponse(
        {
          created: false,
          code: 'SIGNUP_FAILED',
          message: "We couldn't create your account. Please review your information and try again.",
        },
        400
      );
    }

    // 3. Defeat Supabase obfuscated/simulated duplicate signUp response (empty identities array)
    const identities = signUpData?.user?.identities;
    if (!signUpData?.user?.id || !Array.isArray(identities) || identities.length === 0) {
      const postStatus = await checkEmailInAuth(supabaseAdmin, normalizedEmail);
      const isVerified = postStatus.existsInAuth ? postStatus.isVerified : true;
      return jsonResponse(
        {
          created: false,
          code: isVerified ? 'EMAIL_ALREADY_REGISTERED' : 'EMAIL_REGISTERED_UNVERIFIED',
          status: isVerified ? 'registered_verified' : 'registered_unverified',
          message: isVerified
            ? 'This email address is already registered with PlaceTrack. Please sign in to your existing account.'
            : 'An account already exists with this email address. Please verify your email to continue.',
        },
        409
      );
    }

    // Genuine new account created
    return jsonResponse(
      {
        created: true,
        requiresEmailVerification: !signUpData.session,
        message: 'Account created successfully. Please check your email to verify your account.',
      },
      201
    );
  } catch (err: any) {
    console.error('[auth-register] Internal error:', err?.message || err);
    return jsonResponse(
      {
        code: 'VERIFICATION_UNAVAILABLE',
        message: "We couldn't verify your email address. Please try again.",
      },
      500
    );
  }
});
