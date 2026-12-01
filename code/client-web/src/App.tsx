import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { AuthPage } from './pages/AuthPage';
import { CareerHomePage } from './pages/CareerHomePage';
import { CommunityPage } from './pages/CommunityPage';
import { GameDetailPage } from './pages/GameDetailPage';
import { PortalPage } from './pages/PortalPage';
import { SettingsPage } from './pages/SettingsPage';
import { StatsPage } from './pages/StatsPage';

function HomeSwitch() {
  const { isAuthenticated, loading } = useAuth();
  if (loading) {
    return <div className="aw-library-panel mt-4 p-12 text-center text-sm text-aw-muted">正在加载会话...</div>;
  }
  return isAuthenticated ? <CareerHomePage /> : <PortalPage />;
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<Layout />}>
              <Route index element={<HomeSwitch />} />
              <Route path="portal" element={<PortalPage />} />
              <Route path="auth" element={<AuthPage />} />
              <Route path="library" element={<Navigate to="/" replace />} />
              <Route path="stats" element={<StatsPage />} />
              <Route path="games/:id" element={<GameDetailPage />} />
              <Route path="community" element={<CommunityPage />} />
              <Route path="settings" element={<SettingsPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}
