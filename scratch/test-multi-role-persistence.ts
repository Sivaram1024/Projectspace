import {
  analyzeResumeWithBackend,
  buildLatestRoleAnalysesMap,
  buildRoleHistoryMap,
  getAllUserResumeAnalyses,
  getLatestResumeAnalysis,
  getRoleAnalysisHistory,
  SUPPORTED_CAREER_ROLES,
} from '../apps/placement-portal/src/lib/resume-analysis-service';

// In-memory localStorage polyfill for Node verification
const store: Record<string, string> = {};
(globalThis as any).localStorage = {
  getItem: (k: string) => (k in store ? store[k] : null),
  setItem: (k: string, v: string) => {
    store[k] = String(v);
  },
  removeItem: (k: string) => {
    delete store[k];
  },
  clear: () => {
    for (const k of Object.keys(store)) delete store[k];
  },
};

function assert(cond: boolean, msg: string) {
  if (!cond) {
    console.error(`❌ ASSERTION FAILED: ${msg}`);
    process.exit(1);
  }
  console.log(`✅ ${msg}`);
}

async function runTests() {
  console.log('================================================================');
  console.log('TEST SUITE: MULTI-ROLE PERSISTENT RESUME ANALYSIS & ISOLATION');
  console.log('================================================================\n');

  const studentA = 'student-a-local';
  const studentB = 'student-b-local';

  // TEST 1: Multiple Independent Roles
  console.log('--- TEST 1: Multiple Independent Roles ---');
  const recA = await analyzeResumeWithBackend({
    userId: studentA,
    studentId: studentA,
    resumeId: 'resume-A',
    resumeText: 'Experienced with SQL, Python, Excel, Tableau, Statistics, and Communication.',
    targetRole: 'Data Analyst',
    fileName: 'Resume_A_DataAnalyst.pdf',
  });
  await new Promise((r) => setTimeout(r, 15));

  const recB = await analyzeResumeWithBackend({
    userId: studentA,
    studentId: studentA,
    resumeId: 'resume-B',
    resumeText: 'Software Engineer proficient in Data Structures, Algorithms, Java, SQL, Git, REST API, OOP.',
    targetRole: 'Software Engineer',
    fileName: 'Resume_B_SWE.pdf',
  });
  await new Promise((r) => setTimeout(r, 15));

  const recC = await analyzeResumeWithBackend({
    userId: studentA,
    studentId: studentA,
    resumeId: 'resume-C',
    resumeText: 'Full Stack Developer skilled in JavaScript, React, Node.js, TypeScript, SQL, Git, Docker.',
    targetRole: 'Full Stack Developer',
    fileName: 'Resume_C_FullStack.pdf',
  });

  const allA = await getAllUserResumeAnalyses(studentA);
  const mapA = buildLatestRoleAnalysesMap(allA);

  assert(Boolean(mapA['Data Analyst']), 'Data Analyst analysis preserved after analyzing other roles');
  assert(Boolean(mapA['Software Engineer']), 'Software Engineer analysis preserved');
  assert(Boolean(mapA['Full Stack Developer']), 'Full Stack Developer analysis preserved');
  assert(mapA['Data Analyst']!.file_name === 'Resume_A_DataAnalyst.pdf', 'Data Analyst retains Resume A filename');
  assert(mapA['Software Engineer']!.file_name === 'Resume_B_SWE.pdf', 'Software Engineer retains Resume B filename');
  assert(mapA['Full Stack Developer']!.file_name === 'Resume_C_FullStack.pdf', 'Full Stack Developer retains Resume C filename');
  assert(mapA['Data Analyst']!.score === recA.score, 'Data Analyst score intact');
  assert(mapA['Software Engineer']!.score === recB.score, 'Software Engineer score intact');
  assert(mapA['Full Stack Developer']!.score === recC.score, 'Full Stack Developer score intact');

  // Role-driven retrieval without passing uploadedResumeId
  const fetchedDA = await getLatestResumeAnalysis(studentA, 'Data Analyst');
  assert(fetchedDA.record?.resume_id === 'resume-A', 'Role-driven retrieval returns Resume A for Data Analyst even after Resume C upload');

  // TEST 2: Update Existing Role while Preserving History & Unrelated Roles
  console.log('\n--- TEST 2: Update Existing Role & Preserve History ---');
  await new Promise((r) => setTimeout(r, 15));
  const recD = await analyzeResumeWithBackend({
    userId: studentA,
    studentId: studentA,
    resumeId: 'resume-D',
    resumeText: 'Senior Data Analyst with SQL, Python, Excel, Power BI, Statistics, Pandas, Communication.',
    targetRole: 'Data Analyst',
    fileName: 'Resume_D_DataAnalyst_v2.pdf',
  });

  const allAAfterD = await getAllUserResumeAnalyses(studentA);
  const mapAAfterD = buildLatestRoleAnalysesMap(allAAfterD);
  const histMapA = buildRoleHistoryMap(allAAfterD);
  const daHistory = await getRoleAnalysisHistory(studentA, 'Data Analyst');

  assert(mapAAfterD['Data Analyst']!.resume_id === 'resume-D', 'Data Analyst latest updated to Resume D');
  assert(mapAAfterD['Data Analyst']!.score === recD.score, 'Data Analyst latest score updated');
  assert(mapAAfterD['Software Engineer']!.resume_id === 'resume-B', 'Software Engineer untouched');
  assert(mapAAfterD['Full Stack Developer']!.resume_id === 'resume-C', 'Full Stack Developer untouched');
  assert(daHistory.length === 2, `Data Analyst preserves historical record (count=${daHistory.length})`);
  assert(daHistory[0].resume_id === 'resume-D' && daHistory[1].resume_id === 'resume-A', 'Data Analyst history sorted newest-first');
  assert((histMapA['Data Analyst'] || []).length === 2, 'History map reflects 2 Data Analyst runs');

  // TEST 3: Same Resume, Multiple Roles
  console.log('\n--- TEST 3: Same Resume Analyzed for Multiple Roles ---');
  await analyzeResumeWithBackend({
    userId: studentA,
    studentId: studentA,
    resumeId: 'resume-D',
    resumeText: 'Data Scientist with Python, Machine Learning, SQL, TensorFlow, PyTorch, Statistics, Pandas.',
    targetRole: 'Data Scientist',
    fileName: 'Resume_D_DataAnalyst_v2.pdf',
  });
  const afterDS = await getAllUserResumeAnalyses(studentA);
  const mapAfterDS = buildLatestRoleAnalysesMap(afterDS);
  assert(
    mapAfterDS['Data Analyst']!.resume_id === 'resume-D' && mapAfterDS['Data Scientist']!.resume_id === 'resume-D',
    'Same resume ID supports independent analyses for Data Analyst and Data Scientist'
  );
  assert(
    mapAfterDS['Data Analyst']!.score !== mapAfterDS['Data Scientist']!.score ||
      mapAfterDS['Data Scientist']!.skills.includes('Machine Learning'),
    'Data Scientist analysis evaluated independently with ML skills'
  );

  // TEST 4: Unanalyzed Role Returns Null / Not Analyzed Yet
  console.log('\n--- TEST 4: Unanalyzed Role Empty State ---');
  const unanalyzed = await getLatestResumeAnalysis(studentA, 'Cloud Engineer');
  assert(unanalyzed.record === null && unanalyzed.statusText === 'Not analyzed yet', 'Unanalyzed role returns null record (not another role score)');
  assert(!mapAfterDS['Cloud Engineer'], 'Cloud Engineer absent from analysesByRole map');
  assert(SUPPORTED_CAREER_ROLES.length === 11, 'All 11 canonical career roles exported');

  // TEST 5: Account Isolation
  console.log('\n--- TEST 5: Cross-Account Isolation ---');
  const allB = await getAllUserResumeAnalyses(studentB);
  assert(allB.length === 0, 'Student B sees 0 analyses from Student A');
  const bDA = await getLatestResumeAnalysis(studentB, 'Data Analyst');
  assert(bDA.record === null, 'Student B cannot retrieve Student A Data Analyst analysis');

  console.log('\n================================================================');
  console.log('ALL MULTI-ROLE PERSISTENCE & ISOLATION TESTS PASSED! (5/5)');
  console.log('================================================================');
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
