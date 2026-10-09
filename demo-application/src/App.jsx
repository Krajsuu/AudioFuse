import { useState } from 'react'
import heroImg from './assets/hero.png'
import reactLogo from './assets/react.svg'
import viteLogo from './assets/vite.svg'
import './App.css'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import AuthProvider from './auth/AuthContext'
import ProtectedRoute from './auth/ProtectedRoute'
import AdminRoute from './auth/AdminRoute'
import Layout from './components/Layout'
import Main from './pages/Main'
import Login from './pages/Login'
import Register from './pages/Register'
import Verify from './pages/Verify'
import Demo from './pages/Demo'
import History from './pages/History'
import AdminDashboard from './pages/AdminDashboard'
import NotFound from './pages/NotFound'

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<Main />}/>
            <Route path="/login" element={<Login />}/>
            <Route path="/register" element={<Register />}/>
            <Route path="/verify" element={<Verify />}/>
            <Route element={<ProtectedRoute />}>
              <Route path="/demo" element={<Demo />}/>
              <Route path="/history" element={<History />}/> 
            </Route>

            <Route element={<AdminRoute />}>
              <Route path="/admin/dashboard" element={<AdminDashboard />}/>
            </Route>


            <Route path="*" element={<NotFound />}/>
          </Route>
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}