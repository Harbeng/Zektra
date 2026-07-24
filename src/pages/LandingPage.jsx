import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../config/supabaseClient';
import { 
  ShieldCheck, LogIn, ChevronLeft, ChevronRight, 
  Clock, Newspaper, ExternalLink, X, Calendar,
  Activity, Zap, Leaf, ShieldAlert,
  Flame, HardHat, Car, BriefcaseMedical, Recycle, MessageSquareWarning, CheckCircle2,
  Fingerprint, Contact, FileText, Megaphone, Gift, PartyPopper, Sparkles
} from 'lucide-react';

// Fungsi bantuan untuk menghitung waktu (contoh: "2 jam lalu")
const formatTimeAgo = (date) => {
  const seconds = Math.floor((new Date() - new Date(date)) / 1000);
  let interval = seconds / 31536000;
  if (interval > 1) return Math.floor(interval) + " tahun lalu";
  interval = seconds / 2592000;
  if (interval > 1) return Math.floor(interval) + " bulan lalu";
  interval = seconds / 86400;
  if (interval > 1) return Math.floor(interval) + " hari lalu";
  interval = seconds / 3600;
  if (interval > 1) return Math.floor(interval) + " jam lalu";
  interval = seconds / 60;
  if (interval > 1) return Math.floor(interval) + " menit lalu";
  return "Baru saja";
};

// --- KOMPONEN KALENDER MINI ---
const SimpleCalendar = () => {
  const today = new Date();
  const monthNames = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
  const days = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

  const currentMonth = today.getMonth();
  const currentYear = today.getFullYear();
  const currentDate = today.getDate();

  const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
  const firstDay = new Date(currentYear, currentMonth, 1).getDay();

  const calendarDays = [];
  for (let i = 0; i < firstDay; i++) calendarDays.push(null);
  for (let i = 1; i <= daysInMonth; i++) calendarDays.push(i);

  return (
    <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm h-full flex flex-col justify-center">
      <div className="flex justify-between items-center mb-5 border-b border-gray-50 pb-4">
        <h3 className="font-bold text-gray-800 tracking-wide flex items-center gap-2">
          <Calendar size={18} className="text-blue-600" />
          {monthNames[currentMonth]} {currentYear}
        </h3>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center mb-3">
        {days.map(day => (
          <div key={day} className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
            {day}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1 text-center">
        {calendarDays.map((day, idx) => (
          <div
            key={idx}
            className={`py-2 text-xs rounded-xl flex items-center justify-center transition-all duration-300
              ${day === currentDate ? 'bg-blue-600 text-white font-bold shadow-lg shadow-blue-200 scale-110' : 'text-gray-600 font-medium hover:bg-blue-50 hover:text-blue-600 cursor-default'}
              ${!day ? 'invisible' : ''}
            `}
          >
            {day}
          </div>
        ))}
      </div>
    </div>
  );
};

// --- KOMPONEN FITUR ---
const FeatureCard = ({ icon, title, desc }) => (
  <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300 group">
    <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mb-4 group-hover:bg-blue-600 group-hover:text-white transition-colors">
      {icon}
    </div>
    <h3 className="font-bold text-gray-800 text-lg mb-2">{title}</h3>
    <p className="text-sm text-gray-500 leading-relaxed">{desc}</p>
  </div>
);

export default function LandingPage() {
  const [berita, setBerita] = useState([]);
  const [galeri, setGaleri] = useState([]);
  const [currentSlide, setCurrentSlide] = useState(0);
  const [loading, setLoading] = useState(true);
  
  // State Modal Berita & Modal Modul K3L
  const [selectedBerita, setSelectedBerita] = useState(null);
  const [showModulesModal, setShowModulesModal] = useState(false);

  // --- STATE BARU: PENGGUNA YANG ULANG TAHUN & MODAL ULANG TAHUN ---
  const [birthdayUsers, setBirthdayUsers] = useState([]);
  const [showBirthdayModal, setShowBirthdayModal] = useState(false);

  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 3; 

  const fetchData = async () => {
    setLoading(true);
    try {
      // Mengambil berita, galeri, DAN profiles dalam satu waktu
      const [newsRes, galleryRes, profilesRes] = await Promise.all([
        supabase.from('berita').select('*').order('waktu', { ascending: false }),
        supabase.from('galeri').select('*').order('uploaded_at', { ascending: false }).limit(10),
        supabase.from('profiles').select('nama, tanggal_lahir')
      ]);

      if (newsRes.data) setBerita(newsRes.data);
      if (galleryRes.data) setGaleri(galleryRes.data);

      // --- LOGIKA PENGECEKAN ULANG TAHUN ---
      if (profilesRes.data) {
        const today = new Date();
        const currentMonth = today.getMonth() + 1; // getMonth() dimulai dari 0 (Jan = 0)
        const currentDate = today.getDate();

        const todayBirthdays = profilesRes.data.filter(profile => {
          if (!profile.tanggal_lahir) return false;
          
          // Memecah string tanggal (format YYYY-MM-DD) agar aman dari isu Timezone
          const [year, month, day] = profile.tanggal_lahir.split('-');
          
          return parseInt(month) === currentMonth && parseInt(day) === currentDate;
        });
        
        setBirthdayUsers(todayBirthdays);

        // Jika ada yang ulang tahun hari ini, otomatis tampilkan modal kejutan
        if (todayBirthdays.length > 0) {
          setShowBirthdayModal(true);
        }
      }

    } catch (error) {
      console.error("Error fetching data:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    if (galeri.length > 0) {
      const timer = setInterval(() => {
        nextSlide();
      }, 6000);
      return () => clearInterval(timer);
    }
  }, [galeri, currentSlide]);

  const nextSlide = () => setCurrentSlide((prev) => (prev === galeri.length - 1 ? 0 : prev + 1));
  const prevSlide = () => setCurrentSlide((prev) => (prev === 0 ? galeri.length - 1 : prev - 1));

  const indexOfLastNews = currentPage * itemsPerPage;
  const indexOfFirstNews = indexOfLastNews - itemsPerPage;
  const currentBerita = berita.slice(indexOfFirstNews, indexOfLastNews);
  const totalPages = Math.ceil(berita.length / itemsPerPage);

  const paginateNext = () => { if (currentPage < totalPages) setCurrentPage(currentPage + 1); };
  const paginatePrev = () => { if (currentPage > 1) setCurrentPage(currentPage - 1); };

  if (loading) return (
    <div className="h-screen flex flex-col items-center justify-center animate-pulse bg-slate-50">
      <ShieldCheck size={56} className="text-blue-600 mb-6 animate-bounce" />
      <div className="font-black text-2xl text-gray-800 tracking-widest uppercase">Memuat ZEKTRA...</div>
      <div className="text-sm text-gray-500 mt-2 font-medium">Sistem Informasi K3L PLN UP2D Suluttenggo</div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans relative selection:bg-blue-200">
      
      {/* --- NAVBAR --- */}
      <nav className="bg-white/80 backdrop-blur-lg border-b border-gray-100 px-6 py-4 flex justify-between items-center sticky top-0 z-40">
        <div className="flex items-center gap-3">
          <div className="bg-gradient-to-br from-blue-600 to-indigo-700 p-2.5 rounded-xl shadow-lg shadow-blue-200 flex items-center justify-center">
            <ShieldCheck className="text-white" size={24} />
          </div>
          <div className="flex flex-col">
            <span className="text-2xl font-black text-gray-900 tracking-tight leading-none">
              ZEK<span className="text-blue-600">TRA</span>
            </span>
            <span className="text-[10px] font-bold text-gray-500 uppercase tracking-widest mt-0.5">
              PLN UP2D SULUTTENGGO
            </span>
          </div>
        </div>
        <Link to="/login" className="flex items-center gap-2 bg-gray-900 text-white px-6 py-2.5 rounded-full font-bold hover:bg-blue-600 hover:shadow-lg hover:shadow-blue-200 transition-all">
          <LogIn size={18} /> <span className="hidden sm:inline">Masuk Sistem</span>
        </Link>
      </nav>

      {/* --- BANNER PERAYAAN ULANG TAHUN (Interaktif) --- */}
      {birthdayUsers.length > 0 && (
        <div 
          onClick={() => setShowBirthdayModal(true)}
          className="cursor-pointer bg-gradient-to-r from-amber-400 via-orange-400 to-yellow-500 text-white px-6 py-3 flex items-center justify-center gap-3 shadow-md relative z-30 animate-in slide-in-from-top duration-500 hover:opacity-90 hover:py-3.5 transition-all group"
        >
          <Gift size={20} className="animate-bounce shrink-0 drop-shadow-md" />
          <p className="text-xs md:text-sm font-medium text-center drop-shadow-md flex items-center gap-2">
            Ada yang berulang tahun hari ini! <span className="font-black underline decoration-white/50 underline-offset-2">Lihat Ucapan</span>
            <Sparkles size={14} className="opacity-0 group-hover:opacity-100 transition-opacity" />
          </p>
        </div>
      )}

      <main className="flex-1">
        
        {/* --- HERO SECTION --- */}
        <section className="relative bg-white border-b border-gray-100 overflow-hidden">
          <div className="absolute inset-0 bg-[url('https://www.transparenttextures.com/patterns/cubes.png')] opacity-[0.03]"></div>
          <div className="absolute right-0 top-0 w-1/2 h-full bg-gradient-to-l from-blue-50/50 to-transparent"></div>
          <div className="absolute -left-20 -top-20 w-96 h-96 bg-blue-100 rounded-full mix-blend-multiply filter blur-3xl opacity-50 animate-blob"></div>
          <div className="absolute -right-20 -bottom-20 w-96 h-96 bg-indigo-100 rounded-full mix-blend-multiply filter blur-3xl opacity-50 animate-blob animation-delay-2000"></div>
          
          <div className="max-w-[1440px] mx-auto px-6 pt-10 pb-20 md:pt-5 md:pb-24 relative z-10">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
              
              {/* Text Content */}
              <div className="max-w-2xl">
                <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-blue-50 border border-blue-100 text-blue-700 text-xs font-bold uppercase tracking-wider mb-6 shadow-sm">
                  <Zap size={16} className="text-yellow-500 fill-yellow-500" /> Transformasi Digital K3L
                </div>
                <h1 className="text-4xl md:text-5xl lg:text-6xl font-black text-gray-900 leading-[1.1] mb-6">
                  Tinggalkan Kertas.<br/>
                  Satu Pintu Untuk <br/>
                  <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-indigo-600">Semua Pelaporan K3L.</span>
                </h1>
                <p className="text-gray-500 text-base md:text-lg leading-relaxed mb-8">
                  Dulu melalui grup WhatsApp dan form manual. Kini, <b>ZEKTRA</b> hadir mengintegrasikan pemantauan APAR, APD, Kendaraan, hingga Pengaduan K3L dalam satu platform digital yang <i>real-time</i> dan transparan.
                </p>
                
                <div className="flex flex-wrap items-center gap-4">
                  <Link to="/login" className="bg-blue-600 text-white px-8 py-3.5 rounded-2xl font-bold shadow-lg shadow-blue-200 hover:bg-blue-700 hover:-translate-y-0.5 transition-all text-center">
                    Mulai Monitoring
                  </Link>
                  <div className="flex items-center gap-2 text-sm font-bold text-gray-600 bg-gray-50 px-5 py-3.5 rounded-2xl border border-gray-200">
                    <CheckCircle2 size={18} className="text-green-500" /> 100% Paperless
                  </div>
                </div>
              </div>

              {/* Illustration / Stats */}
              <div className="hidden lg:grid grid-cols-2 gap-4 relative">
                <div className="space-y-4 translate-y-8">
                  <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-xl shadow-blue-900/5">
                    <div className="w-12 h-12 bg-blue-50 text-blue-600 rounded-xl flex items-center justify-center mb-4"><Activity size={24}/></div>
                    <h3 className="font-bold text-gray-800 text-lg">Real-time Data</h3>
                    <p className="text-sm text-gray-500 mt-2">Update laporan inspeksi secara instan dari lapangan.</p>
                  </div>
                  <div className="bg-gradient-to-br from-blue-600 to-indigo-700 p-6 rounded-3xl shadow-xl text-white">
                    <div className="w-12 h-12 bg-white/20 rounded-xl flex items-center justify-center mb-4"><ShieldAlert size={24}/></div>
                    <h3 className="font-bold text-lg">Respon Cepat</h3>
                    <p className="text-sm text-blue-100 mt-2">Tindak lanjut temuan K3L didukung notifikasi otomatis.</p>
                  </div>
                </div>
                <div className="space-y-4">
                  <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-xl shadow-blue-900/5">
                    <div className="w-12 h-12 bg-emerald-50 text-emerald-600 rounded-xl flex items-center justify-center mb-4"><Leaf size={24}/></div>
                    <h3 className="font-bold text-gray-800 text-lg">Ramah Lingkungan</h3>
                    <p className="text-sm text-gray-500 mt-2">Digitalisasi total, meminimalisir penggunaan kertas (Paperless).</p>
                  </div>
                  
                  {/* TOMBOL MODUL (DIBUAT CLICKABLE) */}
                  <button 
                    onClick={() => setShowModulesModal(true)}
                    className="w-full text-left bg-white/50 backdrop-blur-sm p-6 rounded-3xl border border-gray-100 shadow-xl shadow-blue-900/5 hover:bg-blue-50 hover:border-blue-200 transition-all duration-300 group cursor-pointer relative overflow-hidden"
                  >
                    <div className="absolute right-4 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 transition-all translate-x-4 group-hover:translate-x-0">
                      <ChevronRight size={28} className="text-blue-500" />
                    </div>
                    <h3 className="font-black text-4xl text-gray-900 mb-1 group-hover:text-blue-600 transition-colors">6+</h3>
                    <p className="font-bold text-sm text-gray-500 uppercase tracking-widest group-hover:text-blue-500 transition-colors">Modul K3L Terintegrasi</p>
                    <p className="text-[10px] text-blue-400 mt-2 opacity-0 group-hover:opacity-100 transition-opacity font-bold">Lihat Detail Ekosistem ➔</p>
                  </button>
                </div>
              </div>

            </div>
          </div>
        </section>

        {/* --- MODUL K3L SECTION --- */}
        <section className="max-w-[1440px] mx-auto px-6 py-5 border-b border-gray-100">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <h2 className="text-3xl font-black text-gray-900 mb-4">Satu Ekosistem, Berbagai Solusi</h2>
            <p className="text-gray-500 text-base">Modul terintegrasi untuk memastikan operasional UP2D Suluttenggo berjalan aman, selamat, dan mematuhi regulasi K3L.</p>
          </div>
          
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            <FeatureCard icon={<Flame size={24} />} title="Inspeksi APAR" desc="Pemantauan rutin kondisi fisik, tekanan, dan masa berlaku alat pemadam api." />
            <FeatureCard icon={<HardHat size={24} />} title="Manajemen APD" desc="Kontrol stok, sirkulasi peminjaman, dan validasi kelayakan Alat Pelindung Diri." />
            <FeatureCard icon={<Car size={24} />} title="Cek Kendaraan" desc="Checklist kelayakan operasional harian kendaraan dinas secara digital." />
            <FeatureCard icon={<BriefcaseMedical size={24} />} title="Kotak P3K" desc="Monitoring kelengkapan isi, obat-obatan, dan status kadaluarsa P3K." />
            <FeatureCard icon={<Recycle size={24} />} title="Pengelolaan Limbah" desc="Pencatatan akumulasi dan status TPS untuk limbah B3 maupun Non-B3." />
            <FeatureCard icon={<MessageSquareWarning size={24} />} title="Pengaduan / Temuan" desc="Pelaporan cepat unsafe action atau unsafe condition langsung ke Supervisor." />
          </div>
        </section>

        {/* --- MAIN CONTENT GRID (BERITA & GALERI) --- */}
        <section className="max-w-[1440px] mx-auto w-full p-6 md:p-8 mt-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            
            {/* KIRI: CAROUSEL FOTO */}
            <div className="lg:col-span-8 flex flex-col gap-6">
              <div className="flex items-center gap-2 border-b-2 border-gray-200 pb-2">
                <h3 className="font-black text-xl text-gray-800 uppercase tracking-tighter">Galeri Kegiatan K3L</h3>
              </div>

              <div className="relative group rounded-3xl overflow-hidden bg-slate-900 aspect-video md:aspect-auto md:h-[550px] shadow-lg border border-gray-200">
                {galeri.length > 0 ? (
                  <>
                    <img 
                      src={galeri[currentSlide].foto_url} 
                      className="w-full h-full object-cover opacity-90 transition-all duration-1000 ease-in-out transform group-hover:scale-105"
                      alt={galeri[currentSlide].judul}
                    />
                    
                    <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent flex flex-col justify-end p-8 md:p-12 text-white">
                      <span className="bg-blue-600/90 backdrop-blur-sm text-[10px] font-black uppercase tracking-widest px-3 py-1.5 rounded-md w-fit mb-4">
                        {galeri[currentSlide].kategori || 'Kegiatan'}
                      </span>
                      <h2 className="text-2xl md:text-4xl font-bold leading-tight mb-6 max-w-3xl drop-shadow-md">
                        {galeri[currentSlide].judul}
                      </h2>
                      
                      <div className="flex gap-2">
                        {galeri.map((_, idx) => (
                          <button 
                            key={idx} 
                            onClick={() => setCurrentSlide(idx)}
                            className={`h-1.5 rounded-full transition-all duration-300 ${idx === currentSlide ? 'w-10 bg-blue-500' : 'w-3 bg-white/40 hover:bg-white/80'}`}
                          />
                        ))}
                      </div>
                    </div>

                    <button onClick={prevSlide} className="absolute left-6 top-1/2 -translate-y-1/2 p-3 bg-black/20 hover:bg-black/50 backdrop-blur-md rounded-full text-white opacity-0 group-hover:opacity-100 transition-all shadow-lg">
                      <ChevronLeft size={28} />
                    </button>
                    <button onClick={nextSlide} className="absolute right-6 top-1/2 -translate-y-1/2 p-3 bg-black/20 hover:bg-black/50 backdrop-blur-md rounded-full text-white opacity-0 group-hover:opacity-100 transition-all shadow-lg">
                      <ChevronRight size={28} />
                    </button>
                  </>
                ) : (
                  <div className="h-full flex items-center justify-center text-gray-400 italic">Belum ada foto galeri kegiatan yang diunggah.</div>
                )}
              </div>
            </div>

            {/* KANAN: DAFTAR BERITA & KALENDER */}
            <div className="lg:col-span-4 flex flex-col gap-6">
              
              {/* Berita Terkini */}
              <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm flex-1 flex flex-col">
                <div className="flex items-center justify-between border-b border-gray-100 pb-4 mb-5">
                  <div className="flex items-center gap-2">
                    <div className="p-1.5 bg-blue-50 text-blue-600 rounded-lg"><Newspaper size={18} /></div>
                    <h3 className="font-black text-lg text-gray-800 uppercase tracking-tighter">Info Terkini</h3>
                  </div>
                  
                  {totalPages > 1 && (
                    <div className="flex items-center gap-1.5">
                      <button onClick={paginatePrev} disabled={currentPage === 1} className="p-1 rounded-md text-gray-400 hover:bg-blue-50 hover:text-blue-600 disabled:opacity-30 transition-colors">
                        <ChevronLeft size={16} />
                      </button>
                      <span className="text-[10px] font-bold text-gray-500">{currentPage}/{totalPages}</span>
                      <button onClick={paginateNext} disabled={currentPage === totalPages} className="p-1 rounded-md text-gray-400 hover:bg-blue-50 hover:text-blue-600 disabled:opacity-30 transition-colors">
                        <ChevronRight size={16} />
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex flex-col gap-5 overflow-y-auto pr-1 flex-1" key={currentPage}>
                  {currentBerita.length > 0 ? currentBerita.map((item) => (
                    <div 
                      key={item.id} 
                      onClick={() => setSelectedBerita(item)} 
                      className="flex gap-4 group cursor-pointer border-b border-gray-50 pb-5 last:border-0 last:pb-0"
                    >
                      <div className="w-24 h-20 shrink-0 rounded-xl overflow-hidden bg-gray-100 border border-gray-100">
                        <img 
                          src={item.foto_url || 'https://via.placeholder.com/150'} 
                          className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500" 
                          alt={item.judul}
                        />
                      </div>
                      <div className="flex flex-col justify-center">
                        <h4 className="font-bold text-gray-800 text-sm leading-snug line-clamp-2 group-hover:text-blue-600 transition-colors">
                          {item.judul}
                        </h4>
                        <p className="text-[10px] font-bold text-gray-400 flex items-center gap-1 mt-2">
                          <Clock size={12} className="text-blue-400" /> {formatTimeAgo(item.waktu)}
                        </p>
                      </div>
                    </div>
                  )) : (
                    <div className="text-center py-10 text-gray-400 italic text-sm">Belum ada berita diterbitkan</div>
                  )}
                </div>
              </div>

              {/* Kalender */}
              <div className="flex-1">
                 <SimpleCalendar />
              </div>

            </div>
          </div>
        </section>

        {/* --- BANNER BAWAH --- */}
        <section className="max-w-[1440px] mx-auto w-full px-6 md:px-8 pb-12 mt-10">
          <div className="bg-gradient-to-r from-blue-700 via-blue-600 to-indigo-800 rounded-3xl p-8 md:p-12 text-white shadow-xl relative overflow-hidden flex flex-col md:flex-row items-center justify-between gap-6">
            <ShieldCheck className="absolute -right-10 -top-10 opacity-10" size={250} />
            <div className="relative z-10 max-w-2xl text-center md:text-left">
              <p className="text-xs font-black uppercase tracking-widest text-blue-200 mb-2">Komitmen Keamanan</p>
              <h2 className="font-black text-2xl md:text-3xl leading-tight">"Tidak Ada Yang Lebih Penting Daripada Jiwa Manusia."</h2>
            </div>
            <div className="relative z-10 shrink-0">
              <Link to="/login" className="inline-block bg-white text-blue-700 font-bold px-8 py-3.5 rounded-xl shadow-lg hover:shadow-xl hover:-translate-y-1 transition-all">
                Akses Dashboard ZEKTRA
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* --- FOOTER --- */}
      <footer className="bg-white border-t border-gray-100 py-8 mt-auto">
        <div className="max-w-[1440px] mx-auto px-6 md:px-8 flex flex-col md:flex-row justify-between items-center gap-4 text-sm text-gray-500">
          <div className="flex items-center gap-3">
            <div className="p-1.5 bg-blue-50 rounded-lg"><ShieldCheck size={20} className="text-blue-600" /></div>
            <div className="flex flex-col">
              <span className="font-bold text-gray-800 leading-none">ZEKTRA</span>
              <span className="text-[10px] font-bold uppercase tracking-widest text-gray-400 mt-1">PLN UP2D Suluttenggo</span>
            </div>
          </div>
          <div className="text-xs font-medium flex items-center gap-1">
            &copy; {new Date().getFullYear()} Sistem Informasi K3L Digital. <span className="hidden sm:inline">All rights reserved.</span>
          </div>
        </div>
      </footer>

      {/* ======================================================== */}
      {/* --- MODAL KEJUTAN ULANG TAHUN --- */}
      {/* ======================================================== */}
      {showBirthdayModal && birthdayUsers.length > 0 && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 md:p-6">
          <div 
            className="absolute inset-0 bg-black/60 backdrop-blur-sm animate-in fade-in duration-300"
            onClick={() => setShowBirthdayModal(false)}
          ></div>
          
          <div className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl animate-in zoom-in-95 duration-500 overflow-hidden text-center flex flex-col">
            
            {/* Bagian Atas: Grafis Perayaan */}
            <div className="bg-gradient-to-b from-orange-400 to-amber-500 p-8 text-white relative overflow-hidden">
              {/* Animasi Partikel/Bintang Sederhana menggunakan CSS Murni */}
              <Sparkles className="absolute top-4 left-6 text-yellow-100 opacity-50 animate-pulse" size={24} />
              <Sparkles className="absolute bottom-6 right-8 text-yellow-100 opacity-50 animate-bounce" size={32} />
              <Sparkles className="absolute top-8 right-6 text-yellow-100 opacity-30 animate-pulse" size={16} />
              
              <PartyPopper size={72} className="mx-auto mb-4 animate-bounce drop-shadow-lg text-yellow-100" />
              <h2 className="text-3xl font-black mb-2 drop-shadow-md tracking-tight">Selamat Ulang Tahun!</h2>
              <p className="text-orange-50 font-medium text-sm">Hari ini adalah hari yang spesial untuk keluarga ZEKTRA.</p>
            </div>

            {/* Bagian Bawah: Daftar Nama & Pesan */}
            <div className="p-8 relative bg-orange-50/30">
               <div className="flex flex-col gap-4">
                  {birthdayUsers.map((u, i) => (
                    <div key={i} className="bg-white border border-orange-100 p-4 rounded-2xl flex items-center justify-center gap-3 shadow-sm hover:-translate-y-1 transition-transform">
                      <div className="w-12 h-12 bg-gradient-to-br from-orange-100 to-amber-200 text-orange-600 rounded-full flex items-center justify-center font-black text-xl shadow-inner border border-white">
                        {u.nama.charAt(0).toUpperCase()}
                      </div>
                      <span className="text-xl font-bold text-gray-800">{u.nama}</span>
                    </div>
                  ))}
               </div>
               
               <div className="mt-8 relative">
                 <div className="absolute -left-2 -top-2 text-orange-200 text-4xl">"</div>
                 <p className="text-sm text-gray-600 font-medium italic relative z-10 px-4">
                   Semoga panjang umur, sehat selalu, dan senantiasa mengutamakan Keselamatan dalam setiap langkah pengabdian.
                 </p>
                 <div className="absolute -right-2 -bottom-4 text-orange-200 text-4xl">"</div>
               </div>

               <button 
                 onClick={() => setShowBirthdayModal(false)} 
                 className="mt-10 w-full bg-gray-900 text-white px-8 py-3.5 rounded-xl font-bold hover:bg-orange-500 transition-all shadow-lg hover:shadow-orange-200"
               >
                 Tutup Pesan
               </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* --- MODAL 6+ MODUL (POP-UP INFORMASI EKOSISTEM) --- */}
      {/* ======================================================== */}
      {showModulesModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 md:p-6">
          <div 
            className="absolute inset-0 bg-black/60 backdrop-blur-sm animate-in fade-in duration-300"
            onClick={() => setShowModulesModal(false)}
          ></div>
          
          <div className="relative bg-white w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl shadow-2xl animate-in zoom-in-95 duration-300 flex flex-col">
            <div className="sticky top-0 bg-white/90 backdrop-blur-md px-6 py-4 border-b border-gray-100 flex justify-between items-center z-10">
              <div className="flex items-center gap-2 text-blue-600">
                <Activity size={18} />
                <span className="text-xs font-black uppercase tracking-widest">Ekosistem Digital ZEKTRA</span>
              </div>
              <button 
                onClick={() => setShowModulesModal(false)}
                className="p-1.5 hover:bg-gray-100 rounded-full transition-colors text-gray-500"
              >
                <X size={20} />
              </button>
            </div>

            <div className="p-6 md:p-8 flex-1 space-y-8">
              
              {/* Bagian 6 Modul Utama */}
              <div>
                <h3 className="font-black text-xl text-gray-800 mb-4 flex items-center gap-2">
                  <span className="bg-blue-100 text-blue-600 px-2 py-0.5 rounded-md">6</span> Modul Utama K3L
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="flex gap-3 items-start p-4 bg-gray-50 rounded-xl border border-gray-100 hover:border-blue-200 transition-colors">
                    <Flame className="text-orange-500 shrink-0" size={20} />
                    <div><p className="font-bold text-sm text-gray-800">Inspeksi APAR</p><p className="text-[10px] text-gray-500 mt-0.5 leading-relaxed">Pemantauan fisik & tekanan tabung pemadam.</p></div>
                  </div>
                  <div className="flex gap-3 items-start p-4 bg-gray-50 rounded-xl border border-gray-100 hover:border-blue-200 transition-colors">
                    <HardHat className="text-yellow-500 shrink-0" size={20} />
                    <div><p className="font-bold text-sm text-gray-800">Manajemen APD</p><p className="text-[10px] text-gray-500 mt-0.5 leading-relaxed">Kontrol stok & peminjaman APD (Alat Pelindung Diri).</p></div>
                  </div>
                  <div className="flex gap-3 items-start p-4 bg-gray-50 rounded-xl border border-gray-100 hover:border-blue-200 transition-colors">
                    <Car className="text-blue-500 shrink-0" size={20} />
                    <div><p className="font-bold text-sm text-gray-800">Cek Kendaraan</p><p className="text-[10px] text-gray-500 mt-0.5 leading-relaxed">Checklist kelayakan operasional kendaraan harian.</p></div>
                  </div>
                  <div className="flex gap-3 items-start p-4 bg-gray-50 rounded-xl border border-gray-100 hover:border-blue-200 transition-colors">
                    <BriefcaseMedical className="text-red-500 shrink-0" size={20} />
                    <div><p className="font-bold text-sm text-gray-800">Kotak P3K</p><p className="text-[10px] text-gray-500 mt-0.5 leading-relaxed">Monitoring kelengkapan isi & kadaluarsa P3K.</p></div>
                  </div>
                  <div className="flex gap-3 items-start p-4 bg-gray-50 rounded-xl border border-gray-100 hover:border-blue-200 transition-colors">
                    <Recycle className="text-emerald-500 shrink-0" size={20} />
                    <div><p className="font-bold text-sm text-gray-800">Kelola Limbah</p><p className="text-[10px] text-gray-500 mt-0.5 leading-relaxed">Pencatatan volume buangan & status kepenuhan TPS.</p></div>
                  </div>
                  <div className="flex gap-3 items-start p-4 bg-gray-50 rounded-xl border border-gray-100 hover:border-blue-200 transition-colors">
                    <MessageSquareWarning className="text-rose-500 shrink-0" size={20} />
                    <div><p className="font-bold text-sm text-gray-800">Pengaduan K3L</p><p className="text-[10px] text-gray-500 mt-0.5 leading-relaxed">Pelaporan unsafe action/condition (Whistleblowing).</p></div>
                  </div>
                </div>
              </div>

              {/* Bagian Modul Plus (+) */}
              <div>
                <h3 className="font-black text-xl text-gray-800 mb-4 flex items-center gap-2">
                  <span className="bg-emerald-100 text-emerald-600 px-2 py-0.5 rounded-md">+</span> Modul Operasional Pendukung
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="flex gap-3 items-start p-4 bg-emerald-50/50 rounded-xl border border-emerald-100">
                    <Fingerprint className="text-emerald-600 shrink-0" size={20} />
                    <div><p className="font-bold text-sm text-gray-800">Absensi Staff</p><p className="text-[10px] text-gray-500 mt-0.5 leading-relaxed">Pencatatan kehadiran, suhu tubuh, dan tensi darah.</p></div>
                  </div>
                  <div className="flex gap-3 items-start p-4 bg-emerald-50/50 rounded-xl border border-emerald-100">
                    <Contact className="text-emerald-600 shrink-0" size={20} />
                    <div><p className="font-bold text-sm text-gray-800">Jurnal Satpam</p><p className="text-[10px] text-gray-500 mt-0.5 leading-relaxed">Buku tamu digital dan riwayat laporan patroli keamanan.</p></div>
                  </div>
                  <div className="flex gap-3 items-start p-4 bg-emerald-50/50 rounded-xl border border-emerald-100">
                    <FileText className="text-emerald-600 shrink-0" size={20} />
                    <div><p className="font-bold text-sm text-gray-800">Review Dokumen</p><p className="text-[10px] text-gray-500 mt-0.5 leading-relaxed">Upload dan persetujuan IBBPR, SOP, dan Sertifikat K3.</p></div>
                  </div>
                  <div className="flex gap-3 items-start p-4 bg-emerald-50/50 rounded-xl border border-emerald-100">
                    <Megaphone className="text-emerald-600 shrink-0" size={20} />
                    <div><p className="font-bold text-sm text-gray-800">Pusat Informasi</p><p className="text-[10px] text-gray-500 mt-0.5 leading-relaxed">Portal broadcast pengumuman, sosialisasi, dan berita K3L.</p></div>
                  </div>
                </div>
              </div>

            </div>
          </div>
        </div>
      )}

      {/* --- MODAL DETAIL BERITA (POP-UP) --- */}
      {selectedBerita && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 md:p-6">
          <div 
            className="absolute inset-0 bg-black/60 backdrop-blur-sm animate-in fade-in duration-300"
            onClick={() => setSelectedBerita(null)}
          ></div>
          
          <div className="relative bg-white w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-3xl shadow-2xl animate-in zoom-in-95 duration-300 flex flex-col">
            <div className="sticky top-0 bg-white/90 backdrop-blur-md px-6 py-4 border-b border-gray-100 flex justify-between items-center z-10">
              <div className="flex items-center gap-2 text-blue-600">
                <Newspaper size={18} />
                <span className="text-xs font-black uppercase tracking-widest">Detail Berita</span>
              </div>
              <button 
                onClick={() => setSelectedBerita(null)}
                className="p-1.5 hover:bg-gray-100 rounded-full transition-colors text-gray-500"
              >
                <X size={20} />
              </button>
            </div>

            <div className="p-6 md:p-8 flex-1">
              {selectedBerita.foto_url && (
                <div className="w-full h-48 md:h-80 rounded-2xl overflow-hidden mb-6 shadow-md border border-gray-100">
                  <img 
                    src={selectedBerita.foto_url} 
                    className="w-full h-full object-cover" 
                    alt={selectedBerita.judul} 
                  />
                </div>
              )}

              <h2 className="text-2xl md:text-3xl font-black text-gray-900 mb-4 leading-tight">
                {selectedBerita.judul}
              </h2>
              
              <div className="flex flex-wrap items-center gap-4 mb-8 text-xs text-gray-500 font-medium bg-gray-50 p-3 rounded-xl border border-gray-100 w-fit">
                <div className="flex items-center gap-1.5">
                  <Calendar size={14} className="text-blue-500" />
                  {new Date(selectedBerita.waktu).toLocaleDateString('id-ID', { dateStyle: 'long' })}
                </div>
                <div className="w-1 h-1 bg-gray-300 rounded-full"></div>
                <div className="flex items-center gap-1.5">
                  <Clock size={14} className="text-blue-500" />
                  {formatTimeAgo(selectedBerita.waktu)}
                </div>
              </div>

              <div className="prose prose-blue max-w-none text-gray-700 leading-relaxed text-sm md:text-base whitespace-pre-wrap">
                {selectedBerita.isi_berita}
              </div>
            </div>

            <div className="p-6 border-t border-gray-50 text-center bg-gray-50/50">
              <button 
                onClick={() => setSelectedBerita(null)}
                className="bg-white border border-gray-200 shadow-sm hover:bg-gray-50 text-gray-700 px-8 py-2.5 rounded-xl font-bold transition-all"
              >
                Tutup Berita
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}