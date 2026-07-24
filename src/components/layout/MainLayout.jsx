import { Outlet } from 'react-router-dom';
import Sidebar from './Sidebar';
import Navbar from './Navbar';

export default function MainLayout() {
  return (
    <div className="flex h-screen bg-gray-100">
      {/* Sidebar Kiri */}
      <Sidebar />

      {/* Area Konten Utama */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Header Atas */}
        <Navbar />

        {/* Dynamic Content (Halaman yang berubah-ubah) */}
        <main className="flex-1 overflow-x-hidden overflow-y-auto bg-gray-50 p-6 print:bg-white print:p-0 print:overflow-visible relative">
          <Outlet />
        </main>
      </div>
    </div>
  );
}