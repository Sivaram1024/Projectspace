import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://lcaptwgnbfspgebxchyn.supabase.co';
const supabaseKey = 'sb_publishable_47SpIpF2eyubpBPXk3ytSQ_JexRsnvu';
const supabase = createClient(supabaseUrl, supabaseKey);

async function checkStudentsSchema() {
  // Let's insert a dummy probe or select
  const { data, error } = await supabase.from('students').select('*').limit(1);
  console.log('Students select result:', data, error);

  const testUuid = '00000000-0000-0000-0000-000000000001';
  const { error: insertErr } = await supabase.from('students').insert([{
    auth_user_id: testUuid,
    student_id: 'PROBE-01',
    full_name: 'Probe',
    email: 'probe@test.com'
  }]);
  console.log('Probe insert result:', insertErr?.message || 'SUCCESS');

  if (!insertErr) {
    const { data: row } = await supabase.from('students').select('*').eq('auth_user_id', testUuid).single();
    console.log('Students table columns:', Object.keys(row || {}));
    console.log('Sample row:', row);
    await supabase.from('students').delete().eq('auth_user_id', testUuid);
  }
}

checkStudentsSchema().catch(console.error);
