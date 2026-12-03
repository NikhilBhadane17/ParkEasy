import React, { useState } from 'react';
import { CarFront, ChevronDown, Menu, User, X } from 'lucide-react';
import { useParkEase } from '../context/ParkEaseContext';
import { AppRoute } from '../types/parkease';

export const TopBar: React.FC = () => {
  const { route, navigate, currentUser, currentRole } = useParkEase();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems: { label: string; target: AppRoute; activePages: AppRoute['page'][] }[] = [
    { label: 'Search', target: { page: 'search' }, activePages: ['search', 'listing', 'checkout'] },
    { label: 'My Bookings', target: { page: 'bookings' }, activePages: ['bookings', 'profile'] },
    { label: 'Provider', target: { page: 'provider' }, activePages: ['provider'] },
    { label: 'Admin', target: { page: 'admin' }, activePages: ['admin'] },
  ];

  const handleNav = (target: AppRoute) => {
    setMobileMenuOpen(false);
    navigate(target);
  };

  return (
    <header className="sticky top-0 z-30 bg-surface-card border-b border-outline-variant">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => handleNav({ page: 'search' })}
          className="inline-flex items-center gap-2.5 text-on-surface hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary rounded-md whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-primary text-on-primary">
            <CarFront className="w-4 h-4" aria-hidden="true" />
          </span>
          <span className="font-display text-lg font-bold tracking-tight">ParkEase</span>
        </button>

        {/* Zone 2: 4 Clean Single-Line Text Nav Links */}
        <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-7">
          {navItems.map((item) => {
            const isActive = item.activePages.includes(route.page);
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => handleNav(item.target)}
                aria-current={isActive ? 'page' : undefined}
                className={`py-1 text-sm font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                  isActive
                    ? 'text-primary border-primary'
                    : 'text-on-surface-muted border-transparent hover:text-on-surface hover:border-outline-variant'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center gap-3 shrink-0">
          {currentUser ? (
            <button
              type="button"
              onClick={() =>
                handleNav(
                  currentRole === 'customer'
                    ? { page: 'profile' }
                    : { page: 'auth', redirectTo: route.page }
                )
              }
              className="hidden sm:inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-outline-variant bg-surface-card text-on-surface text-sm font-medium hover:bg-surface-muted transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <User className="w-4 h-4 text-primary" aria-hidden="true" />
              <span className="max-w-[140px] truncate">{currentUser.name}</span>
              <ChevronDown className="w-3.5 h-3.5 text-on-surface-muted" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleNav({ page: 'auth', redirectTo: route.page })}
              className="inline-flex items-center justify-center px-4 py-2 rounded-lg bg-primary text-on-primary text-sm font-semibold hover:bg-primary-hover transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In
            </button>
          )}

          <button
            type="button"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-outline-variant text-on-surface hover:bg-surface-muted cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Nav Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-outline-variant bg-surface-card px-4 py-3 flex flex-col gap-1">
          {navItems.map((item) => {
            const isActive = item.activePages.includes(route.page);
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => handleNav(item.target)}
                className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-primary-tint text-primary'
                    : 'text-on-surface-muted hover:bg-surface-muted hover:text-on-surface'
                }`}
              >
                {item.label}
              </button>
            );
          })}
          {currentUser && (
            <button
              type="button"
              onClick={() => handleNav({ page: 'auth', redirectTo: route.page })}
              className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-primary hover:bg-surface-muted cursor-pointer"
            >
              Account &amp; Role Switcher ({currentUser.name})
            </button>
          )}
        </div>
      )}
    </header>
  );
};
