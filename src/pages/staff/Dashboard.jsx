import { useState, useEffect } from 'react';
import { supabase } from '../../config/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import { Link } from 'react-router-dom';
import { 
  UserCheck, Car, Badge, ShieldAlert, 
  ChevronRight, Clock, CalendarCheck, AlertCircle, PlusCircle
} from 'lucide-react';

export default function DashboardStaff() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [profileName, setProfileName] = useState('');
  
  // Data Pribadi Staff
  const [hasAbsenToday, setHasAbsenToday] = useState(false);
  const [stats, setStats] = useState({ absenBulanIni: 0, kendaraanBulanIni: 0, satpamBulanIni: 0, laporanSaya: 0 });
  const [riwayatAbsen, setRiwayatAbsen] = useState([]);

  useEffect(() => {
    fetchPersonalData();
  }, [user]);

  const fetchPersonalData = async () => {
    setLoading(true);
    try {
      const { data: profile } = await supabase.from('profiles').select('nama').eq('id', user.id).single();
      if (profile) setProfileName(profile.nama);

      const today = new Date();
      const startOfDay = new Date(today.getFullYear(), today.getMonth(), today.getDate()).toISOString();
      const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1).toISOString();

      // Cek Absen Hari Ini
      const { data: absenToday } = await supabase.from('absensi').select('id').eq('user_id', user.id).gte('waktu', startOfDay).limit(1);
      setHasAbsenToday(absenToday && absenToday.length > 0);

      // Hitung Statistik Pribadi Bulan Ini
      const [
        { count: cAbsen }, { count: cKen }, { count: cSat }, { count: cLapor }
      ] = await Promise.all([
        supabase.from('absensi').select('*', { count: 'exact', head: true }).eq('user_id', user.id).gte('waktu', startOfMonth),
        supabase.from('monitoring_kendaraan').select('*', { count: 'exact', head: true }).eq('user_id', user.id).gte('waktu', startOfMonth),
        supabase.from('monitoring_satpam').select('*', { count: 'exact', head: true }).eq('user_id', user.id).gte('waktu', startOfMonth),
        supabase.from('pengaduan').select('*', { count: 'exact', head: true }).eq('user_id', user.id)
      ]);
      
      setStats({ absenBulanIni: cAbsen || 0, kendaraanBulanIni: cKen || 0, satpamBulanIni: cSat || 0, laporanSaya: cLapor || 0 });

      // Riwayat Absen 5 Terakhir
      const { data: history } = await supabase.from('absensi').select('waktu, status, suhu_tubuh').eq('user_id', user.id).order('waktu', { ascending: false }).limit(5);
      setRiwayatAbsen(history || []);

    } catch (error) {
      console.error("Dashboard Error:", error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto space-y-6 pb-10 animate-pulse">
        <div className="h-48 bg-gray-200 rounded-3xl shadow-sm"></div>
        <div className="flex gap-3"><div className="h-12 w-40 bg-gray-200 rounded-xl"></div><div className="h-12 w-40 bg-gray-200 rounded-xl"></div></div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4"><div className="h-32 bg-gray-200 rounded-3xl"></div><div className="h-32 bg-gray-200 rounded-3xl"></div><div className="h-32 bg-gray-200 rounded-3xl"></div><div className="h-32 bg-gray-200 rounded-3xl"></div></div>
        <div className="h-64 bg-gray-200 rounded-3xl"></div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-10 animate-in fade-in duration-500">
      {/* HEADER */}
      <div className="bg-gradient-to-br from-indigo-700 via-indigo-600 to-blue-600 rounded-3xl p-8 text-white shadow-xl relative overflow-hidden">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <p className="text-indigo-200 font-bold tracking-wider uppercase text-xs mb-2">Portal Operasional</p>
            <h1 className="text-3xl font-black mb-2">Halo, {profileName.split(' ')[0]}!</h1>
            <p className="text-indigo-100 text-sm max-w-md">Tetap utamakan keselamatan dalam setiap tugas operasional Anda hari ini.</p>
          </div>
          
          {/* Status Absen Hari Ini */}
          <div className={`p-4 rounded-2xl border backdrop-blur-sm flex items-center gap-3 ${hasAbsenToday ? 'bg-green-500/20 border-green-400/30' : 'bg-red-500/20 border-red-400/30'}`}>
            <div className={`p-2 rounded-full ${hasAbsenToday ? 'bg-green-400 text-green-900' : 'bg-red-400 text-red-900'}`}>
              {hasAbsenToday ? <UserCheck size={24} /> : <AlertCircle size={24} />}
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wider font-bold text-white/80">Status Kehadiran</p>
              <p className="font-black text-lg">{hasAbsenToday ? 'Sudah Absen' : 'Belum Absen'}</p>
            </div>
          </div>
        </div>
        <Car className="absolute -right-10 -bottom-10 text-white/5 rotate-12" size={240} />
      </div>

      {/* QUICK ACTIONS */}
      <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-hide">
        {!hasAbsenToday && (
          <Link to="/staff/absen" className="flex items-center gap-2 px-5 py-3 bg-indigo-600 text-white shadow-md shadow-indigo-200 rounded-xl font-bold transition-all text-sm whitespace-nowrap"><CalendarCheck size={16}/> Isi Absen Sekarang</Link>
        )}
        <Link to="/staff/monitoring-kendaraan" className="flex items-center gap-2 px-5 py-3 bg-white border border-gray-100 shadow-sm rounded-xl font-bold text-gray-700 hover:text-blue-600 transition-all text-sm whitespace-nowrap"><Car size={16} className="text-blue-500"/> Checklist Kendaraan</Link>
        <Link to="/staff/monitoring-satpam" className="flex items-center gap-2 px-5 py-3 bg-white border border-gray-100 shadow-sm rounded-xl font-bold text-gray-700 hover:text-emerald-600 transition-all text-sm whitespace-nowrap"><Badge size={16} className="text-emerald-500"/> Jurnal Patroli</Link>
        <Link to="/staff/pengaduan" className="flex items-center gap-2 px-5 py-3 bg-white border border-gray-100 shadow-sm rounded-xl font-bold text-gray-700 hover:text-orange-600 transition-all text-sm whitespace-nowrap"><ShieldAlert size={16} className="text-orange-500"/> Lapor Temuan K3</Link>
      </div>

      {/* QUICK STATS */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Total Absen" value={stats.absenBulanIni} subtitle="Bulan Ini" icon={<UserCheck />} color="text-indigo-600 bg-indigo-50" />
        <StatCard title="Cek Kendaraan" value={stats.kendaraanBulanIni} subtitle="Bulan Ini" icon={<Car />} color="text-blue-600 bg-blue-50" />
        <StatCard title="Jurnal Patroli" value={stats.satpamBulanIni} subtitle="Bulan Ini" icon={<Badge />} color="text-emerald-600 bg-emerald-50" />
        <StatCard title="Laporan K3 Saya" value={stats.laporanSaya} subtitle="Total Keseluruhan" icon={<ShieldAlert />} color="text-orange-600 bg-orange-50" />
      </div>

      {/* RIWAYAT ABSENSI */}
      <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100">
        <div className="flex items-center justify-between border-b border-gray-100 pb-4 mb-4">
          <h2 className="text-base font-bold text-gray-800 flex items-center gap-2"><Clock className="text-indigo-500" /> Riwayat Kehadiran Terakhir</h2>
          <Link to="/staff/absen" className="text-[10px] font-bold text-blue-600">Lihat Semua</Link>
        </div>
        <div className="space-y-3">
          {riwayatAbsen.length === 0 ? (
            <p className="text-sm text-gray-400 text-center py-4">Belum ada riwayat absen.</p>
          ) : (
            riwayatAbsen.map((item, idx) => (
              <div key={idx} className="flex justify-between items-center p-3 rounded-xl border border-gray-50 bg-gray-50/50">
                <div>
                  <p className="font-bold text-gray-800 text-sm">{new Date(item.waktu).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
                  <p className="text-xs text-gray-500">{new Date(item.waktu).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB • Suhu: {item.suhu_tubuh}°C</p>
                </div>
                <span className={`px-3 py-1 rounded-lg text-[10px] font-bold uppercase ${item.status === 'Hadir' ? 'bg-green-100 text-green-700' : 'bg-orange-100 text-orange-700'}`}>
                  {item.status}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

function StatCard({ title, value, subtitle, icon, color }) {
  return (
    <div className="p-5 rounded-3xl border border-gray-100 bg-white shadow-sm flex flex-col justify-between relative overflow-hidden group">
      <div className={`p-2.5 rounded-xl w-fit mb-3 ${color}`}>{icon}</div>
      <div className="relative z-10">
        <h3 className="text-3xl font-black mb-0.5 text-gray-800">{value}</h3>
        <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-0.5">{title}</p>
        <p className="text-[10px] font-medium text-gray-400">{subtitle}</p>
      </div>
      <div className={`absolute -right-4 -bottom-4 opacity-5 transform group-hover:scale-110 transition-transform duration-500 ${color.split(' ')[0]}`}>{icon}</div>
    </div>
  );
}