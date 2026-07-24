import { useState, useEffect, useRef } from 'react';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../config/supabaseClient';
import toast from 'react-hot-toast';
import { Bell, CheckCircle2, AlertCircle, Info, Clock, ChevronRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom'; // <--- Import useNavigate

export default function NotificationBell() {
  const { user, role } = useAuth(); // <--- Ambil role
  const navigate = useNavigate(); // <--- Inisialisasi navigate
  const [notifikasi, setNotifikasi] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showNotifDropdown, setShowNotifDropdown] = useState(false);
  const notifRef = useRef(null);

  const fetchNotifikasi = async () => {
    if (!user) return;
    try {
      const { data, error } = await supabase
        .from('notifikasi')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(10); 

      if (error) throw error;
      setNotifikasi(data || []);
      setUnreadCount(data?.filter(n => !n.is_read).length || 0);
    } catch (error) {
      console.error("Gagal memuat notifikasi:", error);
    }
  };

  useEffect(() => {
    fetchNotifikasi();

    const notifSubscription = supabase
      .channel('custom-all-channel')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifikasi', filter: `user_id=eq.${user?.id}` },
        (payload) => {
          setNotifikasi(prev => [payload.new, ...prev].slice(0, 10));
          setUnreadCount(prev => prev + 1);
          toast(payload.new.judul, { icon: '🔔' }); 
        }
      )
      .subscribe();

    return () => { supabase.removeChannel(notifSubscription); };
  }, [user]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (notifRef.current && !notifRef.current.contains(event.target)) {
        setShowNotifDropdown(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const markAllAsRead = async () => {
    if (unreadCount === 0) return;
    try {
      const { error } = await supabase.from('notifikasi').update({ is_read: true }).eq('user_id', user.id).eq('is_read', false);
      if (error) throw error;
      setNotifikasi(notifikasi.map(n => ({ ...n, is_read: true })));
      setUnreadCount(0);
    } catch (error) { console.error("Gagal update notifikasi:", error); }
  };

  const getNotifIcon = (tipe) => {
    switch(tipe) {
      case 'success': return <div className="p-1.5 bg-green-100 text-green-600 rounded-full"><CheckCircle2 size={14}/></div>;
      case 'warning': return <div className="p-1.5 bg-orange-100 text-orange-600 rounded-full"><AlertCircle size={14}/></div>;
      default: return <div className="p-1.5 bg-blue-100 text-blue-600 rounded-full"><Info size={14}/></div>;
    }
  };

  const timeAgo = (dateStr) => {
    const min = Math.floor((new Date() - new Date(dateStr)) / 60000);
    if (min < 1) return 'Baru saja';
    if (min < 60) return `${min} mnt lalu`;
    if (min < 1440) return `${Math.floor(min/60)} jam lalu`;
    return `${Math.floor(min/1440)} hari lalu`;
  };

  // --- FUNGSI KLIK LIHAT SEMUA ---
  const handleLihatSemua = () => {
    setShowNotifDropdown(false);
    markAllAsRead();
    
    // Arahkan ke URL berdasarkan Role
    let basePath = '/umum';
    if (role === 'Supervisor') basePath = '/supervisor';
    if (role === 'Staff Operasional' || role === 'Staf Operasional') basePath = '/staff';
    
    navigate(`${basePath}/notifikasi`);
  };

  return (
    <div className="relative" ref={notifRef}>
      <button 
        onClick={() => {
          setShowNotifDropdown(!showNotifDropdown);
          if(!showNotifDropdown) markAllAsRead(); 
        }}
        className="relative p-2 text-gray-500 hover:bg-gray-100 rounded-full transition-colors"
      >
        <Bell size={20} />
        {unreadCount > 0 && (
          <span className="absolute top-1.5 right-1.5 w-2.5 h-2.5 bg-red-500 rounded-full border-2 border-white animate-pulse"></span>
        )}
      </button>

      {showNotifDropdown && (
        <div className="absolute right-0 mt-2 w-80 bg-white rounded-2xl shadow-xl border border-gray-100 z-50 overflow-hidden animate-in fade-in slide-in-from-top-2">
          <div className="bg-gray-50 px-4 py-3 border-b border-gray-100 flex justify-between items-center">
            <span className="font-bold text-gray-800 text-sm">Notifikasi Terkini</span>
            <span className="text-[10px] font-bold text-gray-400 bg-white px-2 py-1 rounded-md border">{notifikasi.length} Pesan</span>
          </div>
          
          <div className="max-h-80 overflow-y-auto">
            {notifikasi.length === 0 ? (
              <div className="p-8 text-center text-gray-400 flex flex-col items-center">
                <Bell size={32} className="text-gray-200 mb-2" />
                <p className="text-xs font-medium">Belum ada notifikasi.</p>
              </div>
            ) : (
              notifikasi.map((n) => (
                <div key={n.id} className={`p-4 border-b border-gray-50 flex gap-3 hover:bg-gray-50 transition-colors ${n.is_read ? 'opacity-70' : 'bg-blue-50/20'}`}>
                  <div className="shrink-0 pt-0.5">{getNotifIcon(n.tipe)}</div>
                  <div className="flex-1">
                    <p className="text-sm font-bold text-gray-800 leading-tight">{n.judul}</p>
                    <p className="text-xs text-gray-500 mt-1 line-clamp-2">{n.pesan}</p>
                    <p className="text-[10px] font-bold text-gray-400 flex items-center gap-1 mt-2">
                      <Clock size={10}/> {timeAgo(n.created_at)}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
          
          {/* --- TOMBOL FOOTER BISA DIKLIK --- */}
          <div 
            onClick={handleLihatSemua}
            className="bg-gray-50 p-3 text-center border-t border-gray-100 hover:bg-blue-50 cursor-pointer transition-colors flex items-center justify-center gap-1 group"
          >
            <span className="text-[10px] font-bold text-blue-600 uppercase tracking-wider group-hover:text-blue-800">
              Lihat Semua Notifikasi
            </span>
            <ChevronRight size={14} className="text-blue-500 group-hover:translate-x-1 transition-transform" />
          </div>
        </div>
      )}
    </div>
  );
}