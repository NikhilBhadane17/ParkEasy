import React, { useState } from 'react';
import { ArrowLeft, Car, Plus, Trash2 } from 'lucide-react';
import { useParkEase } from '../context/ParkEaseContext';
import { VehicleType } from '../types/parkease';
import { VEHICLE_LABELS } from '../utils/availability';

export const ProfileView: React.FC = () => {
  const {
    currentUser,
    vehicles,
    updateCustomerProfile,
    addSavedVehicle,
    removeSavedVehicle,
    signOut,
    navigate,
  } = useParkEase();

  const [name, setName] = useState(currentUser?.name || '');
  const [phone, setPhone] = useState(currentUser?.phone || '');
  const [profileNotice, setProfileNotice] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [vehType, setVehType] = useState<VehicleType>('sedan');
  const [vehReg, setVehReg] = useState('');
  const [vehNick, setVehNick] = useState('');
  const [vehError, setVehError] = useState<string | null>(null);

  if (!currentUser) {
    return (
      <div className="max-w-3xl mx-auto px-6 py-16 text-center flex flex-col items-center gap-4">
        <h1 className="font-display text-xl font-bold text-on-surface">Sign in required</h1>
        <button
          type="button"
          onClick={() => navigate({ page: 'auth', redirectTo: 'profile' })}
          className="px-5 py-2.5 rounded-lg bg-primary text-on-primary text-sm font-semibold cursor-pointer"
        >
          Sign In
        </button>
      </div>
    );
  }

  const myVehicles = vehicles.filter((v) => v.customerId === currentUser.id);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    setProfileNotice(null);
    const res = updateCustomerProfile(name, phone);
    if (!res.ok) {
      setProfileError(res.error || 'Could not update profile.');
      return;
    }
    setProfileNotice('Profile details saved.');
  };

  const handleAddVehicle = (e: React.FormEvent) => {
    e.preventDefault();
    setVehError(null);
    const res = addSavedVehicle(vehType, vehReg, vehNick);
    if (!res.ok) {
      setVehError(res.error || 'Invalid vehicle details.');
      return;
    }
    setVehReg('');
    setVehNick('');
  };

  return (
    <div className="max-w-4xl w-full mx-auto px-4 sm:px-6 py-8 flex flex-col gap-6">
      <div className="flex items-center justify-between gap-4 pb-4 border-b border-outline-variant">
        <button
          type="button"
          onClick={() => navigate({ page: 'bookings' })}
          className="inline-flex items-center gap-2 text-sm font-semibold text-on-surface hover:text-primary cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back to My Bookings</span>
        </button>
        <button
          type="button"
          onClick={() => navigate({ page: 'auth', redirectTo: 'profile' })}
          className="text-xs font-semibold text-primary hover:underline cursor-pointer"
        >
          Switch Account / Role
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
        {/* Profile Form */}
        <section className="md:col-span-6 bg-surface-card border border-outline-variant rounded-2xl p-6 flex flex-col gap-4">
          <h1 className="font-display text-lg font-bold text-on-surface">Driver Profile</h1>
          <form onSubmit={handleSaveProfile} className="flex flex-col gap-4">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-on-surface-muted">Full name</span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-lg border border-outline-variant bg-surface-card px-3.5 py-2 text-sm text-on-surface outline-none focus:border-primary"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-on-surface-muted">
                Email address (immutable)
              </span>
              <input
                type="email"
                value={currentUser.email}
                readOnly
                className="w-full rounded-lg border border-outline-variant bg-surface-muted px-3.5 py-2 text-sm text-on-surface-muted"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-on-surface-muted">Phone number</span>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-lg border border-outline-variant bg-surface-card px-3.5 py-2 text-sm text-on-surface outline-none focus:border-primary"
              />
            </label>

            {profileError && <p className="text-xs font-medium text-error">{profileError}</p>}
            {profileNotice && <p className="text-xs font-medium text-success">{profileNotice}</p>}

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={signOut}
                className="text-xs font-semibold text-error hover:underline cursor-pointer"
              >
                Sign Out
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-primary text-on-primary hover:bg-primary-hover text-sm font-semibold cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </form>
        </section>

        {/* Saved Vehicles */}
        <section className="md:col-span-6 bg-surface-card border border-outline-variant rounded-2xl p-6 flex flex-col gap-4">
          <div>
            <h2 className="font-display text-lg font-bold text-on-surface">Saved Vehicles</h2>
            <p className="text-xs text-on-surface-muted mt-0.5">
              Registration numbers are never shown publicly and are shared only with confirmed providers.
            </p>
          </div>

          <div className="flex flex-col gap-2.5">
            {myVehicles.length === 0 ? (
              <p className="text-sm text-on-surface-muted">No saved vehicles yet.</p>
            ) : (
              myVehicles.map((v) => (
                <div
                  key={v.id}
                  className="flex items-center justify-between p-3 rounded-xl bg-surface-muted"
                >
                  <div className="flex items-center gap-3">
                    <Car className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                    <div>
                      <span className="font-mono text-sm font-semibold text-on-surface block">
                        {v.registrationNumber}
                      </span>
                      <span className="text-xs text-on-surface-muted">
                        {v.nickname} · {VEHICLE_LABELS[v.type]}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label={`Remove ${v.registrationNumber}`}
                    onClick={() => removeSavedVehicle(v.id)}
                    className="p-1.5 text-on-surface-muted hover:text-error cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>

          <form
            onSubmit={handleAddVehicle}
            className="pt-4 border-t border-outline-variant flex flex-col gap-3"
          >
            <span className="text-xs font-semibold text-on-surface">Add a vehicle</span>
            <div className="grid grid-cols-2 gap-2.5">
              <select
                value={vehType}
                onChange={(e) => setVehType(e.target.value as VehicleType)}
                className="rounded-lg border border-outline-variant bg-surface-card px-3 py-2 text-sm text-on-surface"
              >
                <option value="sedan">Hatchback / Sedan</option>
                <option value="two_wheeler">2-Wheeler</option>
                <option value="suv">SUV</option>
              </select>
              <input
                type="text"
                value={vehReg}
                onChange={(e) => setVehReg(e.target.value.toUpperCase())}
                placeholder="KA 03 MG 4821"
                className="rounded-lg border border-outline-variant bg-surface-card px-3 py-2 font-mono text-sm text-on-surface"
              />
            </div>
            <div className="flex gap-2.5">
              <input
                type="text"
                value={vehNick}
                onChange={(e) => setVehNick(e.target.value)}
                placeholder="Nickname (e.g. City White)"
                className="flex-1 rounded-lg border border-outline-variant bg-surface-card px-3 py-2 text-sm text-on-surface"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-4 py-2 rounded-lg bg-primary text-on-primary text-sm font-semibold whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Add</span>
              </button>
            </div>
            {vehError && <p className="text-xs font-medium text-error">{vehError}</p>}
          </form>
        </section>
      </div>
    </div>
  );
};
