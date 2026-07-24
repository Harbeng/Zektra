import { useAuth } from '../../context/AuthContext';
import NotificationBell from './NotificationBell';

export default function Navbar() {
  const { user } = useAuth();

  return (
    <header className="bg-white shadow-sm h-16 flex items-center px-6 justify-between flex-shrink-0 print:hidden relative z-40">
      <h2 className="font-semibold text-gray-800">Sistem K3L-PLN</h2>
      
      <div className="flex items-center gap-6">
        <div className="text-sm text-gray-600 border-r pr-6 border-gray-200 hidden sm:block">
          NIP: <span className="font-bold">{user?.user_metadata?.nip || '-'}</span>
        </div>
        
        {/* Panggil komponen Bel Notifikasi */}
        <NotificationBell />
      </div>
    </header>
  );
}