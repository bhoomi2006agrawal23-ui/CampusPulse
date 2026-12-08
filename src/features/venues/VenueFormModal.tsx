import React, { useState, useEffect } from 'react';
import { apiClient } from '../../api/client.js';
import { X, Building, AlertCircle, Save } from 'lucide-react';

interface VenueFormModalProps {
  isOpen: boolean;
  defaultCollegeName?: string;
  onClose: () => void;
  onSuccess: (venue: any) => void;
}

export const VenueFormModal: React.FC<VenueFormModalProps> = ({
  isOpen,
  defaultCollegeName = 'CampusPulse Institute of Technology',
  onClose,
  onSuccess,
}) => {
  const [name, setName] = useState('');
  const [collegeName, setCollegeName] = useState(defaultCollegeName);
  const [building, setBuilding] = useState('');
  const [capacity, setCapacity] = useState(100);
  const [amenities, setAmenities] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setName('');
      setCollegeName(defaultCollegeName || 'CampusPulse Institute of Technology');
      setBuilding('');
      setCapacity(100);
      setAmenities('');
      setContactPerson('');
      setErrorMessage(null);
      setLoading(false);
    }
  }, [isOpen, defaultCollegeName]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (name.trim().length < 2) {
      setErrorMessage('Venue name must be at least 2 characters.');
      return;
    }
    if (collegeName.trim().length < 2) {
      setErrorMessage('College name must be at least 2 characters.');
      return;
    }
    if (!building.trim()) {
      setErrorMessage('Building or block is required.');
      return;
    }
    if (capacity < 1 || capacity > 100000) {
      setErrorMessage('Capacity must be between 1 and 100,000.');
      return;
    }

    setLoading(true);
    const amenitiesList = amenities
      .split(',')
      .map((a) => a.trim())
      .filter(Boolean);

    const res = await apiClient<{ venue: any }>('/api/venues', {
      method: 'POST',
      body: JSON.stringify({
        name: name.trim(),
        collegeName: collegeName.trim(),
        building: building.trim(),
        capacity: Number(capacity),
        amenities: amenitiesList,
        contactPerson: contactPerson.trim() || undefined,
      }),
    });
    setLoading(false);

    if (res.success && res.data?.venue) {
      onSuccess(res.data.venue);
    } else {
      setErrorMessage(res.error?.message || 'Failed to add venue.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in">
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg bg-[#FFFDF8] rounded-3xl border border-[#E6D8C3] p-6 sm:p-8 shadow-2xl text-[#2B211C] space-y-5"
      >
        <div className="flex justify-between items-start border-b border-[#E6D8C3] pb-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#FFF8E7] text-[#5A1E2D] border border-[#D8C3A5] flex items-center justify-center shrink-0">
              <Building className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-[#1F1713]">Register Campus Venue</h3>
              <p className="text-xs text-[#786B61]">Add a lecture hall, auditorium, or lab for event scheduling</p>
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

        {errorMessage && (
          <div className="p-3.5 rounded-2xl bg-[#8B2635]/10 border border-[#8B2635]/30 text-[#8B2635] text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>{errorMessage}</div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-[#2B211D] mb-1">
              Venue Name <span className="text-[#5A1E2D]">*</span>
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Main Auditorium"
              className="w-full px-3.5 py-2 bg-[#FFF8E7] border border-[#D8C3A5] rounded-xl text-xs text-[#2B211D] focus:outline-none focus:ring-2 focus:ring-[#5A1E2D]/30 focus:border-[#5A1E2D]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-[#2B211D] mb-1">
                College / Institution <span className="text-[#5A1E2D]">*</span>
              </label>
              <input
                type="text"
                required
                value={collegeName}
                onChange={(e) => setCollegeName(e.target.value)}
                placeholder="Institution name"
                className="w-full px-3.5 py-2 bg-[#FFF8E7] border border-[#D8C3A5] rounded-xl text-xs text-[#2B211D] focus:outline-none focus:ring-2 focus:ring-[#5A1E2D]/30 focus:border-[#5A1E2D]"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#2B211D] mb-1">
                Building / Block <span className="text-[#5A1E2D]">*</span>
              </label>
              <input
                type="text"
                required
                value={building}
                onChange={(e) => setBuilding(e.target.value)}
                placeholder="e.g. Innovation Wing"
                className="w-full px-3.5 py-2 bg-[#FFF8E7] border border-[#D8C3A5] rounded-xl text-xs text-[#2B211D] focus:outline-none focus:ring-2 focus:ring-[#5A1E2D]/30 focus:border-[#5A1E2D]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-[#2B211D] mb-1">
                Seating Capacity <span className="text-[#5A1E2D]">*</span>
              </label>
              <input
                type="number"
                required
                min={1}
                max={100000}
                value={capacity}
                onChange={(e) => setCapacity(Number(e.target.value))}
                className="w-full px-3.5 py-2 bg-[#FFF8E7] border border-[#D8C3A5] rounded-xl text-xs text-[#2B211D] focus:outline-none focus:ring-2 focus:ring-[#5A1E2D]/30 focus:border-[#5A1E2D]"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#2B211D] mb-1">Facility Contact</label>
              <input
                type="text"
                value={contactPerson}
                onChange={(e) => setContactPerson(e.target.value)}
                placeholder="e.g. Dr. Operations Lead"
                className="w-full px-3.5 py-2 bg-[#FFF8E7] border border-[#D8C3A5] rounded-xl text-xs text-[#2B211D] focus:outline-none focus:ring-2 focus:ring-[#5A1E2D]/30 focus:border-[#5A1E2D]"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-[#2B211D] mb-1">
              Amenities <span className="text-[#857568] font-normal">(comma separated)</span>
            </label>
            <input
              type="text"
              value={amenities}
              onChange={(e) => setAmenities(e.target.value)}
              placeholder="e.g. 4K Projector, High-Speed Wi-Fi, Air Conditioning"
              className="w-full px-3.5 py-2 bg-[#FFF8E7] border border-[#D8C3A5] rounded-xl text-xs text-[#2B211D] focus:outline-none focus:ring-2 focus:ring-[#5A1E2D]/30 focus:border-[#5A1E2D]"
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
              disabled={loading}
              className="px-5 py-2 rounded-xl bg-[#5A1E2D] hover:bg-[#742A3D] text-[#FFF8E7] text-xs font-bold shadow-xs flex items-center gap-1.5 transition-all disabled:opacity-60 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{loading ? 'Saving...' : 'Save Venue'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
