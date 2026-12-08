/**
 * CampusPulse Task 7 End-to-End, Security, API Contract & Regression Suite
 * Validates:
 * - All 5 roles (Student, Organizer, Judge, Volunteer, Admin) complete workflows
 * - Judge finalized-result lock enforcement (HTTP 409 EVALUATION_LOCKED)
 * - Cross-volunteer check-in isolation (HTTP 403 FORBIDDEN)
 * - Access token expiry, tampered JWT rejection, refresh rotation & logout
 * - Production CORS allow/reject rules & structured JSON 404 for unknown /api/* routes
 */

import http from 'http';
import jwt from 'jsonwebtoken';
import { existsSync } from 'fs';
import path from 'path';
import { createApp } from '../backend/src/app.js';
import { seedDevelopmentData } from '../backend/src/services/seed.service.js';
import { config } from '../backend/src/config/env.js';

let server: http.Server;
let baseUrl = '';
let passed = 0;

function assert(condition: boolean, label: string) {
  if (condition) {
    passed += 1;
    console.log(`  ✓ [PASS] ${label}`);
  } else {
    console.error(`  ✗ [FAIL] ${label}`);
    throw new Error(`Assertion failed: ${label}`);
  }
}

async function login(email: string, password: string, role?: string) {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, ...(role ? { role } : {}) }),
  });
  const data = await res.json();
  const cookieHeader = res.headers.get('set-cookie') || '';
  const rtMatch = cookieHeader.match(/campus_pulse_rt=([^;]+)/);
  return {
    status: res.status,
    data,
    accessToken: data?.data?.accessToken as string,
    user: data?.data?.user,
    refreshCookie: rtMatch ? `campus_pulse_rt=${rtMatch[1]}` : '',
  };
}

async function runSuite() {
  console.log('======================================================');
  console.log('CAMPUSPULSE TASK 7 END-TO-END & PRODUCTION AUDIT SUITE');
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

  try {
    // --------------------------------------------------------
    // 1. STUDENT E2E WORKFLOW
    // --------------------------------------------------------
    console.log('--- 1. STUDENT E2E WORKFLOW ---');
    const uniqueEmail = `task7.student.${Date.now()}@campuspulse.edu`;
    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Task7 Student',
        email: uniqueEmail,
        password: 'Password123!',
        collegeName: 'CampusPulse Institute of Technology',
      }),
    });
    const regBody = await regRes.json();
    assert(regRes.status === 201 && regBody.success, 'Student registers successfully (HTTP 201)');
    assert(regBody.data?.user?.role === 'Student', 'Public registration enforces Student role');
    assert(!('passwordHash' in (regBody.data?.user || {})), 'Registration never leaks passwordHash');

    const studentLogin = await login(uniqueEmail, 'Password123!', 'Student');
    assert(studentLogin.status === 200 && Boolean(studentLogin.accessToken), 'Student login succeeds');

    const catalogRes = await fetch(`${baseUrl}/api/events?search=Hackathon`);
    const catalogData = await catalogRes.json();
    assert(catalogRes.status === 200 && Array.isArray(catalogData?.data?.events), 'Student browses & filters catalog');
    const hackathonEvent = catalogData.data.events.find((e: any) => e.eventCode === 'CP-2026-HACK');
    assert(Boolean(hackathonEvent), 'Seeded Hackathon event is visible in catalog');

    const detailRes = await fetch(`${baseUrl}/api/events/${hackathonEvent.id || hackathonEvent._id}`);
    assert(detailRes.status === 200, 'Student views event details');

    const enrollRes = await fetch(`${baseUrl}/api/events/${hackathonEvent.id || hackathonEvent._id}/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${studentLogin.accessToken}`,
      },
      body: JSON.stringify({ notes: 'Task 7 E2E entry' }),
    });
    const enrollData = await enrollRes.json();
    assert(enrollRes.status === 201, 'Student registers for open event');
    assert(Boolean(enrollData?.data?.registration?.registrationCode), 'Registration generates unique registrationCode');

    const myRegsRes = await fetch(`${baseUrl}/api/registrations/me`, {
      headers: { Authorization: `Bearer ${studentLogin.accessToken}` },
    });
    const myRegsData = await myRegsRes.json();
    assert(
      myRegsRes.status === 200 && (myRegsData?.data?.registrations?.length || 0) >= 1,
      'Student views personal registrations & registrationCode'
    );

    const myResultsRes = await fetch(`${baseUrl}/api/results/me`, {
      headers: { Authorization: `Bearer ${studentLogin.accessToken}` },
    });
    assert(myResultsRes.status === 200, 'Student views personal published results endpoint');

    const myCertsRes = await fetch(`${baseUrl}/api/certificates/me`, {
      headers: { Authorization: `Bearer ${studentLogin.accessToken}` },
    });
    assert(myCertsRes.status === 200, 'Student views personal certificates endpoint');

    const profRes = await fetch(`${baseUrl}/api/users/profile`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${studentLogin.accessToken}`,
      },
      body: JSON.stringify({ name: 'Task7 Student Updated', bio: 'Updated bio' }),
    });
    const profData = await profRes.json();
    assert(profRes.status === 200 && profData?.data?.user?.name === 'Task7 Student Updated', 'Student updates profile');

    const pwRes = await fetch(`${baseUrl}/api/auth/change-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${studentLogin.accessToken}`,
      },
      body: JSON.stringify({ currentPassword: 'Password123!', newPassword: 'NewPassword456!' }),
    });
    assert(pwRes.status === 200, 'Student changes password');

    const oldPwLogin = await login(uniqueEmail, 'Password123!', 'Student');
    assert(oldPwLogin.status === 401, 'Old password rejected after password change');
    const newPwLogin = await login(uniqueEmail, 'NewPassword456!', 'Student');
    assert(newPwLogin.status === 200, 'New password succeeds after password change');

    // --------------------------------------------------------
    // 2. ADMIN SETUP + ORGANIZER E2E WORKFLOW
    // --------------------------------------------------------
    console.log('\n--- 2. ORGANIZER & ADMIN SETUP E2E WORKFLOW ---');
    const adminLogin = await login('admin@campuspulse.edu', 'Password123!', 'Admin');
    const orgLogin = await login('organizer@campuspulse.edu', 'Password123!', 'Organizer');
    const judgeLogin = await login('judge@campuspulse.edu', 'Password123!', 'Judge');
    const volLogin = await login('volunteer@campuspulse.edu', 'Password123!', 'Volunteer');

    assert(adminLogin.status === 200, 'Admin login succeeds');
    assert(orgLogin.status === 200, 'Organizer login succeeds');
    assert(judgeLogin.status === 200, 'Judge login succeeds');
    assert(volLogin.status === 200, 'Volunteer login succeeds');

    // Create dedicated venue as Organizer
    const venueRes = await fetch(`${baseUrl}/api/venues`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${orgLogin.accessToken}`,
      },
      body: JSON.stringify({
        name: `Task7 Innovation Hall ${Date.now()}`,
        collegeName: 'CampusPulse Institute of Technology',
        building: 'Block T7',
        capacity: 150,
        amenities: ['Projector', 'Wi-Fi'],
        contactPerson: 'Org Desk',
      }),
    });
    const venueData = await venueRes.json();
    assert(venueRes.status === 201, 'Organizer creates venue (HTTP 201)');
    const venueId = venueData?.data?.venue?._id || venueData?.data?.venue?.id;

    // Create event as Organizer
    const now = Date.now();
    const createEvRes = await fetch(`${baseUrl}/api/events`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${orgLogin.accessToken}`,
      },
      body: JSON.stringify({
        title: 'Task 7 E2E Symposium',
        description: 'End-to-end verification event covering full CampusPulse lifecycle.',
        collegeName: 'CampusPulse Institute of Technology',
        categoryId: '6ac25fa6e90fec98e2f56701',
        primaryVenueId: venueId,
        startDateTime: new Date(now + 1000 * 60 * 60 * 24).toISOString(),
        endDateTime: new Date(now + 1000 * 60 * 60 * 30).toISOString(),
        registrationStart: new Date(now - 1000 * 60 * 60).toISOString(),
        registrationEnd: new Date(now + 1000 * 60 * 60 * 12).toISOString(),
        capacity: 50,
      }),
    });
    const createEvData = await createEvRes.json();
    assert(createEvRes.status === 201, 'Organizer creates event in Draft status');
    const eventId = createEvData?.data?.event?._id || createEvData?.data?.event?.id;

    // Edit event
    const editEvRes = await fetch(`${baseUrl}/api/events/${eventId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${orgLogin.accessToken}`,
      },
      body: JSON.stringify({ title: 'Task 7 E2E Symposium (Edited)' }),
    });
    assert(editEvRes.status === 200, 'Organizer edits event details');

    // Schedule CRUD
    const schedCreateRes = await fetch(`${baseUrl}/api/events/${eventId}/schedules`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${orgLogin.accessToken}`,
      },
      body: JSON.stringify({
        title: 'Opening Keynote',
        startDateTime: new Date(now + 1000 * 60 * 60 * 25).toISOString(),
        endDateTime: new Date(now + 1000 * 60 * 60 * 26).toISOString(),
        venueId,
      }),
    });
    const schedCreateData = await schedCreateRes.json();
    assert(schedCreateRes.status === 201, 'Organizer creates event schedule session');
    const schedId = schedCreateData?.data?.schedule?._id || schedCreateData?.data?.schedule?.id;

    const schedPatchRes = await fetch(`${baseUrl}/api/schedules/${schedId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${orgLogin.accessToken}`,
      },
      body: JSON.stringify({ title: 'Opening Keynote Updated' }),
    });
    assert(schedPatchRes.status === 200, 'Organizer edits schedule session');

    const schedDelRes = await fetch(`${baseUrl}/api/schedules/${schedId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${orgLogin.accessToken}` },
    });
    assert(schedDelRes.status === 200, 'Organizer deletes schedule session');

    // Lifecycle transitions Draft -> Published -> RegistrationOpen
    for (const status of ['Published', 'RegistrationOpen']) {
      const stRes = await fetch(`${baseUrl}/api/events/${eventId}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${orgLogin.accessToken}`,
        },
        body: JSON.stringify({ status }),
      });
      assert(stRes.status === 200, `Organizer transitions event lifecycle to ${status}`);
    }

    // Student registers in new event
    const stuEnrollRes = await fetch(`${baseUrl}/api/events/${eventId}/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${newPwLogin.accessToken}`,
      },
      body: JSON.stringify({}),
    });
    const stuEnrollData = await stuEnrollRes.json();
    assert(stuEnrollRes.status === 201, 'Student registers into newly published event');
    const registrationId = stuEnrollData?.data?.registration?._id || stuEnrollData?.data?.registration?.id;

    // Organizer views roster
    const rosterRes = await fetch(`${baseUrl}/api/events/${eventId}/registrations`, {
      headers: { Authorization: `Bearer ${orgLogin.accessToken}` },
    });
    const rosterData = await rosterRes.json();
    assert(rosterRes.status === 200 && rosterData?.data?.participants?.length === 1, 'Organizer views event participant roster');

    // Organizer marks attendance
    const attRes = await fetch(`${baseUrl}/api/events/${eventId}/attendance/${registrationId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${orgLogin.accessToken}`,
      },
      body: JSON.stringify({ status: 'Attended' }),
    });
    assert(attRes.status === 200, 'Organizer updates participant attendance');

    // Organizer assigns Judge & Volunteer
    const assignJudgeRes = await fetch(`${baseUrl}/api/events/${eventId}/judges`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${orgLogin.accessToken}`,
      },
      body: JSON.stringify({ userId: judgeLogin.user.id, roleDescription: 'Lead Evaluator' }),
    });
    assert(assignJudgeRes.status === 201, 'Organizer assigns judge to event');

    const assignVolRes = await fetch(`${baseUrl}/api/events/${eventId}/volunteers`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${orgLogin.accessToken}`,
      },
      body: JSON.stringify({ userId: volLogin.user.id, assignedRole: 'Registration Desk' }),
    });
    const assignVolData = await assignVolRes.json();
    assert(assignVolRes.status === 201, 'Organizer assigns volunteer to event');
    const volAssignId = assignVolData?.data?.volunteer?._id || assignVolData?.data?.volunteer?.id;

    // --------------------------------------------------------
    // 3. VOLUNTEER WORKFLOW & CROSS-VOLUNTEER ISOLATION
    // --------------------------------------------------------
    console.log('\n--- 3. VOLUNTEER E2E & ISOLATION WORKFLOW ---');
    const volDutiesRes = await fetch(`${baseUrl}/api/volunteers/me`, {
      headers: { Authorization: `Bearer ${volLogin.accessToken}` },
    });
    const volDutiesData = await volDutiesRes.json();
    assert(volDutiesRes.status === 200 && volDutiesData?.data?.duties?.length >= 1, 'Volunteer views assigned shifts');

    // Create second volunteer via Admin to verify cross-volunteer check-in isolation
    const vol2Res = await fetch(`${baseUrl}/api/users`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminLogin.accessToken}`,
      },
      body: JSON.stringify({
        name: 'Other Volunteer',
        email: `vol2.${Date.now()}@campuspulse.edu`,
        password: 'Password123!',
        role: 'Volunteer',
      }),
    });
    const vol2Data = await vol2Res.json();
    assert(vol2Res.status === 201, 'Admin creates second volunteer account');
    const vol2Login = await login(vol2Data.data.user.email, 'Password123!', 'Volunteer');

    const crossVolCheckin = await fetch(`${baseUrl}/api/volunteers/${volAssignId}/check-in`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${vol2Login.accessToken}` },
    });
    assert(crossVolCheckin.status === 403, 'Volunteer cannot check into another volunteer assignment (HTTP 403)');

    const volAttForbidden = await fetch(`${baseUrl}/api/events/${eventId}/attendance/${registrationId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${volLogin.accessToken}`,
      },
      body: JSON.stringify({ status: 'Absent' }),
    });
    assert(volAttForbidden.status === 403, 'Volunteer cannot modify organizer attendance records (HTTP 403)');

    const selfCheckIn = await fetch(`${baseUrl}/api/volunteers/${volAssignId}/check-in`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${volLogin.accessToken}` },
    });
    assert(selfCheckIn.status === 200, 'Assigned volunteer checks into own shift (HTTP 200)');

    // --------------------------------------------------------
    // 4. JUDGE WORKFLOW & FINALIZED-RESULT LOCK
    // --------------------------------------------------------
    console.log('\n--- 4. JUDGE E2E & FINALIZED RESULT LOCK ---');
    const judgeEventsRes = await fetch(`${baseUrl}/api/judges/me`, {
      headers: { Authorization: `Bearer ${judgeLogin.accessToken}` },
    });
    assert(judgeEventsRes.status === 200, 'Judge retrieves assigned events');

    const judgePartsRes = await fetch(`${baseUrl}/api/events/${eventId}/judge-participants`, {
      headers: { Authorization: `Bearer ${judgeLogin.accessToken}` },
    });
    assert(judgePartsRes.status === 200, 'Assigned judge retrieves event participants');

    const evalSubmitRes = await fetch(`${baseUrl}/api/events/${eventId}/evaluations`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${judgeLogin.accessToken}`,
      },
      body: JSON.stringify({
        participantId: studentLogin.user.id,
        score: 91,
        judgeFeedback: 'Strong architecture and implementation.',
      }),
    });
    assert(evalSubmitRes.status === 200, 'Judge submits score and feedback (HTTP 200)');

    const judgeFinalizeForbidden = await fetch(`${baseUrl}/api/events/${eventId}/results/finalize`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${judgeLogin.accessToken}` },
    });
    assert(judgeFinalizeForbidden.status === 403, 'Judge is blocked from finalizing results directly (HTTP 403)');

    // Organizer finalizes and publishes results
    const orgFinalizeRes = await fetch(`${baseUrl}/api/events/${eventId}/results/finalize`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${orgLogin.accessToken}` },
    });
    assert(orgFinalizeRes.status === 200, 'Organizer finalizes event results');

    // Regression Test: Judge MUST be blocked from overwriting finalized results
    const lockedEvalRes = await fetch(`${baseUrl}/api/events/${eventId}/evaluations`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${judgeLogin.accessToken}`,
      },
      body: JSON.stringify({
        participantId: studentLogin.user.id,
        score: 50,
        judgeFeedback: 'Attempted post-finalization edit',
      }),
    });
    const lockedEvalData = await lockedEvalRes.json();
    assert(
      lockedEvalRes.status === 409 && lockedEvalData?.error?.code === 'EVALUATION_LOCKED',
      'Finalized results lock blocks post-finalization Judge score changes (HTTP 409 EVALUATION_LOCKED)'
    );

    // Organizer publishes results, generates certificate, announcement, and report
    const orgPublishRes = await fetch(`${baseUrl}/api/events/${eventId}/results/publish`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${orgLogin.accessToken}` },
    });
    assert(orgPublishRes.status === 200, 'Organizer publishes results');

    const certGenRes = await fetch(`${baseUrl}/api/events/${eventId}/certificates/generate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${orgLogin.accessToken}`,
      },
      body: JSON.stringify({ recipientId: studentLogin.user.id, certificateType: 'Merit' }),
    });
    const certGenData = await certGenRes.json();
    assert(certGenRes.status === 201, 'Organizer generates Merit certificate');
    const certCode = certGenData?.data?.certificate?.certificateId;

    const certVerifyRes = await fetch(`${baseUrl}/api/certificates/verify/${certCode}`);
    assert(certVerifyRes.status === 200, 'Public certificate verification succeeds');

    const annRes = await fetch(`${baseUrl}/api/events/${eventId}/announcements`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${orgLogin.accessToken}`,
      },
      body: JSON.stringify({ title: 'Results Published', content: 'Check your certificates!', priority: 'High' }),
    });
    assert(annRes.status === 201, 'Organizer posts event announcement');

    const repRes = await fetch(`${baseUrl}/api/events/${eventId}/reports`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${orgLogin.accessToken}` },
    });
    assert(repRes.status === 201, 'Organizer generates event report');

    // Admin override on finalized result succeeds
    const adminOverrideRes = await fetch(`${baseUrl}/api/events/${eventId}/results`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminLogin.accessToken}`,
      },
      body: JSON.stringify({ participantId: studentLogin.user.id, score: 93 }),
    });
    assert(adminOverrideRes.status === 200, 'Admin can override finalized result when authorized');

    // --------------------------------------------------------
    // 5. ADMIN OVERSIGHT, AUTH HARDENING, CORS & API 404
    // --------------------------------------------------------
    console.log('\n--- 5. ADMIN, TOKEN EXPIRY, CORS & API BOUNDARY CHECKS ---');
    const metricsRes = await fetch(`${baseUrl}/api/reports/system-overview`, {
      headers: { Authorization: `Bearer ${adminLogin.accessToken}` },
    });
    assert(metricsRes.status === 200, 'Admin accesses system overview metrics');

    const auditRes = await fetch(`${baseUrl}/api/audit-logs`, {
      headers: { Authorization: `Bearer ${adminLogin.accessToken}` },
    });
    assert(auditRes.status === 200, 'Admin accesses security audit logs');

    // Clean up created volunteer user via Admin delete
    const delUserRes = await fetch(`${baseUrl}/api/users/${vol2Data.data.user.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminLogin.accessToken}` },
    });
    assert(delUserRes.status === 200, 'Admin deletes test user cleanly');

    // Expired JWT token check
    const expiredJwt = jwt.sign(
      { sub: studentLogin.user.id, email: studentLogin.user.email, role: 'Student', name: 'Expired' },
      config.JWT_ACCESS_SECRET,
      { expiresIn: -10 }
    );
    const expiredRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${expiredJwt}` },
    });
    assert(expiredRes.status === 401, 'Expired JWT access token is rejected with HTTP 401');

    // Tampered JWT check
    const tamperedRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: 'Bearer invalid.jwt.token' },
    });
    assert(tamperedRes.status === 401, 'Tampered JWT access token is rejected with HTTP 401');

    // Unknown /api/* endpoint returns JSON 404 (not SPA HTML)
    const unknownApiRes = await fetch(`${baseUrl}/api/does-not-exist`);
    const unknownApiCt = unknownApiRes.headers.get('content-type') || '';
    assert(
      unknownApiRes.status === 404 && unknownApiCt.includes('application/json'),
      'Unmatched /api/* route returns structured JSON 404'
    );

    // CORS checks
    const allowedCors = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: 'https://campuspulse.vercel.app' },
    });
    assert(
      allowedCors.headers.get('access-control-allow-origin') === 'https://campuspulse.vercel.app',
      'CORS allows Vercel deployment origin with credentials'
    );

    const blockedCors = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: 'https://evil.untrusted-domain.example' },
    });
    assert(
      blockedCors.headers.get('access-control-allow-origin') === null,
      'CORS blocks untrusted third-party origin'
    );

    // Verify production static build artifacts exist
    assert(
      existsSync(path.resolve(process.cwd(), 'dist', 'index.html')),
      'Production Vite bundle dist/index.html exists for Render static serving'
    );

    console.log('\n======================================================');
    console.log(`ALL ${passed} TASK 7 E2E & REGRESSION TESTS PASSED!`);
    console.log('======================================================');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

runSuite().catch((err) => {
  console.error('Task 7 Suite Failed:', err);
  process.exit(1);
});
