import {
  evaluatePlacementEligibility,
  normalizeSkillName,
  skillsMatchStrict,
} from '../apps/placement-portal/src/lib/placement-eligibility-service';
import type { PlacementDrive } from '../apps/placement-portal/src/generated/models/placement-drive-model';
import type { Student } from '../apps/placement-portal/src/generated/models/student-model';
import type { EligibilityCriteria } from '../apps/placement-portal/src/generated/models/eligibility-criteria-model';
import type { DriveRequirement } from '../apps/placement-portal/src/generated/models/drive-requirement-model';
import type { StudentSkill } from '../apps/placement-portal/src/generated/models/student-skill-model';
import type { ResumeAnalysisRecord } from '../apps/placement-portal/src/lib/resume-analysis-service';

function assert(condition: boolean, msg: string) {
  if (!condition) {
    console.error(`❌ Assertion Failed: ${msg}`);
    process.exit(1);
  }
  console.log(`✅ ${msg}`);
}

console.log('================================================================');
console.log('TEST SUITE: PERSISTENCE, USER ISOLATION & INTELLIGENT ELIGIBILITY');
console.log('================================================================\n');

// -------------------------------------------------------------
// 1. STRICT SKILL NORMALIZATION & FALSE-POSITIVE PREVENTION
// -------------------------------------------------------------
console.log('--- TEST 1: Strict Skill Normalization & False-Positive Prevention ---');

// Java vs JavaScript
assert(!skillsMatchStrict('Java', 'JavaScript'), 'Java does NOT match JavaScript');
assert(!skillsMatchStrict('JavaScript', 'Java'), 'JavaScript does NOT match Java');

// React vs React Native
assert(!skillsMatchStrict('React', 'React Native'), 'React does NOT match React Native');
assert(!skillsMatchStrict('React Native', 'React'), 'React Native does NOT match React');

// SQL vs Spark
assert(!skillsMatchStrict('SQL', 'Spark'), 'SQL does NOT match Spark');
assert(!skillsMatchStrict('Spark', 'SQL'), 'Spark does NOT match SQL');

// C vs C++ vs C#
assert(!skillsMatchStrict('C', 'C++'), 'C does NOT match C++');
assert(!skillsMatchStrict('C++', 'C'), 'C++ does NOT match C');
assert(!skillsMatchStrict('C', 'C#'), 'C does NOT match C#');
assert(!skillsMatchStrict('C#', 'C++'), 'C# does NOT match C++');

// Valid synonyms and case variations
assert(skillsMatchStrict('react.js', 'React'), 'react.js matches React');
assert(skillsMatchStrict('NodeJS', 'node.js'), 'NodeJS matches node.js');
assert(skillsMatchStrict('Postgres', 'PostgreSQL'), 'Postgres matches PostgreSQL');
assert(skillsMatchStrict('TS', 'TypeScript'), 'TS matches TypeScript');
assert(skillsMatchStrict('JS', 'JavaScript'), 'JS matches JavaScript');

// -------------------------------------------------------------
// 2. HARD ELIGIBILITY CONDITIONS (CGPA, DEPARTMENT, YEAR)
// -------------------------------------------------------------
console.log('\n--- TEST 2: Hard Academic Eligibility Conditions ---');

const mockDrive: PlacementDrive = {
  id: 'drive-001',
  companyName: 'Acme Technologies',
  title: 'Full Stack Engineer',
  jobRole: 'Full Stack Developer',
};

const mockCriteria: EligibilityCriteria = {
  id: 'crit-001',
  criteriaName: 'Standard Engineering Criteria',
  placementDrive: { id: 'drive-001', companyName: 'Acme Technologies' },
  minimumCGPA: 7.5,
  allowedDepartments: 'Computer Science, Information Technology',
  allowedYears: '4th Year, 2026',
  maximumBacklogs: 0,
};

// Case A: Student meets all hard criteria
const eligibleStudent: Student = {
  id: 'student-eligible',
  name1: 'Alex Kumar',
  email: 'alex@college.edu',
  cGPA: 8.2,
  departmentKey: 'DepartmentKey0', // Computer Science
  yearKey: 'YearKey3', // 4th Year
};

const resEligible = evaluatePlacementEligibility(
  mockDrive,
  eligibleStudent,
  [mockCriteria],
  [],
  [],
  [],
  null
);

assert(resEligible.hardConditionsMet === true, 'Eligible student passes hard conditions');
assert(resEligible.failedHardConditions.length === 0, 'No failed hard conditions for eligible student');

// Case B: Student fails CGPA cutoff
const lowCgpaStudent: Student = {
  id: 'student-low-cgpa',
  name1: 'Bob Sharma',
  email: 'bob@college.edu',
  cGPA: 7.1, // Below 7.5
  departmentKey: 'DepartmentKey0',
  yearKey: 'YearKey3',
};

const resLowCgpa = evaluatePlacementEligibility(
  mockDrive,
  lowCgpaStudent,
  [mockCriteria],
  [],
  [],
  [],
  null
);

assert(resLowCgpa.hardConditionsMet === false, 'Student with 7.1 CGPA fails hard conditions');
assert(resLowCgpa.isEligible === false, 'isEligible flag is strictly false');
assert(resLowCgpa.status === 'NOT_ELIGIBLE', 'Status is NOT_ELIGIBLE');
assert(
  resLowCgpa.failedHardConditions.some((c) => c.includes('CGPA 7.10')),
  'Failed condition includes descriptive CGPA explanation'
);

// Case C: Student wrong department (e.g., EEE DepartmentKey4)
const wrongDeptStudent: Student = {
  id: 'student-mech',
  name1: 'Chris Ray',
  email: 'chris@college.edu',
  cGPA: 8.5,
  departmentKey: 'DepartmentKey4', // Electrical & Electronics Engineering
  yearKey: 'YearKey3',
};

const resWrongDept = evaluatePlacementEligibility(
  mockDrive,
  wrongDeptStudent,
  [mockCriteria],
  [],
  [],
  [],
  null
);

assert(resWrongDept.hardConditionsMet === false, 'Student in different department fails hard criteria');
assert(resWrongDept.status === 'NOT_ELIGIBLE', 'Status is NOT_ELIGIBLE for non-eligible department');

// Case D: Student wrong graduation year (e.g., 3rd Year YearKey2)
const wrongYearStudent: Student = {
  id: 'student-2025',
  name1: 'David Lee',
  email: 'david@college.edu',
  cGPA: 8.8,
  departmentKey: 'DepartmentKey0',
  yearKey: 'YearKey2', // 3rd Year
};

const resWrongYear = evaluatePlacementEligibility(
  mockDrive,
  wrongYearStudent,
  [mockCriteria],
  [],
  [],
  [],
  null
);

assert(resWrongYear.hardConditionsMet === false, 'Student with mismatched graduation year fails hard criteria');
assert(resWrongYear.status === 'NOT_ELIGIBLE', 'Status is NOT_ELIGIBLE for mismatched year');

// -------------------------------------------------------------
// 3. SKILL MATCHING WITH REQUIRED VS PREFERRED BREAKDOWN
// -------------------------------------------------------------
console.log('\n--- TEST 3: Skill Matching (Mandatory vs. Preferred Breakdown) ---');

const driveRequirements: DriveRequirement[] = [
  {
    id: 'req-1',
    isMandatory: true,
    minimumProficiencyKey: 'MinimumProficiencyKey1', // Intermediate
    placementDrive: { id: 'drive-001', companyName: 'Acme Technologies' },
    skill: { id: 's-react', name1: 'React' },
  },
  {
    id: 'req-2',
    isMandatory: true,
    minimumProficiencyKey: 'MinimumProficiencyKey1', // Intermediate
    placementDrive: { id: 'drive-001', companyName: 'Acme Technologies' },
    skill: { id: 's-node', name1: 'Node.js' },
  },
  {
    id: 'req-3',
    isMandatory: false, // Preferred
    minimumProficiencyKey: 'MinimumProficiencyKey0', // Beginner
    placementDrive: { id: 'drive-001', companyName: 'Acme Technologies' },
    skill: { id: 's-docker', name1: 'Docker' },
  },
];

const studentWithSkills: StudentSkill[] = [
  {
    id: 'sk-1',
    skill: { id: 's-react', name1: 'React' },
    proficiencyKey: 'ProficiencyKey2', // Advanced
  },
  {
    id: 'sk-2',
    skill: { id: 's-docker', name1: 'Docker' },
    proficiencyKey: 'ProficiencyKey1', // Intermediate
  },
];

const resSkills = evaluatePlacementEligibility(
  mockDrive,
  eligibleStudent,
  [mockCriteria],
  driveRequirements,
  studentWithSkills,
  [],
  null
);

assert(resSkills.totalRequiredCount === 2, 'Total required skills = 2 (React, Node.js)');
assert(resSkills.matchedRequiredCount === 1, 'Matched required skills = 1 (React)');
assert(resSkills.missingRequiredSkills.length === 1, 'Missing required skills = 1 (Node.js)');
assert(resSkills.missingRequiredSkills[0].name === 'Node.js', 'Identified missing skill is Node.js');
assert(resSkills.matchedPreferredSkills.length === 1, 'Matched preferred skills = 1 (Docker)');
assert(resSkills.skillMatchPercentage === 60, 'Skill match percentage is 60% (1/2 mandatory @ weight 2 + 1/1 preferred @ weight 1 = 3/5)');

// -------------------------------------------------------------
// 4. CRITICAL RULE: HIGH SKILL SCORE CANNOT OVERRIDE FAILED HARD CONDITIONS
// -------------------------------------------------------------
console.log('\n--- TEST 4: High Skill Score Must NOT Override Failed Hard Conditions ---');

const student100PercentSkillsLowCgpa: StudentSkill[] = [
  { id: 'sk-1', skill: { id: 's-react', name1: 'React' }, proficiencyKey: 'ProficiencyKey2' },
  { id: 'sk-2', skill: { id: 's-node', name1: 'Node.js' }, proficiencyKey: 'ProficiencyKey2' },
  { id: 'sk-3', skill: { id: 's-docker', name1: 'Docker' }, proficiencyKey: 'ProficiencyKey2' },
];

const resOverrideCheck = evaluatePlacementEligibility(
  mockDrive,
  lowCgpaStudent, // 7.1 CGPA vs 7.5 minimum
  [mockCriteria],
  driveRequirements,
  student100PercentSkillsLowCgpa, // Has 100% of skills!
  [],
  null
);

assert(resOverrideCheck.skillMatchPercentage === 100, 'Skill match percentage is 100%');
assert(resOverrideCheck.hardConditionsMet === false, 'Hard conditions met is strictly FALSE');
assert(resOverrideCheck.isEligible === false, 'isEligible is strictly FALSE despite 100% skill match');
assert(resOverrideCheck.status === 'NOT_ELIGIBLE', 'Status is NOT_ELIGIBLE despite 100% skill match');

// -------------------------------------------------------------
// 5. RESUME SUITABILITY IS ADVISORY AND DOES NOT AUTOMATICALLY HIRE
// -------------------------------------------------------------
console.log('\n--- TEST 5: Resume Suitability is Advisory and Non-Automating ---');

const mockResumeAnalysis: ResumeAnalysisRecord = {
  id: 'analysis-001',
  auth_user_id: 'student-eligible',
  target_role: 'Full Stack Developer',
  score: 95,
  skills: ['React', 'Node.js', 'TypeScript', 'Docker'],
  missing_skills: [],
  strengths: ['Strong React skills'],
  weaknesses: [],
  recommendations: [],
  status: 'completed',
  file_name: 'Alex_Kumar_FullStack_Resume.pdf',
  created_at: new Date().toISOString(),
};

const resWithResume = evaluatePlacementEligibility(
  mockDrive,
  eligibleStudent,
  [mockCriteria],
  driveRequirements,
  studentWithSkills, // Has React, Docker
  [],
  mockResumeAnalysis // Has Node.js in resume!
);

// Since Node.js is present in resume, skill matching acknowledges resume as source
const matchedNode = resWithResume.matchedRequiredSkills.find((s) => s.name === 'Node.js');
assert(Boolean(matchedNode), 'Node.js matched via resume analysis');
assert(matchedNode?.source === 'resume', 'Node.js source is correctly tagged as "resume"');
assert(resWithResume.hasResumeAnalysis === true, 'Resume analysis is linked');
assert(resWithResume.resumeSuitabilityScore === 95, 'Resume suitability score matches advisory score');
assert(resWithResume.status === 'ELIGIBLE', 'Student meets all hard conditions and required skills');

// -------------------------------------------------------------
// 6. IN-MEMORY / LOCAL STORAGE CACHING & RESTORATION SIMULATION
// -------------------------------------------------------------
console.log('\n--- TEST 6: User-Scoped Storage Cache Isolation & Persistence ---');

// Mock localStorage store
const mockStorage: Record<string, string> = {};

function simulateSaveSkills(userId: string, skills: StudentSkill[]) {
  const store = JSON.parse(mockStorage['placetrack_student_skills_v2'] || '{}');
  store[userId] = skills;
  mockStorage['placetrack_student_skills_v2'] = JSON.stringify(store);
}

function simulateLoadSkills(userId: string): StudentSkill[] {
  const store = JSON.parse(mockStorage['placetrack_student_skills_v2'] || '{}');
  return store[userId] || [];
}

// Student 1 adds skills
simulateSaveSkills('user-student-1', [
  { id: 'skill-u1-1', skill: { id: 's1', name1: 'Python' }, proficiencyKey: 'ProficiencyKey2' },
  { id: 'skill-u1-2', skill: { id: 's2', name1: 'Django' }, proficiencyKey: 'ProficiencyKey3' },
]);

// Student 2 adds skills
simulateSaveSkills('user-student-2', [
  { id: 'skill-u2-1', skill: { id: 's3', name1: 'Go' }, proficiencyKey: 'ProficiencyKey1' },
]);

// Simulate browser refresh (reload from storage)
const student1Reloaded = simulateLoadSkills('user-student-1');
assert(student1Reloaded.length === 2, 'Student 1 skills restored after simulated refresh (2 skills)');
assert(student1Reloaded[0].skill?.name1 === 'Python', 'Student 1 restored skill 1: Python');
assert(student1Reloaded[1].skill?.name1 === 'Django', 'Student 1 restored skill 2: Django');

const student2Reloaded = simulateLoadSkills('user-student-2');
assert(student2Reloaded.length === 1, 'Student 2 skills restored after simulated refresh (1 skill)');
assert(student2Reloaded[0].skill?.name1 === 'Go', 'Student 2 restored skill: Go');

// Check user isolation: Student 2 cannot see Student 1's Python
assert(!student2Reloaded.some((s) => s.skill?.name1 === 'Python'), 'Student 2 cannot see Student 1 skills');

// -------------------------------------------------------------
// 7. DRIVE APPLICATION PERSISTENCE & DUPLICATE PREVENTION SIMULATION
// -------------------------------------------------------------
console.log('\n--- TEST 7: Drive Application Persistence & Duplicate Prevention ---');

interface StoredApplication {
  id: string;
  studentId: string;
  driveId: string;
  companyName: string;
  statusKey: string;
  appliedAt: string;
}

function simulateSubmitApplication(
  userId: string,
  driveId: string,
  companyName: string
): { success: boolean; error?: string; app?: StoredApplication } {
  const storeKey = 'placetrack_drive_applications_v2';
  const store: Record<string, StoredApplication[]> = JSON.parse(mockStorage[storeKey] || '{}');
  const userApps = store[userId] || [];

  // Enforce uniqueness on (studentId, driveId)
  if (userApps.some((a) => a.driveId === driveId)) {
    return { success: false, error: 'You have already submitted an application for this placement drive.' };
  }

  const newApp: StoredApplication = {
    id: `app-${Date.now()}`,
    studentId: userId,
    driveId,
    companyName,
    statusKey: 'StatusKey0', // Applied
    appliedAt: new Date().toISOString(),
  };

  userApps.unshift(newApp);
  store[userId] = userApps;
  mockStorage[storeKey] = JSON.stringify(store);
  return { success: true, app: newApp };
}

function simulateLoadApplications(userId: string): StoredApplication[] {
  const storeKey = 'placetrack_drive_applications_v2';
  const store: Record<string, StoredApplication[]> = JSON.parse(mockStorage[storeKey] || '{}');
  return store[userId] || [];
}

// Student 1 applies to Drive 001
const app1 = simulateSubmitApplication('user-student-1', 'drive-001', 'Acme Technologies');
assert(app1.success === true, 'Student 1 application to Drive 001 succeeds');

// Student 1 attempts to apply again to Drive 001 -> Must be rejected!
const duplicateApp = simulateSubmitApplication('user-student-1', 'drive-001', 'Acme Technologies');
assert(duplicateApp.success === false, 'Duplicate application attempt rejected');
assert(duplicateApp.error?.includes('already submitted'), 'Duplicate error message returned');

// Simulate F5 refresh
const appsAfterRefresh = simulateLoadApplications('user-student-1');
assert(appsAfterRefresh.length === 1, 'Applied drive persists after simulated refresh (1 application)');
assert(appsAfterRefresh[0].companyName === 'Acme Technologies', 'Application details (company) intact');
assert(appsAfterRefresh[0].statusKey === 'StatusKey0', 'Application status (Applied) intact');

// Student 2 session check: Student 2 has zero applications
const student2Apps = simulateLoadApplications('user-student-2');
assert(student2Apps.length === 0, 'Student 2 sees 0 applications (user isolation verified)');

console.log('\n================================================================');
console.log('ALL VERIFICATION TESTS COMPLETED & PASSED SUCCESSFULLY! (7/7)');
console.log('================================================================\n');
