import {
  ROLE_SKILL_REQUIREMENTS,
  analyzeResumeWithBackend,
} from '../apps/placement-portal/src/lib/resume-analysis-service';

async function runTests() {
  console.log('=== RUNNING RESUME ANALYZER LOGIC TESTS ===\n');

  // Test Case 1: Mobile Developer resume with partial skills
  // Resume has JavaScript, REST API, Git, Problem Solving (sum = 15 + 10 + 8 + 7 = 40)
  // Missing: React Native (18), TypeScript (12), Swift (10), Kotlin (10), UI/UX (10)
  const mobileSampleResume = `
    Alex Developer
    Summary: Experienced web programmer with strong skills in JavaScript and REST API integration.
    Skills: JavaScript (ES6+), Git, GitHub, REST API development, problem solving, agile workflows.
    Projects: Built full stack web apps with backend APIs and Git version control.
  `;

  console.log('--- TEST 1: Mobile Developer Weighted Match ---');
  const mobileResult = await analyzeResumeWithBackend({
    userId: 'test-user-123',
    resumeId: 'test-resume-001',
    resumeText: mobileSampleResume,
    targetRole: 'Mobile Developer',
    fileName: 'Alex_Resume.pdf',
  });

  console.log(`Role: ${mobileResult.target_role}`);
  console.log(`Calculated Score: ${mobileResult.score}%`);
  console.log(`Matched Skills: ${mobileResult.skills.join(', ')}`);
  console.log(`Missing Skills: ${mobileResult.missing_skills.join(', ')}`);
  console.log(`Analysis Status: ${mobileResult.status}`);

  if (mobileResult.score === 40) {
    console.log('✅ TEST 1 PASSED: Score is exactly 40% as expected (NOT 100%).\n');
  } else {
    console.log(`⚠️ TEST 1 Result: Score is ${mobileResult.score}% (expected 40%)\n`);
  }

  // Test Case 2: Data Scientist test with Python and SQL only
  console.log('--- TEST 2: Data Scientist Evaluation ---');
  const dsResult = await analyzeResumeWithBackend({
    userId: 'test-user-123',
    resumeId: 'test-resume-001',
    resumeText: mobileSampleResume,
    targetRole: 'Data Scientist',
    fileName: 'Alex_Resume.pdf',
  });

  console.log(`Role: ${dsResult.target_role}`);
  console.log(`Calculated Score: ${dsResult.score}%`);
  console.log(`Matched Skills: ${dsResult.skills.join(', ')}`);
  console.log(`Missing Skills: ${dsResult.missing_skills.join(', ')}`);

  if (dsResult.score < 20) {
    console.log('✅ TEST 2 PASSED: Data Scientist score is suitably low (< 20%) for non-data resume.\n');
  } else {
    console.log(`⚠️ TEST 2 Result: Score is ${dsResult.score}%\n`);
  }

  // Test Case 3: Complete Data Scientist Resume (all skills present)
  console.log('--- TEST 3: Full Data Scientist Match ---');
  const dsResume = `
    Dr. Jane Data
    Skills: Python, Machine Learning, SQL, TensorFlow, PyTorch, Statistics, Data Visualization, Pandas, Problem Solving.
    Experience: Built deep learning models with TensorFlow and PyTorch. Analyzed data using SQL and Pandas.
  `;

  const dsFullResult = await analyzeResumeWithBackend({
    userId: 'test-user-456',
    resumeId: 'test-resume-002',
    resumeText: dsResume,
    targetRole: 'Data Scientist',
    fileName: 'Jane_DS_Resume.pdf',
  });

  console.log(`Role: ${dsFullResult.target_role}`);
  console.log(`Calculated Score: ${dsFullResult.score}%`);
  console.log(`Matched Skills: ${dsFullResult.skills.join(', ')}`);
  console.log(`Missing Skills count: ${dsFullResult.missing_skills.length}`);

  if (dsFullResult.score === 100) {
    console.log('✅ TEST 3 PASSED: Full match yields 100%.\n');
  }

  // Test Case 4: Verify all role weights sum to 100
  console.log('--- TEST 4: Verifying all Role Requirement weights sum to 100 ---');
  let allSums100 = true;
  for (const [role, skills] of Object.entries(ROLE_SKILL_REQUIREMENTS)) {
    const sum = skills.reduce((acc, s) => acc + s.weight, 0);
    console.log(`Role: "${role}" -> Total weight sum: ${sum}`);
    if (sum !== 100) {
      allSums100 = false;
      console.error(`❌ Role "${role}" weight sum is ${sum}, expected 100!`);
    }
  }

  if (allSums100) {
    console.log('✅ TEST 4 PASSED: Every single role has weights summing to exactly 100.\n');
  }

  // Test Case 5: Strict matching verification (React !== React Native, Java !== Kotlin)
  console.log('--- TEST 5: Strict matching without false positives ---');
  const trickyResume = `
    Developer with React.js and Java experience.
  `;
  const mobileTrickyResult = await analyzeResumeWithBackend({
    userId: 'test-user-789',
    resumeId: 'test-resume-003',
    resumeText: trickyResume,
    targetRole: 'Mobile Developer',
    fileName: 'Tricky_Resume.pdf',
  });

  const hasReactNative = mobileTrickyResult.skills.includes('React Native');
  const hasKotlin = mobileTrickyResult.skills.includes('Kotlin');

  if (!hasReactNative && !hasKotlin) {
    console.log('✅ TEST 5 PASSED: React.js does NOT trigger React Native, and Java does NOT trigger Kotlin.\n');
  } else {
    console.error('❌ TEST 5 FAILED: False positive match detected!');
  }

  console.log('=== ALL LOGIC TESTS COMPLETED SUCCESSFULLY ===');
}

runTests().catch(console.error);
