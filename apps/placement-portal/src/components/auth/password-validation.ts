export type PasswordStrengthLevel = 'Weak' | 'Fair' | 'Strong' | 'Very Strong';

export interface PasswordRuleResult {
  id: 'minLength' | 'uppercase' | 'lowercase' | 'number' | 'special';
  label: string;
  met: boolean;
}

export interface PasswordEvaluation {
  rules: PasswordRuleResult[];
  allRulesMet: boolean;
  strength: PasswordStrengthLevel;
  strengthSegments: 0 | 1 | 2 | 3 | 4;
  isStrongEnough: boolean;
  feedbackMessage: string;
  feedbackTone: 'neutral' | 'warning' | 'valid';
}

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

/**
 * Evaluates password complexity, weak sequence patterns, and mandatory Supabase-aligned
 * security rules in real time without relying solely on rule counts.
 */
export function evaluatePasswordSecurity(password: string, email = ''): PasswordEvaluation {
  const rules: PasswordRuleResult[] = [
    { id: 'minLength', label: 'At least 8 characters', met: password.length >= 8 },
    { id: 'uppercase', label: 'At least one uppercase letter', met: /[A-Z]/.test(password) },
    { id: 'lowercase', label: 'At least one lowercase letter', met: /[a-z]/.test(password) },
    { id: 'number', label: 'At least one number', met: /[0-9]/.test(password) },
    { id: 'special', label: 'At least one special character', met: /[^A-Za-z0-9]/.test(password) },
  ];

  const allRulesMet = rules.every((r) => r.met);

  if (!password) {
    return {
      rules,
      allRulesMet: false,
      strength: 'Weak',
      strengthSegments: 0,
      isStrongEnough: false,
      feedbackMessage: 'Your password must meet all the security requirements below.',
      feedbackTone: 'neutral',
    };
  }

  const lower = password.toLowerCase();
  const emailLocal = email.split('@')[0]?.trim().toLowerCase() || '';
  const hasRepeatedRun = /(.)\1{2,}/.test(password);
  const hasWeakDictionary = WEAK_SUBSTRINGS.some((token) => lower.includes(token));
  const hasSequentialRun = SEQUENTIAL_RUNS.some((seq) => lower.includes(seq));
  const overlapsEmail = emailLocal.length >= 3 && lower.includes(emailLocal);
  const hasWeakPattern = hasRepeatedRun || hasWeakDictionary || hasSequentialRun || overlapsEmail;

  const uniqueChars = new Set(password).size;
  const digitCount = (password.match(/[0-9]/g) || []).length;
  const specialCount = (password.match(/[^A-Za-z0-9]/g) || []).length;

  let strength: PasswordStrengthLevel = 'Weak';
  let strengthSegments: 0 | 1 | 2 | 3 | 4 = 1;

  if (allRulesMet && !hasWeakPattern && uniqueChars >= 6) {
    if (password.length >= 12 && uniqueChars >= 9 && digitCount + specialCount >= 3) {
      strength = 'Very Strong';
      strengthSegments = 4;
    } else if (password.length >= 10 && uniqueChars >= 7) {
      strength = 'Strong';
      strengthSegments = 3;
    } else {
      strength = 'Fair';
      strengthSegments = 2;
    }
  }

  if (!allRulesMet) {
    return {
      rules,
      allRulesMet: false,
      strength,
      strengthSegments,
      isStrongEnough: false,
      feedbackMessage: 'Your password must meet all the security requirements below.',
      feedbackTone: 'neutral',
    };
  }

  if (strength === 'Weak') {
    return {
      rules,
      allRulesMet: true,
      strength: 'Weak',
      strengthSegments: 1,
      isStrongEnough: false,
      feedbackMessage: 'Choose a stronger password to help protect your account.',
      feedbackTone: 'warning',
    };
  }

  return {
    rules,
    allRulesMet: true,
    strength,
    strengthSegments,
    isStrongEnough: true,
    feedbackMessage: 'Your password meets all security requirements.',
    feedbackTone: 'valid',
  };
}
