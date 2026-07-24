import { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../config/supabaseClient';
import toast from 'react-hot-toast';
import { 
  LayoutDashboard, LogOut, FileText, ClipboardList, ShieldAlert,
  FolderOpen, User, Settings, Users, Camera, Activity, Bell, Contact,
  Menu, ChevronLeft // Ditambahkan icon untuk tombol buka/tutup
} from 'lucide-react'; 
import { logActivity } from '../../utils/logHelper';

export default function Sidebar() {
  const { role, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  
  // State untuk mengatur buka/tutup sidebar
  const [isExpanded, setIsExpanded] = useState(true);

  const handleLogout = async () => {
    if (user?.id) {
      await logActivity(user.id, 'LOGOUT', 'Autentikasi', 'Pengguna keluar dari sistem.');
    }
    const { error } = await supabase.auth.signOut();
    if (error) {
      toast.error('Gagal logout');
    } else {
      toast.success('Berhasil logout');
      navigate('/login');
    }
  };

  const getSidebarMenus = () => {
    switch (role) {
      case 'Supervisor':
        return [
          { name: 'Dashboard', path: '/supervisor', icon: <LayoutDashboard size={20} /> },
          { name: 'Monitoring', path: '/supervisor/monitoring', icon: <ClipboardList size={20} /> },
          { name: 'List Data', path: '/supervisor/list-data', icon: <FolderOpen size={20} /> },
          { name: 'Absen', path: '/supervisor/absen', icon: <User size={20} /> },
          { name: 'Buku Tamu', path: '/supervisor/buku-tamu', icon: <Contact size={20} /> },
          { name: 'Peminjaman APD', path: '/supervisor/peminjaman-apd', icon: <ShieldAlert size={20} /> },
          { name: 'Pengaduan', path: '/supervisor/pengaduan', icon: <ShieldAlert size={20} /> },
          { name: 'Dokumen K3', path: '/supervisor/dokumen', icon: <FileText size={20} /> },
          { name: 'Berita', path: '/supervisor/berita', icon: <FileText size={20} /> },
          { name: 'Galeri', path: '/supervisor/galeri', icon: <Camera size={20} /> },
          { name: 'Log Aktivitas', path: '/supervisor/log-aktivitas', icon: <Activity size={20} /> },
          { name: 'Notifikasi', path: '/supervisor/notifikasi', icon: <Bell size={20} /> },
          { name: 'Management User', path: '/supervisor/management-user', icon: <Users size={20} /> },
          { name: 'Profile', path: '/supervisor/profile', icon: <Settings size={20} /> },
        ];
      case 'Staff Operasional':
        return [
          { name: 'Dashboard', path: '/staff', icon: <LayoutDashboard size={20} /> },
          { name: 'Absen', path: '/staff/absen', icon: <User size={20} /> },
          { name: 'Buku Tamu', path: '/staff/buku-tamu', icon: <Contact size={20} /> },
          { name: 'Temuan/Pengaduan', path: '/staff/pengaduan', icon: <ShieldAlert size={20} /> },
          { name: 'Monitoring Satpam', path: '/staff/monitoring-satpam', icon: <ClipboardList size={20} /> },
          { name: 'Monitoring Kendaraan', path: '/staff/monitoring-kendaraan', icon: <ClipboardList size={20} /> },
          { name: 'Notifikasi', path: '/staff/notifikasi', icon: <Bell size={20} /> },
          { name: 'Profile', path: '/staff/profile', icon: <Settings size={20} /> },
        ];
      case 'User Umum':
        return [
          { name: 'Dashboard', path: '/umum', icon: <LayoutDashboard size={20} /> },
          { name: 'Monitoring', path: '/umum/monitoring', icon: <ClipboardList size={20} /> },
          { name: 'Peminjaman APD', path: '/umum/peminjaman', icon: <ShieldAlert size={20} /> },
          { name: 'Temuan/Pengaduan', path: '/umum/pengaduan', icon: <ShieldAlert size={20} /> },
          { name: 'Dokumen K3', path: '/umum/dokumen', icon: <FileText size={20} /> },
          { name: 'Notifikasi', path: '/umum/notifikasi', icon: <Bell size={20} /> },
          { name: 'Profile', path: '/umum/profile', icon: <Settings size={20} /> },
        ];
      default:
        return [];
    }
  };

  const menus = getSidebarMenus();

  return (
    <aside 
      className={`flex-shrink-0 bg-blue-800 text-white flex flex-col print:hidden transition-all duration-300 ease-in-out ${
        isExpanded ? 'w-64' : 'w-20'
      }`}
    >
      {/* HEADER & TOMBOL TOGGLE */}
      <div className={`p-6 flex items-center border-b border-blue-700 h-20 ${isExpanded ? 'justify-between' : 'justify-center px-0'}`}>
        {isExpanded && <h1 className="text-2xl font-bold tracking-wider animate-in fade-in truncate">ZEKTRA</h1>}
        <button 
          onClick={() => setIsExpanded(!isExpanded)} 
          className="text-blue-200 hover:text-white p-1.5 rounded-lg hover:bg-blue-700 transition-colors"
          title={isExpanded ? "Tutup Sidebar" : "Buka Sidebar"}
        >
          {isExpanded ? <ChevronLeft size={24} /> : <Menu size={24} />}
        </button>
      </div>

      {/* INFO LOGIN (Disembunyikan jika tertutup) */}
      {isExpanded && (
        <div className="p-4 text-sm text-blue-200 text-center border-b border-blue-700 animate-in fade-in duration-200">
          <p>Login sebagai:</p>
          <p className="font-semibold text-white truncate">{role || 'Memuat...'}</p>
        </div>
      )}

      {/* NAVIGASI MENU */}
      <nav className="flex-1 overflow-y-auto py-4 scrollbar-hide">
        <ul className="space-y-1">
          {menus.map((menu, index) => {
            const isActive = location.pathname === menu.path;
            return (
              <li key={index}>
                <Link 
                  to={menu.path} 
                  title={!isExpanded ? menu.name : ""} // Memunculkan tooltip nama menu jika sidebar ditutup
                  className={`flex items-center transition-colors ${
                    isActive ? 'bg-blue-700 border-l-4 border-white' : 'hover:bg-blue-700 border-l-4 border-transparent'
                  } ${isExpanded ? 'gap-3 px-6 py-3' : 'justify-center py-4 px-0'}`}
                >
                  <div className="shrink-0">{menu.icon}</div>
                  {isExpanded && <span className="truncate">{menu.name}</span>}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* TOMBOL LOGOUT */}
      <div className="p-4 border-t border-blue-700">
        <button 
          onClick={handleLogout} 
          title={!isExpanded ? "Logout" : ""}
          className={`flex w-full items-center text-red-100 hover:text-white hover:bg-red-600 rounded-xl transition-colors ${
            isExpanded ? 'gap-3 px-4 py-3' : 'justify-center py-3 px-0'
          }`}
        >
          <LogOut size={20} className="shrink-0" />
          {isExpanded && <span className="font-medium">Logout</span>}
        </button>
      </div>
    </aside>
  );
}