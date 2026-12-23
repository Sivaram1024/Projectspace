import type { PlacementDrive } from '../generated/models/placement-drive-model';
import type { Student, StudentDepartmentKey, StudentYearKey } from '../generated/models/student-model';
import { StudentDepartmentKeyToLabel, StudentYearKeyToLabel, normalizeDepartment } from '../generated/models/student-model';
import type { EligibilityCriteria } from '../generated/models/eligibility-criteria-model';
import type { DriveRequirement, DriveRequirementMinimumProficiencyKey } from '../generated/models/drive-requirement-model';
import { DriveRequirementMinimumProficiencyKeyToLabel } from '../generated/models/drive-requirement-model';
import type { StudentSkill, StudentSkillProficiencyKey } from '../generated/models/student-skill-model';
import { StudentSkillProficiencyKeyToLabel } from '../generated/models/student-skill-model';
import type { Skill } from '../generated/models/skill-model';
import { JOB_ROLE_REQUIREMENTS, type ResumeAnalysisRecord } from './resume-analysis-service';

export type EligibilityStatus = 'ELIGIBLE' | 'NOT_ELIGIBLE' | 'INCOMPLETE';

export interface SkillMatchDetail {
  name: string;
  isMandatory: boolean;
  minProficiencyLabel: string;
  studentProficiencyLabel?: string;
  matched: boolean;
  proficiencyMet: boolean;
  source?: 'profile' | 'resume' | 'both';
}

export interface EligibilityResult {
  status: EligibilityStatus;
  statusLabel: string;
  isEligible: boolean;
  hardConditionsMet: boolean;
  failedHardConditions: string[];
  passedHardConditions: string[];
  
  // Skill match metrics
  skillMatchPercentage: number;
  totalRequiredCount: number;
  matchedRequiredCount: number;
  matchedRequiredSkills: SkillMatchDetail[];
  missingRequiredSkills: SkillMatchDetail[];
  matchedPreferredSkills: SkillMatchDetail[];
  missingPreferredSkills: SkillMatchDetail[];
  
  // Resume suitability metrics
  hasResumeAnalysis: boolean;
  resumeSuitabilityScore: number | null;
  resumeFileName: string | null;
  resumeTargetRole: string | null;
  recommendations: string[];

  // Human-readable summary reasons
  reasons: string[];
}

/**
 * Normalized canonical dictionary to prevent false positives and map synonyms.
 * STRICT ISOLATION RULES:
 * - Java != JavaScript
 * - React != React Native
 * - SQL != Spark
 * - C != C++ != C#
 * - Go != Django
 */
const CANONICAL_SKILL_MAP: Record<string, string> = {
  // JavaScript & TypeScript
  'javascript': 'javascript',
  'js': 'javascript',
  'ecmascript': 'javascript',
  'es6': 'javascript',
  'typescript': 'typescript',
  'ts': 'typescript',

  // Java & Kotlin
  'java': 'java',
  'core java': 'java',
  'java 8': 'java',
  'kotlin': 'kotlin',

  // Python & Data
  'python': 'python',
  'python3': 'python',
  'py': 'python',
  'django': 'django',
  'flask': 'flask',
  'fastapi': 'fastapi',

  // Node.js & Backend
  'node': 'node.js',
  'nodejs': 'node.js',
  'node.js': 'node.js',
  'express': 'express',
  'express.js': 'express',
  'expressjs': 'express',

  // Frontend frameworks
  'react': 'react',
  'react.js': 'react',
  'reactjs': 'react',
  'react native': 'react native',
  'reactnative': 'react native',
  'angular': 'angular',
  'angularjs': 'angular',
  'vue': 'vue',
  'vue.js': 'vue',
  'vuejs': 'vue',
  'next.js': 'next.js',
  'nextjs': 'next.js',

  // Languages: C, C++, C#, Go, Rust
  'c': 'c',
  'c++': 'c++',
  'cpp': 'c++',
  'c#': 'c#',
  'csharp': 'c#',
  '.net': '.net',
  'golang': 'go',
  'go': 'go',
  'rust': 'rust',

  // Databases & SQL
  'sql': 'sql',
  'mysql': 'mysql',
  'postgresql': 'postgresql',
  'postgres': 'postgresql',
  'mongodb': 'mongodb',
  'redis': 'redis',
  'sqlite': 'sqlite',

  // Big Data & Analytics
  'apache spark': 'spark',
  'spark': 'spark',
  'pyspark': 'spark',
  'hadoop': 'hadoop',

  // Cloud & DevOps
  'aws': 'aws',
  'amazon web services': 'aws',
  'azure': 'azure',
  'gcp': 'gcp',
  'google cloud': 'gcp',
  'docker': 'docker',
  'kubernetes': 'kubernetes',
  'k8s': 'kubernetes',
  'git': 'git',
  'github': 'git',
  'ci/cd': 'ci/cd',
};

/**
 * Normalizes a skill name to its canonical identifier.
 * Uses exact whole-word token matching to avoid substring contamination.
 */
export function normalizeSkillName(rawName: string): string {
  if (!rawName) return '';
  const cleaned = rawName.trim().toLowerCase().replace(/['"`]/g, '');
  if (CANONICAL_SKILL_MAP[cleaned]) {
    return CANONICAL_SKILL_MAP[cleaned];
  }
  return cleaned;
}

/**
 * Compares two skill names strictly via canonical tokens.
 * Guarantees Java !== JavaScript, React !== React Native, SQL !== Spark, etc.
 */
export function skillsMatchStrict(skillA: string, skillB: string): boolean {
  if (!skillA || !skillB) return false;
  return normalizeSkillName(skillA) === normalizeSkillName(skillB);
}

/**
 * Converts proficiency keys to comparable rank numbers:
 * Beginner = 1, Intermediate = 2, Advanced = 3
 */
function getProficiencyRank(key?: string): number {
  if (!key) return 1;
  if (key.includes('Key2') || key.toLowerCase().includes('advanced')) return 3;
  if (key.includes('Key1') || key.toLowerCase().includes('intermediate')) return 2;
  return 1;
}

/**
 * Deterministic Placement Eligibility Evaluation Engine.
 * Evaluates Hard Conditions, Skill Matching (with false positive prevention), and Resume Suitability.
 */
export function evaluatePlacementEligibility(
  drive: PlacementDrive,
  student: Student | undefined,
  eligibilityCriteria: EligibilityCriteria[],
  driveRequirements: DriveRequirement[],
  studentSkills: StudentSkill[],
  masterSkills: Skill[],
  resumeAnalysis: ResumeAnalysisRecord | null,
  authUserId?: string
): EligibilityResult {
  const failedHardConditions: string[] = [];
  const passedHardConditions: string[] = [];
  const reasons: string[] = [];

  // Check student existence
  if (!student) {
    return {
      status: 'INCOMPLETE',
      statusLabel: 'Authentication Required',
      isEligible: false,
      hardConditionsMet: false,
      failedHardConditions: ['Student profile not loaded'],
      passedHardConditions: [],
      skillMatchPercentage: 0,
      totalRequiredCount: 0,
      matchedRequiredCount: 0,
      matchedRequiredSkills: [],
      missingRequiredSkills: [],
      matchedPreferredSkills: [],
      missingPreferredSkills: [],
      hasResumeAnalysis: false,
      resumeSuitabilityScore: null,
      resumeFileName: null,
      resumeTargetRole: null,
      recommendations: ['Please log in to check your eligibility.'],
      reasons: ['Please log in to check your placement drive eligibility.'],
    };
  }

  // Check profile completeness
  const studentCGPA = Number(student.cGPA) || 0;
  const isProfileComplete = Boolean(student.name1 && studentCGPA > 0 && student.departmentKey && student.yearKey);

  if (!isProfileComplete) {
    return {
      status: 'INCOMPLETE',
      statusLabel: 'Eligibility Incomplete',
      isEligible: false,
      hardConditionsMet: false,
      failedHardConditions: ['Incomplete student profile (CGPA or Department missing)'],
      passedHardConditions: [],
      skillMatchPercentage: 0,
      totalRequiredCount: 0,
      matchedRequiredCount: 0,
      matchedRequiredSkills: [],
      missingRequiredSkills: [],
      matchedPreferredSkills: [],
      missingPreferredSkills: [],
      hasResumeAnalysis: Boolean(resumeAnalysis),
      resumeSuitabilityScore: resumeAnalysis?.score ?? null,
      resumeFileName: resumeAnalysis?.file_name ?? null,
      resumeTargetRole: resumeAnalysis?.target_role ?? null,
      recommendations: ['Please complete your CGPA and Department in My Profile to verify eligibility.'],
      reasons: ['Incomplete profile: Please update your CGPA and Department in My Profile.'],
    };
  }

  // 1. HARD ELIGIBILITY CONDITIONS EVALUATION
  const criteria = eligibilityCriteria.find((c) => c.placementDrive?.id === drive.id);

  if (criteria) {
    // 1A. CGPA Check
    if (studentCGPA < criteria.minimumCGPA) {
      const msg = `CGPA ${studentCGPA.toFixed(2)} is below minimum required ${criteria.minimumCGPA.toFixed(2)}`;
      failedHardConditions.push(msg);
      reasons.push(msg);
    } else {
      passedHardConditions.push(`CGPA ${studentCGPA.toFixed(2)} meets requirement (${criteria.minimumCGPA.toFixed(2)}+)`);
    }

    // 1B. Department Check
    const studentDeptLabel = StudentDepartmentKeyToLabel[student.departmentKey] || 'Computer Science';
    const normalizedStudentDept = normalizeDepartment(studentDeptLabel);

    if (criteria.allowedDepartments && criteria.allowedDepartments !== 'All') {
      const allowedList = criteria.allowedDepartments
        .split(',')
        .map((d) => normalizeDepartment(d.trim()));

      const isDeptAllowed =
        allowedList.includes(normalizedStudentDept) ||
        criteria.allowedDepartments.toLowerCase().includes(studentDeptLabel.toLowerCase());

      if (!isDeptAllowed) {
        const msg = `Department (${studentDeptLabel}) is not eligible (Allowed: ${criteria.allowedDepartments})`;
        failedHardConditions.push(msg);
        reasons.push(msg);
      } else {
        passedHardConditions.push(`Department (${studentDeptLabel}) is eligible`);
      }
    } else {
      passedHardConditions.push(`All departments allowed`);
    }

    // 1C. Academic Year Check
    if (criteria.allowedYears && criteria.allowedYears !== 'All') {
      const studentYearLabel = StudentYearKeyToLabel[student.yearKey] || '4th Year';
      const allowedYearsList = criteria.allowedYears.split(',').map((y) => y.trim().toLowerCase());
      const isYearAllowed = allowedYearsList.some((y) => studentYearLabel.toLowerCase().includes(y) || y.includes(studentYearLabel.toLowerCase()));

      if (!isYearAllowed) {
        const msg = `Academic year (${studentYearLabel}) is not eligible (Allowed: ${criteria.allowedYears})`;
        failedHardConditions.push(msg);
        reasons.push(msg);
      } else {
        passedHardConditions.push(`Academic year (${studentYearLabel}) is eligible`);
      }
    }
  }

  const hardConditionsMet = failedHardConditions.length === 0;

  // 2. SKILL MATCH EVALUATION
  // Collect student's profile skills (matching either students.id or authenticated user ID)
  const studentProfileSkills = studentSkills.filter(
    (ss) => !ss.student?.id || ss.student.id === student.id || Boolean(authUserId && ss.student.id === authUserId)
  );

  const profileSkillMap = new Map<string, { name: string; proficiencyKey: StudentSkillProficiencyKey }>();
  studentProfileSkills.forEach((ss) => {
    const rawName = ss.skill?.name1 || ss.studentSkillName;
    const canon = normalizeSkillName(rawName);
    if (canon) {
      profileSkillMap.set(canon, {
        name: rawName,
        proficiencyKey: ss.proficiencyKey,
      });
    }
  });

  // Collect skills detected in resume analysis
  const resumeSkillSet = new Set<string>();
  if (resumeAnalysis?.skills) {
    resumeAnalysis.skills.forEach((s) => {
      const canon = normalizeSkillName(s);
      if (canon) resumeSkillSet.add(canon);
    });
  }

  // Retrieve drive requirements from database
  const requirements = driveRequirements.filter((r) => r.placementDrive?.id === drive.id);

  // If no explicit requirements in database for this drive, use role requirements from catalog
  interface EvaluatedReq {
    name: string;
    isMandatory: boolean;
    minProficiencyKey: DriveRequirementMinimumProficiencyKey;
  }

  let targetRequirements: EvaluatedReq[] = [];

  if (requirements.length > 0) {
    targetRequirements = requirements.map((r) => {
      const master = masterSkills.find((s) => s.id === r.skill?.id);
      return {
        name: master?.name1 || r.skill?.name1 || 'Technical Skill',
        isMandatory: Boolean(r.isMandatory),
        minProficiencyKey: r.minimumProficiencyKey || 'MinimumProficiencyKey1',
      };
    });
  } else if (drive.jobRole && JOB_ROLE_REQUIREMENTS[drive.jobRole]) {
    const roleConfig = JOB_ROLE_REQUIREMENTS[drive.jobRole];
    targetRequirements = roleConfig.requiredSkills.map((r) => ({
      name: r.name,
      isMandatory: r.weight >= 12,
      minProficiencyKey: 'MinimumProficiencyKey1',
    }));
  }

  const matchedRequiredSkills: SkillMatchDetail[] = [];
  const missingRequiredSkills: SkillMatchDetail[] = [];
  const matchedPreferredSkills: SkillMatchDetail[] = [];
  const missingPreferredSkills: SkillMatchDetail[] = [];

  targetRequirements.forEach((req) => {
    const canonicalReq = normalizeSkillName(req.name);
    const inProfile = profileSkillMap.get(canonicalReq);
    const inResume = resumeSkillSet.has(canonicalReq);
    const matched = Boolean(inProfile || inResume);

    let source: 'profile' | 'resume' | 'both' | undefined;
    if (inProfile && inResume) source = 'both';
    else if (inProfile) source = 'profile';
    else if (inResume) source = 'resume';

    const minRank = getProficiencyRank(req.minProficiencyKey);
    const studentRank = inProfile ? getProficiencyRank(inProfile.proficiencyKey) : (inResume ? 2 : 0);
    const proficiencyMet = matched && studentRank >= minRank;

    const detail: SkillMatchDetail = {
      name: req.name,
      isMandatory: req.isMandatory,
      minProficiencyLabel: DriveRequirementMinimumProficiencyKeyToLabel[req.minProficiencyKey] || 'Intermediate',
      studentProficiencyLabel: inProfile ? StudentSkillProficiencyKeyToLabel[inProfile.proficiencyKey] : (inResume ? 'Intermediate (from Resume)' : undefined),
      matched,
      proficiencyMet,
      source,
    };

    if (req.isMandatory) {
      if (matched && proficiencyMet) {
        matchedRequiredSkills.push(detail);
      } else {
        missingRequiredSkills.push(detail);
      }
    } else {
      if (matched) {
        matchedPreferredSkills.push(detail);
      } else {
        missingPreferredSkills.push(detail);
      }
    }
  });

  // Calculate transparent skill match score
  // Required skill weight: 2.0; Preferred skill weight: 1.0
  const reqWeight = 2.0;
  const prefWeight = 1.0;
  const totalRequiredCount = targetRequirements.filter((r) => r.isMandatory).length;
  const matchedRequiredCount = matchedRequiredSkills.length;

  const totalPossibleWeight =
    (totalRequiredCount * reqWeight) +
    ((targetRequirements.length - totalRequiredCount) * prefWeight);

  const earnedWeight =
    (matchedRequiredCount * reqWeight) +
    (matchedPreferredSkills.length * prefWeight);

  const skillMatchPercentage = totalPossibleWeight > 0
    ? Math.min(100, Math.round((earnedWeight / totalPossibleWeight) * 100))
    : 100;

  // Add skill match reasons
  if (missingRequiredSkills.length > 0) {
    const missingNames = missingRequiredSkills.map((s) => s.name).join(', ');
    reasons.push(`Missing required mandatory skills: ${missingNames}`);
  }

  // 3. OVERALL ELIGIBILITY STATUS DETERMINATION
  // CRITICAL RULE: Failed hard conditions (CGPA, Department, Year) MUST render the student NOT_ELIGIBLE,
  // even if their skill match score is high.
  let status: EligibilityStatus = 'ELIGIBLE';
  let statusLabel = 'Eligible';

  if (!hardConditionsMet) {
    status = 'NOT_ELIGIBLE';
    statusLabel = 'Not Eligible (Academic Criteria)';
  } else if (missingRequiredSkills.length > 0) {
    status = 'NOT_ELIGIBLE';
    statusLabel = 'Not Eligible (Missing Required Skills)';
  }

  // 4. RESUME SUITABILITY & RECOMMENDATIONS
  const recommendations: string[] = [];

  if (missingRequiredSkills.length > 0) {
    recommendations.push(
      `Develop and demonstrate proficiency in required skills: ${missingRequiredSkills.map((s) => s.name).join(', ')}.`
    );
  }

  if (missingPreferredSkills.length > 0) {
    recommendations.push(
      `Consider learning preferred skills to stand out: ${missingPreferredSkills.map((s) => s.name).slice(0, 3).join(', ')}.`
    );
  }

  if (resumeAnalysis?.recommendations && resumeAnalysis.recommendations.length > 0) {
    recommendations.push(...resumeAnalysis.recommendations.slice(0, 2));
  }

  return {
    status,
    statusLabel,
    isEligible: status === 'ELIGIBLE',
    hardConditionsMet,
    failedHardConditions,
    passedHardConditions,
    skillMatchPercentage,
    totalRequiredCount,
    matchedRequiredCount,
    matchedRequiredSkills,
    missingRequiredSkills,
    matchedPreferredSkills,
    missingPreferredSkills,
    hasResumeAnalysis: Boolean(resumeAnalysis),
    resumeSuitabilityScore: resumeAnalysis?.score ?? null,
    resumeFileName: resumeAnalysis?.file_name ?? null,
    resumeTargetRole: resumeAnalysis?.target_role ?? null,
    recommendations,
    reasons,
  };
}
