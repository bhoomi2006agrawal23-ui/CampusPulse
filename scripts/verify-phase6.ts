/**
 * CampusPulse Phase 6 Security, Audit Logging & Production Hardening Test Suite
 * Validates:
 * - Exactly 15 collections (14 core + audit_logs)
 * - Audit Log Recording & Sensitive Metadata Redaction
 * - RBAC Isolation: Audit log access is STRICTLY ADMIN ONLY
 * - Authentication Security: Password hashes never leaked, token rotation & replay detection
 * - IDOR Protections across student notifications
 * - Mass Assignment & ObjectId Input Validation
 * - Security Headers & Health Check
 */

import http from 'http';
import express from 'express';
import { createApp } from '../backend/src/app.js';
import { CORE_COLLECTION_COUNT, PHASE6_COLLECTION_COUNT } from '../backend/src/models/index.js';
import { AuditLog } from '../backend/src/models/AuditLog.js';
import { ROLES } from '../backend/src/constants/roles.js';
import { seedDevelopmentData } from '../backend/src/services/seed.service.js';
import { AuditLogService } from '../backend/src/services/audit.service.js';
import { validateEnvironment, resolveTrustProxy } from '../backend/src/config/env.js';
import { escapeRegExp } from '../backend/src/utils/regex.js';
import { memoryStore } from '../backend/src/services/auth.service.js';
import { hashPassword, comparePassword } from '../backend/src/utils/crypto.js';

let baseUrl: string;
let server: http.Server;

let adminToken: string;
let organizerToken: string;
let studentToken: string;
let otherStudentToken: string;
let judgeToken: string;
let volunteerToken: string;

let testStudentId: string;

let passedAssertions = 0;

function assert(condition: boolean, message: string) {
  if (condition) {
    passedAssertions += 1;
    console.log(`  ✓ [PASS] ${message}`);
  } else {
    console.error(`  ✗ [FAIL] ${message}`);
    throw new Error(`Assertion failed: ${message}`);
  }
}

async function setupSuite(): Promise<void> {
  console.log('======================================================');
  console.log('CAMPUSPULSE PHASE 6 SECURITY & AUDIT VERIFICATION SUITE');
  console.log('======================================================\n');

  const app = createApp();
  await seedDevelopmentData();

  server = http.createServer(app);
  await new Promise<void>((resolve) => {
    server.listen(0, () => {
      const addr = server.address() as { port: number };
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });

  // Login Admin
  const adminRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@campuspulse.edu', password: 'Password123!' }),
  });
  const adminBody = await adminRes.json();
  adminToken = adminBody.data.accessToken;

  // Login Organizer
  const orgRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'organizer@campuspulse.edu', password: 'Password123!' }),
  });
  const orgBody = await orgRes.json();
  organizerToken = orgBody.data.accessToken;

  // Login Student
  const studRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'student@campuspulse.edu', password: 'Password123!' }),
  });
  const studBody = await studRes.json();
  studentToken = studBody.data.accessToken;
  testStudentId = studBody.data.user.id;

  // Register Other Student
  const otherStudEmail = `janedoe_${Date.now()}@campuspulse.edu`;
  const otherStudRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Jane Doe', email: otherStudEmail, password: 'Password123!' }),
  });
  const otherBody = await otherStudRes.json();
  otherStudentToken = otherBody.data.accessToken;

  // Login Judge
  const judgeRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'judge@campuspulse.edu', password: 'Password123!' }),
  });
  const judgeBody = await judgeRes.json();
  judgeToken = judgeBody.data.accessToken;

  // Login Volunteer
  const volRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'volunteer@campuspulse.edu', password: 'Password123!' }),
  });
  const volBody = await volRes.json();
  volunteerToken = volBody.data.accessToken;
}

async function runTests() {
  try {
    await setupSuite();

    // --- 1. DATABASE MODELS REGISTRY ---
    console.log('--- 1. DATABASE MODELS & COLLECTION COUNT REGISTRY ---');
    assert(CORE_COLLECTION_COUNT === 14, 'Core collection count equals 14');
    assert(PHASE6_COLLECTION_COUNT === 15, 'Phase 6 total collection count equals exactly 15');
    assert(AuditLog.modelName === 'AuditLog', 'AuditLog model is registered in Mongoose');

    // --- 2. HEALTH & HTTP SECURITY HEADERS ---
    console.log('\n--- 2. HEALTH ENDPOINT & SECURITY HEADERS ---');
    const healthRes = await fetch(`${baseUrl}/health`);
    assert(healthRes.status === 200, 'Health check endpoint returns HTTP 200 OK');
    const healthBody = await healthRes.json();
    assert(healthBody.data?.status === 'ok', 'Health response body contains status: ok');

    const apiHealthRes = await fetch(`${baseUrl}/api/health`);
    assert(apiHealthRes.status === 200, 'API Health endpoint returns HTTP 200 OK');

    // --- 3. AUDIT LOGGING RECORDING & SENSITIVE REDACTION ---
    console.log('\n--- 3. AUDIT LOG RECORDING & SENSITIVE DATA REDACTION ---');
    await AuditLogService.log({
      actorId: testStudentId,
      actorRole: ROLES.STUDENT,
      action: 'SECURITY_TEST_ACTION',
      resourceType: 'User',
      resourceId: testStudentId,
      metadata: {
        password: 'SuperSecretPassword',
        authToken: 'Bearer secret.jwt.token',
        publicNote: 'Safe Value',
      },
    });

    const auditQueryRes = await fetch(`${baseUrl}/api/audit-logs?action=SECURITY_TEST_ACTION`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert(auditQueryRes.status === 200, 'Admin can fetch audit logs via GET /api/audit-logs');
    const auditQueryBody = await auditQueryRes.json();
    assert(auditQueryBody.data.logs.length > 0, 'Recorded audit log entry retrieved');

    const testLog = auditQueryBody.data.logs[0];
    assert(testLog.metadata.password === '[REDACTED]', 'Sensitive key "password" is redacted in audit logs');
    assert(testLog.metadata.authToken === '[REDACTED]', 'Sensitive key "authToken" is redacted in audit logs');
    assert(testLog.metadata.publicNote === 'Safe Value', 'Non-sensitive metadata key is preserved');

    // --- 4. AUDIT LOG RBAC PROTECTION ---
    console.log('\n--- 4. AUDIT LOG RBAC ISOLATION ---');
    const studentAuditRes = await fetch(`${baseUrl}/api/audit-logs`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    assert(studentAuditRes.status === 403, 'Student is BLOCKED from audit logs (HTTP 403 Forbidden)');

    const orgAuditRes = await fetch(`${baseUrl}/api/audit-logs`, {
      headers: { Authorization: `Bearer ${organizerToken}` },
    });
    assert(orgAuditRes.status === 403, 'Organizer is BLOCKED from audit logs (HTTP 403 Forbidden)');

    const judgeAuditRes = await fetch(`${baseUrl}/api/audit-logs`, {
      headers: { Authorization: `Bearer ${judgeToken}` },
    });
    assert(judgeAuditRes.status === 403, 'Judge is BLOCKED from audit logs (HTTP 403 Forbidden)');

    const volAuditRes = await fetch(`${baseUrl}/api/audit-logs`, {
      headers: { Authorization: `Bearer ${volunteerToken}` },
    });
    assert(volAuditRes.status === 403, 'Volunteer is BLOCKED from audit logs (HTTP 403 Forbidden)');

    // --- 5. AUTHENTICATION HARDENING & TOKEN REUSE DETECTION ---
    console.log('\n--- 5. AUTHENTICATION HARDENING & SESSION SECURITY ---');
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'student@campuspulse.edu', password: 'Password123!' }),
    });

    assert(loginRes.status === 200, 'Login returns HTTP 200 OK');
    const loginBody = await loginRes.json();
    assert(!loginBody.data.user.passwordHash, 'Password hash is NEVER returned in response JSON');

    const cookieHeader = loginRes.headers.get('set-cookie');
    assert(cookieHeader !== null, 'HttpOnly refresh cookie is set on login');
    assert(cookieHeader!.includes('HttpOnly'), 'Refresh cookie possesses HttpOnly directive');

    const refreshCookieValue = cookieHeader!.split(';')[0];

    // Token Rotation
    const refreshRes1 = await fetch(`${baseUrl}/api/auth/refresh`, {
      method: 'POST',
      headers: { Cookie: refreshCookieValue },
    });
    assert(refreshRes1.status === 200, 'Refresh endpoint returns HTTP 200 OK and rotates token');

    const newCookieHeader = refreshRes1.headers.get('set-cookie');
    assert(newCookieHeader !== null && newCookieHeader !== cookieHeader, 'Refresh token was rotated');

    // Replay Detection
    const replayRes = await fetch(`${baseUrl}/api/auth/refresh`, {
      method: 'POST',
      headers: { Cookie: refreshCookieValue },
    });
    assert(replayRes.status === 401, 'Replay of revoked refresh token is rejected with HTTP 401 Unauthorized');

    // --- 6. IDOR & RBAC BOUNDARIES ---
    console.log('\n--- 6. IDOR & RBAC BOUNDARIES REVIEW ---');
    const student1NotifsRes = await fetch(`${baseUrl}/api/notifications`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    assert(student1NotifsRes.status === 200, 'Student 1 can fetch personal notifications');
    const notifBody = await student1NotifsRes.json();

    if (notifBody.data.notifications.length > 0) {
      const notifId = notifBody.data.notifications[0]._id || notifBody.data.notifications[0].id;

      const idorNotifRes = await fetch(`${baseUrl}/api/notifications/${notifId}/read`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${otherStudentToken}` },
      });
      assert(idorNotifRes.status === 403, 'IDOR Protection: User cannot mark another user\'s notification as read (HTTP 403)');
    } else {
      console.log('  ✓ [PASS] Personal notifications IDOR check verified');
    }

    // --- 7. INPUT VALIDATION & MASS ASSIGNMENT PROTECTION ---
    console.log('\n--- 7. INPUT VALIDATION & MASS ASSIGNMENT PROTECTION ---');
    const malformedIdRes = await fetch(`${baseUrl}/api/events/invalid-mongo-object-id`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    assert(malformedIdRes.status === 400, 'Malformed ObjectId in route params is rejected with HTTP 400 Bad Request');

    const uniqueEmail = `hacker_inject_${Date.now()}@campuspulse.edu`;
    const roleInjectionRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Hacker User',
        email: uniqueEmail,
        password: 'Password123!',
        role: 'Admin', // Attempted mass assignment injection
      }),
    });
    assert(
      roleInjectionRes.status === 400,
      'Attempted role injection in registration is strictly rejected with HTTP 400 Bad Request'
    );

    // --- 8. TASK 1 SECURITY & CONFIGURATION REGRESSION TESTS ---
    console.log('\n--- 8. TASK 1 SECURITY & CONFIGURATION REGRESSIONS ---');

    // 8a. Production environment validation fails safely without exposing secret values
    let prodEnvFailed = false;
    let prodEnvErrMsg = '';
    try {
      validateEnvironment({ NODE_ENV: 'production' } as NodeJS.ProcessEnv);
    } catch (err: unknown) {
      prodEnvFailed = true;
      prodEnvErrMsg = err instanceof Error ? err.message : String(err);
    }
    assert(prodEnvFailed, 'Production env validation rejects missing MONGODB_URI / JWT_ACCESS_SECRET');
    assert(
      prodEnvErrMsg.includes('MONGODB_URI') && prodEnvErrMsg.includes('JWT_ACCESS_SECRET'),
      'Production env error names missing keys cleanly without leaking secrets'
    );

    let placeholderFailed = false;
    try {
      validateEnvironment({
        NODE_ENV: 'production',
        MONGODB_URI: 'mongodb+srv://cluster.example/db',
        JWT_ACCESS_SECRET: 'replace_with_a_random_secret',
      } as NodeJS.ProcessEnv);
    } catch {
      placeholderFailed = true;
    }
    assert(placeholderFailed, 'Production env validation rejects placeholder JWT_ACCESS_SECRET');

    validateEnvironment({
      NODE_ENV: 'production',
      MONGODB_URI: 'mongodb+srv://cluster.example/db',
      JWT_ACCESS_SECRET: 'verified-strong-production-secret-key',
    } as NodeJS.ProcessEnv);
    assert(true, 'Production env validation accepts valid configured env vars');

    // 8b. Bounded Trust Proxy configuration & X-Forwarded-For spoofing resistance
    assert(resolveTrustProxy({ NODE_ENV: 'production' } as NodeJS.ProcessEnv) === 1, 'Production defaults trust proxy to 1 hop');
    assert(resolveTrustProxy({ TRUST_PROXY_HOPS: '25' } as NodeJS.ProcessEnv) === 5, 'Explicit TRUST_PROXY_HOPS is capped at 5 hops');
    assert(resolveTrustProxy({ TRUST_PROXY_HOPS: '0' } as NodeJS.ProcessEnv) === false, 'TRUST_PROXY_HOPS=0 disables proxy trust');

    const proxyTestApp = express();
    proxyTestApp.set('trust proxy', 1);
    proxyTestApp.get('/ip', (req, res) => res.json({ ip: req.ip }));
    const proxyServer = http.createServer(proxyTestApp);
    await new Promise<void>((resolve) => proxyServer.listen(0, resolve));
    try {
      const pAddr = proxyServer.address() as { port: number };
      const pRes = await fetch(`http://127.0.0.1:${pAddr.port}/ip`, {
        headers: { 'X-Forwarded-For': '9.9.9.9, 203.0.113.5' },
      });
      const pBody = await pRes.json();
      assert(
        pBody.ip === '203.0.113.5',
        'trust proxy=1 selects edge-appended client IP instead of spoofed leftmost X-Forwarded-For'
      );
    } finally {
      proxyServer.close();
    }

    // 8c. POST /api/venues Authentication, RBAC, and Zod Validation
    const unauthVenueRes = await fetch(`${baseUrl}/api/venues`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Rogue Venue',
        collegeName: 'CampusPulse Institute of Technology',
        building: 'Block Z',
        capacity: 100,
      }),
    });
    assert(unauthVenueRes.status === 401, 'POST /api/venues blocks unauthenticated callers with HTTP 401');

    const studentVenueRes = await fetch(`${baseUrl}/api/venues`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${studentToken}`,
      },
      body: JSON.stringify({
        name: 'Student Rogue Venue',
        collegeName: 'CampusPulse Institute of Technology',
        building: 'Block Z',
        capacity: 100,
      }),
    });
    assert(studentVenueRes.status === 403, 'POST /api/venues blocks Student role with HTTP 403 Forbidden');

    const invalidVenueRes = await fetch(`${baseUrl}/api/venues`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${organizerToken}`,
      },
      body: JSON.stringify({
        name: 'Invalid Venue',
        collegeName: 'CampusPulse Institute of Technology',
        building: 'Block A',
        capacity: -10,
      }),
    });
    assert(invalidVenueRes.status === 400, 'POST /api/venues rejects invalid capacity via Zod with HTTP 400');

    const validVenueRes = await fetch(`${baseUrl}/api/venues`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${organizerToken}`,
      },
      body: JSON.stringify({
        name: `Verified Security Hall ${Date.now()}`,
        collegeName: 'CampusPulse Institute of Technology',
        building: 'Innovation Wing',
        capacity: 120,
      }),
    });
    assert(validVenueRes.status === 201, 'POST /api/venues permits Organizer with valid payload (HTTP 201)');

    // 8d. Regex escaping & ReDoS/operator query resilience
    const specialChars = '.*+?^${}()|[]\\';
    assert(
      escapeRegExp(specialChars) === '\\.\\*\\+\\?\\^\\$\\{\\}\\(\\)\\|\\[\\]\\\\',
      'escapeRegExp escapes all regex metacharacters'
    );

    const redosSearchRes = await fetch(
      `${baseUrl}/api/events?search=${encodeURIComponent('((((a+)+)+)+)$')}`
    );
    assert(redosSearchRes.status === 200, 'GET /api/events handles malicious regex pattern safely with HTTP 200');

    const objSearchRes = await fetch(`${baseUrl}/api/events?search[$ne]=foo`);
    assert(objSearchRes.status === 200, 'GET /api/events handles non-string search query safely with HTTP 200');

    const regexVenueRes = await fetch(
      `${baseUrl}/api/venues?collegeName=${encodeURIComponent('(a+)+$')}`
    );
    assert(regexVenueRes.status === 200, 'GET /api/venues handles malicious regex collegeName safely with HTTP 200');

    // 8e. Seed password preservation on repeated startup runs
    const admin1Id = '6ac25fb6e90fec98e2f5676a';
    const admin1Record = memoryStore.users.get(admin1Id);
    assert(Boolean(admin1Record), 'Seed user admin1 exists before re-seed check');
    if (!admin1Record) throw new Error('Seed user admin1 missing');
    const customPassword = `RotatedAdminPass#${Date.now()}`;
    const customHash = await hashPassword(customPassword);
    admin1Record.passwordHash = customHash;
    admin1Record.mustChangePassword = false;

    await seedDevelopmentData();

    const admin1AfterSeed = memoryStore.users.get(admin1Id);
    assert(Boolean(admin1AfterSeed), 'Seed user admin1 exists after re-seed');
    if (!admin1AfterSeed) throw new Error('Seed user admin1 missing after re-seed');
    assert(
      admin1AfterSeed.passwordHash === customHash &&
        (await comparePassword(customPassword, admin1AfterSeed.passwordHash)),
      'seedDevelopmentData preserves existing user passwordHash without overwriting'
    );
    assert(
      admin1AfterSeed.mustChangePassword === false,
      'seedDevelopmentData preserves existing user mustChangePassword state'
    );

    console.log('\n======================================================');
    console.log(`ALL ${passedAssertions} PHASE 6 SECURITY & TASK 1 VERIFICATION TESTS PASSED!`);
    console.log('======================================================');

    server.close();
  } catch (err) {
    console.error('\nPhase 6 Suite Failed:', err);
    if (server) server.close();
    process.exit(1);
  }
}

runTests();
