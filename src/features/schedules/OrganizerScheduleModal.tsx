import React, { useState, useEffect } from 'react';
import { apiClient } from '../../api/client.js';
import { ScheduleTimeline, ScheduleItem } from './ScheduleTimeline.js';
import { ScheduleFormModal } from './ScheduleFormModal.js';
import { ConfirmModal } from '../../components/ConfirmModal.js';
import { X, Clock, AlertCircle, CheckCircle2 } from 'lucide-react';

interface OrganizerScheduleModalProps {
  eventId: string;
  eventTitle: string;
  venues: any[];
  isOpen: boolean;
  onClose: () => void;
  onUpdated?: () => void;
}

export const OrganizerScheduleModal: React.FC<OrganizerScheduleModalProps> = ({
  eventId,
  eventTitle,
  venues,
  isOpen,
  onClose,
  onUpdated,
}) => {
  const [timelineVersion, setTimelineVersion] = useState(0);
  const [formOpen, setFormOpen] = useState(false);
  const [editingSchedule, setEditingSchedule] = useState<ScheduleItem | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [notification, setNotification] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setFormOpen(false);
      setEditingSchedule(null);
      setDeleteTargetId(null);
      setNotification(null);
      setErrorMessage(null);
    }
  }, [isOpen, eventId]);

  if (!isOpen) return null;

  const handleOpenCreate = () => {
    setEditingSchedule(null);
    setFormOpen(true);
  };

  const handleOpenEdit = (schedule: ScheduleItem) => {
    setEditingSchedule(schedule);
    setFormOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTargetId) return;
    setDeleting(true);
    setErrorMessage(null);

    const res = await apiClient(`/api/schedules/${deleteTargetId}`, {
      method: 'DELETE',
    });

    setDeleting(false);
    setDeleteTargetId(null);

    if (res.success) {
      setNotification('Session removed from schedule');
      setTimelineVersion((v) => v + 1);
      onUpdated?.();
      setTimeout(() => setNotification(null), 3000);
    } else {
      setErrorMessage(res.error?.message || 'Failed to delete session');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in">
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-[#FFFDF8] rounded-3xl border border-[#E6D8C3] p-6 sm:p-8 shadow-2xl text-[#2B211C] space-y-5"
      >
        <div className="flex justify-between items-start border-b border-[#E6D8C3] pb-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#FBF7EF] text-[#B58A3A] border border-[#E6D8C3] flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-[#1F1713]">
                Schedule & Agenda Manager
              </h3>
              <p className="text-xs text-[#786B61]">{eventTitle}</p>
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

        {notification && (
          <div className="p-3 rounded-2xl bg-[#71866F]/10 border border-[#71866F]/30 text-[#71866F] text-xs flex items-center gap-2 font-semibold">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{notification}</span>
          </div>
        )}

        {errorMessage && (
          <div className="p-3 rounded-2xl bg-[#A9675D]/10 border border-[#A9675D]/30 text-[#A9675D] text-xs flex items-center gap-2 font-semibold">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        <ScheduleTimeline
          key={`${eventId}-${timelineVersion}`}
          eventId={eventId}
          canManage={true}
          onOpenCreate={handleOpenCreate}
          onOpenEdit={handleOpenEdit}
          onDelete={(id) => setDeleteTargetId(id)}
        />

        <div className="pt-3 border-t border-[#E6D8C3] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-[#FBF7EF] hover:bg-[#F7F0E3] border border-[#E6D8C3] text-xs font-semibold text-[#2B211C] cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>

      <ScheduleFormModal
        eventId={eventId}
        schedule={editingSchedule}
        venues={venues}
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        onSuccess={() => {
          setFormOpen(false);
          setNotification(editingSchedule ? 'Session updated successfully' : 'Agenda session added');
          setTimelineVersion((v) => v + 1);
          onUpdated?.();
          setTimeout(() => setNotification(null), 3000);
        }}
      />

      <ConfirmModal
        isOpen={Boolean(deleteTargetId)}
        title="Delete Agenda Session"
        message="Are you sure you want to delete this scheduled session? This action cannot be undone."
        confirmText="Delete Session"
        variant="danger"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onClose={() => setDeleteTargetId(null)}
      />
    </div>
  );
};
