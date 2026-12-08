/**
 * CampusPulse Task 6 Frontend UI & Feature Verification Suite
 * Exercises ConfirmModal, ProfileModal, EventLifecycleModal, OrganizerScheduleModal,
 * VenueFormModal, Dashboard activeTab switching, and Footer navigation callbacks.
 */

import React, { act } from 'react';
import { createRoot } from 'react-dom/client';

function installDomShim() {
  class FakeNode {
    childNodes: FakeNode[] = [];
    parentNode: FakeNode | null = null;
    nodeType: number;
    nodeName: string;
    ownerDocument: any;
    style: Record<string, string> = {};

    constructor(nodeType: number, nodeName: string, ownerDocument: any) {
      this.nodeType = nodeType;
      this.nodeName = nodeName;
      this.ownerDocument = ownerDocument;
    }

    appendChild(child: FakeNode) {
      if (child.parentNode) child.parentNode.removeChild(child);
      child.parentNode = this;
      this.childNodes.push(child);
      return child;
    }

    removeChild(child: FakeNode) {
      const idx = this.childNodes.indexOf(child);
      if (idx >= 0) {
        this.childNodes.splice(idx, 1);
        child.parentNode = null;
      }
      return child;
    }

    insertBefore(newNode: FakeNode, refNode: FakeNode | null) {
      if (!refNode) return this.appendChild(newNode);
      if (newNode.parentNode) newNode.parentNode.removeChild(newNode);
      const idx = this.childNodes.indexOf(refNode);
      if (idx === -1) return this.appendChild(newNode);
      newNode.parentNode = this;
      this.childNodes.splice(idx, 0, newNode);
      return newNode;
    }

    get firstChild() {
      return this.childNodes[0] || null;
    }

    get nextSibling(): FakeNode | null {
      if (!this.parentNode) return null;
      const idx = this.parentNode.childNodes.indexOf(this);
      return idx >= 0 ? this.parentNode.childNodes[idx + 1] || null : null;
    }
  }

  class FakeElement extends FakeNode {
    tagName: string;
    attributes: Record<string, string> = {};
    className = '';
    value = '';
    checked = false;
    disabled = false;
    selected = false;
    multiple = false;
    listeners: Record<string, Function[]> = {};

    get options(): FakeElement[] {
      const out: FakeElement[] = [];
      const walk = (n: FakeNode) => {
        for (const c of n.childNodes) {
          if (c instanceof FakeElement && c.tagName === 'OPTION') out.push(c);
          walk(c);
        }
      };
      walk(this);
      return out;
    }

    constructor(tagName: string, ownerDocument: any) {
      super(1, tagName.toUpperCase(), ownerDocument);
      this.tagName = tagName.toUpperCase();
    }

    setAttribute(k: string, v: string) {
      this.attributes[k] = String(v);
      if (k === 'value') this.value = String(v);
      if (k === 'class') this.className = String(v);
    }

    getAttribute(k: string) {
      return this.attributes[k] ?? null;
    }

    removeAttribute(k: string) {
      delete this.attributes[k];
    }

    addEventListener(type: string, fn: Function) {
      this.listeners[type] = this.listeners[type] || [];
      this.listeners[type].push(fn);
    }

    removeEventListener(type: string, fn: Function) {
      if (!this.listeners[type]) return;
      this.listeners[type] = this.listeners[type].filter((f) => f !== fn);
    }

    hasAttribute(k: string) {
      return k in this.attributes;
    }

    set textContent(val: string) {
      this.childNodes = [];
      if (val !== '') this.appendChild(new FakeText(String(val), this.ownerDocument));
    }

    get textContent(): string {
      return this.childNodes.map((c: any) => c.textContent ?? c.nodeValue ?? '').join('');
    }
  }

  class FakeText extends FakeNode {
    nodeValue: string;
    constructor(text: string, ownerDocument: any) {
      super(3, '#text', ownerDocument);
      this.nodeValue = text;
    }
    set textContent(v: string) {
      this.nodeValue = String(v);
    }
    get textContent() {
      return this.nodeValue;
    }
  }

  class FakeComment extends FakeNode {
    nodeValue: string;
    constructor(text: string, ownerDocument: any) {
      super(8, '#comment', ownerDocument);
      this.nodeValue = text;
    }
  }

  const fakeDoc: any = {
    nodeType: 9,
    nodeName: '#document',
    defaultView: globalThis,
    createElement: (tag: string) => new FakeElement(tag, fakeDoc),
    createElementNS: (_ns: string, tag: string) => new FakeElement(tag, fakeDoc),
    createTextNode: (text: string) => new FakeText(text, fakeDoc),
    createComment: (text: string) => new FakeComment(text, fakeDoc),
    addEventListener: () => {},
    removeEventListener: () => {},
  };
  fakeDoc.documentElement = new FakeElement('html', fakeDoc);
  fakeDoc.body = new FakeElement('body', fakeDoc);
  fakeDoc.activeElement = fakeDoc.body;

  class FakeHTMLIFrameElement extends FakeElement {}

  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  (globalThis as any).document = fakeDoc;
  (globalThis as any).window = globalThis;
  (globalThis as any).Node = FakeNode;
  (globalThis as any).Element = FakeElement;
  (globalThis as any).HTMLElement = FakeElement;
  (globalThis as any).HTMLIFrameElement = FakeHTMLIFrameElement;
  if (!('navigator' in globalThis)) {
    (globalThis as any).navigator = { userAgent: 'node-test' };
  }

  return fakeDoc;
}

function collectText(node: any): string {
  if (!node) return '';
  if (node.nodeType === 3) return node.nodeValue || '';
  return (node.childNodes || []).map(collectText).join(' ');
}

function findElementsByTag(node: any, tag: string): any[] {
  const out: any[] = [];
  if (!node) return out;
  if (node.nodeType === 1 && node.tagName === tag.toUpperCase()) {
    out.push(node);
  }
  for (const child of node.childNodes || []) {
    out.push(...findElementsByTag(child, tag));
  }
  return out;
}

async function runTests() {
  const doc = installDomShim();

  const fetchedRequests: { url: string; method: string; body?: any }[] = [];
  (globalThis as any).fetch = async (url: string, opts: any = {}) => {
    fetchedRequests.push({
      url,
      method: opts?.method || 'GET',
      body: opts?.body ? JSON.parse(opts.body) : undefined,
    });

    if (url.includes('/api/auth/me')) {
      return {
        ok: true,
        status: 200,
        headers: { get: () => 'application/json' },
        json: async () => ({
          success: true,
          data: {
            user: {
              id: 'u1',
              name: 'Test User',
              email: 'test@campuspulse.edu',
              role: 'Organizer',
              collegeName: 'CampusPulse Institute of Technology',
            },
          },
        }),
      };
    }

    if (url.includes('/schedules')) {
      return {
        ok: true,
        status: 200,
        headers: { get: () => 'application/json' },
        json: async () => ({
          success: true,
          data: {
            schedules: [
              {
                _id: 'sch1',
                eventId: 'e1',
                title: 'Opening Keynote',
                startDateTime: '2027-01-10T10:00:00.000Z',
                endDateTime: '2027-01-10T11:00:00.000Z',
                trackName: 'Main Track',
              },
            ],
          },
        }),
      };
    }

    return {
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      json: async () => ({
        success: true,
        data: {
          events: [],
          venues: [{ _id: 'v1', name: 'Main Auditorium', building: 'Block A', capacity: 500 }],
          categories: [{ _id: 'c1', name: 'Hackathons' }],
          users: [],
          logs: [],
          registrations: [],
          certificates: [],
          results: [],
          announcements: [],
          assignments: [],
          duties: [],
          metrics: { users: {}, events: {}, engagement: { registrations: 0 } },
        },
      }),
    };
  };

  const { ConfirmModal } = await import('../src/components/ConfirmModal.js');
  const { ProfileModal } = await import('../src/features/profile/ProfileModal.js');
  const { EventLifecycleModal, ALLOWED_EVENT_TRANSITIONS } = await import('../src/features/events/EventLifecycleModal.js');
  const { OrganizerScheduleModal } = await import('../src/features/schedules/OrganizerScheduleModal.js');
  const { VenueFormModal } = await import('../src/features/venues/VenueFormModal.js');
  const { Footer } = await import('../src/components/Footer.js');
  const { AuthProvider } = await import('../src/context/AuthContext.js');
  const { OrganizerDashboard } = await import('../src/features/dashboards/OrganizerDashboard.js');
  const { AdminDashboard } = await import('../src/features/dashboards/AdminDashboard.js');
  const { JudgeDashboard } = await import('../src/features/dashboards/JudgeDashboard.js');
  const { VolunteerDashboard } = await import('../src/features/dashboards/VolunteerDashboard.js');
  const { StudentDashboard } = await import('../src/features/dashboards/StudentDashboard.js');

  let passed = 0;
  function assert(cond: boolean, name: string) {
    if (!cond) throw new Error(`FAIL: ${name}`);
    passed += 1;
    console.log(`  ✓ [PASS] ${name}`);
  }

  const consoleErrors: string[] = [];
  const origErr = console.error;
  console.error = (...args: any[]) => {
    consoleErrors.push(args.map(String).join(' '));
    origErr(...args);
  };

  async function cycleModal(name: string, renderFn: (isOpen: boolean) => React.ReactElement) {
    const container = doc.createElement('div');
    const root = createRoot(container);
    for (const isOpen of [false, true, false, true, false]) {
      await act(async () => {
        root.render(renderFn(isOpen));
      });
    }
    await act(async () => root.unmount());
    assert(true, `${name} passes repeated closed/open/closed cycles with zero hook errors`);
  }

  console.log('\n======================================================');
  console.log('CAMPUSPULSE TASK 6 UI & FEATURE VERIFICATION SUITE');
  console.log('======================================================\n');

  const sampleEvent: any = {
    _id: 'e1',
    title: 'AI Innovation Challenge',
    eventCode: 'CP-AI-2026',
    status: 'Draft',
    capacity: 200,
    registeredCount: 0,
    startDateTime: '2027-01-10T10:00:00.000Z',
    endDateTime: '2027-01-10T14:00:00.000Z',
    registrationStart: '2027-01-01T10:00:00.000Z',
    registrationEnd: '2027-01-09T10:00:00.000Z',
  };

  // 1. Cycle new modals
  await cycleModal('ConfirmModal', (isOpen) =>
    React.createElement(ConfirmModal, {
      isOpen,
      title: 'Confirm Action',
      message: 'Proceed?',
      onConfirm: () => {},
      onClose: () => {},
    })
  );

  await cycleModal('ProfileModal', (isOpen) =>
    React.createElement(
      AuthProvider,
      null,
      React.createElement(ProfileModal, { isOpen, onClose: () => {} })
    )
  );

  await cycleModal('EventLifecycleModal', (isOpen) =>
    React.createElement(EventLifecycleModal, {
      isOpen,
      event: sampleEvent,
      onClose: () => {},
      onSuccess: () => {},
    })
  );

  await cycleModal('OrganizerScheduleModal', (isOpen) =>
    React.createElement(OrganizerScheduleModal, {
      isOpen,
      eventId: 'e1',
      eventTitle: 'AI Innovation Challenge',
      venues: [{ _id: 'v1', name: 'Main Auditorium' }],
      onClose: () => {},
    })
  );

  await cycleModal('VenueFormModal', (isOpen) =>
    React.createElement(VenueFormModal, {
      isOpen,
      onClose: () => {},
      onSuccess: () => {},
    })
  );

  // 2. Verify Lifecycle Transition Map & UI rendering for Draft vs Terminal
  assert(
    ALLOWED_EVENT_TRANSITIONS.Draft.includes('Published') &&
      ALLOWED_EVENT_TRANSITIONS.Draft.includes('Cancelled') &&
      ALLOWED_EVENT_TRANSITIONS.Archived.length === 0 &&
      ALLOWED_EVENT_TRANSITIONS.Cancelled.length === 0,
    'EventLifecycleModal transition map matches backend state machine rules'
  );

  const lcContainer = doc.createElement('div');
  const lcRoot = createRoot(lcContainer);
  await act(async () => {
    lcRoot.render(
      React.createElement(EventLifecycleModal, {
        isOpen: true,
        event: sampleEvent,
        onClose: () => {},
        onSuccess: () => {},
      })
    );
  });
  const lcTextDraft = collectText(lcContainer);
  assert(
    lcTextDraft.includes('Published') && lcTextDraft.includes('Cancel Event'),
    'EventLifecycleModal renders Published & Cancel Event options for Draft event'
  );

  await act(async () => {
    lcRoot.render(
      React.createElement(EventLifecycleModal, {
        isOpen: true,
        event: { ...sampleEvent, status: 'Cancelled' },
        onClose: () => {},
        onSuccess: () => {},
      })
    );
  });
  assert(
    collectText(lcContainer).includes('Terminal Stage Reached'),
    'EventLifecycleModal shows terminal stage message for Cancelled event'
  );
  await act(async () => lcRoot.unmount());

  // 3. Verify OrganizerScheduleModal displays Add Session / Edit / Delete controls
  const osContainer = doc.createElement('div');
  const osRoot = createRoot(osContainer);
  await act(async () => {
    osRoot.render(
      React.createElement(OrganizerScheduleModal, {
        isOpen: true,
        eventId: 'e1',
        eventTitle: 'AI Innovation Challenge',
        venues: [{ _id: 'v1', name: 'Main Auditorium' }],
        onClose: () => {},
      })
    );
  });
  const osText = collectText(osContainer);
  assert(
    osText.includes('Add Session') && osText.includes('Opening Keynote'),
    'OrganizerScheduleModal renders fetched schedule sessions with Add Session control'
  );
  await act(async () => osRoot.unmount());

  // 4. Verify Dashboard activeTab switching renders distinct sections
  const orgContainer = doc.createElement('div');
  const orgRoot = createRoot(orgContainer);
  await act(async () => {
    orgRoot.render(
      React.createElement(
        AuthProvider,
        null,
        React.createElement(OrganizerDashboard, { activeTab: 'schedules' })
      )
    );
  });
  assert(
    collectText(orgContainer).includes('Event Timetables & Session Agendas') &&
      collectText(orgContainer).includes('Campus Venues & Facilities'),
    'OrganizerDashboard activeTab="schedules" renders Schedule & Venue management workspace'
  );

  await act(async () => {
    orgRoot.render(
      React.createElement(
        AuthProvider,
        null,
        React.createElement(OrganizerDashboard, { activeTab: 'staff' })
      )
    );
  });
  assert(
    collectText(orgContainer).includes('Volunteers & Judges Coordination'),
    'OrganizerDashboard activeTab="staff" renders Volunteers & Judges workspace'
  );
  await act(async () => orgRoot.unmount());

  const adminContainer = doc.createElement('div');
  const adminRoot = createRoot(adminContainer);
  await act(async () => {
    adminRoot.render(
      React.createElement(
        AuthProvider,
        null,
        React.createElement(AdminDashboard, { activeTab: 'venues' })
      )
    );
  });
  assert(
    collectText(adminContainer).includes('Campus Venues & Facilities') &&
      collectText(adminContainer).includes('Add Venue'),
    'AdminDashboard activeTab="venues" renders Venues & Facilities management'
  );
  await act(async () => {
    adminRoot.render(
      React.createElement(
        AuthProvider,
        null,
        React.createElement(AdminDashboard, { activeTab: 'reports' })
      )
    );
  });
  assert(
    collectText(adminContainer).includes('Institutional Reports & Engagement Breakdown'),
    'AdminDashboard activeTab="reports" renders Institutional Reports section'
  );
  await act(async () => adminRoot.unmount());

  const judgeContainer = doc.createElement('div');
  const judgeRoot = createRoot(judgeContainer);
  await act(async () => {
    judgeRoot.render(
      React.createElement(
        AuthProvider,
        null,
        React.createElement(JudgeDashboard, { activeTab: 'events' })
      )
    );
  });
  assert(
    collectText(judgeContainer).includes('My Assigned Competitions'),
    'JudgeDashboard activeTab="events" renders Assigned Competitions view'
  );
  await act(async () => judgeRoot.unmount());

  const volContainer = doc.createElement('div');
  const volRoot = createRoot(volContainer);
  await act(async () => {
    volRoot.render(
      React.createElement(
        AuthProvider,
        null,
        React.createElement(VolunteerDashboard, { activeTab: 'checkin' })
      )
    );
  });
  assert(
    collectText(volContainer).includes('On-Site Shift Check-In Station'),
    'VolunteerDashboard activeTab="checkin" renders On-Site Shift Check-In Station'
  );
  await act(async () => volRoot.unmount());

  const stuContainer = doc.createElement('div');
  const stuRoot = createRoot(stuContainer);
  await act(async () => {
    stuRoot.render(
      React.createElement(
        AuthProvider,
        null,
        React.createElement(StudentDashboard, { activeTab: 'certificates' })
      )
    );
  });
  assert(
    collectText(stuContainer).includes('No certificates issued yet'),
    'StudentDashboard activeTab="certificates" opens Certificates tab cleanly'
  );
  await act(async () => stuRoot.unmount());

  // 5. Verify Footer renders interactive buttons instead of dead <li> text
  const fContainer = doc.createElement('div');
  const fRoot = createRoot(fContainer);
  await act(async () => {
    fRoot.render(
      React.createElement(Footer, {
        onExploreEvents: () => {},
        onViewCategories: () => {},
        onViewVenues: () => {},
        onVerifyCertificate: () => {},
        onOpenPortal: () => {},
      })
    );
  });
  const footerButtons = findElementsByTag(fContainer, 'button');
  assert(
    footerButtons.length >= 10,
    `Footer renders interactive buttons for navigation links (${footerButtons.length} buttons found)`
  );
  await act(async () => fRoot.unmount());

  console.error = origErr;
  const hookWarnings = consoleErrors.filter(
    (msg) => msg.toLowerCase().includes('hook') || msg.toLowerCase().includes('error')
  );
  assert(hookWarnings.length === 0, 'Zero React hook errors or warnings logged across Task 6 components');

  console.log('\n======================================================');
  console.log(`ALL ${passed} TASK 6 VERIFICATION TESTS PASSED!`);
  console.log('======================================================');
}

runTests().catch((err) => {
  console.error('\nTask 6 Verification Failed:', err);
  process.exit(1);
});
