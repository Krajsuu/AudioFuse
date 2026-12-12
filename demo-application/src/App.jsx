import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import AuthProvider from './auth/AuthContext'
import ProtectedRoute from './auth/ProtectedRoute'
import AdminRoute from './auth/AdminRoute'
import AppLayout from './components/AppLayout'
import AuthLayout from './components/AuthLayout'
import { JobsProvider } from './context/JobsContext'
import { RecorderProvider } from './context/RecorderContext'
import Main from './pages/Main'
import Login from './pages/Login'
import Register from './pages/Register'
import Verify from './pages/Verify'
import Dashboard from './pages/Dashboard'
import NewAnalysis from './pages/NewAnalysis'
import Recordings from './pages/Recordings'
import AnalysisPanel from './pages/AnalysisPanel'
import Live from './pages/Live'
import AdminDashboard from './pages/AdminDashboard'
import NotFound from './pages/NotFound'

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <JobsProvider>
          <RecorderProvider>
            <Routes>
              <Route path="/" element={<Main />} />
              <Route element={<AuthLayout />}>
                <Route path="/login" element={<Login />} />
                <Route path="/register" element={<Register />} />
                <Route path="/verify" element={<Verify />} />
              </Route>

              <Route element={<ProtectedRoute />}>
                <Route element={<AppLayout />}>
                  <Route path="/dashboard" element={<Dashboard />} />
                  <Route path="/analysis/new" element={<NewAnalysis />} />
                  <Route path="/recordings" element={<Recordings />} />
                  <Route path="/recordings/:id" element={<AnalysisPanel />} />
                  <Route path="/live" element={<Live />} />
                  <Route element={<AdminRoute />}>
                    <Route path="/admin/dashboard" element={<AdminDashboard />} />
                  </Route>
                </Route>
              </Route>

              <Route path="/demo" element={<Navigate to="/analysis/new" replace />} />
              <Route path="/history" element={<Navigate to="/recordings" replace />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </RecorderProvider>
        </JobsProvider>
      </AuthProvider>
    </BrowserRouter>
  )
}
