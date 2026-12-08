import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.js';
import { apiClient } from '../../api/client.js';
import {
  X,
  User,
  Shield,
  KeyRound,
  CheckCircle2,
  AlertCircle,
  Building,
  Mail,
  Phone,
  FileText,
  Save,
  Lock,
} from 'lucide-react';

interface ProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({ isOpen, onClose }) => {
  const { user, updateUser } = useAuth();
  const [activeTab, setActiveTab] = useState<'details' | 'security'>('details');

  // Profile Details Form State
  const [name, setName] = useState(user?.name || '');
  const [phoneNumber, setPhoneNumber] = useState(user?.phoneNumber || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailsSuccess, setDetailsSuccess] = useState<string | null>(null);
  const [detailsError, setDetailsError] = useState<string | null>(null);

  // Password Change Form State
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && user) {
      setName(user.name || '');
      setPhoneNumber(user.phoneNumber || '');
      setBio(user.bio || '');
      setDetailsSuccess(null);
      setDetailsError(null);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordSuccess(null);
      setPasswordError(null);
    }
  }, [isOpen, user]);

  if (!isOpen || !user) return null;

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setDetailsError(null);
    setDetailsSuccess(null);

    if (!name.trim()) {
      setDetailsError('Name cannot be empty.');
      return;
    }

    setDetailsLoading(true);
    try {
      const res = await apiClient<{ user: any }>('/api/users/profile', {
        method: 'PUT',
        body: JSON.stringify({
          name: name.trim(),
          phoneNumber: phoneNumber.trim() || undefined,
          bio: bio.trim() || undefined,
        }),
      });

      if (res.success && res.data?.user) {
        updateUser(res.data.user);
        setDetailsSuccess('Profile updated successfully.');
        setTimeout(() => setDetailsSuccess(null), 3500);
      } else {
        setDetailsError(res.error?.message || 'Failed to update profile.');
      }
    } catch {
      setDetailsError('Network error while updating profile.');
    }
    setDetailsLoading(false);
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(null);

    if (!currentPassword) {
      setPasswordError('Please provide your current password.');
      return;
    }
    if (newPassword.length < 8) {
      setPasswordError('New password must be at least 8 characters long.');
      return;
    }
    if (!/[A-Z]/.test(newPassword)) {
      setPasswordError('New password must contain at least one uppercase letter.');
      return;
    }
    if (!/[0-9]/.test(newPassword)) {
      setPasswordError('New password must contain at least one numeric digit.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('New password and confirmation do not match.');
      return;
    }

    setPasswordLoading(true);
    try {
      const res = await apiClient<{ user: any }>('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword,
          newPassword,
        }),
      });

      if (res.success) {
        setPasswordSuccess('Password changed successfully.');
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
        setTimeout(() => setPasswordSuccess(null), 4000);
      } else {
        setPasswordError(res.error?.message || 'Failed to update password.');
      }
    } catch {
      setPasswordError('Network error while updating password.');
    }
    setPasswordLoading(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in">
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl max-h-[90vh] overflow-y-auto bg-[#FFFDF8] rounded-3xl border border-[#E6D8C3] p-6 sm:p-8 shadow-2xl text-[#2B211C] space-y-6"
      >
        {/* Header */}
        <div className="flex justify-between items-start border-b border-[#E6D8C3] pb-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-[#5A1E2D] text-[#FFF8E7] flex items-center justify-center font-bold text-lg shadow-2xs">
              {user.name.charAt(0)}
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-[#1F1713]">{user.name}</h2>
              <div className="flex items-center gap-2 text-xs text-[#786B61] mt-0.5">
                <span className="font-mono">{user.email}</span>
                <span>•</span>
                <span className="font-semibold px-2 py-0.5 rounded-md bg-[#FFF8E7] text-[#5A1E2D] border border-[#D8C3A5] text-[10px]">
                  {user.role}
                </span>
              </div>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-[#FBF7EF] text-[#786B61] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Read-Only Account Identity Badge */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-3.5 bg-[#FBF7EF] rounded-2xl border border-[#E6D8C3] text-xs">
          <div>
            <span className="text-[10px] text-[#786B61] uppercase tracking-wider font-semibold block">Affiliation</span>
            <span className="font-medium text-[#2B211C] truncate block">{user.collegeName || 'CampusPulse Collegiate'}</span>
          </div>
          <div>
            <span className="text-[10px] text-[#786B61] uppercase tracking-wider font-semibold block">Account Status</span>
            <span className="inline-flex items-center gap-1 font-semibold text-[#3D6A4E]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#3D6A4E]"></span>
              Active
            </span>
          </div>
          <div>
            <span className="text-[10px] text-[#786B61] uppercase tracking-wider font-semibold block">System ID</span>
            <span className="font-mono text-[11px] text-[#786B61] truncate block">@{user.loginId || user.id.slice(0, 8)}</span>
          </div>
        </div>

        {/* Tab Switcher */}
        <div className="flex gap-2 p-1 bg-[#FBF7EF] rounded-2xl border border-[#E6D8C3]">
          <button
            type="button"
            onClick={() => setActiveTab('details')}
            className={`flex-1 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
              activeTab === 'details'
                ? 'bg-[#FFFDF8] text-[#5A1E2D] shadow-2xs border border-[#E6D8C3]'
                : 'text-[#786B61] hover:text-[#2B211C]'
            }`}
          >
            <User className="w-3.5 h-3.5" />
            <span>Profile Details</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('security')}
            className={`flex-1 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
              activeTab === 'security'
                ? 'bg-[#FFFDF8] text-[#5A1E2D] shadow-2xs border border-[#E6D8C3]'
                : 'text-[#786B61] hover:text-[#2B211C]'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>Security & Password</span>
          </button>
        </div>

        {/* TAB 1: PROFILE DETAILS */}
        {activeTab === 'details' && (
          <form onSubmit={handleUpdateProfile} className="space-y-4">
            {detailsSuccess && (
              <div className="p-3 bg-[#71866F]/10 border border-[#71866F]/30 text-[#71866F] text-xs rounded-xl flex items-center gap-2 font-medium">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{detailsSuccess}</span>
              </div>
            )}
            {detailsError && (
              <div className="p-3 bg-[#A9675D]/10 border border-[#A9675D]/30 text-[#A9675D] text-xs rounded-xl flex items-center gap-2 font-medium">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{detailsError}</span>
              </div>
            )}

            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[#2B211C]">Full Name</label>
              <div className="relative">
                <User className="absolute left-3 top-3 w-4 h-4 text-[#786B61]" />
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full pl-9 pr-3 py-2.5 bg-[#FFFDF8] border border-[#E6D8C3] rounded-xl text-xs text-[#2B211C] focus:outline-none focus:ring-2 focus:ring-[#C6A15B]/40 focus:border-[#C6A15B]"
                  placeholder="Your full legal or collegiate name"
                  required
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[#2B211C]">Phone Number</label>
              <div className="relative">
                <Phone className="absolute left-3 top-3 w-4 h-4 text-[#786B61]" />
                <input
                  type="tel"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  className="w-full pl-9 pr-3 py-2.5 bg-[#FFFDF8] border border-[#E6D8C3] rounded-xl text-xs text-[#2B211C] focus:outline-none focus:ring-2 focus:ring-[#C6A15B]/40 focus:border-[#C6A15B]"
                  placeholder="+1 (555) 000-0000"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[#2B211C]">Collegiate Bio / Notes</label>
              <textarea
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="w-full px-3 py-2.5 bg-[#FFFDF8] border border-[#E6D8C3] rounded-xl text-xs text-[#2B211C] focus:outline-none focus:ring-2 focus:ring-[#C6A15B]/40 focus:border-[#C6A15B] resize-none"
                placeholder="Share your department, student interests, or event coordinator background..."
              />
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={detailsLoading}
                className="px-5 py-2.5 bg-[#C6A15B] hover:bg-[#B58A3A] text-[#FFFDF8] text-xs font-bold rounded-xl transition-all shadow-xs flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {detailsLoading ? (
                  <div className="w-3.5 h-3.5 border-2 border-[#FFFDF8]/30 border-t-[#FFFDF8] rounded-full animate-spin"></div>
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                <span>Save Profile Changes</span>
              </button>
            </div>
          </form>
        )}

        {/* TAB 2: SECURITY & PASSWORD */}
        {activeTab === 'security' && (
          <form onSubmit={handleChangePassword} className="space-y-4">
            {passwordSuccess && (
              <div className="p-3 bg-[#71866F]/10 border border-[#71866F]/30 text-[#71866F] text-xs rounded-xl flex items-center gap-2 font-medium">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{passwordSuccess}</span>
              </div>
            )}
            {passwordError && (
              <div className="p-3 bg-[#A9675D]/10 border border-[#A9675D]/30 text-[#A9675D] text-xs rounded-xl flex items-center gap-2 font-medium">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{passwordError}</span>
              </div>
            )}

            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[#2B211C]">Current Password</label>
              <div className="relative">
                <Lock className="absolute left-3 top-3 w-4 h-4 text-[#786B61]" />
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full pl-9 pr-3 py-2.5 bg-[#FFFDF8] border border-[#E6D8C3] rounded-xl text-xs text-[#2B211C] focus:outline-none focus:ring-2 focus:ring-[#C6A15B]/40 focus:border-[#C6A15B]"
                  placeholder="Enter current password"
                  required
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[#2B211C]">
                New Password <span className="text-[11px] font-normal text-[#786B61]">(Min 8 chars, 1 uppercase, 1 digit)</span>
              </label>
              <div className="relative">
                <KeyRound className="absolute left-3 top-3 w-4 h-4 text-[#786B61]" />
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full pl-9 pr-3 py-2.5 bg-[#FFFDF8] border border-[#E6D8C3] rounded-xl text-xs text-[#2B211C] focus:outline-none focus:ring-2 focus:ring-[#C6A15B]/40 focus:border-[#C6A15B]"
                  placeholder="Enter strong new password"
                  required
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[#2B211C]">Confirm New Password</label>
              <div className="relative">
                <KeyRound className="absolute left-3 top-3 w-4 h-4 text-[#786B61]" />
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full pl-9 pr-3 py-2.5 bg-[#FFFDF8] border border-[#E6D8C3] rounded-xl text-xs text-[#2B211C] focus:outline-none focus:ring-2 focus:ring-[#C6A15B]/40 focus:border-[#C6A15B]"
                  placeholder="Repeat new password"
                  required
                />
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={passwordLoading}
                className="px-5 py-2.5 bg-[#5A1E2D] hover:bg-[#742A3D] text-[#FFF8E7] text-xs font-bold rounded-xl transition-all shadow-xs flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {passwordLoading ? (
                  <div className="w-3.5 h-3.5 border-2 border-[#FFF8E7]/30 border-t-[#FFF8E7] rounded-full animate-spin"></div>
                ) : (
                  <Shield className="w-3.5 h-3.5" />
                )}
                <span>Update Password</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
