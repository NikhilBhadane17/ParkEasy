import React from 'react';
import { ParkEaseProvider, useParkEase } from './context/ParkEaseContext';
import { TopBar } from './components/TopBar';
import { SearchView } from './components/SearchView';
import { ListingDetailView } from './components/ListingDetailView';
import { CheckoutView } from './components/CheckoutView';
import { MyBookingsView } from './components/MyBookingsView';
import { ProfileView } from './components/ProfileView';
import { ProviderPortalView } from './components/ProviderPortalView';
import { AdminConsoleView } from './components/AdminConsoleView';
import { AuthView } from './components/AuthView';

const ParkEaseShell: React.FC = () => {
  const { route, navigate } = useParkEase();

  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface">
      <TopBar />

      <main className="flex-1">
        {route.page === 'search' && <SearchView />}
        {route.page === 'listing' && <ListingDetailView listingId={route.listingId} />}
        {route.page === 'checkout' && <CheckoutView bookingId={route.bookingId} />}
        {route.page === 'bookings' && <MyBookingsView />}
        {route.page === 'profile' && <ProfileView />}
        {route.page === 'provider' && <ProviderPortalView />}
        {route.page === 'admin' && <AdminConsoleView />}
        {route.page === 'auth' && <AuthView redirectTo={route.redirectTo} />}
      </main>

      <footer className="border-t border-outline-variant bg-surface-card mt-12">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-on-surface-muted">
          <span>
            ParkEase · Smart Parking Discovery &amp; Reservation Marketplace (India Pilot)
          </span>
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => navigate({ page: 'search' })}
              className="hover:text-on-surface cursor-pointer"
            >
              Discovery
            </button>
            <button
              type="button"
              onClick={() => navigate({ page: 'bookings' })}
              className="hover:text-on-surface cursor-pointer"
            >
              Cancellation &amp; Support
            </button>
            <button
              type="button"
              onClick={() => navigate({ page: 'auth' })}
              className="hover:text-on-surface cursor-pointer"
            >
              Provider Onboarding
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default function App() {
  return (
    <ParkEaseProvider>
      <ParkEaseShell />
    </ParkEaseProvider>
  );
}
