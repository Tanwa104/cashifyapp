import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { Layout } from './components/Layout';
import { ProtectedRoute } from './components/ProtectedRoute';
import { HomePage } from './pages/public/HomePage';
import { SellPhonePage } from './pages/public/SellPhonePage';
import { ConnectingPage } from './pages/public/ConnectingPage';
import { PickupConfirmedPage } from './pages/public/PickupConfirmedPage';
import { TrackPage } from './pages/public/TrackPage';
import { BuyPage } from './pages/public/BuyPage';
import { AboutPage, ContactPage } from './pages/public/AboutContactPages';
import { CustomerLoginPage } from './pages/public/CustomerLoginPage';
import { StaffLoginPage } from './pages/StaffLoginPage';
import { ConsultantQueuePage } from './pages/consultant/ConsultantQueuePage';
import { ConsultantLeadDetailPage } from './pages/consultant/ConsultantLeadDetailPage';
import { AgentPickupsPage } from './pages/agent/AgentPickupsPage';
import { AgentPickupDetailPage } from './pages/agent/AgentPickupDetailPage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { AdminLeadsPage } from './pages/admin/AdminLeadsPage';
import { AdminTeamPage } from './pages/admin/AdminTeamPage';
import { AdminInventoryPage } from './pages/admin/AdminInventoryPage';
import { AdminSettingsPage } from './pages/admin/AdminSettingsPage';

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Layout>
          <Routes>
            {/* Public Routes */}
            <Route path="/" element={<HomePage />} />
            <Route path="/sell" element={<SellPhonePage />} />
            <Route path="/connecting/:leadId" element={<ConnectingPage />} />
            <Route path="/pickup-confirmed/:trackingCode" element={<PickupConfirmedPage />} />
            <Route path="/track" element={<TrackPage />} />
            <Route path="/buy" element={<BuyPage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/contact" element={<ContactPage />} />
            <Route path="/login" element={<CustomerLoginPage />} />

            {/* Consultant Routes */}
            <Route
              path="/consultant/login"
              element={
                <StaffLoginPage
                  title="Phone Buyer Login"
                  expectedRole="consultant"
                  redirectTo="/consultant/queue"
                />
              }
            />
            <Route
              path="/consultant/queue"
              element={
                <ProtectedRoute roles={['consultant', 'admin']} loginPath="/consultant/login">
                  <ConsultantQueuePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/consultant/leads/:id"
              element={
                <ProtectedRoute roles={['consultant', 'admin']} loginPath="/consultant/login">
                  <ConsultantLeadDetailPage />
                </ProtectedRoute>
              }
            />

            {/* Agent Routes */}
            <Route
              path="/agent/login"
              element={
                <StaffLoginPage
                  title="Pickup Staff Login"
                  expectedRole="agent"
                  redirectTo="/agent/pickups"
                />
              }
            />
            <Route
              path="/agent/pickups"
              element={
                <ProtectedRoute roles={['agent', 'admin']} loginPath="/agent/login">
                  <AgentPickupsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/agent/pickups/:id"
              element={
                <ProtectedRoute roles={['agent', 'admin']} loginPath="/agent/login">
                  <AgentPickupDetailPage />
                </ProtectedRoute>
              }
            />

            {/* Admin Routes */}
            <Route
              path="/admin/login"
              element={
                <StaffLoginPage
                  title="Admin Login"
                  expectedRole="admin"
                  redirectTo="/admin/dashboard"
                />
              }
            />
            <Route
              path="/admin/dashboard"
              element={
                <ProtectedRoute roles={['admin']} loginPath="/admin/login">
                  <AdminDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/leads"
              element={
                <ProtectedRoute roles={['admin']} loginPath="/admin/login">
                  <AdminLeadsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/team"
              element={
                <ProtectedRoute roles={['admin']} loginPath="/admin/login">
                  <AdminTeamPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/inventory"
              element={
                <ProtectedRoute roles={['admin']} loginPath="/admin/login">
                  <AdminInventoryPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/settings"
              element={
                <ProtectedRoute roles={['admin']} loginPath="/admin/login">
                  <AdminSettingsPage />
                </ProtectedRoute>
              }
            />
          </Routes>
        </Layout>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
