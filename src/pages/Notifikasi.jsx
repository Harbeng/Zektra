import { useState, useEffect } from 'react';
import { supabase } from '../config/supabaseClient';
import { useAuth } from '../context/AuthContext';
import toast from 'react-hot-toast';
import { 
  Bell, CheckCircle2, AlertCircle, Info, Clock, 
  Trash2, CheckCheck, Search, Filter 
} from 'lucide-react';

export default function NotifikasiGlobal() {
  const { user } = useAuth();
  const [notifikasi, setNotifikasi] = useState([]);
  const [loading, setLoading] = useState(true);

  // --- STATE FILTER & SEARCH ---
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState('all'); // 'all', 'unread', 'read'
  const [filterType, setFilterType] = useState('all'); // 'all', 'info', 'success', 'warning'

  const fetchNotifikasi = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('notifikasi')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false }); 

      if (error) throw error;
      setNotifikasi(data || []);
    } catch (error) {
      toast.error('Gagal memuat notifikasi');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) fetchNotifikasi();
  }, [user]);

  const markAllAsRead = async () => {
    // Cari notifikasi yang belum dibaca saja
    const unreadNotifs = notifikasi.filter(n => !n.is_read);
    if (unreadNotifs.length === 0) return toast.success('Semua notifikasi sudah dibaca');

    try {
      const { error } = await supabase
        .from('notifikasi')
        .update({ is_read: true })
        .eq('user_id', user.id)
        .eq('is_read', false);

      if (error) throw error;
      
      // Update state lokal
      setNotifikasi(notifikasi.map(n => ({ ...n, is_read: true })));
      toast.success('Semua notifikasi ditandai sudah dibaca');
    } catch (error) {
      toast.error('Gagal mengupdate notifikasi');
    }
  };

  const deleteNotif = async (id) => {
    try {
      const { error } = await supabase.from('notifikasi').delete().eq('id', id);
      if (error) throw error;
      setNotifikasi(notifikasi.filter(n => n.id !== id));
      toast.success('Notifikasi dihapus');
    } catch (error) {
      toast.error('Gagal menghapus notifikasi');
    }
  };

  const getNotifIcon = (tipe) => {
    switch(tipe) {
      case 'success': return <div className="p-3 bg-green-100 text-green-600 rounded-2xl"><CheckCircle2 size={24}/></div>;
      case 'warning': return <div className="p-3 bg-orange-100 text-orange-600 rounded-2xl"><AlertCircle size={24}/></div>;
      default: return <div className="p-3 bg-blue-100 text-blue-600 rounded-2xl"><Info size={24}/></div>;
    }
  };

  // --- LOGIKA FILTERING DATA ---
  const filteredNotifikasi = notifikasi.filter(item => {
    // 1. Filter Search
    const matchesSearch = item.judul.toLowerCase().includes(searchTerm.toLowerCase()) || 
                          item.pesan.toLowerCase().includes(searchTerm.toLowerCase());
    
    // 2. Filter Status (Read/Unread)
    const matchesStatus = filterStatus === 'all' ? true : 
                          filterStatus === 'unread' ? !item.is_read : 
                          item.is_read;

    // 3. Filter Tipe/Kategori
    const matchesType = filterType === 'all' ? true : item.tipe === filterType;

    return matchesSearch && matchesStatus && matchesType;
  });

  return (
    // Mengubah ukuran menjadi max-w-7xl agar full mengisi layar
    <div className="max-w-7xl mx-auto space-y-6 pb-10 animate-in fade-in duration-300">
      
      {/* --- HEADER --- */}
      <div className="flex flex-col md:flex-row justify-between md:items-center gap-4 bg-white p-6 rounded-3xl border border-gray-100 shadow-sm">
        <div>
          <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
            <Bell className="text-blue-600" /> Pusat Notifikasi
          </h1>
          <p className="text-sm text-gray-500 mt-1">Lihat semua riwayat pemberitahuan aktivitas Anda secara detail</p>
        </div>
        <button 
          onClick={markAllAsRead}
          className="flex items-center gap-2 px-5 py-2.5 bg-blue-50 text-blue-600 rounded-xl font-bold hover:bg-blue-600 hover:text-white transition-colors text-sm"
        >
          <CheckCheck size={18} /> Tandai Semua Dibaca
        </button>
      </div>

      {/* --- KOTAK PENCARIAN & FILTER --- */}
      <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-sm flex flex-col sm:flex-row gap-3">
        {/* Kolom Pencarian */}
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
          <input 
            type="text" 
            placeholder="Cari pesan notifikasi..." 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-gray-200 outline-none focus:ring-2 focus:ring-blue-500 text-sm transition-all"
          />
        </div>

        {/* Dropdown Filter Status */}
        <div className="relative w-full sm:w-48">
          <Filter className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
          <select 
            value={filterStatus} 
            onChange={(e) => setFilterStatus(e.target.value)}
            className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-gray-200 outline-none focus:ring-2 focus:ring-blue-500 text-sm font-medium text-gray-700 bg-white appearance-none cursor-pointer"
          >
            <option value="all">Semua Status</option>
            <option value="unread">Belum Dibaca</option>
            <option value="read">Sudah Dibaca</option>
          </select>
        </div>

        {/* Dropdown Filter Tipe */}
        <div className="relative w-full sm:w-48">
          <div className="absolute left-3 top-1/2 -translate-y-1/2 flex items-center justify-center">
            {filterType === 'all' && <div className="w-2.5 h-2.5 rounded-full bg-gray-400"></div>}
            {filterType === 'info' && <div className="w-2.5 h-2.5 rounded-full bg-blue-500"></div>}
            {filterType === 'success' && <div className="w-2.5 h-2.5 rounded-full bg-green-500"></div>}
            {filterType === 'warning' && <div className="w-2.5 h-2.5 rounded-full bg-orange-500"></div>}
          </div>
          <select 
            value={filterType} 
            onChange={(e) => setFilterType(e.target.value)}
            className="w-full pl-8 pr-4 py-2.5 rounded-xl border border-gray-200 outline-none focus:ring-2 focus:ring-blue-500 text-sm font-medium text-gray-700 bg-white appearance-none cursor-pointer"
          >
            <option value="all">Semua Kategori</option>
            <option value="info">Informasi (Biru)</option>
            <option value="success">Berhasil (Hijau)</option>
            <option value="warning">Peringatan (Oranye)</option>
          </select>
        </div>
      </div>

      {/* --- LIST NOTIFIKASI --- */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden">
        {loading ? (
          <div className="p-20 text-center flex flex-col items-center justify-center text-blue-500 font-bold animate-pulse">
            <Bell size={40} className="mb-4 opacity-50" />
            Memuat data notifikasi...
          </div>
        ) : notifikasi.length === 0 ? (
          <div className="p-20 flex flex-col items-center justify-center text-gray-400">
            <Bell size={48} className="text-gray-200 mb-4" />
            <p className="font-bold text-lg text-gray-500">Belum ada notifikasi sama sekali.</p>
            <p className="text-sm mt-1">Anda akan melihat pemberitahuan di sini saat ada aktivitas.</p>
          </div>
        ) : filteredNotifikasi.length === 0 ? (
          <div className="p-20 flex flex-col items-center justify-center text-gray-400 bg-gray-50/50">
            <Search size={48} className="text-gray-200 mb-4" />
            <p className="font-bold text-lg text-gray-500">Notifikasi tidak ditemukan.</p>
            <p className="text-sm mt-1">Coba ubah kata kunci pencarian atau filter Anda.</p>
          </div>
        ) : (
          <div className="divide-y divide-gray-50">
            {filteredNotifikasi.map((item) => (
              <div 
                key={item.id} 
                className={`p-6 flex flex-col sm:flex-row gap-5 transition-all duration-200 ${
                  item.is_read ? 'bg-white hover:bg-gray-50' : 'bg-blue-50/30 hover:bg-blue-50/60 border-l-4 border-l-blue-500'
                }`}
              >
                <div className="shrink-0 self-start">{getNotifIcon(item.tipe)}</div>
                
                <div className="flex-1 flex flex-col justify-between">
                  <div className="flex justify-between items-start gap-4">
                    <div className="space-y-1.5 pr-4">
                      <div className="flex items-center gap-2">
                        <h3 className={`text-base md:text-lg font-bold leading-tight ${item.is_read ? 'text-gray-700' : 'text-gray-900'}`}>
                          {item.judul}
                        </h3>
                        {!item.is_read && (
                          <span className="px-2 py-0.5 rounded-md bg-blue-100 text-blue-700 text-[10px] font-black uppercase tracking-wider">Baru</span>
                        )}
                      </div>
                      <p className={`text-sm leading-relaxed ${item.is_read ? 'text-gray-500' : 'text-gray-700 font-medium'}`}>
                        {item.pesan}
                      </p>
                    </div>
                    
                    <button 
                      onClick={() => deleteNotif(item.id)} 
                      className="p-2.5 text-gray-300 hover:text-red-500 hover:bg-red-50 rounded-xl transition-colors shrink-0" 
                      title="Hapus Notifikasi"
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                  
                  <div className="mt-4 flex items-center gap-1.5 text-xs font-bold text-gray-400 bg-gray-50 w-fit px-3 py-1.5 rounded-lg border border-gray-100">
                    <Clock size={14} className="text-gray-500" /> 
                    {new Date(item.created_at).toLocaleString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}