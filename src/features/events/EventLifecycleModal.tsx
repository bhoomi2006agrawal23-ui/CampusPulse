import React, { useState, useEffect } from 'react';
import { apiClient } from '../../api/client.js';
import { EventItem } from './EventCard.js';
import { ConfirmModal } from '../../components/ConfirmModal.js';
import {
  X,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  GitBranch,
  Ban,
} from 'lucide-react';

export const ALLOWED_EVENT_TRANSITIONS: Record<string, string[]> = {
  Draft: ['Published', 'Cancelled'],
  Published: ['RegistrationOpen', 'Cancelled'],
  RegistrationOpen: ['RegistrationClosed', 'Cancelled'],
  RegistrationClosed: ['EventUpcoming', 'Cancelled'],
  EventUpcoming: ['EventOngoing', 'Cancelled'],
  EventOngoing: ['EventCompleted'],
  EventCompleted: ['ResultsPublished'],
  ResultsPublished: ['CertificatesGenerated'],
  CertificatesGenerated: ['Archived'],
  Cancelled: [],
  Archived: [],
};

export const LIFECYCLE_LABELS: Record<string, { label: string; description: string }> = {
  Draft: {
    label: 'Draft',
    description: 'Initial staging state visible only to the event organizer and administrators.',
  },
  Published: {
    label: 'Published',
    description: 'Event appears in the public campus directory ahead of registration opening.',
  },
  RegistrationOpen: {
    label: 'Open Registration',
    description: 'Students can browse and claim digital entry passes up to venue capacity.',
  },
  RegistrationClosed: {
    label: 'Close Registration',
    description: 'Finalizes participant roster and locks new student registrations.',
  },
  EventUpcoming: {
    label: 'Mark Upcoming',
    description: 'Signals imminent event readiness for volunteers, judges, and attendees.',
  },
  EventOngoing: {
    label: 'Start Event (Live)',
    description: 'Marks event as actively in progress for on-site attendance & check-in.',
  },
  EventCompleted: {
    label: 'Mark Completed',
    description: 'Concludes live operations and enables result finalization & evaluations.',
  },
  ResultsPublished: {
    label: 'Publish Results',
    description: 'Releases finalized rankings and scorecards to participants.',
  },
  CertificatesGenerated: {
    label: 'Mark Certificates Generated',
    description: 'Indicates official merit & participation credentials have been issued.',
  },
  Archived: {
    label: 'Archive Event',
    description: 'Moves completed event and records into read-only institutional archive.',
  },
  Cancelled: {
    label: 'Cancel Event',
    description: 'Halts the event and preserves historical records in terminal Cancelled state.',
  },
};

interface EventLifecycleModalProps {
  event: EventItem | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (updatedEvent: EventItem, nextStatus: string) => void;
}

export const EventLifecycleModal: React.FC<EventLifecycleModalProps> = ({
  event,
  isOpen,
  onClose,
  onSuccess,
}) => {
  const [selectedNextStatus, setSelectedNextStatus] = useState<string>('');
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);

  const currentStatus = event?.status || 'Draft';
  const allowedNext = ALLOWED_EVENT_TRANSITIONS[currentStatus] || [];

  useEffect(() => {
    if (isOpen && event) {
      const nextOptions = ALLOWED_EVENT_TRANSITIONS[event.status] || [];
      setSelectedNextStatus(nextOptions[0] || '');
      setReason('');
      setErrorMessage(null);
      setLoading(false);
      setConfirmCancelOpen(false);
    }
  }, [isOpen, event]);

  if (!isOpen || !event) return null;

  const eventId = event._id || event.id || '';

  const executeTransition = async (targetStatus: string) => {
    setLoading(true);
    setErrorMessage(null);

    const res = await apiClient<{ event: EventItem }>(`/api/events/${eventId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({
        status: targetStatus,
        reason: reason.trim() || undefined,
      }),
    });

    setLoading(false);
    setConfirmCancelOpen(false);

    if (res.success && res.data?.event) {
      onSuccess(res.data.event, targetStatus);
    } else {
      setErrorMessage(res.error?.message || 'Failed to update event lifecycle status.');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedNextStatus) return;

    if (selectedNextStatus === 'Cancelled') {
      setConfirmCancelOpen(true);
      return;
    }

    executeTransition(selectedNextStatus);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in">
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg bg-[#FFFDF8] rounded-3xl border border-[#E6D8C3] p-6 sm:p-8 shadow-2xl text-[#2B211C] space-y-5"
      >
        {/* Header */}
        <div className="flex justify-between items-start border-b border-[#E6D8C3] pb-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#FFF8E7] text-[#5A1E2D] border border-[#D8C3A5] flex items-center justify-center shrink-0">
              <GitBranch className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-[#1F1713]">
                Event Lifecycle Transition
              </h3>
              <p className="text-xs text-[#786B61] truncate max-w-xs">{event.title}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-[#FBF7EF] text-[#786B61] hover:text-[#1F1713] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Current State */}
        <div className="p-4 rounded-2xl bg-[#FBF7EF] border border-[#E6D8C3] flex items-center justify-between">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#786B61]">
              Current Lifecycle Stage
            </div>
            <div className="text-sm font-bold text-[#1F1713] mt-0.5">{currentStatus}</div>
          </div>
          <span className="px-3 py-1 rounded-full text-xs font-semibold bg-[#FFF8E7] text-[#5A1E2D] border border-[#D8C3A5]">
            {event.eventCode}
          </span>
        </div>

        {errorMessage && (
          <div className="p-3.5 rounded-2xl bg-[#8B2635]/10 border border-[#8B2635]/30 text-[#8B2635] text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>{errorMessage}</div>
          </div>
        )}

        {allowedNext.length === 0 ? (
          <div className="p-5 rounded-2xl bg-[#FFF8E7] border border-[#D8C3A5] text-center space-y-2">
            <CheckCircle2 className="w-8 h-8 text-[#71866F] mx-auto" />
            <div className="text-sm font-bold text-[#1F1713]">Terminal Stage Reached</div>
            <p className="text-xs text-[#786B61]">
              This event is in the <span className="font-semibold">{currentStatus}</span> state. No further lifecycle transitions are permitted.
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2 rounded-xl bg-[#5A1E2D] text-[#FFF8E7] text-xs font-bold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-[#2B211C]">
                Select Next Valid Stage
              </label>
              <div className="space-y-2">
                {allowedNext.map((nextState) => {
                  const meta = LIFECYCLE_LABELS[nextState] || {
                    label: nextState,
                    description: 'Advance event lifecycle stage.',
                  };
                  const isCancel = nextState === 'Cancelled';
                  const isSelected = selectedNextStatus === nextState;

                  return (
                    <button
                      key={nextState}
                      type="button"
                      onClick={() => setSelectedNextStatus(nextState)}
                      className={`w-full text-left p-3.5 rounded-2xl border transition-all cursor-pointer flex items-start gap-3 ${
                        isSelected
                          ? isCancel
                            ? 'bg-[#8B2635]/10 border-[#8B2635] ring-1 ring-[#8B2635]/40'
                            : 'bg-[#FFF8E7] border-[#5A1E2D] ring-1 ring-[#5A1E2D]/30'
                          : 'bg-[#FBF7EF] border-[#E6D8C3] hover:border-[#C6A15B]'
                      }`}
                    >
                      <div
                        className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                          isCancel
                            ? 'bg-[#8B2635]/15 text-[#8B2635]'
                            : 'bg-[#5A1E2D]/10 text-[#5A1E2D]'
                        }`}
                      >
                        {isCancel ? <Ban className="w-3.5 h-3.5" /> : <ArrowRight className="w-3.5 h-3.5" />}
                      </div>
                      <div className="space-y-0.5">
                        <div className="text-xs font-bold text-[#1F1713] flex items-center gap-2">
                          <span>{meta.label}</span>
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#FFFDF8] border border-[#E6D8C3] text-[#786B61]">
                            → {nextState}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#786B61] leading-snug">{meta.description}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[#2B211C]">
                Transition Notes / Reason <span className="text-[#786B61] font-normal">(Optional)</span>
              </label>
              <input
                type="text"
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={
                  selectedNextStatus === 'Cancelled'
                    ? 'Specify reason for cancelling the event...'
                    : 'Optional audit log note...'
                }
                className="w-full px-3.5 py-2 bg-[#FBF7EF] border border-[#E6D8C3] rounded-xl text-xs text-[#2B211C] focus:outline-none focus:ring-2 focus:ring-[#C6A15B]/30 focus:border-[#C6A15B]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[#E6D8C3]">
              <button
                type="button"
                onClick={onClose}
                disabled={loading}
                className="px-4 py-2 rounded-xl bg-[#FBF7EF] hover:bg-[#F7F0E3] border border-[#E6D8C3] text-xs font-semibold text-[#786B61] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading || !selectedNextStatus}
                className={`px-5 py-2 rounded-xl text-xs font-bold shadow-xs flex items-center gap-1.5 transition-all disabled:opacity-60 cursor-pointer ${
                  selectedNextStatus === 'Cancelled'
                    ? 'bg-[#8B2635] hover:bg-[#721F2B] text-[#FFF8E7]'
                    : 'bg-[#5A1E2D] hover:bg-[#742A3D] text-[#FFF8E7]'
                }`}
              >
                {loading ? (
                  <div className="w-3.5 h-3.5 border-2 border-[#FFF8E7]/30 border-t-[#FFF8E7] rounded-full animate-spin" />
                ) : (
                  <ArrowRight className="w-3.5 h-3.5" />
                )}
                <span>{loading ? 'Updating...' : 'Apply Transition'}</span>
              </button>
            </div>
          </form>
        )}
      </div>

      <ConfirmModal
        isOpen={confirmCancelOpen}
        title="Confirm Event Cancellation"
        message={`Are you sure you want to cancel "${event.title}"? Cancelled is a terminal stage and cannot be reversed once applied.`}
        confirmText="Cancel Event"
        variant="danger"
        loading={loading}
        onConfirm={() => executeTransition('Cancelled')}
        onClose={() => setConfirmCancelOpen(false)}
      />
    </div>
  );
};
