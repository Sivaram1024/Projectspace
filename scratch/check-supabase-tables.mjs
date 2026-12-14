import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://lcaptwgnbfspgebxchyn.supabase.co';
const supabaseKey = 'sb_publishable_47SpIpF2eyubpBPXk3ytSQ_JexRsnvu';
const supabase = createClient(supabaseUrl, supabaseKey);

async function checkTables() {
  const tables = [
    'students',
    'resumes',
    'resume_analyses',
    'student_skills',
    'skills',
    'placement_drives',
    'drives',
    'applications',
    'drive_applications',
    'placement_applications',
    'eligibility_criteria',
    'drive_requirements'
  ];

  for (const t of tables) {
    const { data, error } = await supabase.from(t).select('*').limit(1);
    if (error) {
      console.log(`Table "${t}": ERROR -> ${error.message} (code: ${error.code})`);
    } else {
      console.log(`Table "${t}": EXISTS, count=${data?.length}`);
    }
  }
}

checkTables().catch(console.error);
