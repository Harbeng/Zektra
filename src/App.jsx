import { Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { useAuth } from './context/AuthContext';

// Import Komponen & Halaman
import LandingPage from './pages/LandingPage';
import Login from './pages/auth/Login';
import Register from './pages/auth/Register';
import MainLayout from './components/layout/MainLayout';
import ProtectedRoute from './components/ProtectedRoute';
import NotifikasiGlobal from './pages/Notifikasi';

// Import Dashboard Masing-masing Role
import SupervisorDashboard from './pages/supervisor/Dashboard';
import BeritaSupervisor from './pages/supervisor/Berita';
import AbsenSupervisor from './pages/supervisor/Absen';
import PeminjamanAPDSupervisor from './pages/supervisor/PeminjamanAPD';
import ListDataSupervisor from './pages/supervisor/ListData';
import GaleriSupervisor from './pages/supervisor/Galeri';
import DokumenK3Supervisor from './pages/supervisor/DokumenK3';
import ProfileSupervisor from './pages/supervisor/Profile';
import ManagementUserSupervisor from './pages/supervisor/ManagementUser';
import PengaduanSupervisor from './pages/supervisor/Pengaduan';
import ChangePasswordSupervisor from './pages/ChangePassword';
import MonitoringSupervisor from './pages/supervisor/Monitoring';
import BukuTamuSupervisor from './pages/supervisor/BukuTamu';
import LogAktivitasSupervisor from './pages/supervisor/LogAktivitas';

import StaffDashboard from './pages/staff/Dashboard';
import AbsenStaff from './pages/staff/Absen';
import PengaduanStaff from "./pages/staff/Pengaduan";
import MonitoringSatpamStaff from './pages/staff/MonitoringSatpam';
import MonitoringKendaraanStaff from './pages/staff/MonitoringKendaraan';
import ProfileStaff from './pages/staff/Profile';
import BukuTamuStaff from './pages/staff/BukuTamu';
import ChangePasswordStaff from './pages/ChangePassword';

import UmumDashboard from './pages/umum/Dashboard';
import PeminjamanAPDUmum from './pages/umum/PeminjamanAPD';
import MonitoringUmum from './pages/umum/MonitoringUmum';
import PengaduanUmum from "./pages/umum/Pengaduan";
import DokumenK3Umum from './pages/umum/DokumenK3';
import ProfileUmum from './pages/umum/Profile';
import ChangePasswordUmum from './pages/ChangePassword';

// Komponen Pintar: Jika ada yang nyasar ke /dashboard, arahkan sesuai rolenya
const RootRedirect = () => {
  const { user, role, loading } = useAuth();
  
  if (loading) return <div className="flex h-screen items-center justify-center">Memuat...</div>;
  if (!user) return <Navigate to="/login" replace />;
  
  if (role === 'Supervisor') return <Navigate to="/supervisor/dashboard" replace />;
  if (role === 'Staf Operasional' || role === 'Staff Operasional') return <Navigate to="/staff/dashboard" replace />;
  if (role === 'User Umum') return <Navigate to="/umum/dashboard" replace />;
  
  return <Navigate to="/login" replace />;
};

function App() {
  return (
    <>
      <Toaster position="top-right" />
      <Routes>
        {/* --- RUTE PUBLIK --- */}
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        
        {/* Rute Pengecekan Dashboard */}
        <Route path="/dashboard" element={<RootRedirect />} />

        {/* --- RUTE SUPERVISOR --- */}
        <Route path="/supervisor" element={
          <ProtectedRoute allowedRoles={['Supervisor']}>
            <MainLayout />
          </ProtectedRoute>
        }>
          {/* Index route diarahkan ke dashboard agar tidak blank saat mengetik /supervisor saja */}
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<SupervisorDashboard />} />
          <Route path="berita" element={<BeritaSupervisor />} />
          <Route path="absen" element={<AbsenSupervisor />} />
          <Route path="peminjaman-apd" element={<PeminjamanAPDSupervisor />} />
          <Route path="list-data" element={<ListDataSupervisor />} />
          <Route path="galeri" element={<GaleriSupervisor />} />
          <Route path="dokumen" element={<DokumenK3Supervisor />} />
          <Route path="profile" element={<ProfileSupervisor />} />
          <Route path="management-user" element={<ManagementUserSupervisor />} />
          <Route path="pengaduan" element={<PengaduanSupervisor />} />
          <Route path="change-password" element={<ChangePasswordSupervisor />} />
          <Route path="monitoring" element={<MonitoringSupervisor />} />
          <Route path="buku-tamu" element={<BukuTamuSupervisor />} />
          <Route path="log-aktivitas" element={<LogAktivitasSupervisor />} /> 
          <Route path="notifikasi" element={<NotifikasiGlobal />} />
        </Route>

        {/* --- RUTE STAFF OPERASIONAL --- */}
        <Route path="/staff" element={
          <ProtectedRoute allowedRoles={['Staff Operasional', 'Staf Operasional']}>
            <MainLayout />
          </ProtectedRoute>
        }>
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<StaffDashboard />} />
          <Route path="absen" element={<AbsenStaff />} />
          <Route path="pengaduan" element={<PengaduanStaff />} />
          <Route path="monitoring-satpam" element={<MonitoringSatpamStaff />} />
          <Route path="monitoring-kendaraan" element={<MonitoringKendaraanStaff />} />
          <Route path="profile" element={<ProfileStaff />} />
          <Route path="buku-tamu" element={<BukuTamuStaff />} />
          <Route path="change-password" element={<ChangePasswordStaff />} />
          <Route path="notifikasi" element={<NotifikasiGlobal />} />
        </Route>

        {/* --- RUTE USER UMUM --- */}
        <Route path="/umum" element={
          <ProtectedRoute allowedRoles={['User Umum']}>
            <MainLayout />
          </ProtectedRoute>
        }>
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<UmumDashboard />} />
          <Route path="peminjaman" element={<PeminjamanAPDUmum />} />
          <Route path="monitoring" element={<MonitoringUmum />} />
          <Route path="pengaduan" element={<PengaduanUmum />} />
          <Route path="dokumen" element={<DokumenK3Umum />} />
          <Route path="profile" element={<ProfileUmum />} />
          <Route path="change-password" element={<ChangePasswordUmum />} />
          <Route path="notifikasi" element={<NotifikasiGlobal />} />
        </Route>

        {/* Rute 404 - Jika URL tidak ditemukan lempar ke Landing Page */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}

export default App;