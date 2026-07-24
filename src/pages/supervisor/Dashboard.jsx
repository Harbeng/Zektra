import { useState, useEffect } from 'react';
import { supabase } from '../../config/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import { Link } from 'react-router-dom';
import { 
  Users, ShieldAlert, FileText, Package, 
  AlertTriangle, Activity, CheckCircle2, Clock, 
  Thermometer, ChevronRight, HardHat, Car, Cross, 
  Award, Droplet, PlusCircle, CheckSquare, 
  PieChart, BarChart3, AlertOctagon, TrendingUp,
  Recycle, Badge
} from 'lucide-react';

export default function DashboardSupervisor() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [profileName, setProfileName] = useState('');
  
  // KPI & Stats
  const [daysWithoutAccident, setDaysWithoutAccident] = useState(0);
  const [stats, setStats] = useState({ absen: 0, pengaduan: 0, dokumen: 0, apd: 0 });
  
  // Progress Kepatuhan
  const [progress, setProgress] = useState({ 
    apar: 0, totalApar: 1, 
    p3k: 0, totalP3k: 1, 
    kendaraan: 0, totalKendaraan: 1,
    apd: 0, totalApd: 1,
    limbah: 0, totalLimbah: 1,
    satpam: 0, totalSatpam: 1
  });
  
  // New Analytics State
  const [k3Breakdown, setK3Breakdown] = useState({ ua: 0, uc: 0, nm: 0, acc: 0, other: 0, total: 0 });
  const [apdHealth, setApdHealth] = useState({ bagus: 0, rusak: 0, hilang: 0, total: 0 });

  // Lists
  const [alerts, setAlerts] = useState([]);
  const [pendingDocs, setPendingDocs] = useState([]);
  const [recentLogs, setRecentLogs] = useState([]);

  useEffect(() => {
    fetchDashboardData();
  }, [user]);

  const fetchDashboardData = async () => {
    setLoading(true);
    try {
      // 0. Ambil Nama User
      const { data: profile } = await supabase.from('profiles').select('nama').eq('id', user.id).single();
      if (profile) setProfileName(profile.nama);

      const today = new Date();
      const startOfDay = new Date(today.getFullYear(), today.getMonth(), today.getDate()).toISOString();
      const endOfDay = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1).toISOString();
      const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1).toISOString();
      
      const daysInMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();

      // --- 1. KPI: HARI BEBAS KECELAKAAN ---
      const { data: lastAccident } = await supabase.from('pengaduan')
        .select('waktu').eq('jenis_pengaduan', 'Kecelakaan Kerja')
        .order('waktu', { ascending: false }).limit(1);
      
      if (lastAccident && lastAccident.length > 0) {
        const diffTime = Math.abs(today - new Date(lastAccident[0].waktu));
        setDaysWithoutAccident(Math.floor(diffTime / (1000 * 60 * 60 * 24)));
      } else {
        setDaysWithoutAccident('Aman'); 
      }

      // --- 2. QUICK STATS ---
      const [
        { count: countAbsen }, { count: countPengaduan }, { count: countDocs }, { count: countApd }
      ] = await Promise.all([
        supabase.from('absensi').select('*', { count: 'exact', head: true }).gte('waktu', startOfDay).lte('waktu', endOfDay),
        supabase.from('pengaduan').select('*', { count: 'exact', head: true }).gte('waktu', startOfMonth),
        supabase.from('dokumen_k3').select('*', { count: 'exact', head: true }).or('status_ibbpr.eq.Menunggu,status_sop_ik.eq.Menunggu,status_sertifikat_pengawas_k3.eq.Menunggu'),
        supabase.from('peminjaman_apd').select('*', { count: 'exact', head: true }).eq('status', 'Dipinjam')
      ]);
      setStats({ absen: countAbsen || 0, pengaduan: countPengaduan || 0, dokumen: countDocs || 0, apd: countApd || 0 });

      // --- 3. ANALITIK: DISTRIBUSI K3 & KESEHATAN APD ---
      const { data: listPengaduan } = await supabase.from('pengaduan').select('jenis_pengaduan').gte('waktu', startOfMonth);
      let breakdown = { ua: 0, uc: 0, nm: 0, acc: 0, other: 0, total: listPengaduan?.length || 0 };
      listPengaduan?.forEach(item => {
        const j = item.jenis_pengaduan || '';
        if (j.includes('Action')) breakdown.ua++;
        else if (j.includes('Condition')) breakdown.uc++;
        else if (j.includes('Near Miss')) breakdown.nm++;
        else if (j.includes('Kecelakaan')) breakdown.acc++;
        else breakdown.other++;
      });
      setK3Breakdown(breakdown);

      const { data: listApd } = await supabase.from('list_apd').select('jumlah, jumlah_rusak, jumlah_hilang');
      let hApd = { bagus: 0, rusak: 0, hilang: 0, total: 0 };
      listApd?.forEach(item => {
        const tot = item.jumlah || 0;
        const rsk = item.jumlah_rusak || 0;
        const hlg = item.jumlah_hilang || 0;
        hApd.total += tot;
        hApd.rusak += rsk;
        hApd.hilang += hlg;
        hApd.bagus += (tot - rsk - hlg);
      });
      setApdHealth(hApd);

      // --- 4. PROGRESS INSPEKSI BULANAN LENGKAP ---
      const [
        { count: totApar }, { count: cekApar },
        { count: totP3k }, { count: cekP3k },
        { count: totKen }, { count: cekKen },
        { count: totApdMaster }, { count: cekApd },
        { count: totLimbahMaster }, { count: cekLimbah },
        { count: cekSatpam }
      ] = await Promise.all([
        supabase.from('list_apar').select('*', { count: 'exact', head: true }),
        supabase.from('monitoring_apar').select('*', { count: 'exact', head: true }).gte('tanggal_inspeksi', startOfMonth),
        supabase.from('list_p3k').select('*', { count: 'exact', head: true }),
        supabase.from('monitoring_p3k').select('*', { count: 'exact', head: true }).gte('tanggal_inspeksi', startOfMonth),
        supabase.from('list_kendaraan').select('*', { count: 'exact', head: true }),
        supabase.from('monitoring_kendaraan').select('*', { count: 'exact', head: true }).gte('waktu', startOfMonth),
        supabase.from('list_apd').select('*', { count: 'exact', head: true }),
        supabase.from('monitoring_apd').select('*', { count: 'exact', head: true }).gte('tanggal_inspeksi', startOfMonth),
        supabase.from('list_limbah').select('*', { count: 'exact', head: true }),
        supabase.from('monitoring_limbah').select('*', { count: 'exact', head: true }).gte('waktu', startOfMonth),
        supabase.from('monitoring_satpam').select('*', { count: 'exact', head: true }).gte('waktu', startOfMonth)
      ]);

      setProgress({ 
        apar: cekApar || 0, totalApar: totApar || 1, 
        p3k: cekP3k || 0, totalP3k: totP3k || 1, 
        kendaraan: cekKen || 0, totalKendaraan: totKen || 1,
        apd: cekApd || 0, totalApd: totApdMaster || 1,
        limbah: cekLimbah || 0, totalLimbah: totLimbahMaster || 1,
        satpam: cekSatpam || 0, totalSatpam: daysInMonth 
      });

      // --- 5. ZONA MERAH (ALERTS) ---
      let newAlerts = [];
      
      const { data: alertAbsen } = await supabase.from('absensi').select('profiles(nama), suhu_tubuh, status').gte('waktu', startOfDay).lte('waktu', endOfDay);
      alertAbsen?.forEach(a => {
        if (Number(a.suhu_tubuh) > 37.5 || a.status === 'Sakit') newAlerts.push({ id: `absen-${Math.random()}`, type: 'Kesehatan', msg: `${a.profiles?.nama} dilaporkan ${a.status} (Suhu: ${a.suhu_tubuh}°C)`, icon: <Thermometer size={16}/>, color: 'text-orange-600 bg-orange-100' });
      });
      
      const { data: alertApar } = await supabase.from('monitoring_apar').select('no_apar, lokasi_apar').neq('status_kondisi', 'Baik').order('created_at', { ascending: false }).limit(2);
      alertApar?.forEach(a => newAlerts.push({ id: `apar-${Math.random()}`, type: 'APAR Rusak', msg: `APAR No.${a.no_apar} di ${a.lokasi_apar} butuh perbaikan.`, icon: <AlertTriangle size={16}/>, color: 'text-red-600 bg-red-100' }));
      
      const { data: alertP3k } = await supabase.from('monitoring_p3k').select('lokasi_p3k, keterangan_restock').neq('status_kondisi', 'Baik').order('created_at', { ascending: false }).limit(2);
      alertP3k?.forEach(a => newAlerts.push({ id: `p3k-${Math.random()}`, type: 'P3K Restock', msg: `Kotak P3K ${a.lokasi_p3k} butuh restock.`, icon: <Cross size={16}/>, color: 'text-red-600 bg-red-100' }));
      
      const { data: alertLimbah } = await supabase.from('monitoring_limbah').select('list_limbah(nama_limbah), kondisi_tps').neq('kondisi_tps', 'Aman').order('waktu', { ascending: false }).limit(2);
      alertLimbah?.forEach(a => newAlerts.push({ id: `lmb-${Math.random()}`, type: `Limbah ${a.kondisi_tps}`, msg: `TPS ${a.list_limbah?.nama_limbah} dilaporkan ${a.kondisi_tps}!`, icon: <Droplet size={16}/>, color: 'text-red-600 bg-red-100' }));
      
      // TAMBAHAN: Alert Kendaraan Rusak
      const { data: alertKendaraan } = await supabase.from('monitoring_kendaraan').select('jenis_kendaraan, checklist').gte('waktu', startOfDay).limit(3);
      alertKendaraan?.forEach(a => {
        const isRusak = Object.values(a.checklist || {}).includes('Rusak');
        if (isRusak) newAlerts.push({ id: `ken-${Math.random()}`, type: 'Kendaraan Rusak', msg: `${a.jenis_kendaraan} ada komponen yang rusak!`, icon: <Car size={16}/>, color: 'text-red-600 bg-red-100' });
      });

      setAlerts(newAlerts);

      // --- 6. DOKUMEN & LOGS ---
      const { data: docs } = await supabase.from('dokumen_k3').select('id, waktu, profiles(nama)').or('status_ibbpr.eq.Menunggu,status_sop_ik.eq.Menunggu').order('waktu', { ascending: false }).limit(4);
      setPendingDocs(docs || []);
      const { data: logs } = await supabase.from('activity_logs').select('action, module, keterangan, created_at, profiles(nama)').order('created_at', { ascending: false }).limit(6);
      setRecentLogs(logs || []);

    } catch (error) {
      console.error("Dashboard Error:", error);
    } finally {
      setLoading(false);
    }
  };

if (loading) {
    return (
      <div className="max-w-[90rem] mx-auto space-y-6 pb-10 animate-pulse">
        {/* 1. Header Skeleton */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 h-48 md:h-56 bg-gray-200 rounded-3xl shadow-sm"></div>
          <div className="h-48 md:h-56 bg-gray-200 rounded-3xl shadow-sm"></div>
        </div>

        {/* 2. Quick Actions Skeleton */}
        <div className="flex gap-3 overflow-hidden">
          {[1, 2, 3, 4, 5].map(i => (
            <div key={i} className="h-12 w-40 bg-gray-200 rounded-xl shrink-0 shadow-sm"></div>
          ))}
        </div>

        {/* 3. Quick Stats Skeleton */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map(i => (
            <div key={i} className="h-32 bg-gray-200 rounded-3xl shadow-sm"></div>
          ))}
        </div>

        {/* 4. Main Content Skeleton */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Kiri (Col 8) */}
          <div className="lg:col-span-8 space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
               <div className="h-56 bg-gray-200 rounded-3xl shadow-sm"></div>
               <div className="h-56 bg-gray-200 rounded-3xl shadow-sm"></div>
            </div>
            <div className="h-48 bg-gray-200 rounded-3xl shadow-sm"></div>
            <div className="h-64 bg-gray-200 rounded-3xl shadow-sm"></div>
          </div>
          
          {/* Kanan (Col 4) */}
          <div className="lg:col-span-4 space-y-6">
            <div className="h-64 bg-gray-200 rounded-3xl shadow-sm"></div>
            <div className="h-[400px] bg-gray-200 rounded-3xl shadow-sm"></div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[90rem] mx-auto space-y-6 pb-10 animate-in fade-in duration-500">
      
      {/* 1. HEADER WELCOME & ZERO ACCIDENT KPI */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-gradient-to-br from-blue-900 via-blue-800 to-blue-600 rounded-3xl p-8 text-white shadow-xl relative overflow-hidden flex flex-col justify-center">
          <div className="relative z-10">
            <div className="flex items-center gap-2 mb-3">
              <span className="bg-blue-500/30 border border-blue-400/30 text-blue-100 text-[10px] font-bold px-3 py-1 rounded-full uppercase tracking-widest backdrop-blur-sm">
                Live Command Center
              </span>
              <span className="flex items-center gap-1.5 text-[10px] font-bold text-green-300">
                <div className="w-2 h-2 rounded-full bg-green-400 animate-pulse"></div> System Online
              </span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-black mb-2 tracking-tight">Selamat Pagi, {profileName.split(' ')[0] || 'Supervisor'}!</h1>
            <p className="text-blue-100 font-medium text-sm sm:text-base opacity-90 max-w-xl leading-relaxed">
              Pantau analitik keamanan, kesehatan, dan kepatuhan lingkungan operasional ZEKTRA hari ini.
            </p>
          </div>
          <ShieldAlert className="absolute -right-10 -top-10 text-white/5 rotate-12" size={280} />
        </div>

        <div className="bg-gradient-to-br from-emerald-500 to-teal-700 rounded-3xl p-8 text-white shadow-xl flex flex-col items-center justify-center text-center relative overflow-hidden group">
          <Award className="absolute -left-8 -bottom-8 text-white/10 group-hover:scale-110 transition-transform duration-700" size={180} />
          <h3 className="text-sm font-bold uppercase tracking-widest text-emerald-100 mb-2 relative z-10">Hari Bebas Kecelakaan</h3>
          <div className="flex items-end gap-2 relative z-10">
            <span className="text-7xl font-black leading-none drop-shadow-lg">{daysWithoutAccident}</span>
            {typeof daysWithoutAccident === 'number' && <span className="text-xl font-bold mb-2">Hari</span>}
          </div>
        </div>
      </div>

      {/* QUICK ACTIONS TERLENGKAP */}
      <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-hide">
        <Link to="/supervisor/berita" className="flex items-center gap-2 px-5 py-3 bg-white border border-gray-100 shadow-sm rounded-xl font-bold text-gray-700 hover:border-blue-300 hover:text-blue-600 transition-all text-sm whitespace-nowrap"><PlusCircle size={16} className="text-blue-500"/> Buat Pengumuman</Link>
        <Link to="/supervisor/dokumen" className="flex items-center gap-2 px-5 py-3 bg-white border border-gray-100 shadow-sm rounded-xl font-bold text-gray-700 hover:border-purple-300 hover:text-purple-600 transition-all text-sm whitespace-nowrap"><CheckSquare size={16} className="text-purple-500"/> Review Dokumen</Link>
        <Link to="/supervisor/management-user" className="flex items-center gap-2 px-5 py-3 bg-white border border-gray-100 shadow-sm rounded-xl font-bold text-gray-700 hover:border-orange-300 hover:text-orange-600 transition-all text-sm whitespace-nowrap"><Users size={16} className="text-orange-500"/> Kelola User</Link>
        <Link to="/supervisor/master-apar" className="flex items-center gap-2 px-5 py-3 bg-white border border-gray-100 shadow-sm rounded-xl font-bold text-gray-700 hover:border-emerald-300 hover:text-emerald-600 transition-all text-sm whitespace-nowrap"><Package size={16} className="text-emerald-500"/> Master Data K3L</Link>
        <Link to="/supervisor/log-aktivitas" className="flex items-center gap-2 px-5 py-3 bg-white border border-gray-100 shadow-sm rounded-xl font-bold text-gray-700 hover:border-indigo-300 hover:text-indigo-600 transition-all text-sm whitespace-nowrap"><Activity size={16} className="text-indigo-500"/> Live Audit Trail</Link>
      </div>

      {/* 2. QUICK STATS */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Kehadiran" value={stats.absen} subtitle="Staf operasional hadir" icon={<Users />} color="bg-blue-50 text-blue-600 border-blue-100" link="/supervisor/absen" />
        <StatCard title="Temuan K3" value={stats.pengaduan} subtitle="Laporan bulan ini" icon={<ShieldAlert />} color="bg-orange-50 text-orange-600 border-orange-100" link="/supervisor/pengaduan" />
        <StatCard title="Dokumen K3" value={stats.dokumen} subtitle="Menunggu persetujuan" icon={<FileText />} color="bg-purple-50 text-purple-600 border-purple-100" link="/supervisor/dokumen" />
        <StatCard title="Sirkulasi APD" value={stats.apd} subtitle="Sedang dipinjam staf" icon={<HardHat />} color="bg-emerald-50 text-emerald-600 border-emerald-100" link="/supervisor/peminjaman-apd" />
      </div>

      {/* 3. MAIN CONTENT GRID */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* KIRI: ANALYTICS & ALERTS (Col 8) */}
        <div className="lg:col-span-8 space-y-6">
          
          {/* ANALITIK K3L */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100">
              <div className="flex items-center justify-between border-b border-gray-100 pb-3 mb-4">
                <h2 className="text-sm font-bold text-gray-800 flex items-center gap-2">
                  <BarChart3 className="text-orange-500" size={16}/> Distribusi Temuan (Bulan Ini)
                </h2>
                <span className="text-[10px] font-bold bg-gray-100 px-2 py-1 rounded-md text-gray-600">Total: {k3Breakdown.total}</span>
              </div>
              <div className="space-y-3">
                <AnalyticBar label="Unsafe Action" count={k3Breakdown.ua} total={k3Breakdown.total} color="bg-yellow-500" />
                <AnalyticBar label="Unsafe Condition" count={k3Breakdown.uc} total={k3Breakdown.total} color="bg-orange-500" />
                <AnalyticBar label="Near Miss" count={k3Breakdown.nm} total={k3Breakdown.total} color="bg-red-400" />
                <AnalyticBar label="Kecelakaan" count={k3Breakdown.acc} total={k3Breakdown.total} color="bg-red-600" />
              </div>
            </div>

            <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100">
              <div className="flex items-center justify-between border-b border-gray-100 pb-3 mb-4">
                <h2 className="text-sm font-bold text-gray-800 flex items-center gap-2">
                  <PieChart className="text-emerald-500" size={16}/> Kesehatan Master APD
                </h2>
                <span className="text-[10px] font-bold bg-gray-100 px-2 py-1 rounded-md text-gray-600">Total: {apdHealth.total} Aset</span>
              </div>
              
              <div className="h-6 w-full rounded-full flex overflow-hidden mb-4 shadow-inner">
                <div style={{width: `${(apdHealth.bagus/apdHealth.total)*100}%`}} className="bg-emerald-500 h-full transition-all duration-1000"></div>
                <div style={{width: `${(apdHealth.rusak/apdHealth.total)*100}%`}} className="bg-orange-400 h-full transition-all duration-1000"></div>
                <div style={{width: `${(apdHealth.hilang/apdHealth.total)*100}%`}} className="bg-red-500 h-full transition-all duration-1000"></div>
              </div>
              
              <div className="grid grid-cols-3 gap-2 text-center mt-2">
                <div className="bg-emerald-50 p-2 rounded-xl border border-emerald-100">
                  <p className="text-emerald-700 font-black">{apdHealth.bagus}</p>
                  <p className="text-[9px] uppercase font-bold text-emerald-600">Bagus</p>
                </div>
                <div className="bg-orange-50 p-2 rounded-xl border border-orange-100">
                  <p className="text-orange-700 font-black">{apdHealth.rusak}</p>
                  <p className="text-[9px] uppercase font-bold text-orange-600">Rusak</p>
                </div>
                <div className="bg-red-50 p-2 rounded-xl border border-red-100">
                  <p className="text-red-700 font-black">{apdHealth.hilang}</p>
                  <p className="text-[9px] uppercase font-bold text-red-600">Hilang</p>
                </div>
              </div>
            </div>
          </div>

          {/* PROGRESS INSPEKSI BULANAN */}
          <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100">
            <div className="flex items-center justify-between border-b border-gray-100 pb-4 mb-5">
              <h2 className="text-base font-bold text-gray-800 flex items-center gap-2">
                <CheckSquare className="text-indigo-500" /> Kepatuhan Inspeksi Rutin Bulan Ini
              </h2>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6">
              <ProgressBar label="Inspeksi APAR" icon={<AlertTriangle size={14}/>} current={progress.apar} total={progress.totalApar} color="bg-red-500" unit="Aset" />
              <ProgressBar label="Inspeksi Kotak P3K" icon={<Cross size={14}/>} current={progress.p3k} total={progress.totalP3k} color="bg-emerald-500" unit="Aset" />
              <ProgressBar label="Checklist Kendaraan" icon={<Car size={14}/>} current={progress.kendaraan} total={progress.totalKendaraan} color="bg-blue-500" unit="Aset" />
              <ProgressBar label="Audit Fisik APD" icon={<HardHat size={14}/>} current={progress.apd} total={progress.totalApd} color="bg-yellow-500" unit="Aset" />
              <ProgressBar label="Monitoring Limbah" icon={<Recycle size={14}/>} current={progress.limbah} total={progress.totalLimbah} color="bg-teal-500" unit="Kategori" />
              <ProgressBar label="Jurnal Satpam" icon={<Badge size={14}/>} current={progress.satpam} total={progress.totalSatpam} color="bg-indigo-500" unit="Hari" />
            </div>
          </div>

          {/* ZONA MERAH / ALERTS */}
          <div className="bg-white p-6 rounded-3xl shadow-sm border border-red-100 relative overflow-hidden">
            <div className="absolute top-0 left-0 w-1 h-full bg-red-500"></div>
            <div className="flex items-center justify-between border-b border-gray-100 pb-4 mb-4">
              <h2 className="text-base font-bold text-red-600 flex items-center gap-2">
                <AlertOctagon className="text-red-500 animate-pulse" /> Critical Alerts (Butuh Tindakan)
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {alerts.length === 0 ? (
                <div className="col-span-full bg-green-50 p-4 rounded-xl text-green-700 flex items-center gap-3 border border-green-100">
                  <CheckCircle2 size={24} />
                  <div><p className="font-bold">Semua Aman Terkendali!</p><p className="text-xs">Tidak ada peringatan kritis hari ini.</p></div>
                </div>
              ) : (
                alerts.map(alert => (
                  <div key={alert.id} className="flex items-start gap-3 p-3.5 rounded-xl border border-red-100 bg-red-50/50 hover:bg-white transition-colors shadow-sm">
                    <div className={`p-2.5 rounded-xl shrink-0 ${alert.color}`}>{alert.icon}</div>
                    <div>
                      <p className="text-[10px] font-black text-red-500 uppercase tracking-wider mb-0.5">{alert.type}</p>
                      <p className="text-xs text-gray-800 font-bold leading-snug">{alert.msg}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* KANAN: PENDING DOCS & LOGS (Col 4) */}
        <div className="lg:col-span-4 space-y-6">
          
          {/* ANTREAN DOKUMEN */}
          <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3 mb-3">
              <h2 className="text-sm font-bold text-gray-800 flex items-center gap-2">
                <FileText className="text-purple-500" size={16} /> Review Dokumen
              </h2>
              <Link to="/supervisor/dokumen" className="text-[10px] font-bold text-blue-600 hover:underline">Lihat Semua</Link>
            </div>
            <div className="space-y-2">
              {pendingDocs.length === 0 ? (
                <p className="text-center text-xs text-gray-400 py-4">Semua dokumen sudah direview.</p>
              ) : (
                pendingDocs.map(doc => (
                  <div key={doc.id} className="flex justify-between items-center p-2.5 rounded-xl border border-gray-100 hover:border-purple-200 hover:bg-purple-50/30 transition-colors">
                    <div>
                      <p className="font-bold text-gray-800 text-xs">{doc.profiles?.nama}</p>
                      <p className="text-[9px] text-gray-400 mt-0.5">{new Date(doc.waktu).toLocaleDateString('id-ID')}</p>
                    </div>
                    <Link to="/supervisor/dokumen" className="px-3 py-1.5 bg-purple-100 text-purple-700 rounded-lg text-[10px] font-bold hover:bg-purple-600 hover:text-white transition-colors">
                      Review
                    </Link>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* LOG AKTIVITAS */}
          <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100 h-[calc(100%-14rem)] min-h-[400px] flex flex-col">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3 mb-4 shrink-0">
              <h2 className="text-sm font-bold text-gray-800 flex items-center gap-2">
                <Activity className="text-blue-500" size={16} /> Live Feed Activity
              </h2>
            </div>
            <div className="relative border-l-2 border-gray-100 ml-2 space-y-5 overflow-y-auto pr-2 flex-1 scrollbar-hide">
              {recentLogs.length === 0 ? (
                <p className="text-center text-xs text-gray-400">Belum ada aktivitas terekam.</p>
              ) : (
                recentLogs.map((log, idx) => (
                  <div key={idx} className="relative pl-4">
                    <div className="absolute -left-[9px] top-0.5 w-4 h-4 rounded-full bg-gray-100 border-2 border-white flex items-center justify-center">
                      <div className={`w-1.5 h-1.5 rounded-full ${log.action === 'DELETE' ? 'bg-red-500' : log.action === 'CREATE' ? 'bg-green-500' : 'bg-blue-500'}`}></div>
                    </div>
                    <p className="text-[9px] font-bold text-gray-400 mb-0.5 uppercase tracking-wider">
                      {new Date(log.created_at).toLocaleTimeString('id-ID', {hour: '2-digit', minute:'2-digit'})} • {log.profiles?.nama?.split(' ')[0] || 'User'}
                    </p>
                    <p className="text-[11px] text-gray-700 font-medium leading-snug line-clamp-2">
                      <span className="font-bold text-gray-800 mr-1">[{log.module}]</span>{log.keterangan}
                    </p>
                  </div>
                ))
              )}
            </div>
            <div className="mt-4 pt-4 border-t border-gray-100 text-center">
              <Link to="/supervisor/log-aktivitas" className="text-[10px] font-bold text-blue-600 hover:bg-blue-50 px-4 py-2 rounded-lg transition-colors inline-flex items-center gap-1">
                Buka Live Audit Trail <ChevronRight size={12} />
              </Link>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}

// --- SUB KOMPONEN ---

function StatCard({ title, value, subtitle, icon, color, link }) {
  return (
    <Link to={link} className={`p-5 rounded-3xl border flex flex-col justify-between shadow-sm hover:shadow-md hover:-translate-y-1 transition-all ${color} bg-white group relative overflow-hidden`}>
      <div className="flex justify-between items-start mb-4 relative z-10">
        <div className={`p-2.5 rounded-xl ${color.replace('border-', 'bg-').replace('text-', 'text-').replace('50', '100')} bg-opacity-50`}>
          {icon}
        </div>
      </div>
      <div className="relative z-10">
        <h3 className="text-3xl font-black mb-0.5 text-gray-800">{value}</h3>
        <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-0.5">{title}</p>
        <p className="text-[10px] font-medium text-gray-400">{subtitle}</p>
      </div>
      <div className="absolute -right-4 -bottom-4 opacity-5 transform group-hover:scale-110 group-hover:rotate-12 transition-transform duration-500">
        {icon}
      </div>
    </Link>
  );
}

function ProgressBar({ label, icon, current, total, color, unit = "Aset" }) {
  const percentage = total === 0 ? 0 : Math.min(Math.round((current / total) * 100), 100);
  
  return (
    <div>
      <div className="flex justify-between items-end mb-2">
        <div className="flex items-center gap-1.5">
          <span className="text-gray-400">{icon}</span>
          <span className="text-xs font-bold text-gray-700">{label}</span>
        </div>
        <div className="text-right">
          <span className="text-sm font-black text-gray-800">{current}</span>
          <span className="text-[10px] font-bold text-gray-400"> / {total} {unit}</span>
        </div>
      </div>
      <div className="w-full bg-gray-100 rounded-full h-2.5 overflow-hidden">
        <div 
          className={`h-2.5 rounded-full ${color} transition-all duration-1000 ease-out relative`}
          style={{ width: `${percentage}%` }}
        >
          {percentage >= 20 && (
             <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[8px] font-black text-white mix-blend-overlay">{percentage}%</span>
          )}
        </div>
      </div>
    </div>
  );
}

function AnalyticBar({ label, count, total, color }) {
  const percentage = total === 0 ? 0 : Math.round((count / total) * 100);
  return (
    <div>
      <div className="flex justify-between text-[10px] font-bold text-gray-500 mb-1">
        <span>{label}</span>
        <span className="text-gray-800">{count} Kasus ({percentage}%)</span>
      </div>
      <div className="w-full bg-gray-100 rounded-full h-1.5 overflow-hidden">
        <div className={`h-1.5 rounded-full ${color} transition-all duration-1000`} style={{ width: `${percentage}%` }}></div>
      </div>
    </div>
  );
}