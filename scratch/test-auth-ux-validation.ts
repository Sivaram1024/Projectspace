import assert from 'node:assert';
import { evaluatePasswordSecurity } from '../apps/placement-portal/src/components/auth/password-validation';

console.log('=== AUTH PASSWORD VALIDATION & STRENGTH TESTS ===');

// 1. Empty password
const empty = evaluatePasswordSecurity('', 'student@college.edu');
assert.strictEqual(empty.allRulesMet, false);
assert.strictEqual(empty.isStrongEnough, false);
assert.strictEqual(empty.feedbackMessage, 'Your password must meet all the security requirements below.');
console.log('✅ Empty password triggers neutral incomplete requirements check');

// 2. Partial rules met
const partial = evaluatePasswordSecurity('Abcdefgh', 'student@college.edu');
assert.strictEqual(partial.rules.find((r) => r.id === 'minLength')?.met, true);
assert.strictEqual(partial.rules.find((r) => r.id === 'uppercase')?.met, true);
assert.strictEqual(partial.rules.find((r) => r.id === 'lowercase')?.met, true);
assert.strictEqual(partial.rules.find((r) => r.id === 'number')?.met, false);
assert.strictEqual(partial.rules.find((r) => r.id === 'special')?.met, false);
assert.strictEqual(partial.allRulesMet, false);
console.log('✅ Individual rule indicators update accurately in real time');

// 3. All 5 rules met, but weak pattern ("Password1!") -> must evaluate as Weak & reject
const weakDict = evaluatePasswordSecurity('Password1!', 'alice@college.edu');
assert.strictEqual(weakDict.allRulesMet, true);
assert.strictEqual(weakDict.strength, 'Weak');
assert.strictEqual(weakDict.isStrongEnough, false);
assert.strictEqual(weakDict.feedbackMessage, 'Choose a stronger password to help protect your account.');
console.log('✅ Weak common pattern ("Password1!") flagged as Weak despite meeting 5 rules');

// 4. All 5 rules met, but overlaps user email local-part ("Alice99!x") -> Weak
const weakEmail = evaluatePasswordSecurity('Alice99!x', 'alice@college.edu');
assert.strictEqual(weakEmail.allRulesMet, true);
assert.strictEqual(weakEmail.strength, 'Weak');
assert.strictEqual(weakEmail.isStrongEnough, false);
console.log('✅ Password containing user email local-part flagged as Weak');

// 5. Fair (8-9 chars, clean)
const fairPw = evaluatePasswordSecurity('Kx9!mQp2', 'alice@college.edu');
assert.strictEqual(fairPw.allRulesMet, true);
assert.strictEqual(fairPw.strength, 'Fair');
assert.strictEqual(fairPw.isStrongEnough, true);
assert.strictEqual(fairPw.feedbackMessage, 'Your password meets all security requirements.');
console.log('✅ Clean 8-char multi-class password scores Fair & satisfies security requirements');

// 6. Strong (10-11 chars, high diversity)
const strongPw = evaluatePasswordSecurity('Kx9!mQp2Vr', 'alice@college.edu');
assert.strictEqual(strongPw.allRulesMet, true);
assert.strictEqual(strongPw.strength, 'Strong');
assert.strictEqual(strongPw.isStrongEnough, true);
console.log('✅ Clean 10-char diverse password scores Strong');

// 7. Very Strong (12+ chars, high unique diversity & 3+ digits/specials)
const veryStrongPw = evaluatePasswordSecurity('Kx9!mQp2#Zr8Lw', 'alice@college.edu');
assert.strictEqual(veryStrongPw.allRulesMet, true);
assert.strictEqual(veryStrongPw.strength, 'Very Strong');
assert.strictEqual(veryStrongPw.strengthSegments, 4);
assert.strictEqual(veryStrongPw.isStrongEnough, true);
console.log('✅ Clean 14-char high-entropy password scores Very Strong (4/4 segments)');

console.log('=== ALL AUTH PASSWORD VALIDATION TESTS PASSED (7/7) ===');
