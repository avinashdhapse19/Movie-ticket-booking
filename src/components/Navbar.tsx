import { Menu, Ticket, User, X } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../context/AuthContext';

export type AppRoute =
  | { page: 'home'; section?: 'cinemas' }
  | { page: 'movie'; movieId: string }
  | { page: 'book'; showId: string }
  | { page: 'confirmation'; bookingId: string }
  | { page: 'bookings' }
  | { page: 'profile' }
  | { page: 'auth'; mode?: 'login' | 'register' | 'forgot' | 'admin'; redirectAfter?: AppRoute }
  | { page: 'admin' };

interface NavbarProps {
  route: AppRoute;
  navigate: (next: AppRoute) => void;
}

export function Navbar({ route, navigate }: NavbarProps) {
  const { user, isAuthenticated, isAdmin, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleNav = (next: AppRoute) => {
    setMobileOpen(false);
    navigate(next);
  };

  const handleSignOut = async () => {
    setMobileOpen(false);
    await logout();
    navigate({ page: 'home' });
  };

  const isActive = (target: string) => {
    if (target === 'movies') return route.page === 'home' && route.section !== 'cinemas';
    if (target === 'cinemas') return route.page === 'home' && route.section === 'cinemas';
    return route.page === target;
  };

  const navLinkClass = (active: boolean) =>
    `relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
      active ? 'text-white' : 'text-slate-300 hover:text-white'
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.08] bg-[#080B12]/90 backdrop-blur-md no-print">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Brand wordmark (single line) */}
        <button
          type="button"
          onClick={() => handleNav({ page: 'home' })}
          className="flex items-center gap-2.5 text-xl font-bold tracking-tight text-white font-display whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 rounded"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-md bg-gradient-to-br from-[#E11D48] to-[#9F1239] text-white">
            <Ticket className="h-4 w-4" />
          </span>
          CineBook
        </button>

        {/* Zone 2: Concise single-line navigation links */}
        <nav className="hidden md:flex items-center gap-7" aria-label="Primary navigation">
          <button type="button" onClick={() => handleNav({ page: 'home' })} className={navLinkClass(isActive('movies'))}>
            Movies
            {isActive('movies') && <span className="absolute inset-x-0 -bottom-[21px] h-[2px] bg-[#E11D48]" />}
          </button>
          <button
            type="button"
            onClick={() => handleNav({ page: 'home', section: 'cinemas' })}
            className={navLinkClass(isActive('cinemas'))}
          >
            Cinemas
            {isActive('cinemas') && <span className="absolute inset-x-0 -bottom-[21px] h-[2px] bg-[#E11D48]" />}
          </button>
          <button
            type="button"
            onClick={() =>
              handleNav(
                isAuthenticated
                  ? { page: 'bookings' }
                  : { page: 'auth', mode: 'login', redirectAfter: { page: 'bookings' } }
              )
            }
            className={navLinkClass(isActive('bookings'))}
          >
            My Bookings
            {isActive('bookings') && <span className="absolute inset-x-0 -bottom-[21px] h-[2px] bg-[#E11D48]" />}
          </button>
          <button
            type="button"
            onClick={() =>
              handleNav(
                isAdmin
                  ? { page: 'admin' }
                  : { page: 'auth', mode: 'admin', redirectAfter: { page: 'admin' } }
              )
            }
            className={navLinkClass(isActive('admin'))}
          >
            Admin
            {isActive('admin') && <span className="absolute inset-x-0 -bottom-[21px] h-[2px] bg-[#E11D48]" />}
          </button>
        </nav>

        {/* Zone 3: Primary action */}
        <div className="hidden md:flex items-center gap-3 shrink-0">
          {isAuthenticated && user ? (
            <button
              type="button"
              onClick={() => handleNav({ page: 'profile' })}
              className="flex items-center gap-2 rounded-lg border border-white/10 bg-[#111622] px-4 py-2 text-sm font-medium text-white hover:bg-[#1A2233] transition-colors whitespace-nowrap shrink-0"
            >
              <User className="h-4 w-4 text-rose-400" />
              <span className="max-w-[130px] truncate">{user.name}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleNav({ page: 'auth', mode: 'login' })}
              className="rounded-lg bg-gradient-to-r from-[#E11D48] to-[#BE123C] px-5 py-2 text-sm font-semibold text-white hover:from-[#F43F5E] hover:to-[#E11D48] transition-all whitespace-nowrap shrink-0"
            >
              Sign In
            </button>
          )}
        </div>

        {/* Mobile menu button */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          className="md:hidden inline-flex h-10 w-10 items-center justify-center rounded-lg border border-white/10 text-slate-200 hover:text-white"
          aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile navigation drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-white/[0.08] bg-[#0B0F19] px-4 py-4 space-y-2">
          <button
            type="button"
            onClick={() => handleNav({ page: 'home' })}
            className="block w-full rounded-lg px-3 py-2.5 text-left text-sm font-medium text-slate-200 hover:bg-white/5 hover:text-white"
          >
            Movies
          </button>
          <button
            type="button"
            onClick={() => handleNav({ page: 'home', section: 'cinemas' })}
            className="block w-full rounded-lg px-3 py-2.5 text-left text-sm font-medium text-slate-200 hover:bg-white/5 hover:text-white"
          >
            Cinemas
          </button>
          <button
            type="button"
            onClick={() =>
              handleNav(
                isAuthenticated
                  ? { page: 'bookings' }
                  : { page: 'auth', mode: 'login', redirectAfter: { page: 'bookings' } }
              )
            }
            className="block w-full rounded-lg px-3 py-2.5 text-left text-sm font-medium text-slate-200 hover:bg-white/5 hover:text-white"
          >
            My Bookings
          </button>
          <button
            type="button"
            onClick={() =>
              handleNav(
                isAdmin
                  ? { page: 'admin' }
                  : { page: 'auth', mode: 'admin', redirectAfter: { page: 'admin' } }
              )
            }
            className="block w-full rounded-lg px-3 py-2.5 text-left text-sm font-medium text-slate-200 hover:bg-white/5 hover:text-white"
          >
            Admin Dashboard
          </button>
          <div className="pt-2 border-t border-white/[0.08] flex flex-col gap-2">
            {isAuthenticated && user ? (
              <>
                <button
                  type="button"
                  onClick={() => handleNav({ page: 'profile' })}
                  className="block w-full rounded-lg bg-[#161D2C] px-3 py-2.5 text-left text-sm font-medium text-white"
                >
                  Profile ({user.name})
                </button>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="block w-full rounded-lg border border-white/10 px-3 py-2.5 text-left text-sm font-medium text-rose-400"
                >
                  Sign Out
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => handleNav({ page: 'auth', mode: 'login' })}
                className="w-full rounded-lg bg-gradient-to-r from-[#E11D48] to-[#BE123C] px-4 py-2.5 text-sm font-semibold text-white"
              >
                Sign In / Register
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
