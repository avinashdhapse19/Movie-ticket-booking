import { LogOut, Star, Ticket, User } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import type { AppRoute } from '../components/Navbar';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../lib/api';
import { formatDateFull, formatDateTime } from '../lib/format';
import type { Booking, Feedback } from '../types';

export function ProfilePage({ navigate }: { navigate: (route: AppRoute) => void }) {
  const { user, isAuthenticated, isAdmin, updateProfile, logout } = useAuth();
  const { showToast } = useToast();

  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [saving, setSaving] = useState(false);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [feedback, setFeedback] = useState<Feedback[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isAuthenticated) {
      navigate({ page: 'auth', mode: 'login', redirectAfter: { page: 'profile' } });
      return;
    }
    if (user) {
      setName(user.name);
      setPhone(user.phone || '');
    }
    Promise.all([api.getMyBookings(), api.getMyFeedback()])
      .then(([bRes, fRes]) => {
        setBookings(bRes.bookings);
        setFeedback(fRes.feedback);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [isAuthenticated, user?.userId]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateProfile({ name: name.trim(), phone: phone.trim() });
      showToast('Profile updated.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update profile.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSignOut = async () => {
    await logout();
    showToast('Signed out successfully.', 'info');
    navigate({ page: 'home' });
  };

  if (!user) return null;

  return (
    <div className="min-h-screen bg-[#080B12] py-10 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/[0.08] pb-6">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-gradient-to-br from-[#E11D48] to-[#9F1239] text-white">
              <User className="h-7 w-7" />
            </div>
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">{user.name}</h1>
              <p className="text-sm text-slate-400">
                {user.email} · {user.role === 'admin' ? 'Administrator' : 'Customer'} · Joined {formatDateFull(user.createdAt)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 self-start sm:self-center">
            {isAdmin && (
              <button
                type="button"
                onClick={() => navigate({ page: 'admin' })}
                className="rounded-lg bg-gradient-to-r from-[#E11D48] to-[#BE123C] px-4 py-2 text-sm font-semibold text-white"
              >
                Admin Dashboard
              </button>
            )}
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-2 rounded-lg border border-white/15 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-white/5"
            >
              <LogOut className="h-4 w-4" />
              Sign Out
            </button>
          </div>
        </div>

        {/* Account Summary Row */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-xl border border-white/[0.08] bg-[#111622] p-5">
            <p className="text-xs text-slate-400">Total Bookings</p>
            <p className="mt-1 font-display text-3xl font-bold text-white tabular-nums">{bookings.length}</p>
          </div>
          <div className="rounded-xl border border-white/[0.08] bg-[#111622] p-5">
            <p className="text-xs text-slate-400">Confirmed Reservations</p>
            <p className="mt-1 font-display text-3xl font-bold text-emerald-400 tabular-nums">
              {bookings.filter((b) => b.bookingStatus === 'Confirmed').length}
            </p>
          </div>
          <div className="rounded-xl border border-white/[0.08] bg-[#111622] p-5">
            <p className="text-xs text-slate-400">Submitted Reviews</p>
            <p className="mt-1 font-display text-3xl font-bold text-amber-400 tabular-nums">{feedback.length}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[360px_1fr] gap-8 items-start">
          {/* Edit profile form */}
          <form onSubmit={handleSave} className="rounded-xl border border-white/[0.08] bg-[#111622] p-6 space-y-4">
            <h2 className="font-display text-lg font-semibold text-white">Profile Details</h2>
            <div>
              <label htmlFor="prof-name" className="block text-xs text-slate-400 mb-1.5">
                Full Name
              </label>
              <input
                id="prof-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-lg border border-white/10 bg-[#0B0F19] px-3.5 py-2.5 text-sm text-white focus:border-rose-500 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="prof-email" className="block text-xs text-slate-400 mb-1.5">
                Email Address
              </label>
              <input
                id="prof-email"
                type="email"
                disabled
                value={user.email}
                className="w-full rounded-lg border border-white/5 bg-[#0B0F19]/60 px-3.5 py-2.5 text-sm text-slate-400 cursor-not-allowed"
              />
            </div>
            <div>
              <label htmlFor="prof-phone" className="block text-xs text-slate-400 mb-1.5">
                Phone Number
              </label>
              <input
                id="prof-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full rounded-lg border border-white/10 bg-[#0B0F19] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-rose-500 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-lg bg-gradient-to-r from-[#E11D48] to-[#BE123C] py-2.5 text-sm font-semibold text-white hover:from-[#F43F5E] hover:to-[#E11D48] disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </form>

          {/* Submitted Feedback History */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-white">My Reviews</h2>
              <button
                type="button"
                onClick={() => navigate({ page: 'bookings' })}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-400 hover:text-rose-300"
              >
                <Ticket className="h-3.5 w-3.5" />
                View All Bookings
              </button>
            </div>

            {loading ? (
              <div className="h-32 rounded-xl bg-[#111622] animate-pulse" />
            ) : feedback.length === 0 ? (
              <div className="rounded-xl border border-white/[0.08] bg-[#111622] p-8 text-center text-sm text-slate-400">
                You have not submitted any movie reviews yet. Open a movie page to share your rating.
              </div>
            ) : (
              <div className="space-y-3">
                {feedback.map((item) => (
                  <article
                    key={item.feedbackId}
                    className="rounded-xl border border-white/[0.08] bg-[#111622] p-5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => navigate({ page: 'movie', movieId: item.movieId })}
                        className="font-semibold text-white hover:text-rose-300 transition-colors"
                      >
                        {item.movieTitle}
                      </button>
                      <div className="flex items-center gap-0.5 text-amber-400">
                        {Array.from({ length: 5 }).map((_, i) => (
                          <Star
                            key={i}
                            className={`h-3.5 w-3.5 ${i < item.rating ? 'fill-amber-400' : 'text-slate-600'}`}
                          />
                        ))}
                      </div>
                    </div>
                    <p className="text-sm text-slate-300">{item.review}</p>
                    <p className="text-xs text-slate-500 tabular-nums">{formatDateTime(item.createdAt)}</p>
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
