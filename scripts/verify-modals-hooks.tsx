/**
 * CampusPulse Task 2 Verification Suite
 * Exercises all 12 modals through React's real reconciler across repeated
 * closed -> open -> closed -> open cycles and Create/Edit prop transitions
 * to verify zero Rules-of-Hooks violations and proper state synchronization.
 */

import React, { act } from 'react';
import { createRoot } from 'react-dom/client';

// Minimal DOM shim for React 19 createRoot in Node.js (zero extra npm deps needed)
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
      if (child.parentNode) {
        child.parentNode.removeChild(child);
      }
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
      if (newNode.parentNode) {
        newNode.parentNode.removeChild(newNode);
      }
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
      if (val !== '') {
        this.appendChild(new FakeText(String(val), this.ownerDocument));
      }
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

  // Stub fetch so modal useEffect data loaders resolve immediately without network I/O
  (globalThis as any).fetch = async (url: string) => {
    const body = url.includes('/venues')
      ? { success: true, data: { venues: [{ _id: 'v1', name: 'Main Auditorium', building: 'Block A', capacity: 500 }] } }
      : {
          success: true,
          data: {
            participants: [],
            volunteers: [],
            judges: [],
            users: [],
            results: [],
            records: [],
            summary: {},
            certificates: [],
            announcements: [],
            reports: [],
          },
        };
    return {
      ok: true,
      status: 200,
      json: async () => body,
    };
  };

  // Dynamic imports after DOM shim is installed
  const { EventFormModal } = await import('../src/features/events/EventFormModal.js');
  const { RegistrationConfirmModal } = await import('../src/features/events/RegistrationConfirmModal.js');
  const { ParticipantRosterModal } = await import('../src/features/events/ParticipantRosterModal.js');
  const { VolunteerManagementModal } = await import('../src/features/volunteers/VolunteerManagementModal.js');
  const { JudgeManagementModal } = await import('../src/features/judges/JudgeManagementModal.js');
  const { JudgeScoringModal } = await import('../src/features/judges/JudgeScoringModal.js');
  const { ScheduleFormModal } = await import('../src/features/schedules/ScheduleFormModal.js');
  const { OrganizerResultsModal } = await import('../src/features/results/OrganizerResultsModal.js');
  const { OrganizerAttendanceModal } = await import('../src/features/attendance/OrganizerAttendanceModal.js');
  const { OrganizerCertificateModal } = await import('../src/features/certificates/OrganizerCertificateModal.js');
  const { OrganizerAnnouncementModal } = await import('../src/features/announcements/OrganizerAnnouncementModal.js');
  const { OrganizerReportModal } = await import('../src/features/reports/OrganizerReportModal.js');

  let passed = 0;
  function assert(cond: boolean, name: string) {
    if (!cond) {
      throw new Error(`FAIL: ${name}`);
    }
    passed += 1;
    console.log(`  ✓ [PASS] ${name}`);
  }

  const consoleErrors: string[] = [];
  const origErr = console.error;
  console.error = (...args: any[]) => {
    consoleErrors.push(args.map(String).join(' '));
    origErr(...args);
  };

  async function cycleModal(name: string, renderFn: (isOpen: boolean, step: number) => React.ReactElement) {
    const container = doc.createElement('div');
    const root = createRoot(container);

    // Cycle: false -> true -> false -> true -> false
    const steps = [false, true, false, true, false];
    for (let i = 0; i < steps.length; i++) {
      await act(async () => {
        root.render(renderFn(steps[i], i));
      });
    }

    await act(async () => {
      root.unmount();
    });
    assert(true, `${name} survives repeated open/close cycles without hook mismatch`);
  }

  console.log('\n======================================================');
  console.log('CAMPUSPULSE TASK 2 MODAL HOOKS & STATE SYNC VERIFICATION');
  console.log('======================================================\n');

  const sampleCat = [{ _id: 'c1', name: 'Hackathons' }];
  const sampleVenue = [{ _id: 'v1', name: 'Main Auditorium', building: 'Block A', capacity: 500 }];
  const sampleEventA: any = {
    _id: 'e1',
    title: 'Alpha Robotics Summit',
    description: 'First event',
    collegeName: 'CampusPulse Institute of Technology',
    categoryId: 'c1',
    primaryVenueId: 'v1',
    startDateTime: '2027-01-10T10:00:00.000Z',
    endDateTime: '2027-01-10T14:00:00.000Z',
    registrationStart: '2027-01-01T10:00:00.000Z',
    registrationEnd: '2027-01-09T10:00:00.000Z',
    capacity: 250,
    registeredCount: 10,
  };
  const sampleEventB: any = {
    ...sampleEventA,
    _id: 'e2',
    title: 'Beta Design Sprint',
    capacity: 75,
  };

  // 1. Cycle all 12 modals
  await cycleModal('1. EventFormModal', (isOpen) =>
    React.createElement(EventFormModal, {
      isOpen,
      event: null,
      categories: sampleCat,
      venues: sampleVenue,
      onClose: () => {},
      onSuccess: () => {},
    })
  );

  await cycleModal('2. RegistrationConfirmModal', (isOpen, step) =>
    React.createElement(RegistrationConfirmModal, {
      isOpen,
      event: step === 0 ? null : sampleEventA,
      onClose: () => {},
      onSuccess: () => {},
    })
  );

  await cycleModal('3. ParticipantRosterModal', (isOpen) =>
    React.createElement(ParticipantRosterModal, {
      isOpen,
      eventId: 'e1',
      eventTitle: 'Alpha Robotics Summit',
      onClose: () => {},
    })
  );

  await cycleModal('4. VolunteerManagementModal', (isOpen) =>
    React.createElement(VolunteerManagementModal, {
      isOpen,
      eventId: 'e1',
      eventTitle: 'Alpha Robotics Summit',
      onClose: () => {},
    })
  );

  await cycleModal('5. JudgeManagementModal', (isOpen) =>
    React.createElement(JudgeManagementModal, {
      isOpen,
      eventId: 'e1',
      eventTitle: 'Alpha Robotics Summit',
      onClose: () => {},
    })
  );

  await cycleModal('6. JudgeScoringModal', (isOpen, step) =>
    React.createElement(JudgeScoringModal, {
      isOpen,
      eventId: 'e1',
      eventTitle: 'Alpha Robotics Summit',
      participant: step === 0 ? null : { _id: 'p1', studentId: { _id: 's1', name: 'Maya Patel' } },
      existingResult: null,
      onClose: () => {},
      onSuccess: () => {},
    })
  );

  await cycleModal('7. ScheduleFormModal', (isOpen) =>
    React.createElement(ScheduleFormModal, {
      isOpen,
      eventId: 'e1',
      venues: sampleVenue,
      schedule: null,
      onClose: () => {},
      onSuccess: () => {},
    })
  );

  await cycleModal('8. OrganizerResultsModal', (isOpen) =>
    React.createElement(OrganizerResultsModal, {
      isOpen,
      eventId: 'e1',
      eventTitle: 'Alpha Robotics Summit',
      onClose: () => {},
    })
  );

  await cycleModal('9. OrganizerAttendanceModal', (isOpen) =>
    React.createElement(OrganizerAttendanceModal, {
      isOpen,
      eventId: 'e1',
      eventTitle: 'Alpha Robotics Summit',
      onClose: () => {},
    })
  );

  await cycleModal('10. OrganizerCertificateModal', (isOpen) =>
    React.createElement(OrganizerCertificateModal, {
      isOpen,
      eventId: 'e1',
      eventTitle: 'Alpha Robotics Summit',
      onClose: () => {},
    })
  );

  await cycleModal('11. OrganizerAnnouncementModal', (isOpen) =>
    React.createElement(OrganizerAnnouncementModal, {
      isOpen,
      eventId: 'e1',
      eventTitle: 'Alpha Robotics Summit',
      onClose: () => {},
    })
  );

  await cycleModal('12. OrganizerReportModal', (isOpen) =>
    React.createElement(OrganizerReportModal, {
      isOpen,
      eventId: 'e1',
      eventTitle: 'Alpha Robotics Summit',
      onClose: () => {},
    })
  );

  // 2. Verify EventFormModal Create -> Edit A -> Edit B -> Create form state synchronization
  const efContainer = doc.createElement('div');
  const efRoot = createRoot(efContainer);

  await act(async () => {
    efRoot.render(
      React.createElement(EventFormModal, {
        isOpen: false,
        event: null,
        categories: sampleCat,
        venues: sampleVenue,
        onClose: () => {},
        onSuccess: () => {},
      })
    );
  });
  assert(efContainer.childNodes.length === 0, 'EventFormModal renders nothing when closed');

  await act(async () => {
    efRoot.render(
      React.createElement(EventFormModal, {
        isOpen: true,
        event: null,
        categories: sampleCat,
        venues: sampleVenue,
        onClose: () => {},
        onSuccess: () => {},
      })
    );
  });
  assert(collectText(efContainer).includes('Create New Campus Event'), 'EventFormModal opens in Create mode');

  await act(async () => {
    efRoot.render(
      React.createElement(EventFormModal, {
        isOpen: true,
        event: sampleEventA,
        categories: sampleCat,
        venues: sampleVenue,
        onClose: () => {},
        onSuccess: () => {},
      })
    );
  });
  const inputsA = findElementsByTag(efContainer, 'input');
  assert(
    collectText(efContainer).includes('Edit Campus Event') &&
      inputsA.some((i) => i.value === 'Alpha Robotics Summit') &&
      inputsA.some((i) => String(i.value) === '250'),
    'EventFormModal syncs form fields when switching Create -> Edit Event A'
  );

  await act(async () => {
    efRoot.render(
      React.createElement(EventFormModal, {
        isOpen: true,
        event: sampleEventB,
        categories: sampleCat,
        venues: sampleVenue,
        onClose: () => {},
        onSuccess: () => {},
      })
    );
  });
  const inputsB = findElementsByTag(efContainer, 'input');
  assert(
    inputsB.some((i) => i.value === 'Beta Design Sprint') &&
      inputsB.some((i) => String(i.value) === '75'),
    'EventFormModal syncs form fields when switching Edit Event A -> Edit Event B'
  );

  await act(async () => {
    efRoot.render(
      React.createElement(EventFormModal, {
        isOpen: true,
        event: null,
        categories: sampleCat,
        venues: sampleVenue,
        onClose: () => {},
        onSuccess: () => {},
      })
    );
  });
  const inputsReset = findElementsByTag(efContainer, 'input');
  assert(
    collectText(efContainer).includes('Create New Campus Event') &&
      !inputsReset.some((i) => i.value === 'Beta Design Sprint'),
    'EventFormModal resets form fields when switching Edit -> Create mode'
  );

  await act(async () => {
    efRoot.unmount();
  });

  // 3. Verify ScheduleFormModal Create -> Edit synchronization
  const sfContainer = doc.createElement('div');
  const sfRoot = createRoot(sfContainer);
  await act(async () => {
    sfRoot.render(
      React.createElement(ScheduleFormModal, {
        isOpen: true,
        eventId: 'e1',
        venues: sampleVenue,
        schedule: {
          _id: 'sch1',
          eventId: 'e1',
          title: 'Keynote Opening',
          startDateTime: '2027-01-10T10:00:00.000Z',
          endDateTime: '2027-01-10T11:00:00.000Z',
          trackName: 'Auditorium Track',
        },
        onClose: () => {},
        onSuccess: () => {},
      })
    );
  });
  assert(
    findElementsByTag(sfContainer, 'input').some((i) => i.value === 'Keynote Opening'),
    'ScheduleFormModal syncs title in Edit mode'
  );
  await act(async () => {
    sfRoot.render(
      React.createElement(ScheduleFormModal, {
        isOpen: true,
        eventId: 'e1',
        venues: sampleVenue,
        schedule: null,
        onClose: () => {},
        onSuccess: () => {},
      })
    );
  });
  assert(
    !findElementsByTag(sfContainer, 'input').some((i) => i.value === 'Keynote Opening'),
    'ScheduleFormModal resets title when switching Edit -> Create mode'
  );
  await act(async () => {
    sfRoot.unmount();
  });

  console.error = origErr;
  const hookWarnings = consoleErrors.filter(
    (msg) => msg.toLowerCase().includes('hook') || msg.toLowerCase().includes('error')
  );
  assert(hookWarnings.length === 0, 'Zero React hook errors or warnings logged across all renders');

  console.log('\n======================================================');
  console.log(`ALL ${passed} MODAL HOOKS & STATE SYNC TESTS PASSED!`);
  console.log('======================================================');
}

runTests().catch((err) => {
  console.error('\nModal Hook Verification Failed:', err);
  process.exit(1);
});
