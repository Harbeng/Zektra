import { useState, useEffect } from 'react';
import { supabase } from '../../config/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import { Link } from 'react-router-dom';
import { 
  HardHat, FileText, ShieldAlert, PackageCheck, 
  ChevronRight, AlertTriangle, FileCheck, CheckCircle2, Clock
} from 'lucide-react';

export default function DashboardUmum() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [profileName, setProfileName] = useState('');
  
  // Data Pribadi User Umum
  const [activeApd, setActiveApd] = useState([]);
  const [stats, setStats] = useState({ apdDipinjam: 0, dokumenK3Saya: 0, inspeksiBulanIni: 0, laporanSaya: 0 });
  const [recentDocs, setRecentDocs] = useState([]);

  useEffect(() => {
    fetchPersonalData();
  }, [user]);

  const fetchPersonalData = async () => {
    setLoading(true);
    try {
      const { data: profile } = await supabase.from('profiles').select('nama').eq('id', user.id).single();
      if (profile) setProfileName(profile.nama);

      const startOfMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString();

      // Cek APD yang sedang dipinjam saat ini
      const { data: pinjamApd } = await supabase.from('peminjaman_apd').select('list_apd(nama_apd), jumlah, waktu_pinjam').eq('user_id', user.id).eq('status', 'Dipinjam');
      setActiveApd(pinjamApd || []);

      // Hitung Statistik Pribadi
      const [
        { count: cDocs }, { count: cLapor }, { count: cApar }, { count: cP3k }
      ] = await Promise.all([
        supabase.from('dokumen_k3').select('*', { count: 'exact', head: true }).eq('user_id', user.id),
        supabase.from('pengaduan').select('*', { count: 'exact', head: true }).eq('user_id', user.id),
        // Menghitung inspeksi yang dilakukan user ini
        supabase.from('monitoring_apar').select('*', { count: 'exact', head: true }).eq('user_id', user.id).gte('tanggal_inspeksi', startOfMonth),
        supabase.from('monitoring_p3k').select('*', { count: 'exact', head: true }).eq('user_id', user.id).gte('tanggal_inspeksi', startOfMonth)
      ]);
      
      setStats({ apdDipinjam: pinjamApd?.length || 0, dokumenK3Saya: cDocs || 0, inspeksiBulanIni: (cApar||0) + (cP3k||0), laporanSaya: cLapor || 0 });

      // Riwayat Dokumen K3 Terakhir
      const { data: docs } = await supabase.from('dokumen_k3').select('waktu, status_ibbpr, status_sop_ik').eq('user_id', user.id).order('waktu', { ascending: false }).limit(3);
      setRecentDocs(docs || []);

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
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6"><div className="h-64 bg-gray-200 rounded-3xl"></div><div className="h-64 bg-gray-200 rounded-3xl"></div></div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-10 animate-in fade-in duration-500">
      {/* HEADER */}
      <div className="bg-gradient-to-br from-teal-700 via-teal-600 to-emerald-600 rounded-3xl p-8 text-white shadow-xl relative overflow-hidden">
        <div className="relative z-10">
          <p className="text-teal-200 font-bold tracking-wider uppercase text-xs mb-2">Portal Pekerja K3L</p>
          <h1 className="text-3xl font-black mb-2">Halo, {profileName.split(' ')[0]}!</h1>
          <p className="text-teal-100 text-sm max-w-md">Pastikan kelengkapan APD dan dokumen IBBPR Anda valid sebelum memulai pekerjaan hari ini.</p>
        </div>
        <HardHat className="absolute -right-10 -bottom-10 text-white/5 rotate-12" size={240} />
      </div>

      {/* QUICK ACTIONS */}
      <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-hide">
        <Link to="/umum/peminjaman-apd" className="flex items-center gap-2 px-5 py-3 bg-teal-600 text-white shadow-md shadow-teal-200 rounded-xl font-bold transition-all text-sm whitespace-nowrap"><HardHat size={16}/> Pinjam APD Baru</Link>
        <Link to="/umum/dokumen" className="flex items-center gap-2 px-5 py-3 bg-white border border-gray-100 shadow-sm rounded-xl font-bold text-gray-700 hover:text-purple-600 transition-all text-sm whitespace-nowrap"><FileText size={16} className="text-purple-500"/> Upload Dokumen K3</Link>
        <Link to="/umum/pengaduan" className="flex items-center gap-2 px-5 py-3 bg-white border border-gray-100 shadow-sm rounded-xl font-bold text-gray-700 hover:text-orange-600 transition-all text-sm whitespace-nowrap"><ShieldAlert size={16} className="text-orange-500"/> Lapor Temuan K3</Link>
      </div>

      {/* QUICK STATS */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="APD Aktif" value={stats.apdDipinjam} subtitle="Sedang Dipinjam" icon={<HardHat />} color="text-teal-600 bg-teal-50" />
        <StatCard title="Dokumen K3" value={stats.dokumenK3Saya} subtitle="Total Unggahan" icon={<FileText />} color="text-purple-600 bg-purple-50" />
        <StatCard title="Inspeksi K3" value={stats.inspeksiBulanIni} subtitle="Bulan Ini" icon={<PackageCheck />} color="text-blue-600 bg-blue-50" />
        <StatCard title="Laporan K3" value={stats.laporanSaya} subtitle="Total Keseluruhan" icon={<AlertTriangle />} color="text-orange-600 bg-orange-50" />
      </div>

      {/* MAIN CONTENT */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        
        {/* TANGGUNGAN APD */}
        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100">
          <div className="flex items-center justify-between border-b border-gray-100 pb-4 mb-4">
            <h2 className="text-base font-bold text-gray-800 flex items-center gap-2"><HardHat className="text-teal-500" /> APD Yang Sedang Anda Pinjam</h2>
          </div>
          <div className="space-y-3">
            {activeApd.length === 0 ? (
              <div className="bg-gray-50 p-4 rounded-xl text-center border border-gray-100">
                <CheckCircle2 className="mx-auto text-gray-300 mb-2" size={32} />
                <p className="text-sm text-gray-500 font-bold">Tidak ada tanggungan APD.</p>
              </div>
            ) : (
              activeApd.map((item, idx) => (
                <div key={idx} className="flex justify-between items-center p-3 rounded-xl border border-teal-100 bg-teal-50/30">
                  <div>
                    <p className="font-bold text-gray-800 text-sm">{item.list_apd?.nama_apd}</p>
                    <p className="text-[10px] text-gray-500 flex items-center gap-1"><Clock size={10}/> Sejak: {new Date(item.waktu_pinjam).toLocaleDateString('id-ID')}</p>
                  </div>
                  <span className="font-black text-teal-700 bg-teal-100 px-3 py-1 rounded-lg">{item.jumlah} Unit</span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* STATUS DOKUMEN K3 TERAKHIR */}
        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100">
          <div className="flex items-center justify-between border-b border-gray-100 pb-4 mb-4">
            <h2 className="text-base font-bold text-gray-800 flex items-center gap-2"><FileCheck className="text-purple-500" /> Status Dokumen K3 Terakhir</h2>
            <Link to="/umum/dokumen" className="text-[10px] font-bold text-blue-600">Lihat Semua</Link>
          </div>
          <div className="space-y-3">
            {recentDocs.length === 0 ? (
              <p className="text-sm text-gray-400 text-center py-4">Belum ada dokumen yang diunggah.</p>
            ) : (
              recentDocs.map((doc, idx) => (
                <div key={idx} className="p-3 rounded-xl border border-gray-50 bg-gray-50/50">
                  <p className="text-[10px] text-gray-400 mb-2 font-bold uppercase tracking-wider">Laporan tgl: {new Date(doc.waktu).toLocaleDateString('id-ID')}</p>
                  <div className="flex gap-2">
                    <StatusBadge label="IBBPR" status={doc.status_ibbpr} />
                    <StatusBadge label="SOP/IK" status={doc.status_sop_ik} />
                  </div>
                </div>
              ))
            )}
          </div>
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

function StatusBadge({ label, status }) {
  const currentStatus = status || 'Menunggu';
  const getStyle = () => {
    if (currentStatus === 'Disetujui') return 'bg-green-100 text-green-700 border-green-200';
    if (currentStatus === 'Ditolak') return 'bg-red-100 text-red-700 border-red-200';
    return 'bg-yellow-100 text-yellow-700 border-yellow-200';
  };

  return (
    <div className={`flex-1 px-2 py-1.5 rounded-lg border text-[9px] font-bold uppercase flex justify-between items-center ${getStyle()}`}>
      <span>{label}</span>
      <span>{currentStatus}</span>
    </div>
  );
}