import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../../config/supabaseClient';
import { 
  Activity, LogIn, LogOut, PlusCircle, Edit, Trash2, 
  RefreshCw, Database, Filter, Calendar, Users, X, Search
} from 'lucide-react';

const ROLES = ['Semua Role', 'User Umum', 'Staff Operasional', 'Supervisor'];

export default function LogAktivitas() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  
  // State Filter
  const [filterRole, setFilterRole] = useState('Semua Role');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // --- FUNGSI AMBIL DATA (SERVER-SIDE QUERY) ---
  const fetchLogs = useCallback(async () => {
    setLoading(true);
    try {
      let query = supabase
        .from('activity_logs')
        .select('*, profiles!inner(nama, nip, role)') // Gunakan !inner agar filter profile bekerja maksimal
        .order('created_at', { ascending: false });

      // Filter Role di Database
      if (filterRole !== 'Semua Role') {
        query = query.eq('profiles.role', filterRole);
      }

      // Filter Tanggal di Database
      if (startDate) {
        query = query.gte('created_at', `${startDate}T00:00:00`);
      }
      if (endDate) {
        query = query.lte('created_at', `${endDate}T23:59:59`);
      }

      // Batasi 100 hasil pencarian teratas yang RELEVAN dengan filter
      const { data, error } = await query.limit(100);
      
      if (error) throw error;
      setLogs(data || []);
    } catch (error) {
      console.error("Error fetching logs:", error);
    } finally {
      setLoading(false);
    }
  }, [filterRole, startDate, endDate]); // Fungsi akan dibuat ulang jika filter berubah

  // Jalankan fetch setiap kali filter berubah
  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  // Realtime tetap aktif untuk data baru yang masuk
  useEffect(() => {
    const subscription = supabase
      .channel('realtime-logs')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'activity_logs' }, () => {
        fetchLogs();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(subscription);
    };
  }, [fetchLogs]);

  const resetFilter = () => {
    setFilterRole('Semua Role');
    setStartDate('');
    setEndDate('');
  };

  const getActionStyle = (action) => {
    switch (action.toUpperCase()) {
      case 'LOGIN': return { bg: 'bg-emerald-100', text: 'text-emerald-600', icon: <LogIn size={18} /> };
      case 'LOGOUT': return { bg: 'bg-gray-200', text: 'text-gray-600', icon: <LogOut size={18} /> };
      case 'CREATE': return { bg: 'bg-blue-100', text: 'text-blue-600', icon: <PlusCircle size={18} /> };
      case 'UPDATE': return { bg: 'bg-yellow-100', text: 'text-yellow-600', icon: <Edit size={18} /> };
      case 'DELETE': return { bg: 'bg-red-100', text: 'text-red-600', icon: <Trash2 size={18} /> };
      default: return { bg: 'bg-indigo-100', text: 'text-indigo-600', icon: <Activity size={18} /> };
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6 animate-in fade-in duration-300 pb-10">
      
      {/* HEADER */}
      <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex flex-col md:flex-row justify-between items-center gap-4">
        <div>
          <h1 className="text-xl font-bold text-gray-800 flex items-center gap-2">
            <Activity className="text-blue-600" /> Live Audit Trail
          </h1>
          <p className="text-xs text-gray-500 mt-1">Mencari data langsung ke seluruh database sistem</p>
        </div>
        <div className="flex items-center gap-2 text-xs font-bold text-green-600 bg-green-50 px-3 py-1.5 rounded-lg border border-green-200">
          <div className="w-2 h-2 rounded-full bg-green-500 animate-ping"></div> Database Connected
        </div>
      </div>

      {/* FILTER PANEL */}
      <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100">
        <div className="flex items-center gap-2 mb-4 text-gray-700 font-bold text-sm">
          <Filter size={16} className="text-blue-600" />
          Kontrol Database (Server-Side)
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="space-y-1.5">
            <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">Cari Jabatan</label>
            <div className="relative">
              <Users className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
              <select 
                value={filterRole} 
                onChange={(e) => setFilterRole(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-gray-200 outline-none text-xs bg-gray-50 focus:bg-white focus:ring-2 focus:ring-blue-500 transition-all font-medium"
              >
                {ROLES.map(role => <option key={role} value={role}>{role}</option>)}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">Sejak Tanggal</label>
            <div className="relative">
              <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
              <input 
                type="date" 
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-gray-200 outline-none text-xs bg-gray-50 focus:bg-white focus:ring-2 focus:ring-blue-500 transition-all font-medium"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">Hingga Tanggal</label>
            <div className="relative">
              <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
              <input 
                type="date" 
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-gray-200 outline-none text-xs bg-gray-50 focus:bg-white focus:ring-2 focus:ring-blue-500 transition-all font-medium"
              />
            </div>
          </div>

          <div className="flex items-end">
            <button 
              onClick={resetFilter}
              className="w-full py-2.5 rounded-xl border border-gray-200 text-xs font-bold text-gray-500 hover:bg-gray-100 transition-all flex items-center justify-center gap-2"
            >
              <X size={16} /> Bersihkan
            </button>
          </div>
        </div>
      </div>

      {/* TIMELINE LOGS */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 p-6 md:p-8">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-20 text-gray-400">
            <RefreshCw className="animate-spin mb-4" size={32} />
            <p className="text-sm font-medium">Mencari di Database...</p>
          </div>
        ) : logs.length === 0 ? (
          <div className="text-center py-20 text-gray-400">
            <Database className="mx-auto mb-4 opacity-50" size={48} />
            <p className="font-medium">Data tidak ditemukan di database untuk filter ini.</p>
          </div>
        ) : (
          <div className="relative border-l-2 border-gray-100 ml-4 md:ml-6 space-y-8 pb-4">
            {logs.map((log) => {
              const style = getActionStyle(log.action);
              return (
                <div key={log.id} className="relative pl-6 md:pl-8 group">
                  <div className={`absolute -left-[17px] top-0 w-8 h-8 rounded-full flex items-center justify-center border-4 border-white ${style.bg} ${style.text} shadow-sm group-hover:scale-110 transition-transform z-10`}>
                    {style.icon}
                  </div>

                  <div className="bg-gray-50/50 hover:bg-white hover:shadow-md hover:border-blue-100 border border-transparent rounded-2xl p-4 transition-all duration-300">
                    <div className="flex flex-col md:flex-row md:justify-between md:items-start gap-2 mb-2">
                      <div>
                        <h4 className="text-sm font-bold text-gray-800 flex items-center gap-2">
                          {log.profiles?.nama || 'Sistem / Anonim'}
                          <span className={`text-[9px] px-2 py-0.5 rounded uppercase tracking-wider font-bold ${
                            log.profiles?.role === 'Supervisor' ? 'bg-purple-100 text-purple-600' : 'bg-gray-200 text-gray-600'
                          }`}>
                            {log.profiles?.role || 'User'}
                          </span>
                        </h4>
                        <p className="text-[10px] text-gray-400 mt-0.5 font-medium">NIP: {log.profiles?.nip || '-'}</p>
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] font-bold text-blue-600 bg-blue-50 px-2 py-1 rounded-md border border-blue-100">
                          {new Date(log.created_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute:'2-digit' })} WIB
                        </span>
                        <p className="text-[9px] text-gray-400 mt-1 font-bold">
                          {new Date(log.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}
                        </p>
                      </div>
                    </div>
                    
                    <div className="mt-3 text-sm text-gray-600 flex items-start gap-2">
                      <span className={`text-[10px] font-black px-2 py-1 rounded-md uppercase tracking-widest shrink-0 ${style.bg} ${style.text}`}>
                        {log.module}
                      </span>
                      <p className="leading-relaxed font-medium">{log.keterangan}</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}