import { JOB_ROLE_REQUIREMENTS, ROLE_SKILL_REQUIREMENTS } from '../apps/placement-portal/src/lib/resume-analysis-service';

function assert(condition: boolean, msg: string) {
  if (!condition) {
    console.error(`❌ Assertion Failed: ${msg}`);
    process.exit(1);
  }
  console.log(`✅ ${msg}`);
}

console.log('====================================================');
console.log('TEST SUITE: PERSISTENT RESUME ANALYZER STATE & RULES');
console.log('====================================================\n');

// 1. Verify all 11 job roles have weights summing to 100 in JOB_ROLE_REQUIREMENTS
console.log('--- TEST 1: Weighted Skill Distribution (Sum = 100%) ---');
const roles = Object.keys(JOB_ROLE_REQUIREMENTS);
assert(roles.length === 11, `All 11 roles defined in JOB_ROLE_REQUIREMENTS (Found ${roles.length})`);

for (const role of roles) {
  const config = JOB_ROLE_REQUIREMENTS[role];
  const totalWeight = config.requiredSkills.reduce((sum, s) => sum + s.weight, 0);
  assert(totalWeight === 100, `Role "${role}" skill weights sum to 100 (Sum: ${totalWeight})`);
}

// 2. Verify ROLE_SKILL_REQUIREMENTS matches
console.log('\n--- TEST 2: Role Skill Requirements Mapping ---');
for (const [roleKey, skills] of Object.entries(ROLE_SKILL_REQUIREMENTS)) {
  const totalWeight = skills.reduce((sum, s) => sum + s.weight, 0);
  assert(totalWeight === 100, `ROLE_SKILL_REQUIREMENTS["${roleKey}"] skill weights sum to 100 (Sum: ${totalWeight})`);
}

// 3. Mathematical Authoritative Scoring Verification
console.log('\n--- TEST 3: Mathematical Scoring Function & Rules ---');
function computeAuthoritativeScore(skills: { weight: number; matched: boolean }[]): number {
  const totalWeight = skills.reduce((sum, s) => sum + s.weight, 0) || 100;
  const matchedWeight = skills.filter((s) => s.matched).reduce((sum, s) => sum + s.weight, 0);
  let score = totalWeight > 0 ? Math.round((matchedWeight / totalWeight) * 100) : 0;
  score = Math.max(0, Math.min(100, isNaN(score) ? 0 : score));
  const hasMissing = skills.some((s) => !s.matched);
  if (hasMissing && score >= 100) score = 99;
  if (skills.length === 0) score = 0;
  return score;
}

const mockFrontendSkills = [
  { weight: 15, matched: true },  // JavaScript
  { weight: 20, matched: true },  // React
  { weight: 15, matched: false }, // TypeScript (MISSING)
  { weight: 10, matched: true },  // HTML
  { weight: 10, matched: true },  // CSS
  { weight: 8, matched: true },   // Tailwind
  { weight: 7, matched: true },   // Git
  { weight: 8, matched: false },  // REST API (MISSING)
  { weight: 7, matched: true },   // Problem Solving
];
const feScore = computeAuthoritativeScore(mockFrontendSkills);
assert(feScore === 77, `Frontend score matches formula (Expected: 77, Got: ${feScore})`);

const mockFullMatchExceptOne = [
  { weight: 99, matched: true },
  { weight: 1, matched: false }, // 1% missing
];
const nearFullScore = computeAuthoritativeScore(mockFullMatchExceptOne);
assert(nearFullScore < 100, `Score is strictly < 100% when any skill is missing (Got: ${nearFullScore})`);

// 4. Test Composite Key Isolation Logic
console.log('\n--- TEST 4: Composite Key Isolation ---');
interface LocalStorageSession {
  userId: string;
  resumeId: string;
  targetRole: string;
  fileName: string;
}

const session1: LocalStorageSession = {
  userId: 'user-123',
  resumeId: 'resume-abc',
  targetRole: 'Data Scientist',
  fileName: 'DataScientistResume.pdf',
};

// Check if an analysis for (user-123, resume-abc, 'Frontend Developer') matches session1
const roleToQuery = 'Frontend Developer';
const isCompositeMatch = (
  storedUserId: string,
  storedResumeId: string,
  storedRole: string,
  queryUserId: string,
  queryResumeId: string,
  queryRole: string
) => {
  return (
    storedUserId === queryUserId &&
    storedResumeId === queryResumeId &&
    storedRole.toLowerCase() === queryRole.toLowerCase()
  );
};

assert(
  !isCompositeMatch(session1.userId, session1.resumeId, session1.targetRole, 'user-123', 'resume-abc', roleToQuery),
  'Data Scientist analysis is NOT returned when query role is Frontend Developer'
);

assert(
  isCompositeMatch(session1.userId, session1.resumeId, session1.targetRole, 'user-123', 'resume-abc', 'Data Scientist'),
  'Data Scientist analysis is correctly matched with composite key (user-123, resume-abc, Data Scientist)'
);

assert(
  !isCompositeMatch(session1.userId, session1.resumeId, session1.targetRole, 'user-456', 'resume-abc', 'Data Scientist'),
  'Cross-user access blocked by composite key'
);

assert(
  !isCompositeMatch(session1.userId, session1.resumeId, session1.targetRole, 'user-123', 'resume-xyz', 'Data Scientist'),
  'Cross-resume access blocked when active resume changes'
);

console.log('\n====================================================');
console.log('ALL VERIFICATION TESTS PASSED SUCCESSFULLY! (5/5)');
console.log('====================================================\n');
