/**
 * CampusPulse Task 7.1 Production Safety Hardening Regression Suite
 * Validates:
 * - Production MongoDB fail-fast on missing URI or connection failure (with credential sanitization)
 * - Production server startup aborts before listening when DB is unavailable
 * - No production MemoryStore fallback on /api/* or /health (HTTP 503 database: disconnected)
 * - Development/test MemoryStore fallback remains intact
 * - Development seed accounts are never created in production
 * - Existing seed users and passwords are preserved on re-seed
 * - EventCard & EventDetailsModal Register button disabled states across all statuses, dates, and capacity
 */

import http from 'http';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createApp } from '../backend/src/app.js';
import { connectDatabase, isDbConnected } from '../backend/src/config/db.js';
import { seedDevelopmentData } from '../backend/src/services/seed.service.js';
import { memoryStore } from '../backend/src/services/auth.service.js';
import { memoryEvents } from '../backend/src/services/venue.service.js';
import { startServer } from '../server.js';
import { EventCard, EventItem } from '../src/features/events/EventCard.js';
import { EventDetailsModal } from '../src/features/events/EventDetailsModal.js';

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

function makeEvent(overrides: Partial<EventItem> = {}): EventItem {
  const now = Date.now();
  return {
    _id: '6ac25fa6e90fec98e2f56799',
    id: '6ac25fa6e90fec98e2f56799',
    title: 'Sample Event',
    eventCode: 'CP-71-TEST',
    slug: 'sample-event',
    description: 'Test event description',
    collegeName: 'CampusPulse Institute of Technology',
    categoryId: { name: 'Hackathons & Coding' },
    primaryVenueId: { name: 'Main Auditorium', building: 'Block A' },
    startDateTime: new Date(now + 1000 * 60 * 60 * 48).toISOString(),
    endDateTime: new Date(now + 1000 * 60 * 60 * 72).toISOString(),
    registrationStart: new Date(now - 1000 * 60 * 60).toISOString(),
    registrationEnd: new Date(now + 1000 * 60 * 60 * 24).toISOString(),
    capacity: 100,
    registeredCount: 10,
    status: 'RegistrationOpen',
    ...overrides,
  };
}

function isButtonDisabled(html: string, labelPattern: RegExp): boolean {
  const buttonMatches = html.match(/<button\b[^>]*>[\s\S]*?<\/button>/g) || [];
  const target = buttonMatches.find((btn) => labelPattern.test(btn));
  if (!target) {
    throw new Error(`Button matching ${labelPattern} not found in rendered markup`);
  }
  const openTag = target.match(/^<button\b[^>]*>/)?.[0] || '';
  return /\sdisabled(?:=""|="disabled"|(?=\s|>))/i.test(openTag);
}

async function runSuite() {
  console.log('======================================================');
  console.log('CAMPUSPULSE TASK 7.1 PRODUCTION SAFETY REGRESSION SUITE');
  console.log('======================================================\n');

  // --------------------------------------------------------
  // 1. PRODUCTION MONGODB FAIL-FAST & CREDENTIAL SANITIZATION
  // --------------------------------------------------------
  console.log('--- 1. PRODUCTION MONGODB FAIL-FAST ---');
  let threwMissingUri = false;
  try {
    await connectDatabase({
      env: { NODE_ENV: 'production' } as NodeJS.ProcessEnv,
    });
  } catch (err: unknown) {
    threwMissingUri = true;
    const msg = err instanceof Error ? err.message : String(err);
    assert(msg.includes('MONGODB_URI'), 'Production connectDatabase throws clear error when MONGODB_URI missing');
  }
  assert(threwMissingUri, 'Production connectDatabase refuses MemoryStore fallback without MONGODB_URI');

  let threwConnFailure = false;
  try {
    await connectDatabase({
      env: {
        NODE_ENV: 'production',
        MONGODB_URI: 'mongodb+srv://produser:supersecretpw@cluster0.mongodb.net/campuspulse',
      } as NodeJS.ProcessEnv,
      connectFn: async () => {
        throw new Error('connect ECONNREFUSED mongodb+srv://produser:supersecretpw@cluster0.mongodb.net/campuspulse');
      },
    });
  } catch (err: unknown) {
    threwConnFailure = true;
    const msg = err instanceof Error ? err.message : String(err);
    assert(!msg.includes('supersecretpw') && !msg.includes('produser'), 'Production DB error strips credentials from logs/errors');
  }
  assert(threwConnFailure, 'Production connectDatabase throws on MongoDB connection failure');
  assert(!isDbConnected(), 'isDbConnected() remains false after failed connection');

  let threwServerStart = false;
  try {
    await startServer({
      env: {
        NODE_ENV: 'production',
        MONGODB_URI: 'mongodb+srv://produser:supersecretpw@cluster0.mongodb.net/campuspulse',
        JWT_ACCESS_SECRET: 'production_test_secret_not_a_placeholder_98765',
        PORT: '0',
      } as NodeJS.ProcessEnv,
      connectFn: async () => {
        throw new Error('ECONNREFUSED');
      },
    });
  } catch {
    threwServerStart = true;
  }
  assert(threwServerStart, 'Production startServer aborts before listening when MongoDB is unavailable');

  // --------------------------------------------------------
  // 2. NO PRODUCTION MEMORYSTORE FALLBACK VS DEV FALLBACK
  // --------------------------------------------------------
  console.log('\n--- 2. PRODUCTION NO-FALLBACK & DEV FALLBACK GUARD ---');
  const devConnected = await connectDatabase({
    env: { NODE_ENV: 'development' } as NodeJS.ProcessEnv,
  });
  assert(devConnected === false, 'Development connectDatabase allows MemoryStore fallback when MONGODB_URI omitted');

  const app = createApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const port = (server.address() as { port: number }).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  const originalNodeEnv = process.env.NODE_ENV;
  try {
    // Dev/test mode health & API work via MemoryStore
    process.env.NODE_ENV = 'development';
    const devHealthRes = await fetch(`${baseUrl}/health`);
    const devHealthJson = await devHealthRes.json();
    assert(
      devHealthRes.status === 200 && devHealthJson?.data?.database === 'memory-fallback',
      'Development /health reports HTTP 200 database: memory-fallback'
    );

    const devEventsRes = await fetch(`${baseUrl}/api/events`);
    assert(devEventsRes.status === 200, 'Development /api/events functions via MemoryStore');

    // Production mode with disconnected DB MUST fail with 503 and NEVER use MemoryStore
    process.env.NODE_ENV = 'production';
    const prodHealthRes = await fetch(`${baseUrl}/health`);
    const prodHealthJson = await prodHealthRes.json();
    assert(
      prodHealthRes.status === 503 && prodHealthJson?.data?.database === 'disconnected',
      'Production /health reports HTTP 503 database: disconnected (no memory-fallback)'
    );

    const prodApiHealthRes = await fetch(`${baseUrl}/api/health`);
    const prodApiHealthJson = await prodApiHealthRes.json();
    assert(
      prodApiHealthRes.status === 503 && prodApiHealthJson?.data?.database === 'disconnected',
      'Production /api/health reports HTTP 503 database: disconnected'
    );

    const prodEventsRes = await fetch(`${baseUrl}/api/events`);
    const prodEventsJson = await prodEventsRes.json();
    assert(
      prodEventsRes.status === 503 && prodEventsJson?.error?.code === 'DATABASE_UNAVAILABLE',
      'Production /api/events rejects MemoryStore fallback with HTTP 503 DATABASE_UNAVAILABLE'
    );
  } finally {
    process.env.NODE_ENV = originalNodeEnv;
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }

  // --------------------------------------------------------
  // 3. PRODUCTION SEED SAFETY & PASSWORD PRESERVATION
  // --------------------------------------------------------
  console.log('\n--- 3. PRODUCTION SEED SAFETY ---');
  memoryStore.users.clear();
  memoryEvents.clear();

  await seedDevelopmentData({ NODE_ENV: 'production' } as NodeJS.ProcessEnv);
  assert(memoryStore.users.size === 0, 'Production seedDevelopmentData creates ZERO demo user accounts');
  assert(memoryEvents.size === 0, 'Production seedDevelopmentData creates ZERO demo events');

  await seedDevelopmentData({ NODE_ENV: 'development' } as NodeJS.ProcessEnv);
  assert(memoryStore.users.size > 0, 'Development seedDevelopmentData populates demo accounts');

  const admin1 = memoryStore.users.get('6ac25fb6e90fec98e2f5676a');
  assert(Boolean(admin1), 'Dev seed creates admin1 user');
  if (admin1) {
    admin1.passwordHash = 'custom_rotated_hash_marker';
    admin1.mustChangePassword = false;
  }
  await seedDevelopmentData({ NODE_ENV: 'development' } as NodeJS.ProcessEnv);
  const admin1After = memoryStore.users.get('6ac25fb6e90fec98e2f5676a');
  assert(
    admin1After?.passwordHash === 'custom_rotated_hash_marker' && admin1After?.mustChangePassword === false,
    'Re-seeding preserves existing user passwordHash and mustChangePassword state'
  );

  // --------------------------------------------------------
  // 4. REGISTER BUTTON STATE ACROSS EVENT STATUSES & DATES
  // --------------------------------------------------------
  console.log('\n--- 4. REGISTER BUTTON STATE & DATE CONSTRAINTS ---');
  const openHtmlCard = renderToStaticMarkup(
    <EventCard
      event={makeEvent({ status: 'RegistrationOpen' })}
      onViewDetails={() => {}}
      onRegisterClick={() => {}}
    />
  );
  assert(!isButtonDisabled(openHtmlCard, /Register/), 'EventCard Register button is ENABLED for RegistrationOpen within dates');

  const openHtmlModal = renderToStaticMarkup(
    <EventDetailsModal
      event={makeEvent({ status: 'RegistrationOpen' })}
      isOpen={true}
      onClose={() => {}}
      onRegisterClick={() => {}}
    />
  );
  assert(!isButtonDisabled(openHtmlModal, /Register Now/), 'EventDetailsModal Register Now button is ENABLED for RegistrationOpen within dates');

  const disallowedStatuses = [
    'Draft',
    'Published',
    'RegistrationClosed',
    'EventUpcoming',
    'EventOngoing',
    'EventCompleted',
    'ResultsPublished',
    'CertificatesGenerated',
    'Archived',
    'Cancelled',
  ];

  for (const status of disallowedStatuses) {
    const cardHtml = renderToStaticMarkup(
      <EventCard
        event={makeEvent({ status })}
        onViewDetails={() => {}}
        onRegisterClick={() => {}}
      />
    );
    assert(
      isButtonDisabled(cardHtml, /Register|Registration Closed|Opens Soon|Cancelled|Sold Out/),
      `EventCard disables registration for status "${status}"`
    );

    const modalHtml = renderToStaticMarkup(
      <EventDetailsModal
        event={makeEvent({ status })}
        isOpen={true}
        onClose={() => {}}
        onRegisterClick={() => {}}
      />
    );
    assert(
      isButtonDisabled(modalHtml, /Register|Registration Closed|Cancelled|Capacity Reached|Window Closed|Opens Soon/),
      `EventDetailsModal disables registration for status "${status}"`
    );
  }

  // Date restriction checks even when status is RegistrationOpen
  const futureStart = new Date(Date.now() + 1000 * 60 * 60 * 24).toISOString();
  const futureEnd = new Date(Date.now() + 1000 * 60 * 60 * 48).toISOString();
  const futureCard = renderToStaticMarkup(
    <EventCard
      event={makeEvent({ status: 'RegistrationOpen', registrationStart: futureStart, registrationEnd: futureEnd })}
      onViewDetails={() => {}}
      onRegisterClick={() => {}}
    />
  );
  assert(
    isButtonDisabled(futureCard, /Opens Soon|Registration|Register/),
    'EventCard disables registration before registrationStart even if status is RegistrationOpen'
  );

  const pastStart = new Date(Date.now() - 1000 * 60 * 60 * 48).toISOString();
  const pastEnd = new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString();
  const pastModal = renderToStaticMarkup(
    <EventDetailsModal
      event={makeEvent({ status: 'RegistrationOpen', registrationStart: pastStart, registrationEnd: pastEnd })}
      isOpen={true}
      onClose={() => {}}
      onRegisterClick={() => {}}
    />
  );
  assert(
    isButtonDisabled(pastModal, /Window Closed|Registration|Register/),
    'EventDetailsModal disables registration after registrationEnd even if status is RegistrationOpen'
  );

  const fullCard = renderToStaticMarkup(
    <EventCard
      event={makeEvent({ status: 'RegistrationOpen', capacity: 50, registeredCount: 50 })}
      onViewDetails={() => {}}
      onRegisterClick={() => {}}
    />
  );
  assert(isButtonDisabled(fullCard, /Sold Out/), 'EventCard disables registration when event is full');

  console.log('\n======================================================');
  console.log(`ALL ${passed} TASK 7.1 SAFETY REGRESSION TESTS PASSED!`);
  console.log('======================================================');
}

runSuite().catch((err) => {
  console.error('Task 7.1 Suite Failed:', err);
  process.exit(1);
});
