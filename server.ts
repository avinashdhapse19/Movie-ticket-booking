import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import {
  constantTimeEquals,
  createSessionToken,
  hashPassword,
  isValidImageUrl,
  revokeSessionToken,
  sanitizeText,
  verifyPassword,
  verifySessionToken,
} from './server/auth.ts';
import {
  CONVENIENCE_FEE_PER_TICKET,
  DEFAULT_COLS,
  generateBookingId,
  generateSeatsForShow,
  readDb,
  runTransaction,
  type StoredUser,
} from './server/db.ts';
import type {
  AdminStats,
  Booking,
  BookingSeatDetail,
  Cinema,
  Feedback,
  Movie,
  Seat,
  Show,
  UserProfile,
} from './src/types.ts';

dotenv.config();

interface AuthedRequest extends Request {
  user?: StoredUser;
  authToken?: string;
}

const PORT = Number(process.env.PORT) || 3000;
const app = express();
app.use(express.json({ limit: '1mb' }));

// Track SSE clients per showId for real-time seat updates
const showStreamClients = new Map<string, Set<Response>>();

function broadcastShowSeats(showId: string, seats: Seat[]): void {
  const clients = showStreamClients.get(showId);
  if (!clients || clients.size === 0) return;
  const payload = `data: ${JSON.stringify({ type: 'seats', showId, seats })}\n\n`;
  for (const res of clients) {
    try {
      res.write(payload);
    } catch {
      clients.delete(res);
    }
  }
}

function toSafeUser(user: StoredUser): UserProfile {
  return {
    userId: user.userId,
    name: user.name,
    email: user.email,
    role: user.role,
    phone: user.phone,
    createdAt: user.createdAt,
  };
}

function getBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || typeof authHeader !== 'string') return null;
  if (!authHeader.startsWith('Bearer ')) return null;
  return authHeader.slice(7).trim() || null;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = getBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }
  const db = readDb();
  const user = db.users.find((u) => u.userId === payload.userId);
  if (!user) {
    res.status(401).json({ error: 'Account not found. Please sign in again.' });
    return;
  }
  req.user = user;
  req.authToken = token;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (req.user?.role !== 'admin') {
      res.status(403).json({ error: 'Administrator access required.' });
      return;
    }
    next();
  });
}

function enrichMovie(movie: Movie, feedbackList: Feedback[]): Movie {
  const movieFeedback = feedbackList.filter((f) => f.movieId === movie.movieId);
  const reviewCount = movieFeedback.length;
  const averageUserRating =
    reviewCount > 0
      ? Number((movieFeedback.reduce((acc, f) => acc + f.rating, 0) / reviewCount).toFixed(1))
      : null;
  return { ...movie, reviewCount, averageUserRating };
}

function enrichShow(show: Show): Show {
  const db = readDb();
  const cinema = db.cinemas.find((c) => c.cinemaId === show.cinemaId);
  const movie = db.movies.find((m) => m.movieId === show.movieId);
  const showSeats = db.seats.filter((s) => s.showId === show.showId);
  const availableCount = showSeats.filter((s) => s.status === 'available').length;
  return {
    ...show,
    cinemaName: cinema?.cinemaName || 'Unknown Cinema',
    cinemaLocation: cinema?.location || '',
    movieTitle: movie?.title || 'Unknown Movie',
    availableCount,
    totalCount: showSeats.length,
  };
}

function isCancellationEligible(booking: Booking): boolean {
  if (booking.bookingStatus !== 'Confirmed') return false;
  const showDate = booking.showDate;
  const nowDate = new Date().toISOString().slice(0, 10);
  // Allow cancellation for today or any future show date
  return showDate >= nowDate;
}

// ------------------------------------------------------------------
// Public Health & Catalog Routes
// ------------------------------------------------------------------
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.get('/api/admin/bootstrap-status', (_req, res) => {
  const db = readDb();
  const adminExists = db.users.some((u) => u.role === 'admin');
  const envPasscodeConfigured = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
  res.json({ adminExists, envPasscodeConfigured });
});

app.get('/api/movies', (req, res) => {
  const db = readDb();
  const q = sanitizeText(req.query.q, 80).toLowerCase();
  const genre = sanitizeText(req.query.genre, 40).toLowerCase();
  const language = sanitizeText(req.query.language, 40).toLowerCase();
  const status = sanitizeText(req.query.status, 20).toLowerCase();
  const sort = sanitizeText(req.query.sort, 20).toLowerCase();

  let movies = db.movies.map((m) => enrichMovie(m, db.feedback));

  if (q) {
    movies = movies.filter(
      (m) =>
        m.title.toLowerCase().includes(q) ||
        m.genre.toLowerCase().includes(q) ||
        m.language.toLowerCase().includes(q) ||
        m.director.toLowerCase().includes(q) ||
        m.cast.some((c) => c.toLowerCase().includes(q))
    );
  }
  if (genre && genre !== 'all') {
    movies = movies.filter((m) => m.genre.toLowerCase() === genre);
  }
  if (language && language !== 'all') {
    movies = movies.filter((m) => m.language.toLowerCase() === language);
  }
  if (status === 'showing' || status === 'upcoming') {
    movies = movies.filter((m) => m.status === status);
  }

  if (sort === 'rating') {
    movies.sort((a, b) => b.rating - a.rating);
  } else if (sort === 'release') {
    movies.sort((a, b) => b.releaseDate.localeCompare(a.releaseDate));
  } else if (sort === 'title') {
    movies.sort((a, b) => a.title.localeCompare(b.title));
  } else {
    movies.sort((a, b) => b.popularity - a.popularity);
  }

  res.json({ movies });
});

app.get('/api/movies/:movieId', (req, res) => {
  const db = readDb();
  const movie = db.movies.find((m) => m.movieId === req.params.movieId);
  if (!movie) {
    res.status(404).json({ error: 'Movie not found.' });
    return;
  }
  const shows = db.shows
    .filter((s) => s.movieId === movie.movieId)
    .map(enrichShow)
    .sort((a, b) => `${a.showDate} ${a.showTime}`.localeCompare(`${b.showDate} ${b.showTime}`));
  const feedback = db.feedback
    .filter((f) => f.movieId === movie.movieId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  res.json({
    movie: enrichMovie(movie, db.feedback),
    shows,
    cinemas: db.cinemas,
    feedback,
  });
});

app.get('/api/cinemas', (_req, res) => {
  const db = readDb();
  const enriched = db.cinemas.map((cinema) => {
    const showCount = db.shows.filter((s) => s.cinemaId === cinema.cinemaId).length;
    return { ...cinema, activeShows: showCount };
  });
  res.json({ cinemas: enriched });
});

app.get('/api/shows/:showId', (req, res) => {
  const db = readDb();
  const show = db.shows.find((s) => s.showId === req.params.showId);
  if (!show) {
    res.status(404).json({ error: 'Show not found.' });
    return;
  }
  const movie = db.movies.find((m) => m.movieId === show.movieId);
  const cinema = db.cinemas.find((c) => c.cinemaId === show.cinemaId);
  const seats = db.seats
    .filter((s) => s.showId === show.showId)
    .sort((a, b) => (a.row === b.row ? a.col - b.col : a.row.localeCompare(b.row)));

  res.json({
    show: enrichShow(show),
    movie: movie ? enrichMovie(movie, db.feedback) : null,
    cinema: cinema || null,
    seats,
    convenienceFeePerTicket: CONVENIENCE_FEE_PER_TICKET,
  });
});

// Real-time Server-Sent Events stream for live seat availability
app.get('/api/shows/:showId/stream', (req, res) => {
  const showId = req.params.showId;
  const db = readDb();
  if (!db.shows.some((s) => s.showId === showId)) {
    res.status(404).json({ error: 'Show not found.' });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  let set = showStreamClients.get(showId);
  if (!set) {
    set = new Set();
    showStreamClients.set(showId, set);
  }
  set.add(res);

  const seats = db.seats
    .filter((s) => s.showId === showId)
    .sort((a, b) => (a.row === b.row ? a.col - b.col : a.row.localeCompare(b.row)));
  res.write(`data: ${JSON.stringify({ type: 'seats', showId, seats })}\n\n`);

  const keepAlive = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(keepAlive);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(keepAlive);
    const clients = showStreamClients.get(showId);
    if (clients) {
      clients.delete(res);
      if (clients.size === 0) showStreamClients.delete(showId);
    }
  });
});

// ------------------------------------------------------------------
// Authentication Routes
// ------------------------------------------------------------------
app.post('/api/auth/register', async (req, res) => {
  const name = sanitizeText(req.body?.name, 80);
  const email = sanitizeText(req.body?.email, 120).toLowerCase();
  const phone = sanitizeText(req.body?.phone, 20);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (name.length < 2) {
    res.status(400).json({ error: 'Please enter your full name (at least 2 characters).' });
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  if (password.length < 6) {
    res.status(400).json({ error: 'Password must be at least 6 characters long.' });
    return;
  }

  try {
    const result = await runTransaction((db) => {
      if (db.users.some((u) => u.email === email)) {
        return { error: 'An account with this email already exists.' as const };
      }
      const user: StoredUser = {
        userId: `usr_${crypto.randomUUID().slice(0, 12)}`,
        name,
        email,
        passwordHash: hashPassword(password),
        role: 'customer', // Strictly enforce customer role on self-registration
        phone,
        createdAt: new Date().toISOString(),
      };
      db.users.push(user);
      return { user };
    });

    if ('error' in result) {
      res.status(409).json({ error: result.error });
      return;
    }

    const token = createSessionToken(result.user.userId, result.user.role);
    res.status(201).json({ token, user: toSafeUser(result.user) });
  } catch {
    res.status(500).json({ error: 'Unable to create account right now.' });
  }
});

app.post('/api/auth/login', (req, res) => {
  const email = sanitizeText(req.body?.email, 120).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  const db = readDb();
  const user = db.users.find((u) => u.email === email);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const token = createSessionToken(user.userId, user.role);
  res.json({ token, user: toSafeUser(user) });
});

// One-time Admin Setup (only available when no admin exists and ADMIN_PASSCODE is unset)
app.post('/api/admin/setup', async (req, res) => {
  const envConfigured = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
  if (envConfigured) {
    res.status(403).json({ error: 'Admin passcode is managed via environment settings.' });
    return;
  }

  const name = sanitizeText(req.body?.name, 80) || 'CineBook Admin';
  const email = sanitizeText(req.body?.email, 120).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Please enter a valid admin email address.' });
    return;
  }
  if (password.length < 8) {
    res.status(400).json({ error: 'Admin password must be at least 8 characters long.' });
    return;
  }

  try {
    const result = await runTransaction((db) => {
      if (db.users.some((u) => u.role === 'admin')) {
        return { error: 'Admin account has already been claimed. Please sign in.' as const, status: 409 as const };
      }
      const existing = db.users.find((u) => u.email === email);
      if (existing) {
        return { error: 'This email is already registered as a customer account.' as const, status: 409 as const };
      }
      const adminUser: StoredUser = {
        userId: `adm_${crypto.randomUUID().slice(0, 10)}`,
        name,
        email,
        passwordHash: hashPassword(password),
        role: 'admin',
        phone: '',
        createdAt: new Date().toISOString(),
      };
      db.users.push(adminUser);
      return { user: adminUser };
    });

    if ('error' in result && result.error) {
      res.status(result.status ?? 409).json({ error: result.error });
      return;
    }

    const token = createSessionToken(result.user.userId, result.user.role);
    res.status(201).json({ token, user: toSafeUser(result.user) });
  } catch {
    res.status(500).json({ error: 'Failed to complete admin setup.' });
  }
});

// Admin passcode login (only active when process.env.ADMIN_PASSCODE is configured)
app.post('/api/admin/passcode-login', async (req, res) => {
  const configuredPasscode = process.env.ADMIN_PASSCODE?.trim();
  if (!configuredPasscode) {
    res.status(403).json({ error: 'Admin passcode login is not configured.' });
    return;
  }
  const supplied = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
  if (!constantTimeEquals(supplied, configuredPasscode)) {
    res.status(401).json({ error: 'Incorrect administrator passcode.' });
    return;
  }

  const adminUser = await runTransaction((db) => {
    let existing = db.users.find((u) => u.role === 'admin' && u.email === 'admin@cinebook.local');
    if (!existing) {
      existing = {
        userId: `adm_env_${crypto.randomUUID().slice(0, 8)}`,
        name: 'CineBook Administrator',
        email: 'admin@cinebook.local',
        passwordHash: hashPassword(crypto.randomBytes(32).toString('hex')),
        role: 'admin',
        phone: '',
        createdAt: new Date().toISOString(),
      };
      db.users.push(existing);
    }
    return existing;
  });

  const token = createSessionToken(adminUser.userId, 'admin');
  res.json({ token, user: toSafeUser(adminUser) });
});

app.post('/api/auth/logout', (req, res) => {
  const token = getBearerToken(req);
  if (token) {
    revokeSessionToken(token);
  }
  res.json({ success: true });
});

app.post('/api/auth/forgot-password', async (req, res) => {
  const email = sanitizeText(req.body?.email, 120).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }

  const code = String(crypto.randomInt(100000, 999999));
  const result = await runTransaction((db) => {
    const user = db.users.find((u) => u.email === email);
    if (!user) return { found: false };
    // Invalidate older reset codes for this email
    db.passwordResets = db.passwordResets.filter((r) => r.email !== email);
    db.passwordResets.push({
      email,
      codeHash: hashPassword(code),
      expiresAt: Date.now() + 15 * 60 * 1000,
      used: false,
    });
    return { found: true };
  });

  if (!result.found) {
    res.status(404).json({ error: 'No account found with that email address.' });
    return;
  }

  // Academic preview mode: return the one-time reset code so flow is testable without SMTP
  res.json({
    message: 'A 6-digit password reset code has been generated (valid for 15 minutes).',
    previewResetCode: code,
  });
});

app.post('/api/auth/reset-password', async (req, res) => {
  const email = sanitizeText(req.body?.email, 120).toLowerCase();
  const code = sanitizeText(req.body?.code, 10);
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

  if (!email || !code || newPassword.length < 6) {
    res.status(400).json({ error: 'Valid email, reset code, and password (6+ chars) are required.' });
    return;
  }

  const result = await runTransaction((db) => {
    const record = db.passwordResets.find((r) => r.email === email && !r.used);
    if (!record || Date.now() > record.expiresAt) {
      return { error: 'Reset code is invalid or has expired.' as const };
    }
    if (!verifyPassword(code, record.codeHash)) {
      return { error: 'Incorrect reset code. Please check and try again.' as const };
    }
    const user = db.users.find((u) => u.email === email);
    if (!user) {
      return { error: 'Account not found.' as const };
    }
    user.passwordHash = hashPassword(newPassword);
    record.used = true;
    return { ok: true };
  });

  if ('error' in result) {
    res.status(400).json({ error: result.error });
    return;
  }

  res.json({ message: 'Password updated successfully. You can now sign in.' });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  const db = readDb();
  const user = req.user!;
  const bookingCount = db.bookings.filter((b) => b.userId === user.userId).length;
  const feedbackCount = db.feedback.filter((f) => f.userId === user.userId).length;
  res.json({ user: toSafeUser(user), stats: { bookingCount, feedbackCount } });
});

app.patch('/api/auth/profile', requireAuth, async (req: AuthedRequest, res) => {
  const name = sanitizeText(req.body?.name, 80);
  const phone = sanitizeText(req.body?.phone, 20);
  if (name.length < 2) {
    res.status(400).json({ error: 'Name must be at least 2 characters.' });
    return;
  }

  const updated = await runTransaction((db) => {
    const user = db.users.find((u) => u.userId === req.user!.userId);
    if (!user) return null;
    user.name = name;
    user.phone = phone;
    return user;
  });

  if (!updated) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  res.json({ user: toSafeUser(updated) });
});

// ------------------------------------------------------------------
// Transactional Booking & Cancellation Routes
// ------------------------------------------------------------------
app.post('/api/bookings', requireAuth, async (req: AuthedRequest, res) => {
  const showId = sanitizeText(req.body?.showId, 60);
  const rawSeats = Array.isArray(req.body?.seatNumbers) ? req.body.seatNumbers : [];
  const seatNumbers: string[] = Array.from(
    new Set(rawSeats.map((s: unknown) => sanitizeText(s, 10).toUpperCase()).filter(Boolean))
  );
  const paymentMethod = sanitizeText(req.body?.paymentMethod, 40) || 'UPI (Simulated)';

  if (!showId || seatNumbers.length === 0) {
    res.status(400).json({ error: 'Please select a show and at least one seat.' });
    return;
  }
  if (seatNumbers.length > 10) {
    res.status(400).json({ error: 'You can book up to 10 seats per transaction.' });
    return;
  }

  try {
    const result = await runTransaction((db) => {
      const show = db.shows.find((s) => s.showId === showId);
      if (!show) {
        return { status: 404 as const, error: 'Selected show does not exist.' };
      }
      const movie = db.movies.find((m) => m.movieId === show.movieId);
      const cinema = db.cinemas.find((c) => c.cinemaId === show.cinemaId);
      if (!movie || !cinema) {
        return { status: 404 as const, error: 'Show metadata is incomplete.' };
      }

      const targetSeats: Seat[] = [];
      const unavailableConflicts: string[] = [];

      for (const seatNum of seatNumbers) {
        const seat = db.seats.find((s) => s.showId === showId && s.seatNumber === seatNum);
        if (!seat) {
          return { status: 400 as const, error: `Seat ${seatNum} does not exist for this show.` };
        }
        if (seat.status !== 'available') {
          unavailableConflicts.push(`${seatNum} (${seat.status})`);
        } else {
          targetSeats.push(seat);
        }
      }

      if (unavailableConflicts.length > 0) {
        return {
          status: 409 as const,
          error: `Seat(s) no longer available: ${unavailableConflicts.join(', ')}. Please pick different seats.`,
          conflicts: unavailableConflicts,
        };
      }

      // Mark seats booked atomically
      const seatDetails: BookingSeatDetail[] = [];
      let subtotal = 0;
      for (const seat of targetSeats) {
        seat.status = 'booked';
        seatDetails.push({
          seatNumber: seat.seatNumber,
          category: seat.category,
          price: seat.price,
        });
        subtotal += seat.price;
      }

      const convenienceFee = targetSeats.length * CONVENIENCE_FEE_PER_TICKET;
      const totalAmount = subtotal + convenienceFee;
      const user = req.user!;

      const booking: Booking = {
        bookingId: generateBookingId(),
        userId: user.userId,
        customerName: user.name,
        customerEmail: user.email,
        showId: show.showId,
        movieId: movie.movieId,
        movieTitle: movie.title,
        moviePosterUrl: movie.posterUrl,
        cinemaId: cinema.cinemaId,
        cinemaName: cinema.cinemaName,
        cinemaLocation: cinema.location,
        screenNumber: show.screenNumber,
        showDate: show.showDate,
        showTime: show.showTime,
        selectedSeats: seatDetails.map((d) => d.seatNumber),
        seatDetails,
        subtotal,
        convenienceFee,
        totalAmount,
        bookingDate: new Date().toISOString(),
        bookingStatus: 'Confirmed',
        paymentStatus: 'Paid',
        paymentMethod,
        transactionRef: `SIM-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      };

      db.bookings.unshift(booking);

      const updatedSeats = db.seats
        .filter((s) => s.showId === showId)
        .sort((a, b) => (a.row === b.row ? a.col - b.col : a.row.localeCompare(b.row)));

      return { status: 201 as const, booking, updatedSeats };
    });

    if ('error' in result) {
      res.status(result.status).json({ error: result.error, conflicts: result.conflicts });
      return;
    }

    // Broadcast live seat map update to all connected clients watching this show
    broadcastShowSeats(showId, result.updatedSeats);
    res.status(201).json({
      booking: { ...result.booking, canCancel: isCancellationEligible(result.booking) },
    });
  } catch {
    res.status(500).json({ error: 'Booking transaction failed. Please try again.' });
  }
});

app.get('/api/bookings/me', requireAuth, (req: AuthedRequest, res) => {
  const db = readDb();
  const bookings = db.bookings
    .filter((b) => b.userId === req.user!.userId)
    .map((b) => ({ ...b, canCancel: isCancellationEligible(b) }))
    .sort((a, b) => b.bookingDate.localeCompare(a.bookingDate));
  res.json({ bookings });
});

app.get('/api/bookings/:bookingId', requireAuth, (req: AuthedRequest, res) => {
  const db = readDb();
  const booking = db.bookings.find((b) => b.bookingId === req.params.bookingId);
  if (!booking) {
    res.status(404).json({ error: 'Booking not found.' });
    return;
  }
  if (booking.userId !== req.user!.userId && req.user!.role !== 'admin') {
    res.status(403).json({ error: 'You do not have permission to view this booking.' });
    return;
  }
  res.json({ booking: { ...booking, canCancel: isCancellationEligible(booking) } });
});

app.post('/api/bookings/:bookingId/cancel', requireAuth, async (req: AuthedRequest, res) => {
  const reason = sanitizeText(req.body?.reason, 200) || 'Cancelled by customer';

  try {
    const result = await runTransaction((db) => {
      const booking = db.bookings.find((b) => b.bookingId === req.params.bookingId);
      if (!booking) {
        return { status: 404 as const, error: 'Booking not found.' };
      }
      if (booking.userId !== req.user!.userId && req.user!.role !== 'admin') {
        return { status: 403 as const, error: 'You do not have permission to cancel this booking.' };
      }
      if (booking.bookingStatus === 'Cancelled') {
        return { status: 400 as const, error: 'This booking has already been cancelled.' };
      }
      if (!isCancellationEligible(booking) && req.user!.role !== 'admin') {
        return { status: 400 as const, error: 'Past shows are no longer eligible for cancellation.' };
      }

      booking.bookingStatus = 'Cancelled';
      booking.paymentStatus = 'Refunded';
      booking.cancelledAt = new Date().toISOString();
      booking.cancellationReason = reason;

      // Release all booked seats for this booking atomically
      for (const seatNum of booking.selectedSeats) {
        const seat = db.seats.find((s) => s.showId === booking.showId && s.seatNumber === seatNum);
        if (seat && seat.status === 'booked') {
          seat.status = 'available';
        }
      }

      const updatedSeats = db.seats
        .filter((s) => s.showId === booking.showId)
        .sort((a, b) => (a.row === b.row ? a.col - b.col : a.row.localeCompare(b.row)));

      return { status: 200 as const, booking, updatedSeats };
    });

    if ('error' in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    broadcastShowSeats(result.booking.showId, result.updatedSeats);
    res.json({ booking: { ...result.booking, canCancel: false } });
  } catch {
    res.status(500).json({ error: 'Unable to cancel booking right now.' });
  }
});

// ------------------------------------------------------------------
// Feedback & Reviews Routes
// ------------------------------------------------------------------
app.get('/api/feedback/me', requireAuth, (req: AuthedRequest, res) => {
  const db = readDb();
  const feedback = db.feedback
    .filter((f) => f.userId === req.user!.userId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  res.json({ feedback });
});

app.post('/api/feedback', requireAuth, async (req: AuthedRequest, res) => {
  const movieId = sanitizeText(req.body?.movieId, 60);
  const rating = Number(req.body?.rating);
  const review = sanitizeText(req.body?.review, 800);

  if (!movieId || !Number.isInteger(rating) || rating < 1 || rating > 5) {
    res.status(400).json({ error: 'Please select a star rating from 1 to 5.' });
    return;
  }
  if (review.length < 5) {
    res.status(400).json({ error: 'Please write a short review (at least 5 characters).' });
    return;
  }

  const result = await runTransaction((db) => {
    const movie = db.movies.find((m) => m.movieId === movieId);
    if (!movie) {
      return { status: 404 as const, error: 'Movie not found.' };
    }
    const existing = db.feedback.find((f) => f.userId === req.user!.userId && f.movieId === movieId);
    if (existing) {
      existing.rating = rating;
      existing.review = review;
      existing.createdAt = new Date().toISOString();
      return { status: 200 as const, feedback: existing, updated: true };
    }
    const entry: Feedback = {
      feedbackId: `fb_${crypto.randomUUID().slice(0, 10)}`,
      userId: req.user!.userId,
      userName: req.user!.name,
      movieId: movie.movieId,
      movieTitle: movie.title,
      rating,
      review,
      createdAt: new Date().toISOString(),
    };
    db.feedback.unshift(entry);
    return { status: 201 as const, feedback: entry, updated: false };
  });

  if ('error' in result) {
    res.status(result.status).json({ error: result.error });
    return;
  }

  res.status(result.status).json({ feedback: result.feedback, updated: result.updated });
});

// ------------------------------------------------------------------
// Admin Role-Protected Routes
// ------------------------------------------------------------------
app.get('/api/admin/stats', requireAdmin, (_req, res) => {
  const db = readDb();
  const confirmed = db.bookings.filter((b) => b.bookingStatus === 'Confirmed');
  const cancelled = db.bookings.filter((b) => b.bookingStatus === 'Cancelled');
  const totalRevenue = confirmed.reduce((sum, b) => sum + b.totalAmount, 0);
  const refundedAmount = cancelled.reduce((sum, b) => sum + b.totalAmount, 0);

  const movieRevenueMap = new Map<string, { movieTitle: string; revenue: number; tickets: number }>();
  for (const b of confirmed) {
    const entry = movieRevenueMap.get(b.movieId) || { movieTitle: b.movieTitle, revenue: 0, tickets: 0 };
    entry.revenue += b.totalAmount;
    entry.tickets += b.selectedSeats.length;
    movieRevenueMap.set(b.movieId, entry);
  }

  const avgRating =
    db.feedback.length > 0
      ? Number((db.feedback.reduce((sum, f) => sum + f.rating, 0) / db.feedback.length).toFixed(1))
      : 0;

  const stats: AdminStats = {
    totalMovies: db.movies.length,
    showingMovies: db.movies.filter((m) => m.status === 'showing').length,
    upcomingMovies: db.movies.filter((m) => m.status === 'upcoming').length,
    totalCinemas: db.cinemas.length,
    totalShows: db.shows.length,
    totalBookings: db.bookings.length,
    confirmedBookings: confirmed.length,
    cancelledBookings: cancelled.length,
    totalCustomers: db.users.filter((u) => u.role === 'customer').length,
    totalRevenue,
    refundedAmount,
    totalFeedback: db.feedback.length,
    averageRating: avgRating,
    revenueByMovie: Array.from(movieRevenueMap.values()).sort((a, b) => b.revenue - a.revenue),
    recentBookings: db.bookings.slice(0, 8),
  };

  res.json({ stats });
});

app.get('/api/admin/overview', requireAdmin, (_req, res) => {
  const db = readDb();
  res.json({
    movies: db.movies.map((m) => enrichMovie(m, db.feedback)),
    cinemas: db.cinemas,
    shows: db.shows.map(enrichShow).sort((a, b) => `${a.showDate} ${a.showTime}`.localeCompare(`${b.showDate} ${b.showTime}`)),
    bookings: db.bookings.map((b) => ({ ...b, canCancel: isCancellationEligible(b) })),
    customers: db.users.filter((u) => u.role === 'customer').map(toSafeUser),
    feedback: db.feedback.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  });
});

app.post('/api/admin/movies', requireAdmin, async (req, res) => {
  const title = sanitizeText(req.body?.title, 100);
  const tagline = sanitizeText(req.body?.tagline, 160);
  const description = sanitizeText(req.body?.description, 1200);
  const genre = sanitizeText(req.body?.genre, 40) || 'Drama';
  const language = sanitizeText(req.body?.language, 40) || 'English';
  const duration = Math.min(Math.max(Number(req.body?.duration) || 120, 30), 360);
  const posterUrl = sanitizeText(req.body?.posterUrl, 400);
  const bannerUrl = sanitizeText(req.body?.bannerUrl, 400);
  const rating = Math.min(Math.max(Number(req.body?.rating) || 7.5, 1), 10);
  const releaseDate = sanitizeText(req.body?.releaseDate, 20) || new Date().toISOString().slice(0, 10);
  const status = req.body?.status === 'upcoming' ? 'upcoming' : 'showing';
  const director = sanitizeText(req.body?.director, 80) || 'TBA';
  const certificate = sanitizeText(req.body?.certificate, 12) || 'UA';
  const format = sanitizeText(req.body?.format, 40) || '2D / Dolby Atmos';
  const cast = Array.isArray(req.body?.cast)
    ? req.body.cast.map((c: unknown) => sanitizeText(c, 60)).filter(Boolean)
    : sanitizeText(req.body?.cast, 300)
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean);

  if (title.length < 2 || description.length < 10) {
    res.status(400).json({ error: 'Title and description (10+ characters) are required.' });
    return;
  }
  if (!isValidImageUrl(posterUrl) || !isValidImageUrl(bannerUrl)) {
    res.status(400).json({ error: 'Poster and banner URLs must use http://, https://, or /src/assets/ paths.' });
    return;
  }

  const movie = await runTransaction((db) => {
    const entry: Movie = {
      movieId: `mov_${crypto.randomUUID().slice(0, 8)}`,
      title,
      tagline,
      description,
      genre,
      language,
      duration,
      posterUrl,
      bannerUrl: bannerUrl || undefined,
      rating: Number(rating.toFixed(1)),
      releaseDate,
      status,
      cast,
      director,
      popularity: 80,
      certificate,
      format,
    };
    db.movies.unshift(entry);
    return entry;
  });

  res.status(201).json({ movie });
});

app.put('/api/admin/movies/:movieId', requireAdmin, async (req, res) => {
  const posterUrl = req.body?.posterUrl !== undefined ? sanitizeText(req.body.posterUrl, 400) : undefined;
  const bannerUrl = req.body?.bannerUrl !== undefined ? sanitizeText(req.body.bannerUrl, 400) : undefined;

  if ((posterUrl && !isValidImageUrl(posterUrl)) || (bannerUrl && !isValidImageUrl(bannerUrl))) {
    res.status(400).json({ error: 'Poster and banner URLs must use http://, https://, or /src/assets/ paths.' });
    return;
  }

  const updated = await runTransaction((db) => {
    const movie = db.movies.find((m) => m.movieId === req.params.movieId);
    if (!movie) return null;
    if (typeof req.body?.title === 'string' && req.body.title.trim()) movie.title = sanitizeText(req.body.title, 100);
    if (typeof req.body?.tagline === 'string') movie.tagline = sanitizeText(req.body.tagline, 160);
    if (typeof req.body?.description === 'string' && req.body.description.trim()) {
      movie.description = sanitizeText(req.body.description, 1200);
    }
    if (typeof req.body?.genre === 'string') movie.genre = sanitizeText(req.body.genre, 40);
    if (typeof req.body?.language === 'string') movie.language = sanitizeText(req.body.language, 40);
    if (req.body?.duration !== undefined) movie.duration = Math.min(Math.max(Number(req.body.duration) || 120, 30), 360);
    if (posterUrl !== undefined) movie.posterUrl = posterUrl;
    if (bannerUrl !== undefined) movie.bannerUrl = bannerUrl || undefined;
    if (req.body?.rating !== undefined) movie.rating = Number(Math.min(Math.max(Number(req.body.rating) || 7.5, 1), 10).toFixed(1));
    if (typeof req.body?.releaseDate === 'string') movie.releaseDate = sanitizeText(req.body.releaseDate, 20);
    if (req.body?.status === 'showing' || req.body?.status === 'upcoming') movie.status = req.body.status;
    if (typeof req.body?.director === 'string') movie.director = sanitizeText(req.body.director, 80);
    if (typeof req.body?.certificate === 'string') movie.certificate = sanitizeText(req.body.certificate, 12);
    if (typeof req.body?.format === 'string') movie.format = sanitizeText(req.body.format, 40);
    if (req.body?.cast !== undefined) {
      movie.cast = Array.isArray(req.body.cast)
        ? req.body.cast.map((c: unknown) => sanitizeText(c, 60)).filter(Boolean)
        : sanitizeText(req.body.cast, 300)
            .split(',')
            .map((c) => c.trim())
            .filter(Boolean);
    }
    return movie;
  });

  if (!updated) {
    res.status(404).json({ error: 'Movie not found.' });
    return;
  }
  res.json({ movie: updated });
});

app.delete('/api/admin/movies/:movieId', requireAdmin, async (req, res) => {
  const deleted = await runTransaction((db) => {
    const idx = db.movies.findIndex((m) => m.movieId === req.params.movieId);
    if (idx === -1) return false;
    db.movies.splice(idx, 1);
    const showIds = new Set(db.shows.filter((s) => s.movieId === req.params.movieId).map((s) => s.showId));
    db.shows = db.shows.filter((s) => !showIds.has(s.showId));
    db.seats = db.seats.filter((s) => !showIds.has(s.showId));
    return true;
  });

  if (!deleted) {
    res.status(404).json({ error: 'Movie not found.' });
    return;
  }
  res.json({ success: true });
});

app.post('/api/admin/cinemas', requireAdmin, async (req, res) => {
  const cinemaName = sanitizeText(req.body?.cinemaName, 100);
  const location = sanitizeText(req.body?.location, 140);
  const totalScreens = Math.min(Math.max(Number(req.body?.totalScreens) || 4, 1), 24);
  const amenities = Array.isArray(req.body?.amenities)
    ? req.body.amenities.map((a: unknown) => sanitizeText(a, 40)).filter(Boolean)
    : sanitizeText(req.body?.amenities, 240)
        .split(',')
        .map((a) => a.trim())
        .filter(Boolean);

  if (cinemaName.length < 2 || location.length < 2) {
    res.status(400).json({ error: 'Cinema name and location are required.' });
    return;
  }

  const cinema = await runTransaction((db) => {
    const entry: Cinema = {
      cinemaId: `cin_${crypto.randomUUID().slice(0, 8)}`,
      cinemaName,
      location,
      totalScreens,
      amenities: amenities.length > 0 ? amenities : ['Dolby Atmos', 'Laser Projection'],
    };
    db.cinemas.push(entry);
    return entry;
  });

  res.status(201).json({ cinema });
});

app.delete('/api/admin/cinemas/:cinemaId', requireAdmin, async (req, res) => {
  const result = await runTransaction((db) => {
    const idx = db.cinemas.findIndex((c) => c.cinemaId === req.params.cinemaId);
    if (idx === -1) return { status: 404 as const, error: 'Cinema not found.' };
    db.cinemas.splice(idx, 1);
    const removedShowIds = new Set(db.shows.filter((s) => s.cinemaId === req.params.cinemaId).map((s) => s.showId));
    db.shows = db.shows.filter((s) => !removedShowIds.has(s.showId));
    db.seats = db.seats.filter((s) => !removedShowIds.has(s.showId));
    return { status: 200 as const };
  });

  if ('error' in result) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  res.json({ success: true });
});

app.post('/api/admin/shows', requireAdmin, async (req, res) => {
  const movieId = sanitizeText(req.body?.movieId, 60);
  const cinemaId = sanitizeText(req.body?.cinemaId, 60);
  const screenNumber = Math.min(Math.max(Number(req.body?.screenNumber) || 1, 1), 24);
  const showDate = sanitizeText(req.body?.showDate, 20);
  const showTime = sanitizeText(req.body?.showTime, 20);
  const regularPrice = Math.max(Number(req.body?.regularPrice) || 220, 50);
  const premiumPrice = Math.max(Number(req.body?.premiumPrice) || 340, regularPrice);
  const reclinerPrice = Math.max(Number(req.body?.reclinerPrice) || 520, premiumPrice);

  if (!movieId || !cinemaId || !showDate || !showTime) {
    res.status(400).json({ error: 'Movie, cinema, date, and show time are required.' });
    return;
  }

  const result = await runTransaction((db) => {
    if (!db.movies.some((m) => m.movieId === movieId)) {
      return { status: 404 as const, error: 'Selected movie not found.' };
    }
    if (!db.cinemas.some((c) => c.cinemaId === cinemaId)) {
      return { status: 404 as const, error: 'Selected cinema not found.' };
    }

    const showId = `shw_${crypto.randomUUID().slice(0, 8)}`;
    const seatConfiguration = {
      regularPrice,
      premiumPrice,
      reclinerPrice,
      rows: 8,
      cols: DEFAULT_COLS,
    };
    const show: Show = {
      showId,
      movieId,
      cinemaId,
      screenNumber,
      showDate,
      showTime,
      seatConfiguration,
      ticketPrice: regularPrice,
    };
    db.shows.push(show);
    db.seats.push(...generateSeatsForShow(showId, seatConfiguration, [], ['A1', 'A12']));
    return { status: 201 as const, show };
  });

  if ('error' in result) {
    res.status(result.status).json({ error: result.error });
    return;
  }

  res.status(201).json({ show: enrichShow(result.show) });
});

app.patch('/api/admin/shows/:showId/pricing', requireAdmin, async (req, res) => {
  const regularPrice = Math.max(Number(req.body?.regularPrice) || 220, 50);
  const premiumPrice = Math.max(Number(req.body?.premiumPrice) || 340, regularPrice);
  const reclinerPrice = Math.max(Number(req.body?.reclinerPrice) || 520, premiumPrice);

  const result = await runTransaction((db) => {
    const show = db.shows.find((s) => s.showId === req.params.showId);
    if (!show) return null;
    show.seatConfiguration.regularPrice = regularPrice;
    show.seatConfiguration.premiumPrice = premiumPrice;
    show.seatConfiguration.reclinerPrice = reclinerPrice;
    show.ticketPrice = regularPrice;

    const showSeats = db.seats.filter((s) => s.showId === show.showId);
    for (const seat of showSeats) {
      if (seat.status === 'available') {
        seat.price =
          seat.category === 'Recliner'
            ? reclinerPrice
            : seat.category === 'Premium'
            ? premiumPrice
            : regularPrice;
      }
    }
    return { show, seats: showSeats };
  });

  if (!result) {
    res.status(404).json({ error: 'Show not found.' });
    return;
  }

  broadcastShowSeats(result.show.showId, result.seats);
  res.json({ show: enrichShow(result.show) });
});

app.delete('/api/admin/shows/:showId', requireAdmin, async (req, res) => {
  const deleted = await runTransaction((db) => {
    const idx = db.shows.findIndex((s) => s.showId === req.params.showId);
    if (idx === -1) return false;
    db.shows.splice(idx, 1);
    db.seats = db.seats.filter((s) => s.showId !== req.params.showId);
    return true;
  });

  if (!deleted) {
    res.status(404).json({ error: 'Show not found.' });
    return;
  }
  res.json({ success: true });
});

app.delete('/api/admin/feedback/:feedbackId', requireAdmin, async (req, res) => {
  const deleted = await runTransaction((db) => {
    const idx = db.feedback.findIndex((f) => f.feedbackId === req.params.feedbackId);
    if (idx === -1) return false;
    db.feedback.splice(idx, 1);
    return true;
  });
  if (!deleted) {
    res.status(404).json({ error: 'Review not found.' });
    return;
  }
  res.json({ success: true });
});

// ------------------------------------------------------------------
// Static / Vite Integration
// ------------------------------------------------------------------
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.resolve(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CineBook server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start CineBook server:', err);
  process.exit(1);
});
