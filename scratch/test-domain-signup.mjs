import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://lcaptwgnbfspgebxchyn.supabase.co';
const supabaseKey = 'sb_publishable_47SpIpF2eyubpBPXk3ytSQ_JexRsnvu';
const supabase = createClient(supabaseUrl, supabaseKey);

async function testDomains() {
  const domains = ['outlook.com', 'yahoo.com', 'proton.me', 'icloud.com'];
  for (const d of domains) {
    const email = `test_stu_${Date.now()}@${d}`;
    const { data, error } = await supabase.auth.signUp({
      email,
      password: 'StrongPassword123!',
    });
    console.log(`Domain ${d}:`, error?.message || 'SUCCESS', 'User ID:', data?.user?.id, 'Session:', Boolean(data?.session));
    if (!error && data.user) {
      // Test insert into students table!
      const { data: stuData, error: stuErr } = await supabase.from('students').insert([{
        auth_user_id: data.user.id,
        student_id: 'STU-' + data.user.id.substring(0, 8),
        full_name: 'Test Student',
        email: email,
        department: 'DepartmentKey0',
        year: 'YearKey3',
        cgpa: 8.5
      }]).select('*').maybeSingle();
      console.log('Insert into students with auth:', stuErr?.message || 'SUCCESS', 'Columns:', Object.keys(stuData || {}));
      break;
    }
  }
}

testDomains().catch(console.error);
