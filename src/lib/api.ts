import type {
  AdminBootstrapStatus,
  AdminStats,
  Booking,
  Cinema,
  Feedback,
  Movie,
  Seat,
  Show,
  UserProfile,
} from '../types';

let inMemoryToken: string | null = null;

export function setApiToken(token: string | null) {
  inMemoryToken = token;
}

export function getApiToken(): string | null {
  return inMemoryToken;
}

export class ApiError extends Error {
  status: number;
  conflicts?: string[];
  constructor(message: string, status: number, conflicts?: string[]) {
    super(message);
    this.status = status;
    this.conflicts = conflicts;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (inMemoryToken) {
    headers.Authorization = `Bearer ${inMemoryToken}`;
  }

  const res = await fetch(path, { ...options, headers });
  let body: any = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }

  if (!res.ok) {
    throw new ApiError(
      body?.error || `Request failed (${res.status})`,
      res.status,
      body?.conflicts
    );
  }
  return body as T;
}

export const api = {
  // Movies & Cinemas
  getMovies: (params?: { q?: string; genre?: string; language?: string; status?: string; sort?: string }) => {
    const sp = new URLSearchParams();
    if (params?.q) sp.set('q', params.q);
    if (params?.genre) sp.set('genre', params.genre);
    if (params?.language) sp.set('language', params.language);
    if (params?.status) sp.set('status', params.status);
    if (params?.sort) sp.set('sort', params.sort);
    const qs = sp.toString();
    return request<{ movies: Movie[] }>(`/api/movies${qs ? `?${qs}` : ''}`);
  },
  getMovieDetails: (movieId: string) =>
    request<{ movie: Movie; shows: Show[]; cinemas: Cinema[]; feedback: Feedback[] }>(
      `/api/movies/${encodeURIComponent(movieId)}`
    ),
  getCinemas: () => request<{ cinemas: (Cinema & { activeShows: number })[] }>('/api/cinemas'),
  getShowDetails: (showId: string) =>
    request<{
      show: Show;
      movie: Movie | null;
      cinema: Cinema | null;
      seats: Seat[];
      convenienceFeePerTicket: number;
    }>(`/api/shows/${encodeURIComponent(showId)}`),

  // Auth
  getAdminBootstrapStatus: () => request<AdminBootstrapStatus>('/api/admin/bootstrap-status'),
  register: (payload: { name: string; email: string; phone?: string; password: string }) =>
    request<{ token: string; user: UserProfile }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  login: (payload: { email: string; password: string }) =>
    request<{ token: string; user: UserProfile }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  adminSetup: (payload: { name: string; email: string; password: string }) =>
    request<{ token: string; user: UserProfile }>('/api/admin/setup', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  adminPasscodeLogin: (passcode: string) =>
    request<{ token: string; user: UserProfile }>('/api/admin/passcode-login', {
      method: 'POST',
      body: JSON.stringify({ passcode }),
    }),
  logout: () => request<{ success: boolean }>('/api/auth/logout', { method: 'POST' }),
  forgotPassword: (email: string) =>
    request<{ message: string; previewResetCode: string }>('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),
  resetPassword: (payload: { email: string; code: string; newPassword: string }) =>
    request<{ message: string }>('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getMe: () =>
    request<{ user: UserProfile; stats: { bookingCount: number; feedbackCount: number } }>('/api/auth/me'),
  updateProfile: (payload: { name: string; phone: string }) =>
    request<{ user: UserProfile }>('/api/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  // Bookings
  createBooking: (payload: { showId: string; seatNumbers: string[]; paymentMethod: string }) =>
    request<{ booking: Booking }>('/api/bookings', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getMyBookings: () => request<{ bookings: Booking[] }>('/api/bookings/me'),
  getBooking: (bookingId: string) =>
    request<{ booking: Booking }>(`/api/bookings/${encodeURIComponent(bookingId)}`),
  cancelBooking: (bookingId: string, reason?: string) =>
    request<{ booking: Booking }>(`/api/bookings/${encodeURIComponent(bookingId)}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  // Feedback
  getMyFeedback: () => request<{ feedback: Feedback[] }>('/api/feedback/me'),
  submitFeedback: (payload: { movieId: string; rating: number; review: string }) =>
    request<{ feedback: Feedback; updated: boolean }>('/api/feedback', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Admin
  getAdminStats: () => request<{ stats: AdminStats }>('/api/admin/stats'),
  getAdminOverview: () =>
    request<{
      movies: Movie[];
      cinemas: Cinema[];
      shows: Show[];
      bookings: Booking[];
      customers: UserProfile[];
      feedback: Feedback[];
    }>('/api/admin/overview'),
  createMovie: (payload: Record<string, unknown>) =>
    request<{ movie: Movie }>('/api/admin/movies', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateMovie: (movieId: string, payload: Record<string, unknown>) =>
    request<{ movie: Movie }>(`/api/admin/movies/${encodeURIComponent(movieId)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteMovie: (movieId: string) =>
    request<{ success: boolean }>(`/api/admin/movies/${encodeURIComponent(movieId)}`, {
      method: 'DELETE',
    }),
  createCinema: (payload: { cinemaName: string; location: string; totalScreens: number; amenities: string[] }) =>
    request<{ cinema: Cinema }>('/api/admin/cinemas', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteCinema: (cinemaId: string) =>
    request<{ success: boolean }>(`/api/admin/cinemas/${encodeURIComponent(cinemaId)}`, {
      method: 'DELETE',
    }),
  createShow: (payload: {
    movieId: string;
    cinemaId: string;
    screenNumber: number;
    showDate: string;
    showTime: string;
    regularPrice: number;
    premiumPrice: number;
    reclinerPrice: number;
  }) =>
    request<{ show: Show }>('/api/admin/shows', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateShowPricing: (showId: string, payload: { regularPrice: number; premiumPrice: number; reclinerPrice: number }) =>
    request<{ show: Show }>(`/api/admin/shows/${encodeURIComponent(showId)}/pricing`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteShow: (showId: string) =>
    request<{ success: boolean }>(`/api/admin/shows/${encodeURIComponent(showId)}`, {
      method: 'DELETE',
    }),
  deleteFeedback: (feedbackId: string) =>
    request<{ success: boolean }>(`/api/admin/feedback/${encodeURIComponent(feedbackId)}`, {
      method: 'DELETE',
    }),
};
