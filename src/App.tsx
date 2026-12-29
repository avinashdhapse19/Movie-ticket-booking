import { useCallback, useState } from 'react';
import { Footer } from './components/Footer';
import { Navbar, type AppRoute } from './components/Navbar';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { AuthPage } from './pages/AuthPage';
import { BookingsPage } from './pages/BookingsPage';
import { ConfirmationPage } from './pages/ConfirmationPage';
import { HomePage } from './pages/HomePage';
import { MovieDetailsPage } from './pages/MovieDetailsPage';
import { ProfilePage } from './pages/ProfilePage';
import { SeatSelectionPage } from './pages/SeatSelectionPage';

function CineBookShell() {
  const [route, setRoute] = useState<AppRoute>({ page: 'home' });

  const navigate = useCallback((next: AppRoute) => {
    setRoute(next);
    if (next.page !== 'home' || !next.section) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-[#080B12] text-[#F1F5F9]">
      <Navbar route={route} navigate={navigate} />

      <div className="flex-1">
        {route.page === 'home' && <HomePage navigate={navigate} focusSection={route.section} />}
        {route.page === 'movie' && <MovieDetailsPage movieId={route.movieId} navigate={navigate} />}
        {route.page === 'book' && <SeatSelectionPage showId={route.showId} navigate={navigate} />}
        {route.page === 'confirmation' && (
          <ConfirmationPage bookingId={route.bookingId} navigate={navigate} />
        )}
        {route.page === 'bookings' && <BookingsPage navigate={navigate} />}
        {route.page === 'profile' && <ProfilePage navigate={navigate} />}
        {route.page === 'auth' && (
          <AuthPage
            initialMode={route.mode}
            redirectAfter={route.redirectAfter}
            navigate={navigate}
          />
        )}
        {route.page === 'admin' && <AdminDashboardPage navigate={navigate} />}
      </div>

      {route.page !== 'admin' && <Footer navigate={navigate} />}
    </div>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <CineBookShell />
      </AuthProvider>
    </ToastProvider>
  );
}
