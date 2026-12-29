import { Ticket } from 'lucide-react';
import type { AppRoute } from './Navbar';

export function Footer({ navigate }: { navigate: (route: AppRoute) => void }) {
  return (
    <footer className="border-t border-white/[0.08] bg-[#06090F] no-print">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-lg font-bold font-display text-white">
            <span className="flex h-6 w-6 items-center justify-center rounded bg-[#E11D48] text-white">
              <Ticket className="h-3.5 w-3.5" />
            </span>
            CineBook
          </div>
          <p className="text-sm text-slate-400">
            Real-time movie discovery, interactive auditorium seating, and instant ticket confirmation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-6 text-sm text-slate-400">
          <button type="button" onClick={() => navigate({ page: 'home' })} className="hover:text-white transition-colors">
            Now Showing
          </button>
          <button type="button" onClick={() => navigate({ page: 'home', section: 'cinemas' })} className="hover:text-white transition-colors">
            Cinemas
          </button>
          <button type="button" onClick={() => navigate({ page: 'bookings' })} className="hover:text-white transition-colors">
            My Bookings
          </button>
          <button type="button" onClick={() => navigate({ page: 'auth', mode: 'admin' })} className="hover:text-white transition-colors">
            Admin Console
          </button>
        </div>

        <p className="text-xs text-slate-500">
          © {new Date().getFullYear()} CineBook. Simulated checkout for academic demonstration.
        </p>
      </div>
    </footer>
  );
}
