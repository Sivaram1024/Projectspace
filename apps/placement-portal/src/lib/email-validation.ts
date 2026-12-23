import { getSupabasePublicConfig } from './supabase';

export type EmailAvailabilityStatus =
  | 'idle'
  | 'invalid'
  | 'checking'
  | 'available'
  | 'registered_verified'
  | 'registered_unverified'
  | 'error';

export interface EmailCheckResult {
  ok: boolean;
  status: EmailAvailabilityStatus;
  normalizedEmail: string;
  code?: string;
  message: string;
  retryAfterSeconds?: number;
}

export interface SecureRegistrationResult {
  created: boolean;
  requiresEmailVerification?: boolean;
  status?: EmailAvailabilityStatus;
  code?: string;
  message: string;
  retryAfterSeconds?: number;
}

export interface ResendVerificationResult {
  sent: boolean;
  alreadyVerified?: boolean;
  cooldownSeconds?: number;
  retryAfterSeconds?: number;
  code?: string;
  message: string;
}

const EMAIL_FORMAT_REGEX =
  /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;

/**
 * Normalizes email addresses identically to Supabase Auth:
 * trims surrounding whitespace and lowercases without altering dots or plus tags.
 */
export function normalizeEmail(raw: string): string {
  return typeof raw === 'string' ? raw.trim().toLowerCase() : '';
}

/**
 * Validates email format strictly before hitting authentication endpoints.
 */
export function isValidEmailFormat(raw: string): boolean {
  const email = normalizeEmail(raw);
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

function getAuthRegisterEndpoint(): { endpoint: string; anonKey: string } | null {
  const { url, anonKey, isConfigured } = getSupabasePublicConfig();
  if (!isConfigured || !url || !anonKey) return null;
  const baseUrl = url.replace(/\/+$/, '');
  return {
    endpoint: `${baseUrl}/functions/v1/auth-register`,
    anonKey,
  };
}

/**
 * Checks authoritative Supabase Auth registration status via the protected Edge Function.
 * Returns only minimal status without exposing any profile, role, or user ID data.
 */
export async function checkEmailAvailability(
  rawEmail: string,
  signal?: AbortSignal
): Promise<EmailCheckResult> {
  const normalizedEmail = normalizeEmail(rawEmail);

  if (!normalizedEmail) {
    return {
      ok: false,
      status: 'idle',
      normalizedEmail,
      message: 'Enter your email address.',
    };
  }

  if (!isValidEmailFormat(normalizedEmail)) {
    return {
      ok: false,
      status: 'invalid',
      normalizedEmail,
      code: 'INVALID_EMAIL',
      message: 'Please enter a valid email address.',
    };
  }

  const target = getAuthRegisterEndpoint();
  if (!target) {
    return {
      ok: false,
      status: 'error',
      normalizedEmail,
      code: 'SUPABASE_NOT_CONFIGURED',
      message: "We couldn't verify your email address. Please try again.",
    };
  }

  try {
    const response = await fetch(target.endpoint, {
      method: 'POST',
      signal,
      headers: {
        'Content-Type': 'application/json',
        apikey: target.anonKey,
      },
      body: JSON.stringify({
        action: 'check-email',
        email: normalizedEmail,
      }),
    });

    const payload = await response.json().catch(() => ({}));

    if (response.status === 400 && payload?.code === 'INVALID_EMAIL') {
      return {
        ok: false,
        status: 'invalid',
        normalizedEmail,
        code: 'INVALID_EMAIL',
        message: 'Please enter a valid email address.',
      };
    }

    if (response.status === 429) {
      return {
        ok: false,
        status: 'error',
        normalizedEmail,
        code: payload?.code || 'RATE_LIMITED',
        retryAfterSeconds: Number(payload?.retryAfterSeconds) || 60,
        message: "We couldn't verify your email address. Please try again.",
      };
    }

    if (!response.ok) {
      return {
        ok: false,
        status: 'error',
        normalizedEmail,
        code: payload?.code || 'VERIFICATION_UNAVAILABLE',
        message: "We couldn't verify your email address. Please try again.",
      };
    }

    if (payload?.status === 'registered_verified') {
      return {
        ok: true,
        status: 'registered_verified',
        normalizedEmail,
        code: 'EMAIL_ALREADY_REGISTERED',
        message: 'This email address is already registered with PlaceTrack. Please sign in to your existing account.',
      };
    }

    if (payload?.status === 'registered_unverified') {
      return {
        ok: true,
        status: 'registered_unverified',
        normalizedEmail,
        code: 'EMAIL_REGISTERED_UNVERIFIED',
        message: 'An account already exists with this email address. Please verify your email to continue.',
      };
    }

    if (payload?.status === 'available') {
      return {
        ok: true,
        status: 'available',
        normalizedEmail,
        message: 'This email address is available for registration.',
      };
    }

    return {
      ok: false,
      status: 'error',
      normalizedEmail,
      code: 'AMBIGUOUS_RESPONSE',
      message: "We couldn't verify your email address. Please try again.",
    };
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw err;
    }
    return {
      ok: false,
      status: 'error',
      normalizedEmail,
      code: 'NETWORK_ERROR',
      message: "We couldn't verify your email address. Please try again.",
    };
  }
}

/**
 * Performs authoritative server-side duplicate check and Supabase Auth account creation.
 */
export async function registerAccountSecurely(
  rawEmail: string,
  password: string,
  redirectTo: string,
  honeypot = ''
): Promise<SecureRegistrationResult> {
  const normalizedEmail = normalizeEmail(rawEmail);

  if (!isValidEmailFormat(normalizedEmail)) {
    return {
      created: false,
      status: 'invalid',
      code: 'INVALID_EMAIL',
      message: 'Please enter a valid email address.',
    };
  }

  const target = getAuthRegisterEndpoint();
  if (!target) {
    return {
      created: false,
      code: 'SUPABASE_NOT_CONFIGURED',
      message: 'Supabase credentials not configured in .env file.',
    };
  }

  try {
    const response = await fetch(target.endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: target.anonKey,
      },
      body: JSON.stringify({
        action: 'register',
        email: normalizedEmail,
        password,
        redirectTo,
        honeypot,
      }),
    });

    const payload = await response.json().catch(() => ({}));

    if (response.status === 201 && payload?.created === true) {
      return {
        created: true,
        requiresEmailVerification: payload?.requiresEmailVerification !== false,
        message:
          payload?.message ||
          'Account created successfully. Please check your email to verify your account.',
      };
    }

    if (response.status === 409) {
      const status: EmailAvailabilityStatus =
        payload?.status === 'registered_unverified' || payload?.code === 'EMAIL_REGISTERED_UNVERIFIED'
          ? 'registered_unverified'
          : 'registered_verified';
      return {
        created: false,
        status,
        code: payload?.code || (status === 'registered_unverified' ? 'EMAIL_REGISTERED_UNVERIFIED' : 'EMAIL_ALREADY_REGISTERED'),
        message:
          payload?.message ||
          (status === 'registered_unverified'
            ? 'An account already exists with this email address. Please verify your email to continue.'
            : 'This email address is already registered with PlaceTrack. Please sign in to your existing account.'),
      };
    }

    return {
      created: false,
      code: payload?.code || 'SIGNUP_FAILED',
      retryAfterSeconds: payload?.retryAfterSeconds ? Number(payload.retryAfterSeconds) : undefined,
      message:
        payload?.message ||
        "We couldn't create your account. Please review your information and try again.",
    };
  } catch {
    return {
      created: false,
      code: 'NETWORK_ERROR',
      message: "We couldn't create your account due to a network issue. Please try again.",
    };
  }
}

/**
 * Resends verification email for an existing unverified account with server-enforced cooldown.
 */
export async function resendVerificationSecurely(
  rawEmail: string,
  redirectTo: string
): Promise<ResendVerificationResult> {
  const normalizedEmail = normalizeEmail(rawEmail);

  if (!isValidEmailFormat(normalizedEmail)) {
    return {
      sent: false,
      code: 'INVALID_EMAIL',
      message: 'Please enter a valid email address.',
    };
  }

  const target = getAuthRegisterEndpoint();
  if (!target) {
    return {
      sent: false,
      code: 'SUPABASE_NOT_CONFIGURED',
      message: 'Supabase credentials not configured in .env file.',
    };
  }

  try {
    const response = await fetch(target.endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: target.anonKey,
      },
      body: JSON.stringify({
        action: 'resend-verification',
        email: normalizedEmail,
        redirectTo,
      }),
    });

    const payload = await response.json().catch(() => ({}));

    if (response.ok && payload?.sent === true) {
      return {
        sent: true,
        cooldownSeconds: Number(payload?.cooldownSeconds) || 60,
        message: payload?.message || 'Verification email sent! Please check your inbox and spam folder.',
      };
    }

    return {
      sent: false,
      alreadyVerified: payload?.code === 'EMAIL_ALREADY_VERIFIED',
      retryAfterSeconds: payload?.retryAfterSeconds ? Number(payload.retryAfterSeconds) : undefined,
      code: payload?.code || 'RESEND_FAILED',
      message: payload?.message || 'Unable to resend verification email right now. Please try again later.',
    };
  } catch {
    return {
      sent: false,
      code: 'NETWORK_ERROR',
      message: 'Network error while resending verification email. Please try again.',
    };
  }
}
