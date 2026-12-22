import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import ErrorBoundary from './components/ErrorBoundary/ErrorBoundary';
import ProtectedRoute from './components/ProtectedRoute';
import PublicOnlyRoute from './components/PublicOnlyRoute';
import { AuthProvider } from './context/AuthContext';
import { NotificationsProvider } from './context/NotificationsContext';
import { t } from './i18n';

// Кожна сторінка — окремий шматок бандла: карта з Leaflet вантажиться лише на
// /home, а стартовий екран і вхід відкриваються швидко й без неї.
const WelcomeScreen = lazy(() => import('./pages/Welcome/WelcomeScreen'));
const Login = lazy(() => import('./pages/Auth/Login'));
const Register = lazy(() => import('./pages/Auth/Register'));
const ForgotPassword = lazy(() => import('./pages/Auth/ForgotPassword'));
const PasswordResetConfirm = lazy(() => import('./pages/Auth/PasswordResetConfirm'));
const Home = lazy(() => import('./pages/Home/Home'));
const Profile = lazy(() => import('./pages/Profile/Profile'));
const BlockedUsers = lazy(() => import('./pages/BlockedUsers/BlockedUsers'));
const Notifications = lazy(() => import('./pages/Notifications/Notifications'));
const Settings = lazy(() => import('./pages/Settings/Settings'));
const History = lazy(() => import('./pages/History/History'));
const DiscordCallback = lazy(() => import('./pages/OAuth/DiscordCallback'));
const Results = lazy(() => import('./pages/Results/Results'));
const Leaderboard = lazy(() => import('./pages/Leaderboard/Leaderboard'));
const Join = lazy(() => import('./pages/Join/Join'));
const Safe = lazy(() => import('./pages/Safe/Safe'));

// Поки вантажиться сторінка — та сама доріжка, що й скрізь (з'являється
// лише після 250 мс, тож швидкі переходи не блимають)
function RouteFallback() {
  return (
    <div className="auth-loading-screen">
      <div className="lane" aria-hidden="true">
        <span className="lane__dot" />
      </div>
      <p className="label">{t('Завантаження…')}</p>
    </div>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <NotificationsProvider>
          <Suspense fallback={<RouteFallback />}>
            <Routes>
              {/* Незалогінений: Welcome → Реєстрація/Вхід. Залогіненого — одразу на /home. */}
              <Route element={<PublicOnlyRoute />}>
                <Route path="/" element={<WelcomeScreen />} />
                <Route path="/login" element={<Login />} />
                <Route path="/register" element={<Register />} />
                <Route path="/forgot-password" element={<ForgotPassword />} />
                <Route path="/password-reset" element={<PasswordResetConfirm />} />
              </Route>

              {/* Лише після входу */}
              <Route element={<ProtectedRoute />}>
                <Route path="/home" element={<Home />} />
                <Route path="/profile" element={<Profile />} />
                <Route path="/profile/:id" element={<Profile />} />
                <Route path="/notifications" element={<Notifications />} />
                <Route path="/blocked-users" element={<BlockedUsers />} />
                <Route path="/settings" element={<Settings />} />
                <Route path="/history" element={<History />} />
                <Route path="/results/:id" element={<Results />} />
                <Route path="/leaderboard" element={<Leaderboard />} />
              </Route>

              {/* Колбек Discord — поза обома гвардами: сюди повертається і анонімний
                  (вхід), і залогінений (прив'язка). Раніше маршрут був продубльований
                  під ProtectedRoute, і анонімного користувача перекидало на /login,
                  а код авторизації губився. */}
              <Route path="/oauth/discord/callback" element={<DiscordCallback />} />

              {/* Запрошення посиланням і сторінка безпеки — доступні без гвардів */}
              <Route path="/join/:code" element={<Join />} />
              <Route path="/safe/:token" element={<Safe />} />

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </NotificationsProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}

export default App;
