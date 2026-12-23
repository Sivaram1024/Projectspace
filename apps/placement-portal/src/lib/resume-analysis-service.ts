import { supabase, isSupabaseConfigured } from './supabase';

export interface WeightedSkill {
  name: string;
  category: string;
  weight: number;
  status: 'matched' | 'missing' | 'partial';
  evidence?: string;
}

export interface ResumeAnalysisRecord {
  id?: string;
  resume_id?: string;
  auth_user_id: string;
  student_id?: string;
  target_role: string;
  score: number;
  skills: string[];
  missing_skills: string[];
  strengths: string[];
  weaknesses: string[];
  recommendations: string[];
  analysis_data?: {
    weightedSkills?: WeightedSkill[];
    extractedSkillsCount?: number;
    matchedCount?: number;
    matchedWeight?: number;
    totalWeight?: number;
    [key: string]: any;
  };
  status: 'uploaded' | 'processing' | 'completed' | 'failed';
  error_message?: string | null;
  file_name?: string;
  created_at?: string;
  updated_at?: string;
  analyzed_at?: string;
}

const LOCAL_STORAGE_RESUME_ANALYSES_KEY = 'placement_portal_resume_analyses_v3';
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isValidUUID(val?: string | null): boolean {
  return Boolean(val && UUID_REGEX.test(val));
}

function getLocalResumeAnalyses(): ResumeAnalysisRecord[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(LOCAL_STORAGE_RESUME_ANALYSES_KEY);
    const parsed = raw ? (JSON.parse(raw) as ResumeAnalysisRecord[]) : [];
    return sortAnalysesDesc(Array.isArray(parsed) ? parsed : []);
  } catch (err) {
    return [];
  }
}

function sortAnalysesDesc(records: ResumeAnalysisRecord[]): ResumeAnalysisRecord[] {
  return [...records].sort((a, b) => {
    const timeA = new Date(a.analyzed_at || a.created_at || 0).getTime();
    const timeB = new Date(b.analyzed_at || b.created_at || 0).getTime();
    if (timeB !== timeA) return timeB - timeA;
    return String(b.id || '').localeCompare(String(a.id || ''));
  });
}

function saveLocalResumeAnalysis(record: ResumeAnalysisRecord) {
  try {
    if (typeof localStorage === 'undefined') return;
    const records = getLocalResumeAnalyses();
    const existingIndex = records.findIndex(
      (r) =>
        r.auth_user_id === record.auth_user_id &&
        r.target_role.toLowerCase() === record.target_role.toLowerCase() &&
        (record.resume_id ? r.resume_id === record.resume_id : true)
    );
    if (existingIndex >= 0) {
      records[existingIndex] = record;
    } else {
      records.unshift(record);
    }
    localStorage.setItem(LOCAL_STORAGE_RESUME_ANALYSES_KEY, JSON.stringify(sortAnalysesDesc(records)));
  } catch (err) {
    // Ignore quota errors
  }
}

export interface RoleRequirementConfig {
  title: string;
  description: string;
  requiredSkills: { name: string; weight: number; category: string }[];
}

// Job role requirements database with weights summing to 100
export const JOB_ROLE_REQUIREMENTS: Record<string, RoleRequirementConfig> = {
  'Software Engineer': {
    title: 'Software Engineer',
    description: 'Design, develop, and maintain robust software systems and algorithms',
    requiredSkills: [
      { name: 'Data Structures & Algorithms', weight: 18, category: 'Core CS' },
      { name: 'Programming (Java/Python/C++)', weight: 16, category: 'Programming' },
      { name: 'SQL', weight: 14, category: 'Database' },
      { name: 'Git', weight: 10, category: 'Tools' },
      { name: 'REST API', weight: 12, category: 'Integration' },
      { name: 'Object-Oriented Design', weight: 10, category: 'Architecture' },
      { name: 'Problem Solving', weight: 10, category: 'Soft Skills' },
      { name: 'Testing & CI/CD', weight: 10, category: 'Engineering' },
    ],
  },
  'Frontend Developer': {
    title: 'Frontend Developer',
    description: 'Build responsive and accessible user interfaces using modern web technologies',
    requiredSkills: [
      { name: 'JavaScript', weight: 15, category: 'Programming' },
      { name: 'React', weight: 20, category: 'Framework' },
      { name: 'TypeScript', weight: 15, category: 'Programming' },
      { name: 'HTML', weight: 10, category: 'Web' },
      { name: 'CSS', weight: 10, category: 'Web' },
      { name: 'Tailwind CSS', weight: 8, category: 'Framework' },
      { name: 'Git', weight: 7, category: 'Tools' },
      { name: 'REST API', weight: 8, category: 'Integration' },
      { name: 'Problem Solving', weight: 7, category: 'Soft Skills' },
    ],
  },
  'Backend Developer': {
    title: 'Backend Developer',
    description: 'Design and implement scalable server-side systems, databases, and microservices',
    requiredSkills: [
      { name: 'Node.js', weight: 18, category: 'Runtime' },
      { name: 'Python', weight: 15, category: 'Programming' },
      { name: 'SQL', weight: 15, category: 'Database' },
      { name: 'MongoDB', weight: 10, category: 'Database' },
      { name: 'REST API', weight: 12, category: 'Integration' },
      { name: 'Docker', weight: 8, category: 'DevOps' },
      { name: 'Git', weight: 7, category: 'Tools' },
      { name: 'Problem Solving', weight: 8, category: 'Soft Skills' },
      { name: 'System Design', weight: 7, category: 'Architecture' },
    ],
  },
  'Full Stack Developer': {
    title: 'Full Stack Developer',
    description: 'End-to-end development of dynamic full-stack web applications and architectures',
    requiredSkills: [
      { name: 'JavaScript', weight: 12, category: 'Programming' },
      { name: 'React', weight: 12, category: 'Framework' },
      { name: 'Node.js', weight: 12, category: 'Runtime' },
      { name: 'SQL', weight: 10, category: 'Database' },
      { name: 'MongoDB', weight: 8, category: 'Database' },
      { name: 'TypeScript', weight: 10, category: 'Programming' },
      { name: 'REST API', weight: 10, category: 'Integration' },
      { name: 'Git', weight: 6, category: 'Tools' },
      { name: 'Docker', weight: 6, category: 'DevOps' },
      { name: 'AWS', weight: 7, category: 'Cloud' },
      { name: 'Problem Solving', weight: 7, category: 'Soft Skills' },
    ],
  },
  'Data Scientist': {
    title: 'Data Scientist',
    description: 'Analyze complex datasets and build machine learning models for actionable insights',
    requiredSkills: [
      { name: 'Python', weight: 20, category: 'Programming' },
      { name: 'Machine Learning', weight: 18, category: 'AI/ML' },
      { name: 'SQL', weight: 12, category: 'Database' },
      { name: 'TensorFlow', weight: 10, category: 'AI/ML' },
      { name: 'PyTorch', weight: 8, category: 'AI/ML' },
      { name: 'Statistics', weight: 12, category: 'Math' },
      { name: 'Data Visualization', weight: 8, category: 'Analytics' },
      { name: 'Pandas', weight: 7, category: 'Data' },
      { name: 'Problem Solving', weight: 5, category: 'Soft Skills' },
    ],
  },
  'Data Analyst': {
    title: 'Data Analyst',
    description: 'Transform raw data into business dashboards, reporting, and statistical analyses',
    requiredSkills: [
      { name: 'SQL', weight: 22, category: 'Database' },
      { name: 'Python', weight: 18, category: 'Programming' },
      { name: 'Excel', weight: 15, category: 'Analytics' },
      { name: 'Tableau / Power BI', weight: 15, category: 'Visualization' },
      { name: 'Statistics', weight: 12, category: 'Math' },
      { name: 'Data Cleaning & Pandas', weight: 10, category: 'Data' },
      { name: 'Communication', weight: 8, category: 'Soft Skills' },
    ],
  },
  'Machine Learning Engineer': {
    title: 'Machine Learning Engineer',
    description: 'Train, optimize, and deploy production machine learning pipelines and models',
    requiredSkills: [
      { name: 'Python', weight: 18, category: 'Programming' },
      { name: 'Machine Learning', weight: 18, category: 'AI/ML' },
      { name: 'Deep Learning (PyTorch/TensorFlow)', weight: 16, category: 'AI/ML' },
      { name: 'MLOps & Model Deployment', weight: 12, category: 'DevOps' },
      { name: 'Docker', weight: 10, category: 'DevOps' },
      { name: 'SQL', weight: 10, category: 'Database' },
      { name: 'Cloud (AWS/GCP/Azure)', weight: 9, category: 'Cloud' },
      { name: 'Problem Solving', weight: 7, category: 'Soft Skills' },
    ],
  },
  'Data Engineer': {
    title: 'Data Engineer',
    description: 'Build scalable data pipelines, data warehouses, and distributed ETL workflows',
    requiredSkills: [
      { name: 'Python', weight: 18, category: 'Programming' },
      { name: 'SQL', weight: 18, category: 'Database' },
      { name: 'Spark', weight: 14, category: 'Big Data' },
      { name: 'ETL Pipelines', weight: 14, category: 'Data Engineering' },
      { name: 'AWS / Cloud', weight: 12, category: 'Cloud' },
      { name: 'Docker', weight: 8, category: 'DevOps' },
      { name: 'PostgreSQL / Data Warehouses', weight: 9, category: 'Database' },
      { name: 'Git', weight: 7, category: 'Tools' },
    ],
  },
  'DevOps Engineer': {
    title: 'DevOps Engineer',
    description: 'Automate infrastructure provisioning, CI/CD pipelines, and cloud reliability',
    requiredSkills: [
      { name: 'Docker', weight: 18, category: 'Container' },
      { name: 'Kubernetes', weight: 15, category: 'Orchestration' },
      { name: 'AWS', weight: 15, category: 'Cloud' },
      { name: 'Linux', weight: 12, category: 'OS' },
      { name: 'CI/CD', weight: 12, category: 'Automation' },
      { name: 'Git', weight: 8, category: 'Tools' },
      { name: 'Python', weight: 8, category: 'Programming' },
      { name: 'Terraform', weight: 7, category: 'IaC' },
      { name: 'Problem Solving', weight: 5, category: 'Soft Skills' },
    ],
  },
  'Mobile Developer': {
    title: 'Mobile Developer',
    description: 'Develop high-performance native and cross-platform iOS and Android mobile apps',
    requiredSkills: [
      { name: 'React Native', weight: 18, category: 'Framework' },
      { name: 'JavaScript', weight: 15, category: 'Programming' },
      { name: 'TypeScript', weight: 12, category: 'Programming' },
      { name: 'Swift', weight: 10, category: 'iOS' },
      { name: 'Kotlin', weight: 10, category: 'Android' },
      { name: 'REST API', weight: 10, category: 'Integration' },
      { name: 'Git', weight: 8, category: 'Tools' },
      { name: 'UI/UX', weight: 10, category: 'Design' },
      { name: 'Problem Solving', weight: 7, category: 'Soft Skills' },
    ],
  },
  'Cloud Engineer': {
    title: 'Cloud Engineer',
    description: 'Architect, configure, and secure scalable cloud infrastructure and services',
    requiredSkills: [
      { name: 'AWS / Azure / GCP', weight: 22, category: 'Cloud' },
      { name: 'Terraform / IaC', weight: 15, category: 'IaC' },
      { name: 'Docker & Containers', weight: 15, category: 'DevOps' },
      { name: 'Linux / Networking', weight: 14, category: 'Infrastructure' },
      { name: 'Python / Bash', weight: 12, category: 'Automation' },
      { name: 'CI/CD', weight: 12, category: 'Automation' },
      { name: 'Security & IAM', weight: 10, category: 'Security' },
    ],
  },
};

export const SUPPORTED_CAREER_ROLES = Object.keys(JOB_ROLE_REQUIREMENTS);

export function normalizeTargetRole(rawRole?: string | null): string {
  if (!rawRole) return 'Software Engineer';
  const trimmed = rawRole.trim().toLowerCase();
  const exact = SUPPORTED_CAREER_ROLES.find((r) => r.toLowerCase() === trimmed);
  if (exact) return exact;
  if (trimmed === 'ml engineer') return 'Machine Learning Engineer';
  return rawRole.trim();
}

export function mapDBRowToAnalysisRecord(data: any): ResumeAnalysisRecord {
  const joinedResume = Array.isArray(data?.resumes) ? data.resumes[0] : data?.resumes;
  const resolvedFileName =
    joinedResume?.file_name ||
    data?.analysis_data?.file_name ||
    data?.file_name ||
    '';

  return {
    id: data.id,
    resume_id: data.resume_id || undefined,
    auth_user_id: data.auth_user_id,
    student_id: data.student_id || undefined,
    target_role: normalizeTargetRole(data.target_role),
    score: Number(data.score) || 0,
    skills: Array.isArray(data.skills) ? data.skills : [],
    missing_skills: Array.isArray(data.missing_skills) ? data.missing_skills : [],
    strengths: Array.isArray(data.strengths) ? data.strengths : [],
    weaknesses: Array.isArray(data.weaknesses) ? data.weaknesses : [],
    recommendations: Array.isArray(data.recommendations) ? data.recommendations : [],
    analysis_data: data.analysis_data || undefined,
    status: data.status || 'completed',
    error_message: data.error_message || null,
    file_name: resolvedFileName,
    created_at: data.created_at,
    updated_at: data.updated_at,
    analyzed_at: data.analyzed_at || data.created_at,
  };
}

/**
 * Standard job role requirement specifications with skill weights summing to 100.
 */
export const ROLE_SKILL_REQUIREMENTS: Record<
  string,
  { name: string; weight: number; category: string; matchPattern?: RegExp }[]
> = {
  'frontend developer': [
    { name: 'JavaScript', weight: 15, category: 'Programming', matchPattern: /\b(javascript|js|es6|es2015|ecmascript)\b/i },
    { name: 'React', weight: 20, category: 'Framework', matchPattern: /\b(react|react\.js|reactjs)\b/i },
    { name: 'TypeScript', weight: 15, category: 'Programming', matchPattern: /\b(typescript|ts)\b/i },
    { name: 'HTML', weight: 10, category: 'Web', matchPattern: /\b(html|html5)\b/i },
    { name: 'CSS', weight: 10, category: 'Web', matchPattern: /\b(css|css3|sass|scss)\b/i },
    { name: 'Tailwind CSS', weight: 8, category: 'Framework', matchPattern: /\b(tailwind|tailwindcss)\b/i },
    { name: 'Git', weight: 7, category: 'Tools', matchPattern: /\b(git|github|gitlab)\b/i },
    { name: 'REST API', weight: 8, category: 'Integration', matchPattern: /\b(rest\s*api|restful|json\s*api)\b/i },
    { name: 'Problem Solving', weight: 7, category: 'Soft Skills', matchPattern: /\b(problem[\s-]?solving|troubleshooting|debugging)\b/i },
  ],
  'backend developer': [
    { name: 'Node.js', weight: 18, category: 'Runtime', matchPattern: /\b(node\.?js|nodejs|express\.?js|expressjs)\b/i },
    { name: 'Python', weight: 15, category: 'Programming', matchPattern: /\b(python|django|flask|fastapi)\b/i },
    { name: 'SQL', weight: 15, category: 'Database', matchPattern: /\b(sql|mysql|postgresql|postgres)\b/i },
    { name: 'MongoDB', weight: 10, category: 'Database', matchPattern: /\b(mongodb|nosql|mongoose)\b/i },
    { name: 'REST API', weight: 12, category: 'Integration', matchPattern: /\b(rest\s*api|restful|microservices)\b/i },
    { name: 'Docker', weight: 8, category: 'DevOps', matchPattern: /\b(docker|containerization)\b/i },
    { name: 'Git', weight: 7, category: 'Tools', matchPattern: /\b(git|github|gitlab)\b/i },
    { name: 'Problem Solving', weight: 8, category: 'Soft Skills', matchPattern: /\b(problem[\s-]?solving|algorithms|data\s*structures)\b/i },
    { name: 'System Design', weight: 7, category: 'Architecture', matchPattern: /\b(system\s*design|architecture|distributed\s*systems)\b/i },
  ],
  'full stack developer': [
    { name: 'JavaScript', weight: 12, category: 'Programming', matchPattern: /\b(javascript|js|es6)\b/i },
    { name: 'React', weight: 12, category: 'Framework', matchPattern: /\b(react|react\.js|reactjs|next\.?js)\b/i },
    { name: 'Node.js', weight: 12, category: 'Runtime', matchPattern: /\b(node\.?js|nodejs|express)\b/i },
    { name: 'SQL', weight: 10, category: 'Database', matchPattern: /\b(sql|postgresql|mysql)\b/i },
    { name: 'MongoDB', weight: 8, category: 'Database', matchPattern: /\b(mongodb|nosql)\b/i },
    { name: 'TypeScript', weight: 10, category: 'Programming', matchPattern: /\b(typescript|ts)\b/i },
    { name: 'REST API', weight: 10, category: 'Integration', matchPattern: /\b(rest\s*api|restful|graphql)\b/i },
    { name: 'Git', weight: 6, category: 'Tools', matchPattern: /\b(git|github)\b/i },
    { name: 'Docker', weight: 6, category: 'DevOps', matchPattern: /\b(docker)\b/i },
    { name: 'AWS', weight: 7, category: 'Cloud', matchPattern: /\b(aws|amazon\s*web\s*services|cloud)\b/i },
    { name: 'Problem Solving', weight: 7, category: 'Soft Skills', matchPattern: /\b(problem[\s-]?solving|agile)\b/i },
  ],
  'software engineer': [
    { name: 'Data Structures & Algorithms', weight: 18, category: 'Core CS', matchPattern: /\b(dsa|data\s*structures|algorithms|complexity)\b/i },
    { name: 'Programming (Java/Python/C++)', weight: 16, category: 'Programming', matchPattern: /\b(java|python|c\+\+|golang|rust|c#)\b/i },
    { name: 'SQL', weight: 14, category: 'Database', matchPattern: /\b(sql|relational\s*database|mysql|postgres)\b/i },
    { name: 'Git', weight: 10, category: 'Tools', matchPattern: /\b(git|version\s*control)\b/i },
    { name: 'REST API', weight: 12, category: 'Integration', matchPattern: /\b(rest\s*api|api\s*design|http)\b/i },
    { name: 'Object-Oriented Design', weight: 10, category: 'Architecture', matchPattern: /\b(oop|object[\s-]oriented|design\s*patterns)\b/i },
    { name: 'Problem Solving', weight: 10, category: 'Soft Skills', matchPattern: /\b(problem[\s-]?solving|debugging)\b/i },
    { name: 'Testing & CI/CD', weight: 10, category: 'Engineering', matchPattern: /\b(unit\s*test|jest|junit|pytest|ci[\/-]?cd|integration\s*test)\b/i },
  ],
  'data scientist': [
    { name: 'Python', weight: 20, category: 'Programming', matchPattern: /\b(python|numpy|scipy)\b/i },
    { name: 'Machine Learning', weight: 18, category: 'AI/ML', matchPattern: /\b(machine\s*learning|scikit[\s-]?learn|sklearn|regression|classification)\b/i },
    { name: 'SQL', weight: 12, category: 'Database', matchPattern: /\b(sql|database\s*queries)\b/i },
    { name: 'TensorFlow', weight: 10, category: 'AI/ML', matchPattern: /\b(tensorflow|tf|keras)\b/i },
    { name: 'PyTorch', weight: 8, category: 'AI/ML', matchPattern: /\b(pytorch|torch)\b/i },
    { name: 'Statistics', weight: 12, category: 'Math', matchPattern: /\b(statistics|statistical|probability|hypothesis\s*testing)\b/i },
    { name: 'Data Visualization', weight: 8, category: 'Analytics', matchPattern: /\b(data\s*visualization|matplotlib|seaborn|tableau|power\s*bi)\b/i },
    { name: 'Pandas', weight: 7, category: 'Data', matchPattern: /\b(pandas|data\s*wrangling|data\s*cleaning)\b/i },
    { name: 'Problem Solving', weight: 5, category: 'Soft Skills', matchPattern: /\b(problem[\s-]?solving|critical\s*thinking)\b/i },
  ],
  'data analyst': [
    { name: 'SQL', weight: 22, category: 'Database', matchPattern: /\b(sql|mysql|postgresql|query\s*optimization)\b/i },
    { name: 'Python', weight: 18, category: 'Programming', matchPattern: /\b(python|jupyter|pandas)\b/i },
    { name: 'Excel', weight: 15, category: 'Analytics', matchPattern: /\b(excel|spreadsheets|vlookup|pivot\s*tables)\b/i },
    { name: 'Tableau / Power BI', weight: 15, category: 'Visualization', matchPattern: /\b(tableau|power\s*bi|dashboard|looker)\b/i },
    { name: 'Statistics', weight: 12, category: 'Math', matchPattern: /\b(statistics|statistical\s*analysis|metrics|a\/b\s*testing)\b/i },
    { name: 'Data Cleaning & Pandas', weight: 10, category: 'Data', matchPattern: /\b(pandas|data\s*cleaning|etl|data\s*mining)\b/i },
    { name: 'Communication', weight: 8, category: 'Soft Skills', matchPattern: /\b(communication|presentation|stakeholder|reporting)\b/i },
  ],
  'machine learning engineer': [
    { name: 'Python', weight: 18, category: 'Programming', matchPattern: /\b(python|numpy)\b/i },
    { name: 'Machine Learning', weight: 18, category: 'AI/ML', matchPattern: /\b(machine\s*learning|scikit[\s-]?learn|feature\s*engineering)\b/i },
    { name: 'Deep Learning (PyTorch/TensorFlow)', weight: 16, category: 'AI/ML', matchPattern: /\b(pytorch|tensorflow|deep\s*learning|neural\s*network|cnn|rnn|transformers)\b/i },
    { name: 'MLOps & Model Deployment', weight: 12, category: 'DevOps', matchPattern: /\b(mlops|model\s*deployment|mlflow|kubeflow|fastapi|triton)\b/i },
    { name: 'Docker', weight: 10, category: 'DevOps', matchPattern: /\b(docker|containerization)\b/i },
    { name: 'SQL', weight: 10, category: 'Database', matchPattern: /\b(sql|database)\b/i },
    { name: 'Cloud (AWS/GCP/Azure)', weight: 9, category: 'Cloud', matchPattern: /\b(aws|gcp|azure|sagemaker|vertex\s*ai)\b/i },
    { name: 'Problem Solving', weight: 7, category: 'Soft Skills', matchPattern: /\b(problem[\s-]?solving|optimization)\b/i },
  ],
  'data engineer': [
    { name: 'Python', weight: 18, category: 'Programming', matchPattern: /\b(python|pandas|pyspark)\b/i },
    { name: 'SQL', weight: 18, category: 'Database', matchPattern: /\b(sql|advanced\s*sql|stored\s*procedures)\b/i },
    { name: 'Spark', weight: 14, category: 'Big Data', matchPattern: /\b(spark|apache\s*spark|hadoop|databricks)\b/i },
    { name: 'ETL Pipelines', weight: 14, category: 'Data Engineering', matchPattern: /\b(etl|data\s*pipeline|airflow|kafka)\b/i },
    { name: 'AWS / Cloud', weight: 12, category: 'Cloud', matchPattern: /\b(aws|s3|redshift|bigquery|snowflake|gcp|azure)\b/i },
    { name: 'Docker', weight: 8, category: 'DevOps', matchPattern: /\b(docker|kubernetes)\b/i },
    { name: 'PostgreSQL / Data Warehouses', weight: 9, category: 'Database', matchPattern: /\b(postgresql|data\s*warehouse|snowflake|redshift)\b/i },
    { name: 'Git', weight: 7, category: 'Tools', matchPattern: /\b(git|github)\b/i },
  ],
  'devops engineer': [
    { name: 'Docker', weight: 18, category: 'Container', matchPattern: /\b(docker|containerd)\b/i },
    { name: 'Kubernetes', weight: 15, category: 'Orchestration', matchPattern: /\b(kubernetes|k8s|helm)\b/i },
    { name: 'AWS', weight: 15, category: 'Cloud', matchPattern: /\b(aws|amazon\s*web\s*services|cloud)\b/i },
    { name: 'Linux', weight: 12, category: 'OS', matchPattern: /\b(linux|unix|bash|shell\s*scripting)\b/i },
    { name: 'CI/CD', weight: 12, category: 'Automation', matchPattern: /\b(ci[\/-]?cd|jenkins|github\s*actions|gitlab\s*ci)\b/i },
    { name: 'Git', weight: 8, category: 'Tools', matchPattern: /\b(git|github|gitlab)\b/i },
    { name: 'Python', weight: 8, category: 'Programming', matchPattern: /\b(python|golang)\b/i },
    { name: 'Terraform', weight: 7, category: 'IaC', matchPattern: /\b(terraform|iac|ansible|cloudformation)\b/i },
    { name: 'Problem Solving', weight: 5, category: 'Soft Skills', matchPattern: /\b(problem[\s-]?solving|troubleshooting|monitoring)\b/i },
  ],
  'mobile developer': [
    { name: 'React Native', weight: 18, category: 'Framework', matchPattern: /\b(react\s*native)\b/i },
    { name: 'JavaScript', weight: 15, category: 'Programming', matchPattern: /\b(javascript|js|es6)\b/i },
    { name: 'TypeScript', weight: 12, category: 'Programming', matchPattern: /\b(typescript|ts)\b/i },
    { name: 'Swift', weight: 10, category: 'iOS', matchPattern: /\b(swift|ios\s*sdk|xcode)\b/i },
    { name: 'Kotlin', weight: 10, category: 'Android', matchPattern: /\b(kotlin|android\s*sdk|android\s*studio)\b/i },
    { name: 'REST API', weight: 10, category: 'Integration', matchPattern: /\b(rest\s*api|restful|mobile\s*api)\b/i },
    { name: 'Git', weight: 8, category: 'Tools', matchPattern: /\b(git|github|gitlab)\b/i },
    { name: 'UI/UX', weight: 10, category: 'Design', matchPattern: /\b(ui[\/-]?ux|mobile\s*ui|responsive\s*design|figma)\b/i },
    { name: 'Problem Solving', weight: 7, category: 'Soft Skills', matchPattern: /\b(problem[\s-]?solving|debugging|mobile\s*performance)\b/i },
  ],
  'cloud engineer': [
    { name: 'AWS / Azure / GCP', weight: 22, category: 'Cloud', matchPattern: /\b(aws|azure|gcp|google\s*cloud|cloud\s*architecture)\b/i },
    { name: 'Terraform / IaC', weight: 15, category: 'IaC', matchPattern: /\b(terraform|infrastructure\s*as\s*code|cloudformation|ansible)\b/i },
    { name: 'Docker & Containers', weight: 15, category: 'DevOps', matchPattern: /\b(docker|kubernetes|k8s|ecs|eks)\b/i },
    { name: 'Linux / Networking', weight: 14, category: 'Infrastructure', matchPattern: /\b(linux|vpc|dns|tcp\/ip|load\s*balancer|networking)\b/i },
    { name: 'Python / Bash', weight: 12, category: 'Automation', matchPattern: /\b(python|bash|shell\s*scripting)\b/i },
    { name: 'CI/CD', weight: 12, category: 'Automation', matchPattern: /\b(ci[\/-]?cd|pipeline|github\s*actions)\b/i },
    { name: 'Security & IAM', weight: 10, category: 'Security', matchPattern: /\b(iam|cloud\s*security|kms|compliance|zero\s*trust)\b/i },
  ],
};

/**
 * Triggers server-side LLM analysis via Supabase Edge Function 'analyze-resume'.
 * Securely evaluates extracted text against the target role and saves to public.resume_analyses.
 */
export async function analyzeResumeWithBackend({
  userId,
  studentId,
  resumeId,
  storagePath,
  resumeText,
  targetRole,
  fileName,
}: {
  userId: string;
  studentId?: string;
  resumeId?: string;
  storagePath?: string;
  resumeText: string;
  targetRole: string;
  fileName?: string;
}): Promise<ResumeAnalysisRecord> {
  const now = new Date().toISOString();

  if (!userId) {
    throw new Error('[ResumeAnalysis] Authentication session required: User ID is missing.');
  }

  if (!resumeId) {
    throw new Error('[ResumeAnalysis] Uploaded resume database ID is required before analysis.');
  }

  if (!targetRole || targetRole.trim().length === 0) {
    throw new Error('[ResumeAnalysis] A target role must be selected.');
  }

  if (!resumeText || resumeText.trim().length === 0) {
    throw new Error('[ResumeAnalysis] Resume text is required for analysis.');
  }

  // 1. Invoke Supabase Edge Function 'analyze-resume' if configured
  if (isSupabaseConfigured() && isValidUUID(userId)) {
    try {
      console.log(`[ResumeAnalysis] Invoking Edge Function for role: "${targetRole}", resumeId: "${resumeId}"`);
      const { data, error } = await supabase.functions.invoke('analyze-resume', {
        body: {
          resume_id: resumeId,
          storage_path: storagePath,
          resume_text: resumeText,
          target_role: targetRole,
          student_id: studentId,
          file_name: fileName,
        },
      });

      if (error) {
        console.warn('[ResumeAnalysis] Edge function response error:', error.message);
      } else if (data && (data.status === 'completed' || data.score !== undefined)) {
        // Extract weighted skills from analysis_data if present
        const weightedSkills: WeightedSkill[] =
          data.analysis_data?.weightedSkills ||
          (Array.isArray(data.skills)
            ? data.skills.map((s: string) => ({
                name: s,
                category: 'Technical',
                weight: 10,
                status: 'matched' as const,
              }))
            : []);

        // Authoritative mathematical verification
        let authoritativeScore = Number(data.score);
        if (weightedSkills.length > 0) {
          const totalWeight = weightedSkills.reduce((sum, s) => sum + (Number(s.weight) || 0), 0) || 100;
          const matchedWeight = weightedSkills
            .filter((s) => s.status === 'matched')
            .reduce((sum, s) => sum + (Number(s.weight) || 0), 0);
          authoritativeScore = totalWeight > 0 ? Math.round((matchedWeight / totalWeight) * 100) : 0;
          authoritativeScore = Math.max(0, Math.min(100, isNaN(authoritativeScore) ? 0 : authoritativeScore));

          const hasMissing = weightedSkills.some((s) => s.status === 'missing' || s.status === 'partial');
          if (hasMissing && authoritativeScore >= 100) {
            authoritativeScore = 99;
          }
        }

        const resolvedFile = fileName || data.file_name || data.analysis_data?.file_name || 'Resume.pdf';
        const record: ResumeAnalysisRecord = {
          ...data,
          target_role: normalizeTargetRole(data.target_role || targetRole),
          score: authoritativeScore,
          file_name: resolvedFile,
          analyzed_at: data.analyzed_at || data.created_at || now,
          analysis_data: {
            ...(data.analysis_data || {}),
            weightedSkills,
            file_name: resolvedFile,
          },
        };

        if (record.id) {
          if (isValidUUID(resumeId)) {
            await supabase
              .from('resumes')
              .update({ status: 'analyzed', updated_at: now })
              .eq('id', resumeId)
              .eq('auth_user_id', userId);
          }
          saveLocalResumeAnalysis(record);
          return record;
        }
      }
    } catch (edgeErr: any) {
      console.warn('[ResumeAnalysis] Edge function invoke failure, falling back to local evaluation:', edgeErr?.message);
    }
  }

  // 2. Structured weighted evaluation fallback (for local development or edge offline)
  console.log(`[ResumeAnalysis] Running structured weighted fallback evaluation for: "${targetRole}"`);
  const normalizedRoleKey = targetRole.trim().toLowerCase();
  const matchedRequirements =
    ROLE_SKILL_REQUIREMENTS[normalizedRoleKey] ||
    ROLE_SKILL_REQUIREMENTS['software engineer'] ||
    [];

  const evaluatedSkills: WeightedSkill[] = matchedRequirements.map((req) => {
    let isMatched = false;
    let evidence = '';

    if (req.matchPattern) {
      const match = resumeText.match(req.matchPattern);
      if (match) {
        isMatched = true;
        evidence = match[0];
      }
    } else {
      const escaped = req.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(`\\b${escaped}\\b`, 'i');
      const match = resumeText.match(regex);
      if (match) {
        isMatched = true;
        evidence = match[0];
      }
    }

    return {
      name: req.name,
      category: req.category,
      weight: req.weight,
      status: isMatched ? ('matched' as const) : ('missing' as const),
      evidence,
    };
  });

  const totalWeight = evaluatedSkills.reduce((sum, s) => sum + s.weight, 0) || 100;
  const matchedWeight = evaluatedSkills
    .filter((s) => s.status === 'matched')
    .reduce((sum, s) => sum + s.weight, 0);

  let calculatedScore = totalWeight > 0 ? Math.round((matchedWeight / totalWeight) * 100) : 0;
  calculatedScore = Math.max(0, Math.min(100, isNaN(calculatedScore) ? 0 : calculatedScore));

  const hasMissingSkills = evaluatedSkills.some((s) => s.status === 'missing');
  if (hasMissingSkills && calculatedScore >= 100) {
    calculatedScore = 99;
  }
  if (evaluatedSkills.length === 0) {
    calculatedScore = 0;
  }

  const matchedSkillNames = evaluatedSkills.filter((s) => s.status === 'matched').map((s) => s.name);
  const missingSkillNames = evaluatedSkills.filter((s) => s.status === 'missing').map((s) => s.name);

  const strengths = [
    matchedSkillNames.length > 0
      ? `Demonstrated key competencies for ${targetRole}: ${matchedSkillNames.slice(0, 3).join(', ')}.`
      : 'Resume text successfully parsed and evaluated.',
    `Found foundational alignment for ${targetRole} positions.`,
  ];

  const weaknesses = [
    missingSkillNames.length > 0
      ? `Skill gaps detected for ${targetRole}: ${missingSkillNames.slice(0, 3).join(', ')}.`
      : 'Include quantifiable project metrics to further strengthen the application.',
  ];

  const recommendations = [
    missingSkillNames.length > 0
      ? `Build 1-2 focused projects demonstrating ${missingSkillNames.slice(0, 2).join(' and ')}.`
      : 'Add detailed performance numbers and impact statistics to past projects.',
    `Highlight hands-on problem solving and repository links tailored for ${targetRole}.`,
  ];

  const canonicalRole = normalizeTargetRole(targetRole);
  const resolvedFile = fileName || 'Resume.pdf';

  const record: ResumeAnalysisRecord = {
    auth_user_id: userId,
    student_id: studentId || userId,
    resume_id: resumeId,
    target_role: canonicalRole,
    score: calculatedScore,
    skills: matchedSkillNames,
    missing_skills: missingSkillNames,
    strengths,
    weaknesses,
    recommendations,
    analysis_data: {
      weightedSkills: evaluatedSkills,
      extractedSkillsCount: matchedSkillNames.length,
      matchedCount: matchedSkillNames.length,
      matchedWeight,
      totalWeight,
      file_name: resolvedFile,
    },
    status: 'completed',
    file_name: resolvedFile,
    analyzed_at: now,
    created_at: now,
    updated_at: now,
  };

  // 3. Persist to public.resume_analyses in Supabase if configured with real UUID user
  if (isSupabaseConfigured() && isValidUUID(userId)) {
    const dbPayload = {
      auth_user_id: userId,
      student_id: studentId || userId,
      resume_id: isValidUUID(resumeId) ? resumeId : null,
      target_role: canonicalRole,
      score: calculatedScore,
      skills: record.skills,
      missing_skills: record.missing_skills,
      strengths: record.strengths,
      weaknesses: record.weaknesses,
      recommendations: record.recommendations,
      analysis_data: record.analysis_data,
      status: 'completed',
      analyzed_at: now,
      created_at: now,
      updated_at: now,
    };

    const { data: dbData, error: dbError } = await supabase
      .from('resume_analyses')
      .insert([dbPayload])
      .select('*, resumes(file_name, storage_path)')
      .maybeSingle();

    if (dbError?.code === '23505' && isValidUUID(resumeId)) {
      // Composite key (auth_user_id, resume_id, target_role) already exists: update that exact combination
      const { data: updatedData, error: updateErr } = await supabase
        .from('resume_analyses')
        .update({
          score: dbPayload.score,
          skills: dbPayload.skills,
          missing_skills: dbPayload.missing_skills,
          strengths: dbPayload.strengths,
          weaknesses: dbPayload.weaknesses,
          recommendations: dbPayload.recommendations,
          analysis_data: dbPayload.analysis_data,
          status: 'completed',
          error_message: null,
          analyzed_at: now,
          updated_at: now,
        })
        .eq('auth_user_id', userId)
        .eq('resume_id', resumeId)
        .eq('target_role', canonicalRole)
        .select('*, resumes(file_name, storage_path)')
        .maybeSingle();

      if (updateErr) {
        throw new Error(`Database update failed: ${updateErr.message}`);
      }
      if (updatedData) {
        const mapped = mapDBRowToAnalysisRecord(updatedData);
        saveLocalResumeAnalysis(mapped);
        return mapped;
      }
    } else if (dbError) {
      throw new Error(`Failed to save analysis to Supabase: ${dbError.message}`);
    } else if (dbData) {
      const mapped = mapDBRowToAnalysisRecord(dbData);
      if (isValidUUID(resumeId)) {
        await supabase
          .from('resumes')
          .update({ status: 'analyzed', updated_at: now })
          .eq('id', resumeId)
          .eq('auth_user_id', userId);
      }
      saveLocalResumeAnalysis(mapped);
      return mapped;
    }
  }

  saveLocalResumeAnalysis(record);
  return record;
}

/**
 * Backward-compatible helper to save analysis results.
 */
export async function saveResumeAnalysis(
  userId: string,
  studentId: string,
  targetRole: string,
  score: number,
  fileName: string,
  resumeId?: string
): Promise<ResumeAnalysisRecord> {
  return analyzeResumeWithBackend({
    userId,
    studentId,
    resumeId: resumeId || 'local-resume-id',
    resumeText: `Resume uploaded: ${fileName}`,
    targetRole,
    fileName,
  });
}

/**
 * Retrieves all completed resume analyses for an authenticated user across all target roles,
 * ordered newest-first deterministically. Throws on Supabase query errors.
 */
export async function getAllUserResumeAnalyses(
  userId: string | undefined
): Promise<ResumeAnalysisRecord[]> {
  if (!userId) return [];

  if (isSupabaseConfigured() && isValidUUID(userId)) {
    const { data, error } = await supabase
      .from('resume_analyses')
      .select('*, resumes(file_name, storage_path)')
      .eq('auth_user_id', userId)
      .eq('status', 'completed')
      .order('analyzed_at', { ascending: false })
      .order('created_at', { ascending: false })
      .order('id', { ascending: false });

    if (error) {
      throw new Error(`Failed to load saved analyses: ${error.message}`);
    }

    const mapped = (data || []).map(mapDBRowToAnalysisRecord);
    return sortAnalysesDesc(mapped);
  }

  return getLocalResumeAnalyses().filter(
    (r) => r.auth_user_id === userId && r.status === 'completed'
  );
}

/**
 * Groups completed analyses by canonical target role, keeping the latest record per role.
 */
export function buildLatestRoleAnalysesMap(
  records: ResumeAnalysisRecord[]
): Partial<Record<string, ResumeAnalysisRecord>> {
  const sorted = sortAnalysesDesc(records);
  const map: Partial<Record<string, ResumeAnalysisRecord>> = {};
  for (const rec of sorted) {
    if (rec.status !== 'completed') continue;
    const role = normalizeTargetRole(rec.target_role);
    if (!map[role]) {
      map[role] = rec;
    }
  }
  return map;
}

/**
 * Groups all completed analyses by canonical target role for history viewing (newest first).
 */
export function buildRoleHistoryMap(
  records: ResumeAnalysisRecord[]
): Partial<Record<string, ResumeAnalysisRecord[]>> {
  const sorted = sortAnalysesDesc(records);
  const map: Partial<Record<string, ResumeAnalysisRecord[]>> = {};
  for (const rec of sorted) {
    if (rec.status !== 'completed') continue;
    const role = normalizeTargetRole(rec.target_role);
    if (!map[role]) {
      map[role] = [];
    }
    map[role]!.push(rec);
  }
  return map;
}

/**
 * Retrieves all completed historical analyses for a specific user and target role.
 */
export async function getRoleAnalysisHistory(
  userId: string | undefined,
  targetRole: string
): Promise<ResumeAnalysisRecord[]> {
  if (!userId || !targetRole) return [];
  const canonicalRole = normalizeTargetRole(targetRole);

  if (isSupabaseConfigured() && isValidUUID(userId)) {
    const { data, error } = await supabase
      .from('resume_analyses')
      .select('*, resumes(file_name, storage_path)')
      .eq('auth_user_id', userId)
      .eq('target_role', canonicalRole)
      .eq('status', 'completed')
      .order('analyzed_at', { ascending: false })
      .order('created_at', { ascending: false })
      .order('id', { ascending: false });

    if (error) {
      throw new Error(`Failed to load analysis history: ${error.message}`);
    }

    return sortAnalysesDesc((data || []).map(mapDBRowToAnalysisRecord));
  }

  return getLocalResumeAnalyses().filter(
    (r) =>
      r.auth_user_id === userId &&
      normalizeTargetRole(r.target_role).toLowerCase() === canonicalRole.toLowerCase() &&
      r.status === 'completed'
  );
}

/**
 * Retrieves the latest completed resume analysis for an authenticated user and target role.
 * When resumeId is omitted, returns the latest completed analysis across any resume for that role.
 */
export async function getLatestResumeAnalysis(
  userId: string | undefined,
  targetRole: string,
  resumeId?: string
): Promise<{ score: number; record: ResumeAnalysisRecord | null; statusText: string }> {
  if (!userId || !targetRole) {
    return { score: 0, record: null, statusText: 'Not analyzed yet' };
  }

  const canonicalRole = normalizeTargetRole(targetRole);
  console.log(`[ResumeRestore] Fetching latest analysis for userId="${userId}", role="${canonicalRole}", resumeId="${resumeId || 'any'}"`);

  if (isSupabaseConfigured() && isValidUUID(userId)) {
    let query = supabase
      .from('resume_analyses')
      .select('*, resumes(file_name, storage_path)')
      .eq('auth_user_id', userId)
      .eq('target_role', canonicalRole)
      .eq('status', 'completed');

    if (resumeId && isValidUUID(resumeId)) {
      query = query.eq('resume_id', resumeId);
    }

    const { data, error } = await query
      .order('analyzed_at', { ascending: false })
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      throw new Error(`Failed to load analysis for ${canonicalRole}: ${error.message}`);
    }

    if (data) {
      const record = mapDBRowToAnalysisRecord(data);
      console.log(`[ResumeRestore] Found Supabase analysis for "${canonicalRole}": ${record.score}% (resume_id: ${record.resume_id})`);
      return { score: record.score, record, statusText: 'Analysis Complete' };
    }

    return { score: 0, record: null, statusText: 'Not analyzed yet' };
  }

  const allRecords = getLocalResumeAnalyses();
  const matched = allRecords.find((r) => {
    const userMatch = r.auth_user_id === userId;
    const roleMatch = normalizeTargetRole(r.target_role).toLowerCase() === canonicalRole.toLowerCase();
    const resumeMatch = !resumeId || r.resume_id === resumeId;
    const statusMatch = r.status === 'completed';
    return userMatch && roleMatch && resumeMatch && statusMatch;
  });

  if (matched) {
    console.log(`[ResumeRestore] Found local analysis for "${canonicalRole}": ${matched.score}% (resume_id: ${matched.resume_id})`);
    return { score: matched.score, record: matched, statusText: 'Analysis Complete' };
  }

  console.log(`[ResumeRestore] No matching analysis found for role="${canonicalRole}" and resumeId="${resumeId || 'any'}"`);
  return { score: 0, record: null, statusText: 'Not analyzed yet' };
}

/**
 * Backward-compatible helper for retrieving latest score.
 */
export async function getLatestResumeScore(
  userId: string | undefined,
  targetRole: string
): Promise<{ score: number; fileName: string; analyzedAt?: string }> {
  const result = await getLatestResumeAnalysis(userId, targetRole);
  return {
    score: result.score,
    fileName: result.record?.file_name || '',
    analyzedAt: result.record?.analyzed_at,
  };
}
