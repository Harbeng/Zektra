import { useState, useEffect, useRef } from 'react';
import { supabase } from '../../config/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import { uploadFile } from '../../utils/uploadHelper';
import toast from 'react-hot-toast';
import { Camera, QrCode, X, Info, Car, FileText, ChevronLeft, ChevronRight, History, Download, ChevronDown, FileSpreadsheet, Printer, Plus } from 'lucide-react';
import { Scanner } from '@yudiel/react-qr-scanner';
import { logActivity } from '../../utils/logHelper';
// --- INJEKSI NOTIFIKASI ---
import { notifySupervisors } from '../../utils/notificationHelper';

const CHECKLIST_ITEMS = [
  "Spion Luar", "Spion Dalam", "Ban Serep", "Ban Depan", "Ban Belakang",
  "Wiper", "Klakson", "Rem Tangan", "Rem Kaki", "Lampu Jauh",
  "Lampu Dekat", "Lampu Kecil", "Lampu Mundur", "Lampu Rem", "Lampu Sen",
  "Kotak P3K", "APAR", "Segitiga Pengaman", "Dongkrak", "Stang Dongkrak",
  "Kunci Roda", "Kunci Pas", "Tang", "Obeng", "STNK"
];

export default function MonitoringKendaraan() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [kendaraanList, setKendaraanList] = useState([]);
  
  const [showScanner, setShowScanner] = useState(false);
  const [scannedKendaraan, setScannedKendaraan] = useState(null);

  // --- STATE UNTUK MODAL FORM ---
  const [showFormModal, setShowFormModal] = useState(false);

  // --- STATE UNTUK WAKTU REAL-TIME ---
  const [realtimeClock, setRealtimeClock] = useState(new Date());

  // State & Ref untuk Dropdown Export
  const [showExportMenu, setShowExportMenu] = useState(false);
  const exportMenuRef = useRef(null);

  const [formData, setFormData] = useState({
    jenis_kendaraan: '',
    keterangan: '',
  });

  const [checklist, setChecklist] = useState(
    CHECKLIST_ITEMS.reduce((acc, item) => ({ ...acc, [item]: 'Baik' }), {})
  );

  const [files, setFiles] = useState([]);

  // --- STATE UNTUK PAGINATION ---
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10); // Default tampil 10 data untuk layout lebar

  const fetchKendaraan = async () => {
    if (!user) return;
    const { data, error } = await supabase
      .from('monitoring_kendaraan')
      .select('*')
      .eq('user_id', user.id) 
      .order('waktu', { ascending: false }); 
    if (!error) setKendaraanList(data || []);
  };

  useEffect(() => { 
    fetchKendaraan(); 

    // Deteksi klik di luar dropdown untuk menutup menu export
    const handleClickOutside = (event) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(event.target)) {
        setShowExportMenu(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [user]);

  // Efek untuk Waktu Real-Time saat Modal Dibuka
  useEffect(() => {
    let timer;
    if (showFormModal) {
      // Perbarui waktu setiap 1 detik
      timer = setInterval(() => {
        setRealtimeClock(new Date());
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [showFormModal]);

  // Reset pagination ke halaman 1 jika limit diubah
  useEffect(() => {
    setCurrentPage(1);
  }, [itemsPerPage]);

  // --- LOGIKA PAGINATION ---
  const totalPages = Math.ceil(kendaraanList.length / itemsPerPage);
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentItems = kendaraanList.slice(indexOfFirstItem, indexOfLastItem);

  const paginateNext = () => { if (currentPage < totalPages) setCurrentPage(currentPage + 1); };
  const paginatePrev = () => { if (currentPage > 1) setCurrentPage(currentPage - 1); };

  const handleChange = (e) => setFormData({ ...formData, [e.target.name]: e.target.value });
  const handleChecklistChange = (item, value) => setChecklist(prev => ({ ...prev, [item]: value }));

  const handleScan = async (result) => {
    if (result && result.length > 0) {
      const qrText = result[0].rawValue;
      if (qrText.startsWith('ZEKTRA-KNDRN:')) {
        const kndrnId = qrText.split(':')[1];
        
        const { data, error } = await supabase.from('list_kendaraan').select('*').eq('id', kndrnId).single();

        if (data && !error) {
          toast.success(`Kendaraan Terdeteksi: ${data.no_plat}`);
          setScannedKendaraan(data);
          setFormData(prev => ({ ...prev, jenis_kendaraan: `${data.jenis_kendaraan} - ${data.no_plat}` }));
          setRealtimeClock(new Date()); // Sinkronkan waktu saat buka modal
          setShowScanner(false);
          setShowFormModal(true); // Membuka modal setelah berhasil scan
        } else {
          toast.error("Data kendaraan tidak ditemukan di database!");
        }
      } else {
        toast.error("QR Code tidak valid untuk Kendaraan!");
      }
    }
  };

  const handleCloseForm = () => {
    setShowFormModal(false);
    setScannedKendaraan(null);
    setFormData({ jenis_kendaraan: '', keterangan: '' });
    setChecklist(CHECKLIST_ITEMS.reduce((acc, item) => ({ ...acc, [item]: 'Baik' }), {}));
    setFiles([]);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.jenis_kendaraan) return toast.error("Informasi kendaraan wajib diisi!");
    setLoading(true);

    try {
      let fotoUrlString = null;
      
      // --- BAGIAN YANG DIPERBAIKI (UPLOAD SATU PER SATU) ---
      if (files.length > 0) {
        const fotoUrls = [];
        for (const file of files) {
          // Upload mengantri, tunggu 1 file selesai baru lanjut file berikutnya
          const uploadedUrl = await uploadFile(file, 'kendaraan');
          fotoUrls.push(uploadedUrl);
        }
        fotoUrlString = fotoUrls.join(',');
      }
      // -----------------------------------------------------

      const { error } = await supabase.from('monitoring_kendaraan').insert([{
        user_id: user.id,
        waktu: realtimeClock.toISOString(), // Menggunakan waktu real-time yang sedang berjalan
        jenis_kendaraan: formData.jenis_kendaraan,
        checklist: checklist,
        keterangan: formData.keterangan,
        foto_url: fotoUrlString,
      }]);

      if (error) throw error;

      await logActivity(
        user.id, 
        'CREATE', 
        'Inspeksi Kendaraan', 
        `Mengirim form checklist kelayakan kendaraan: ${formData.jenis_kendaraan}`
      );

      // --- EKSEKUSI NOTIFIKASI KE SUPERVISOR ---
      await notifySupervisors(
        '🚙 Laporan Inspeksi Kendaraan', 
        `Driver ${user.user_metadata?.nama || 'Staff'} telah mengirimkan form inspeksi untuk kendaraan ${formData.jenis_kendaraan}. Menunggu review Anda.`, 
        'info'
      );

      toast.success('Checklist kendaraan berhasil disimpan!');
      handleCloseForm();
      fetchKendaraan();
    } catch (error) { 
      toast.error('Gagal menyimpan: ' + error.message); 
    } finally { 
      setLoading(false); 
    }
  };

  const exportToExcel = () => {
    if (kendaraanList.length === 0) return toast.error("Tidak ada data untuk diekspor");

    const headers = ["Waktu Pengecekan", "Jenis & Plat Kendaraan", "Status Checklist", "Keterangan", "Link Foto Bukti"];

    const rows = kendaraanList.map(item => {
      const rusak = Object.entries(item.checklist || {}).filter(([k, v]) => v === 'Rusak').map(([k]) => k);
      const tdkAda = Object.entries(item.checklist || {}).filter(([k, v]) => v === 'Tidak ada').map(([k]) => k);
      let statusStr = "Aman (25/25)";
      if (rusak.length > 0 || tdkAda.length > 0) {
        statusStr = `Rusak: ${rusak.join(', ')} | Tidak Ada: ${tdkAda.join(', ')}`;
      }

      return [
        `"${new Date(item.waktu).toLocaleString('id-ID')}"`,
        `"${item.jenis_kendaraan}"`,
        `"${statusStr}"`,
        `"${(item.keterangan || '').replace(/"/g, '""')}"`,
        `"${item.foto_url ? item.foto_url.split(',').join('\n') : '-'}"`
      ];
    });

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map(e => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `Riwayat_Inspeksi_Kendaraan_Saya_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    toast.success("File Excel berhasil diunduh!");
  };

  // Helper untuk mengubah Date object ke format value input datetime-local browser
  const getFormattedRealtime = () => {
    // Penyesuaian zona waktu lokal untuk format YYYY-MM-DDThh:mm
    return new Date(realtimeClock.getTime() - realtimeClock.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  };

  return (
    <div className="max-w-[90rem] mx-auto space-y-6 animate-in fade-in duration-300 pb-10 print:m-0 print:p-0 print:w-full print:max-w-full">
      
      {/* PENGATURAN KERTAS UNTUK PDF */}
      <style type="text/css" media="print">
        {`
          @page { size: landscape; margin: 15mm; }
          body { -webkit-print-color-adjust: exact; print-color-adjust: exact; background-color: white !important; }
        `}
      </style>

      {/* HEADER CETAK (Hanya Muncul di PDF) */}
      <div className="hidden print:block text-center border-b-[3px] border-black pb-5 mb-8">
        <h1 className="text-2xl font-black uppercase tracking-widest text-black">Riwayat Inspeksi Kendaraan {user?.user_metadata?.nama || ''}</h1>
        <p className="text-sm mt-2 text-black">Periode Cetak: {new Date().toLocaleString('id-ID', {day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit'}).replace(/\./g, '.')}</p>
      </div>

      {/* HEADER & SCANNER SECTION (Tampilan Utama Web) */}
      <div className="bg-white p-6 md:p-8 rounded-3xl shadow-sm border border-gray-100 flex flex-col md:flex-row items-center justify-between gap-6 print:hidden">
        <div>
          <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
            <QrCode className="text-blue-600" size={28} /> Inspeksi Kendaraan Rutin
          </h1>
          <p className="text-sm text-gray-500 mt-2 max-w-xl leading-relaxed">
            Lakukan inspeksi kelayakan kendaraan sebelum memulai perjalanan operasional. Pindai QR Code kendaraan untuk memunculkan formulir inspeksi.
          </p>
        </div>
        
        <div className="w-full md:w-auto">
          {!showScanner ? (
            <button 
              type="button" onClick={() => setShowScanner(true)}
              className="w-full md:w-auto px-8 py-4 bg-blue-600 text-white rounded-2xl font-bold hover:bg-blue-700 transition-all flex items-center justify-center gap-2 shadow-lg shadow-blue-200"
            >
              <Camera size={20} /> Mulai Pindai Kendaraan
            </button>
          ) : (
            <div className="rounded-2xl overflow-hidden border-4 border-blue-200 relative bg-black shadow-xl w-full max-w-sm md:w-64 mx-auto md:mx-0 animate-in zoom-in-95">
              <button 
                onClick={() => setShowScanner(false)}
                className="absolute top-2 right-2 z-10 bg-black/50 text-white p-1.5 rounded-full hover:bg-red-500 transition-colors"
              >
                <X size={16} />
              </button>
              <Scanner onScan={handleScan} />
              <p className="text-center text-xs text-white bg-black/50 absolute bottom-0 w-full py-2 font-medium">Arahkan kamera ke QR Kendaraan</p>
            </div>
          )}
        </div>
      </div>

      {/* TABEL DATA KESELURUHAN */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 flex flex-col h-full min-h-[500px] overflow-hidden print:border-none print:shadow-none print:rounded-none print:overflow-visible print:block">
        
        {/* HEADER TABEL + ACTION BAR */}
        <div className="p-6 border-b border-gray-100 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-gray-50/50 print:hidden">
          <h2 className="text-lg font-bold text-gray-800 flex items-center gap-2">
            <History className="text-gray-400" size={20} /> Riwayat Inspeksi Kendaraan Anda
          </h2>
          
          <div className="flex flex-col sm:flex-row gap-3">
            {/* Tombol Export Dropdown */}
            <div className="relative" ref={exportMenuRef}>
              <button 
                type="button" 
                onClick={() => setShowExportMenu(!showExportMenu)}
                className="flex items-center justify-center gap-2 px-5 py-2.5 bg-indigo-600 text-white rounded-xl font-bold hover:bg-indigo-700 transition-all shadow-md shadow-indigo-200 text-xs whitespace-nowrap h-full w-full"
              >
                <Download size={16} /> Export Data <ChevronDown size={14} className={`transition-transform duration-200 ${showExportMenu ? 'rotate-180' : ''}`}/>
              </button>

              {/* Menu Dropdown */}
              {showExportMenu && (
                <div className="absolute right-0 mt-2 w-44 bg-white rounded-2xl shadow-xl border border-gray-100 overflow-hidden z-20 animate-in fade-in slide-in-from-top-2">
                  <button 
                    type="button" 
                    onClick={() => { exportToExcel(); setShowExportMenu(false); }}
                    className="w-full text-left px-4 py-3 text-xs font-bold text-gray-700 hover:bg-green-50 hover:text-green-700 flex items-center gap-2 border-b border-gray-50 transition-colors"
                  >
                    <FileSpreadsheet size={16} className="text-green-600"/> Excel (.csv)
                  </button>
                  <button 
                    type="button" 
                    onClick={() => { window.print(); setShowExportMenu(false); }}
                    className="w-full text-left px-4 py-3 text-xs font-bold text-gray-700 hover:bg-blue-50 hover:text-blue-700 flex items-center gap-2 transition-colors"
                  >
                    <Printer size={16} className="text-blue-600"/> Cetak PDF
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto pb-4 flex-1 print:overflow-visible">
          <table className="w-full text-left text-sm print:text-[11px]">
            <thead className="bg-white text-gray-400 uppercase text-[10px] font-bold tracking-wider border-b border-gray-100 print:bg-white print:text-black print:border-black print:border-b-[1.5px]">
              <tr>
                <th className="px-6 py-5 print:px-2 print:py-4">Waktu Pengecekan</th>
                <th className="px-6 py-5 print:px-2 print:py-4">Info Kendaraan</th>
                <th className="px-6 py-5 min-w-[250px] print:px-2 print:py-4">Status Fisik (25 Item Checklist)</th>
                <th className="px-6 py-5 print:px-2 print:py-4">Dokumentasi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50 bg-gray-50/30 print:divide-gray-300">
              {kendaraanList.length === 0 ? (
                <tr><td colSpan="4" className="px-6 py-16 text-center text-gray-400 font-medium">Belum ada riwayat pengecekan kendaraan.</td></tr>
              ) : (
                currentItems.map((item) => {
                  const rusak = Object.entries(item.checklist || {}).filter(([k, v]) => v === 'Rusak').map(([k]) => k);
                  const tdkAda = Object.entries(item.checklist || {}).filter(([k, v]) => v === 'Tidak ada').map(([k]) => k);
                  
                  return (
                    <tr key={item.id} className="hover:bg-blue-50/20 transition-colors bg-white print:break-inside-avoid print:border-b print:border-gray-200">
                      <td className="px-6 py-5 align-top print:px-2 print:py-5">
                        <div className="print:hidden">
                          <p className="font-bold text-gray-700">
                            {new Date(item.waktu).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}
                          </p>
                        </div>
                        <div className="hidden print:block text-black font-bold">
                          {new Date(item.waktu).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' }).replace(/\./g, '.')}
                        </div>
                      </td>
                      <td className="px-6 py-5 align-top print:px-2 print:py-5">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 border border-blue-100 print:hidden">
                            <Car size={18} />
                          </div>
                          <span className="font-bold text-gray-800 print:text-black">{item.jenis_kendaraan}</span>
                        </div>
                      </td>
                      <td className="px-6 py-5 align-top print:px-2 print:py-5">
                        {rusak.length === 0 && tdkAda.length === 0 ? (
                          <span className="px-3 py-1.5 bg-green-50 text-green-700 border border-green-200 rounded-lg text-[10px] font-bold uppercase tracking-wider inline-block print:bg-transparent print:border-black print:text-black">Aman (25/25 Lengkap & Berfungsi)</span>
                        ) : (
                          <div className="space-y-2 text-[10px]">
                            {rusak.length > 0 && <p className="leading-relaxed"><span className="font-bold text-red-600 bg-red-50 px-2 py-1 rounded border border-red-100 mr-1.5 uppercase print:bg-transparent print:border-red-600 print:text-red-600">Rusak:</span> {rusak.join(', ')}</p>}
                            {tdkAda.length > 0 && <p className="leading-relaxed"><span className="font-bold text-yellow-600 bg-yellow-50 px-2 py-1 rounded border border-yellow-100 mr-1.5 uppercase print:bg-transparent print:border-orange-600 print:text-orange-600">Tdk ada:</span> {tdkAda.join(', ')}</p>}
                          </div>
                        )}
                        {item.keterangan && (
                          <p className="text-xs text-gray-500 italic mt-3 print:text-black">Catatan: {item.keterangan}</p>
                        )}
                      </td>
                      <td className="px-6 py-5 align-top print:px-2 print:py-5">
                        {item.foto_url ? (
                          <div className="flex flex-wrap gap-2 print:justify-start">
                            {item.foto_url.split(',').map((url, i) => (
                              <a key={i} href={url} target="_blank" rel="noreferrer" className="w-10 h-10 rounded-lg border border-gray-200 overflow-hidden hover:scale-110 transition-transform block print:w-14 print:h-14 print:rounded-md print:border-gray-300">
                                <img src={url} alt="Dokumentasi" className="w-full h-full object-cover" />
                              </a>
                            ))}
                          </div>
                        ) : <span className="text-gray-300 text-xs">-</span>}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        {/* --- FOOTER PAGINATION --- */}
        {kendaraanList.length > 0 && (
          <div className="border-t border-gray-100 p-4 bg-gray-50/50 flex flex-col sm:flex-row items-center justify-between gap-4 mt-auto print:hidden">
            <div className="flex items-center gap-2 text-xs text-gray-500 font-medium">
              Tampilkan: 
              <select 
                value={itemsPerPage} 
                onChange={(e) => setItemsPerPage(Number(e.target.value))}
                className="border border-gray-200 rounded-lg p-1.5 outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer bg-white"
              >
                <option value={5}>5</option>
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={50}>50</option>
                <option value={1000}>Semua</option>
              </select>
              data per halaman
            </div>

            <div className="flex items-center gap-4 text-xs">
              <span className="font-medium text-gray-500">
                Halaman <span className="font-bold text-gray-800">{currentPage}</span> dari <span className="font-bold text-gray-800">{totalPages}</span>
              </span>
              <div className="flex gap-2">
                <button 
                  onClick={paginatePrev} 
                  disabled={currentPage === 1}
                  className="p-2 bg-white border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-30 disabled:cursor-not-allowed transition-colors shadow-sm"
                >
                  <ChevronLeft size={16} />
                </button>
                <button 
                  onClick={paginateNext} 
                  disabled={currentPage === totalPages}
                  className="p-2 bg-white border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-30 disabled:cursor-not-allowed transition-colors shadow-sm"
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* =========================================
          MODAL: FORM INSPEKSI KENDARAAN (Tampil saat Scan QR)
          ========================================= */}
      {showFormModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200 print:hidden">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-4xl border border-gray-100 flex flex-col max-h-[95vh] overflow-hidden">
            
            {/* Modal Header */}
            <div className="p-5 border-b border-gray-100 flex justify-between items-center bg-blue-50/80">
              <div>
                <h2 className="text-lg font-bold text-blue-800 flex items-center gap-2">
                  <Car className="text-blue-600" size={20} /> Form Checklist Kendaraan
                </h2>
                <p className="text-[10px] text-gray-500 mt-1 uppercase tracking-wider font-bold">Identitas: <span className="text-blue-600">{formData.jenis_kendaraan}</span></p>
              </div>
              <button onClick={handleCloseForm} className="p-2 bg-white border border-gray-200 text-gray-500 hover:bg-red-50 hover:text-red-500 hover:border-red-200 rounded-full transition-colors shadow-sm">
                <X size={18} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto bg-gray-50/30">
              <form id="form-inspeksi" onSubmit={handleSubmit} className="space-y-6">
                
                {/* Waktu Inspeksi */}
                <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-sm">
                  <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1 mb-1 block">Waktu Pengecekan (Real-time)</label>
                  <input 
                    type="datetime-local" 
                    name="waktu" 
                    value={getFormattedRealtime()} 
                    readOnly 
                    className="w-full p-3 rounded-xl border border-gray-100 outline-none text-sm bg-gray-100 text-gray-500 cursor-not-allowed font-medium transition-colors" 
                  />
                  <p className="text-[10px] text-gray-400 mt-1.5 ml-1 italic">Waktu akan otomatis dicatat saat Anda mengirim laporan ini.</p>
                </div>

                {/* 25 Checklist Items */}
                <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-sm">
                  <h3 className="text-xs font-bold text-gray-800 uppercase tracking-wider mb-4 border-b border-gray-100 pb-2">Status Kelengkapan & Fungsi (25 Item)</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                    {CHECKLIST_ITEMS.map((item, idx) => (
                      <div key={idx} className="flex items-center justify-between bg-gray-50 p-2.5 rounded-xl border border-gray-100">
                        <span className="text-[11px] font-bold text-gray-700">{item}</span>
                        <select 
                          value={checklist[item]} onChange={(e) => handleChecklistChange(item, e.target.value)}
                          className={`text-[10px] font-bold rounded-lg border p-1.5 focus:outline-none cursor-pointer outline-none transition-colors
                            ${checklist[item] === 'Baik' ? 'bg-green-100 text-green-700 border-green-200' : 
                              checklist[item] === 'Rusak' ? 'bg-red-100 text-red-700 border-red-200' : 
                              'bg-yellow-100 text-yellow-700 border-yellow-200'}`}
                        >
                          <option value="Baik">Baik</option>
                          <option value="Rusak">Rusak</option>
                          <option value="Tidak ada">Tidak ada</option>
                        </select>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Keterangan & Foto */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div>
                    <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1 block mb-1">Keterangan Tambahan (Opsional)</label>
                    <textarea name="keterangan" value={formData.keterangan} onChange={handleChange} rows="3" placeholder="Sebutkan detail kerusakan jika ada..." className="w-full p-3 rounded-xl border border-gray-200 outline-none text-xs bg-white focus:ring-2 focus:ring-blue-500 resize-none h-[105px]" />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1 block mb-1">Dokumentasi Foto Kendaraan</label>
                    <input type="file" accept="image/*" multiple onChange={(e) => setFiles(Array.from(e.target.files))} className="w-full p-2 border border-gray-200 rounded-xl text-xs bg-white file:mr-4 file:py-1.5 file:px-4 file:rounded-lg file:border-0 file:font-bold file:bg-blue-100 file:text-blue-700 hover:file:bg-blue-200 cursor-pointer" />
                    <p className="text-[10px] text-gray-400 mt-2 ml-1">Silakan lampirkan foto fisik kendaraan dari sisi depan, samping, dan belakang, atau detail titik kerusakan jika ada.</p>
                  </div>
                </div>

              </form>
            </div>

            {/* Modal Footer */}
            <div className="p-5 border-t border-gray-100 bg-white">
              <button 
                type="submit" form="form-inspeksi" disabled={loading} 
                className="w-full bg-blue-600 text-white py-4 rounded-xl font-bold hover:bg-blue-700 transition-all flex items-center justify-center gap-2 shadow-lg shadow-blue-200 disabled:bg-gray-400 disabled:shadow-none"
              >
                <FileText size={18} /> {loading ? 'Menyimpan Laporan...' : 'Kirim Laporan Inspeksi Kendaraan'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}