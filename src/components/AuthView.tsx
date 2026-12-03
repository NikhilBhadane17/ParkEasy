import React, { useState } from 'react';
import { AlertCircle, ArrowLeft, CheckCircle2, Shield, UserCheck } from 'lucide-react';
import { useParkEase } from '../context/ParkEaseContext';
import { AppRoute } from '../types/parkease';

interface AuthViewProps {
  redirectTo?: AppRoute['page'];
}

type AuthTab = 'signin' | 'register_customer' | 'register_provider' | 'reset';

export const AuthView: React.FC<AuthViewProps> = ({ redirectTo }) => {
  const {
    currentUser,
    signInWithCredentials,
    quickSwitchUser,
    registerCustomer,
    registerProvider,
    signOut,
    navigate,
    resetDemoState,
  } = useParkEase();

  const [tab, setTab] = useState<AuthTab>('signin');
  const [email, setEmail] = useState('arjun.mehta@example.in');
  const [password, setPassword] = useState('parkease123');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [facilityType, setFacilityType] = useState<'commercial' | 'residential'>('commercial');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [resetSent, setResetSent] = useState(false);

  const routeAfterAuth = (role: 'customer' | 'provider' | 'admin') => {
    if (redirectTo && redirectTo !== 'auth') {
      navigate({ page: redirectTo } as AppRoute);
      return;
    }
    if (role === 'provider') navigate({ page: 'provider' });
    else if (role === 'admin') navigate({ page: 'admin' });
    else navigate({ page: 'search' });
  };

  const handleSignIn = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const res = signInWithCredentials(email, password);
    if (!res.ok || !res.data) {
      setErrorMsg(res.error || 'Sign-in failed.');
      return;
    }
    routeAfterAuth(res.data.role);
  };

  const handleRegisterCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const res = registerCustomer(name, email, phone, password);
    if (!res.ok) {
      setErrorMsg(res.error || 'Registration failed.');
      return;
    }
    routeAfterAuth('customer');
  };

  const handleRegisterProvider = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const res = registerProvider({
      ownerName: name,
      businessName,
      email,
      phone,
      facilityType,
      password,
    });
    if (!res.ok) {
      setErrorMsg(res.error || 'Application failed.');
      return;
    }
    navigate({ page: 'provider' });
  };

  return (
    <div className="max-w-4xl w-full mx-auto px-4 sm:px-6 py-10 flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => navigate({ page: 'search' })}
          className="inline-flex items-center gap-2 text-sm font-semibold text-on-surface-muted hover:text-on-surface cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back to Search</span>
        </button>

        <button
          type="button"
          onClick={resetDemoState}
          className="text-xs font-medium text-on-surface-muted hover:text-primary cursor-pointer"
        >
          Reset Sample Marketplace Data
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
        {/* Main Auth Card (7 cols) */}
        <div className="md:col-span-7 bg-surface-card border border-outline-variant rounded-2xl p-6 sm:p-8 shadow-sm flex flex-col gap-5">
          <div>
            <h1 className="font-display text-2xl font-bold text-on-surface">
              {tab === 'signin'
                ? 'Sign in to ParkEase'
                : tab === 'register_customer'
                ? 'Create Driver Account'
                : tab === 'register_provider'
                ? 'Provider Onboarding Application'
                : 'Reset Password'}
            </h1>
            <p className="text-sm text-on-surface-muted mt-1">
              {tab === 'register_provider'
                ? 'Submit facility owner details. Your profile stays Pending until verified by an admin.'
                : 'Access your bookings, saved vehicles, provider listings, or operations console.'}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-surface-muted">
            <button
              type="button"
              onClick={() => {
                setTab('signin');
                setErrorMsg(null);
              }}
              className={`py-2 px-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'signin'
                  ? 'bg-surface-card text-primary shadow-sm'
                  : 'text-on-surface-muted hover:text-on-surface'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('register_customer');
                setErrorMsg(null);
              }}
              className={`py-2 px-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'register_customer'
                  ? 'bg-surface-card text-primary shadow-sm'
                  : 'text-on-surface-muted hover:text-on-surface'
              }`}
            >
              Register Driver
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('register_provider');
                setErrorMsg(null);
              }}
              className={`py-2 px-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'register_provider'
                  ? 'bg-surface-card text-primary shadow-sm'
                  : 'text-on-surface-muted hover:text-on-surface'
              }`}
            >
              List Facility
            </button>
          </div>

          {tab === 'signin' && (
            <form onSubmit={handleSignIn} className="flex flex-col gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-on-surface-muted">Email address</span>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@domain.in"
                  className="w-full rounded-lg border border-outline-variant bg-surface-card px-3.5 py-2.5 text-sm text-on-surface outline-none focus:border-primary"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-on-surface-muted">Password</span>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg border border-outline-variant bg-surface-card px-3.5 py-2.5 text-sm text-on-surface outline-none focus:border-primary"
                />
              </label>

              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    setTab('reset');
                    setResetSent(false);
                  }}
                  className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                >
                  Forgot password?
                </button>
              </div>

              {errorMsg && (
                <div className="rounded-lg bg-error-bg text-error-fg px-3.5 py-2.5 text-xs font-medium flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <button
                type="submit"
                className="w-full py-3 rounded-lg bg-primary text-on-primary hover:bg-primary-hover text-sm font-semibold transition-colors cursor-pointer"
              >
                Sign In
              </button>
            </form>
          )}

          {tab === 'register_customer' && (
            <form onSubmit={handleRegisterCustomer} className="flex flex-col gap-3.5">
              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-on-surface-muted">Full name</span>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Riya Sharma"
                  className="rounded-lg border border-outline-variant bg-surface-card px-3.5 py-2.5 text-sm text-on-surface"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-on-surface-muted">Email address</span>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="riya@example.in"
                  className="rounded-lg border border-outline-variant bg-surface-card px-3.5 py-2.5 text-sm text-on-surface"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-on-surface-muted">Mobile number</span>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98450 00000"
                  className="rounded-lg border border-outline-variant bg-surface-card px-3.5 py-2.5 text-sm text-on-surface"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-on-surface-muted">Password (min 6 chars)</span>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="rounded-lg border border-outline-variant bg-surface-card px-3.5 py-2.5 text-sm text-on-surface"
                />
              </label>
              {errorMsg && <p className="text-xs font-medium text-error">{errorMsg}</p>}
              <button
                type="submit"
                className="w-full py-3 rounded-lg bg-primary text-on-primary hover:bg-primary-hover text-sm font-semibold cursor-pointer"
              >
                Create Driver Account
              </button>
            </form>
          )}

          {tab === 'register_provider' && (
            <form onSubmit={handleRegisterProvider} className="flex flex-col gap-3.5">
              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-on-surface-muted">
                  Facility / Business name
                </span>
                <input
                  type="text"
                  required
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="e.g. Koramangala Plaza Parking"
                  className="rounded-lg border border-outline-variant bg-surface-card px-3.5 py-2.5 text-sm text-on-surface"
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-medium text-on-surface-muted">Owner / Manager</span>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Full name"
                    className="rounded-lg border border-outline-variant bg-surface-card px-3 py-2 text-sm text-on-surface"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-medium text-on-surface-muted">Facility type</span>
                  <select
                    value={facilityType}
                    onChange={(e) =>
                      setFacilityType(e.target.value as 'commercial' | 'residential')
                    }
                    className="rounded-lg border border-outline-variant bg-surface-card px-3 py-2 text-sm text-on-surface"
                  >
                    <option value="commercial">Commercial Lot</option>
                    <option value="residential">Private / Residential</option>
                  </select>
                </label>
              </div>
              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-on-surface-muted">Contact email</span>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="rounded-lg border border-outline-variant bg-surface-card px-3.5 py-2 text-sm text-on-surface"
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-medium text-on-surface-muted">Contact phone</span>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98..."
                    className="rounded-lg border border-outline-variant bg-surface-card px-3 py-2 text-sm text-on-surface"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-medium text-on-surface-muted">Password</span>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="rounded-lg border border-outline-variant bg-surface-card px-3 py-2 text-sm text-on-surface"
                  />
                </label>
              </div>
              {errorMsg && <p className="text-xs font-medium text-error">{errorMsg}</p>}
              <button
                type="submit"
                className="w-full py-3 rounded-lg bg-primary text-on-primary hover:bg-primary-hover text-sm font-semibold cursor-pointer"
              >
                Submit Provider Application
              </button>
            </form>
          )}

          {tab === 'reset' && (
            <div className="flex flex-col gap-4">
              {resetSent ? (
                <div className="rounded-xl bg-success-bg text-success-fg p-4 text-sm flex items-start gap-2.5">
                  <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">Single-use reset link dispatched</p>
                    <p className="text-xs mt-1">
                      If {email} is registered, a time-limited single-use reset token has been sent to that verified channel.
                    </p>
                  </div>
                </div>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setResetSent(true);
                  }}
                  className="flex flex-col gap-3.5"
                >
                  <label className="flex flex-col gap-1">
                    <span className="text-xs font-medium text-on-surface-muted">
                      Registered email address
                    </span>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="rounded-lg border border-outline-variant bg-surface-card px-3.5 py-2.5 text-sm text-on-surface"
                    />
                  </label>
                  <button
                    type="submit"
                    className="w-full py-2.5 rounded-lg bg-primary text-on-primary text-sm font-semibold cursor-pointer"
                  >
                    Send Single-Use Reset Link
                  </button>
                </form>
              )}
            </div>
          )}
        </div>

        {/* Role & Tenant Switcher Panel (5 cols) */}
        <aside className="md:col-span-5 bg-surface-card border border-outline-variant rounded-2xl p-6 flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-primary" aria-hidden="true" />
            <h2 className="font-display text-base font-bold text-on-surface">
              Role &amp; Tenant Context Switcher
            </h2>
          </div>

          <p className="text-xs text-on-surface-muted leading-relaxed">
            Inspect how ParkEase enforces RBAC and tenant scoping across Driver, Provider, Admin, and Visitor sessions.
          </p>

          {currentUser && (
            <div className="rounded-xl bg-surface-muted p-3.5 flex items-center justify-between text-xs">
              <div>
                <span className="text-on-surface-muted block">Active session:</span>
                <span className="font-semibold text-on-surface">
                  {currentUser.name} ({currentUser.role})
                </span>
              </div>
              <button
                type="button"
                onClick={signOut}
                className="font-semibold text-error hover:underline cursor-pointer"
              >
                Sign Out
              </button>
            </div>
          )}

          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => {
                quickSwitchUser('customer');
                navigate({ page: 'search' });
              }}
              className="w-full text-left p-3.5 rounded-xl border border-outline-variant hover:border-primary hover:bg-surface-muted transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="font-display text-sm font-semibold text-on-surface">
                  Driver · Arjun Mehta
                </span>
                <UserCheck className="w-4 h-4 text-primary" aria-hidden="true" />
              </div>
              <span className="text-xs text-on-surface-muted block mt-0.5">
                Search approved spaces, checkout, manage vehicles &amp; bookings
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                quickSwitchUser('provider');
                navigate({ page: 'provider' });
              }}
              className="w-full text-left p-3.5 rounded-xl border border-outline-variant hover:border-primary hover:bg-surface-muted transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="font-display text-sm font-semibold text-on-surface">
                  Provider · Metro Plaza Ops
                </span>
                <UserCheck className="w-4 h-4 text-primary" aria-hidden="true" />
              </div>
              <span className="text-xs text-on-surface-muted block mt-0.5">
                Tenant-scoped listings, availability blocks, driver check-in
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                quickSwitchUser('admin');
                navigate({ page: 'admin' });
              }}
              className="w-full text-left p-3.5 rounded-xl border border-outline-variant hover:border-primary hover:bg-surface-muted transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="font-display text-sm font-semibold text-on-surface">
                  Platform Admin · Kavya Nair
                </span>
                <UserCheck className="w-4 h-4 text-primary" aria-hidden="true" />
              </div>
              <span className="text-xs text-on-surface-muted block mt-0.5">
                Approve pending listings, reconcile payments, audit log
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                quickSwitchUser('visitor');
                navigate({ page: 'search' });
              }}
              className="w-full text-left p-3.5 rounded-xl border border-outline-variant hover:border-primary hover:bg-surface-muted transition-colors cursor-pointer"
            >
              <span className="font-display text-sm font-semibold text-on-surface block">
                Public Visitor (Signed Out)
              </span>
              <span className="text-xs text-on-surface-muted block mt-0.5">
                Browse public listings; protected checkout &amp; portals prompt sign-in
              </span>
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
};
