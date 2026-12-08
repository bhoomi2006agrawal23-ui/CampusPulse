import React from 'react';
import { AlertCircle, AlertTriangle, Info, X } from 'lucide-react';

interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  variant?: 'danger' | 'warning' | 'primary';
  loading?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  title,
  message,
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  variant = 'primary',
  loading = false,
  onConfirm,
  onClose,
}) => {
  if (!isOpen) return null;

  const getVariantStyles = () => {
    switch (variant) {
      case 'danger':
        return {
          icon: <AlertCircle className="w-5 h-5 text-[#8B2635]" />,
          iconBg: 'bg-[#8B2635]/10 border-[#8B2635]/20',
          btnBg: 'bg-[#8B2635] hover:bg-[#721F2B] text-[#FFF8E7]',
        };
      case 'warning':
        return {
          icon: <AlertTriangle className="w-5 h-5 text-[#B58A3A]" />,
          iconBg: 'bg-[#B58A3A]/10 border-[#B58A3A]/20',
          btnBg: 'bg-[#B58A3A] hover:bg-[#9B7530] text-[#FFF8E7]',
        };
      default:
        return {
          icon: <Info className="w-5 h-5 text-[#5A1E2D]" />,
          iconBg: 'bg-[#5A1E2D]/10 border-[#5A1E2D]/20',
          btnBg: 'bg-[#5A1E2D] hover:bg-[#742A3D] text-[#FFF8E7]',
        };
    }
  };

  const { icon, iconBg, btnBg } = getVariantStyles();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in">
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-[#FFFDF8] rounded-3xl border border-[#E6D8C3] p-6 sm:p-7 shadow-2xl text-[#2B211C] space-y-4"
      >
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-2xl border flex items-center justify-center shrink-0 ${iconBg}`}>
              {icon}
            </div>
            <div>
              <h3 className="text-base font-bold text-[#1F1713]">{title}</h3>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={loading}
            className="p-1 rounded-full text-[#786B61] hover:bg-[#FBF7EF] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs sm:text-sm text-[#786B61] leading-relaxed whitespace-pre-line">
          {message}
        </p>

        <div className="flex justify-end gap-2.5 pt-3 border-t border-[#E6D8C3]">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-[#786B61] hover:bg-[#FBF7EF] border border-[#E6D8C3] transition-colors cursor-pointer"
          >
            {cancelText}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-2 cursor-pointer ${btnBg} disabled:opacity-50`}
          >
            {loading && <div className="w-3.5 h-3.5 border-2 border-[#FFF8E7]/30 border-t-[#FFF8E7] rounded-full animate-spin"></div>}
            <span>{confirmText}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
