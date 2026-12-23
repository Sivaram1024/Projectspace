import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import {
  normalizeEmail,
  isValidEmailFormat,
} from '../apps/placement-portal/src/lib/email-validation';

function loadEnv(): Record<string, string> {
  const envPath = path.resolve(process.cwd(), '.env');
  const raw = fs.readFileSync(envPath, 'utf8');
  const result: Record<string, string> = {};
  for (const line of raw.split(/\r?\n/)) {
    if (!line || line.trim().startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq > 0) {
      result[line.slice(0, eq).trim()] = line.slice(eq + 1).trim();
    }
  }
  return result;
}

async function run() {
  console.log('=== REGISTRATION SECURITY & DUPLICATE PREVENTION TEST SUITE ===');

  // 1. Email normalization & format checks
  assert.strictEqual(normalizeEmail('student@example.com'), 'student@example.com');
  assert.strictEqual(normalizeEmail('Student@example.com'), 'student@example.com');
  assert.strictEqual(normalizeEmail('STUDENT@EXAMPLE.COM'), 'student@example.com');
  assert.strictEqual(normalizeEmail('  student@example.com  '), 'student@example.com');
  assert.strictEqual(normalizeEmail('  First.Last+tag@Example.COM '), 'first.last+tag@example.com');
  assert.strictEqual(isValidEmailFormat('student@example.com'), true);
  assert.strictEqual(isValidEmailFormat('  Student@College.Edu '), true);
  assert.strictEqual(isValidEmailFormat(''), false);
  assert.strictEqual(isValidEmailFormat('   '), false);
  assert.strictEqual(isValidEmailFormat('not-an-email'), false);
  assert.strictEqual(isValidEmailFormat('bad email@example.com'), false);
  assert.strictEqual(isValidEmailFormat('user@localhost'), false);
  assert.strictEqual(isValidEmailFormat('user@example.c'), false);
  assert.strictEqual(isValidEmailFormat('.user@example.com'), false);
  assert.strictEqual(isValidEmailFormat('user..name@example.com'), false);
  console.log('✅ Test 1: Email normalization and strict format validation passed');

  const env = loadEnv();
  const supabaseUrl = env.VITE_SUPABASE_URL;
  const anonKey = env.VITE_SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_ANON_KEY;
  assert.ok(supabaseUrl && anonKey, 'Supabase URL and publishable key must exist in .env');

  // Ensure no privileged service role key exists in frontend env
  assert.strictEqual(Boolean(env.VITE_SUPABASE_SERVICE_ROLE_KEY), false);
  assert.strictEqual(Boolean(env.SUPABASE_SERVICE_ROLE_KEY), false);
  console.log('✅ Test 2: No service-role key exposed in .env');

  // 2. Direct DB isolation checks (anon client must NOT be able to query auth_rate_limits or call private RPCs)
  const supabase = createClient(supabaseUrl, anonKey);
  const { error: rateTableErr } = await supabase.from('auth_rate_limits').select('*').limit(1);
  assert.ok(rateTableErr, 'Anon client must be blocked from reading auth_rate_limits');

  const { error: rpcStatusErr } = await supabase.rpc('check_auth_email_status', {
    p_email: 'admin@example.com',
  });
  assert.ok(rpcStatusErr, 'Anon client must be blocked from executing check_auth_email_status RPC');

  const { error: rpcRateErr } = await supabase.rpc('consume_auth_rate_limit', {
    p_key: 'probe',
    p_window_seconds: 60,
    p_max_hits: 5,
  });
  assert.ok(rpcRateErr, 'Anon client must be blocked from executing consume_auth_rate_limit RPC');
  console.log('✅ Test 3: Direct RPC & rate-limit table access blocked for anon/public clients');

  const endpoint = `${supabaseUrl.replace(/\/+$/, '')}/functions/v1/auth-register`;
  const testUa = `PlaceTrack-SecTest-${Date.now()}`;

  async function callAuthRegister(body: Record<string, unknown>, ua = testUa) {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: anonKey,
        'User-Agent': ua,
      },
      body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({}));
    return { statusCode: res.status, body: json };
  }

  // 3. Invalid email, bot honeypot, and weak password rejections on server
  const invalidCheck = await callAuthRegister({ action: 'check-email', email: 'bad-email' });
  assert.strictEqual(invalidCheck.statusCode, 400);
  assert.strictEqual(invalidCheck.body.code, 'INVALID_EMAIL');

  const botCheck = await callAuthRegister({
    action: 'check-email',
    email: 'legit@example.com',
    honeypot: 'http://bot-spam.example',
  });
  assert.strictEqual(botCheck.statusCode, 400);
  assert.strictEqual(botCheck.body.code, 'BOT_BLOCKED');

  const weakReg = await callAuthRegister({
    action: 'register',
    email: `weak-check-${Date.now()}@example.com`,
    password: 'Password1!',
  });
  assert.strictEqual(weakReg.statusCode, 400);
  assert.strictEqual(weakReg.body.code, 'WEAK_PASSWORD');
  console.log('✅ Test 4: Server-side input validation, honeypot trap, and password complexity enforced');

  // 4. Fresh email availability check + minimal response guarantee (no PII/IDs)
  const freshEmail = `placetrack.test.${Date.now()}@example.com`;
  const availResp = await callAuthRegister({ action: 'check-email', email: freshEmail });
  assert.strictEqual(availResp.statusCode, 200);
  assert.strictEqual(availResp.body.status, 'available');
  assert.deepStrictEqual(Object.keys(availResp.body), ['status']);
  console.log('✅ Test 5: Available email check returns minimal { status: "available" } with zero PII');

  // 5. Simultaneous two-tab registration race test + duplicate / uppercase / whitespace / resend checks
  const racePayload = {
    action: 'register',
    email: freshEmail,
    password: 'Kx9!mQp2#Zr8Lw',
    redirectTo: 'http://localhost:5173',
  };

  const [raceA, raceB] = await Promise.all([
    callAuthRegister(racePayload, `${testUa}-tabA`),
    callAuthRegister(racePayload, `${testUa}-tabB`),
  ]);

  const statuses = [raceA.statusCode, raceB.statusCode].sort();
  assert.deepStrictEqual(
    statuses,
    [201, 409],
    `Expected one 201 and one 409 from simultaneous registration, got ${raceA.statusCode} and ${raceB.statusCode}`
  );
  const createdResp = raceA.statusCode === 201 ? raceA : raceB;
  const blockedResp = raceA.statusCode === 409 ? raceA : raceB;
  assert.strictEqual(createdResp.body.created, true);
  assert.strictEqual(blockedResp.body.created, false);
  assert.ok(
    blockedResp.body.code === 'EMAIL_REGISTERED_UNVERIFIED' ||
      blockedResp.body.code === 'EMAIL_ALREADY_REGISTERED'
  );
  console.log('✅ Test 6: Simultaneous two-tab registration created exactly 1 account and blocked the race duplicate (201 + 409)');

  // 6. Existing unverified email check across uppercase and whitespace variants
  const upperSpaced = `  ${freshEmail.toUpperCase()}  `;
  const dupCheck = await callAuthRegister({ action: 'check-email', email: upperSpaced });
  assert.strictEqual(dupCheck.statusCode, 200);
  assert.strictEqual(dupCheck.body.status, 'registered_unverified');
  assert.deepStrictEqual(Object.keys(dupCheck.body), ['status']);

  const dupRegister = await callAuthRegister({
    action: 'register',
    email: upperSpaced,
    password: 'Zx8!qWn3@Lp9Rt',
    redirectTo: 'http://localhost:5173',
  });
  assert.strictEqual(dupRegister.statusCode, 409);
  assert.strictEqual(dupRegister.body.created, false);
  assert.strictEqual(dupRegister.body.code, 'EMAIL_REGISTERED_UNVERIFIED');
  console.log('✅ Test 7: Existing unverified account blocked across uppercase/whitespace variants');

  // 7. Resend verification & 60s server cooldown enforcement
  const resend1 = await callAuthRegister({
    action: 'resend-verification',
    email: freshEmail,
    redirectTo: 'http://localhost:5173',
  });
  assert.ok(
    resend1.statusCode === 200 || resend1.statusCode === 400 || resend1.statusCode === 429,
    `Unexpected resend status: ${resend1.statusCode}`
  );
  // Immediately resend again -> server cooldown (429 RESEND_COOLDOWN)
  const resend2 = await callAuthRegister({
    action: 'resend-verification',
    email: freshEmail,
    redirectTo: 'http://localhost:5173',
  });
  assert.strictEqual(resend2.statusCode, 429);
  assert.strictEqual(resend2.body.code, 'RESEND_COOLDOWN');
  assert.ok(Number(resend2.body.retryAfterSeconds) >= 1);
  console.log('✅ Test 8: Verification resend cooldown enforced server-side (429 RESEND_COOLDOWN)');

  // 8. Rate-limiting anti-enumeration protection on check-email
  const rateLimitUa = `PlaceTrack-RateLimit-${Date.now()}`;
  let hit429 = false;
  for (let i = 0; i < 18; i += 1) {
    const resp = await callAuthRegister(
      { action: 'check-email', email: `enum-probe-${i}@example.com` },
      rateLimitUa
    );
    if (resp.statusCode === 429) {
      assert.strictEqual(resp.body.code, 'RATE_LIMITED');
      hit429 = true;
      break;
    }
  }
  assert.strictEqual(hit429, true, 'Expected check-email rate limiter to block burst enumeration requests');
  console.log('✅ Test 9: Burst email enumeration rate limiting enforced (429 RATE_LIMITED)');

  console.log('=== ALL REGISTRATION SECURITY & DUPLICATE PREVENTION TESTS PASSED (9/9) ===');
}

run().catch((err) => {
  console.error('❌ Test suite failed:', err);
  process.exit(1);
});
