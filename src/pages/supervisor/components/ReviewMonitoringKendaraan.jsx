import { useState, useEffect, useRef } from 'react';
import { supabase } from '../../../config/supabaseClient';
import { useAuth } from '../../../context/AuthContext';
import toast from 'react-hot-toast';
import { 
  Car, Search, FileSpreadsheet, Eye, Trash2, 
  X, CheckCircle2, AlertTriangle, User, Calendar, Printer, Download, ChevronDown, ChevronLeft, ChevronRight
} from 'lucide-react';
import { logActivity } from '../../../utils/logHelper';
// --- INJEKSI NOTIFIKASI ---
import { sendNotification } from '../../../utils/notificationHelper';

export default function ReviewMonitoringKendaraan() {
  const { user } = useAuth();
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  
  const [detailModal, setDetailModal] = useState({ isOpen: false, item: null });
  const [deleteId, setDeleteId] = useState(null);

  // State & Ref untuk Dropdown Export
  const [showExportMenu, setShowExportMenu] = useState(false);
  const exportMenuRef = useRef(null);

  // --- STATE UNTUK PAGINATION ---
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10); // Default tampil 10 data

  const fetchData = async () => {
    setLoading(true);
    try {
      const { data: res, error } = await supabase
        .from('monitoring_kendaraan')
        .select(`
          *,
          profiles (nama, nip)
        `)
        .order('waktu', { ascending: false });

      if (error) throw error;
      setData(res || []);
    } catch (error) {
      toast.error('Gagal mengambil data monitoring Kendaraan');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { 
    fetchData(); 

    // Deteksi klik di luar dropdown untuk menutup menu export
    const handleClickOutside = (event) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(event.target)) {
        setShowExportMenu(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Reset ke halaman 1 jika pencarian atau limit berubah
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, itemsPerPage]);

  // --- LOGIKA FILTER & PAGINATION ---
  const filteredData = data.filter(item => 
    item.jenis_kendaraan?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    item.profiles?.nama?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const totalPages = Math.ceil(filteredData.length / itemsPerPage);
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentItems = filteredData.slice(indexOfFirstItem, indexOfLastItem);

  const paginateNext = () => { if (currentPage < totalPages) setCurrentPage(currentPage + 1); };
  const paginatePrev = () => { if (currentPage > 1) setCurrentPage(currentPage - 1); };


  const exportToExcel = () => {
    if (filteredData.length === 0) return toast.error("Tidak ada data untuk diekspor");

    const headers = [
      "Tanggal Inspeksi", "Inspektor", "NIP", "Kendaraan & Plat", 
      "Status Keseluruhan", "Item Rusak", "Item Tidak Ada", "Keterangan Tambahan"
    ];

    const rows = filteredData.map(item => {
      const rusak = Object.entries(item.checklist || {}).filter(([_, v]) => v === 'Rusak').map(([k]) => k).join('; ');
      const tdkAda = Object.entries(item.checklist || {}).filter(([_, v]) => v === 'Tidak ada').map(([k]) => k).join('; ');
      const statusUmum = (!rusak && !tdkAda) ? "Aman (25/25)" : "Perlu Perhatian";

      return [
        new Date(item.waktu).toLocaleString('id-ID'),
        `"${item.profiles?.nama || 'Tanpa Nama'}"`,
        `"${item.profiles?.nip || '-'}"`,
        `"${item.jenis_kendaraan}"`,
        statusUmum,
        `"${rusak || '-'}"`,
        `"${tdkAda || '-'}"`,
        `"${(item.keterangan || '').replace(/"/g, '""')}"`
      ];
    });

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map(e => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.href = encodedUri;
    link.download = `Laporan_Inspeksi_Kendaraan_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    toast.success("File Excel berhasil diunduh!");
  };

  const executeDelete = async () => {
    if (!deleteId) return;
    const targetData = data.find(d => d.id === deleteId);

    try {
      // 1. Tambahkan .select() di akhir untuk mengecek apakah data benar-benar terhapus
      const { data: deletedData, error } = await supabase
        .from('monitoring_kendaraan')
        .delete()
        .eq('id', deleteId)
        .select();

      if (error) throw error;
      
      // 2. Deteksi "Silent Failure" dari Supabase
      if (!deletedData || deletedData.length === 0) {
        throw new Error("Akses ditolak oleh Database (RLS). Pastikan Anda sudah menjalankan SQL di Supabase.");
      }

      if (targetData) {
        await logActivity(user.id, 'DELETE', 'Review Kendaraan', `Menghapus laporan inspeksi ${targetData.jenis_kendaraan} (Oleh: ${targetData.profiles?.nama})`);

        if(targetData.user_id) {
          await sendNotification(
            targetData.user_id,
            '🗑️ Laporan Kendaraan Dihapus',
            `Laporan Checklist Kendaraan Anda untuk unit ${targetData.jenis_kendaraan} telah dihapus oleh Supervisor karena data tidak lengkap/valid.`,
            'warning'
          );
        }
      }

      toast.success('Data inspeksi berhasil dihapus!');
      fetchData();
    } catch (error) {
      toast.error('Gagal menghapus data: ' + error.message);
    } finally {
      setDeleteId(null);
    }
  };

  return (
    <div className="space-y-6 relative animate-in fade-in duration-300 print:m-0 print:p-0 print:w-full">
      
      {/* PENGATURAN KERTAS UNTUK PDF */}
      <style type="text/css" media="print">
        {`
          @page { size: portrait; margin: 15mm; }
          body { -webkit-print-color-adjust: exact; print-color-adjust: exact; background-color: white !important; }
        `}
      </style>

      {/* HEADER CETAK (Hanya Muncul di PDF) */}
      <div className="hidden print:block text-center border-b-[3px] border-black pb-5 mb-8">
        <h1 className="text-2xl font-black uppercase tracking-widest text-black">Laporan Inspeksi Kendaraan</h1>
        <p className="text-sm mt-2 text-black">Periode Cetak: {new Date().toLocaleString('id-ID', {day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit'}).replace(/\./g, '.')}</p>
      </div>

      {/* HEADER WEB & PENCARIAN (Sembunyi saat cetak) */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-5 rounded-3xl border border-gray-100 shadow-sm print:hidden">
        <div>
          <h2 className="text-lg font-bold text-gray-800 flex items-center gap-2">
            <Car className="text-blue-600" /> Hasil Inspeksi Kendaraan
          </h2>
          <p className="text-xs text-gray-500 mt-1">Review laporan checklist harian operasional kendaraan</p>
        </div>
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
            <input 
              type="text" placeholder="Cari Kendaraan / Inspektor..." value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 pr-4 py-2.5 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 outline-none w-full sm:w-64 text-xs transition-all"
            />
          </div>
          
          {/* Tombol Export Dropdown */}
          <div className="relative" ref={exportMenuRef}>
            <button 
              type="button" 
              onClick={() => setShowExportMenu(!showExportMenu)}
              className="flex items-center justify-center gap-2 px-5 py-2.5 bg-indigo-600 text-white rounded-xl font-bold hover:bg-indigo-700 transition-all shadow-md shadow-indigo-200 text-xs whitespace-nowrap"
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

      {/* TABEL DATA */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden print:border-none print:shadow-none print:rounded-none flex flex-col">
        <div className="overflow-x-auto print:overflow-visible pb-4">
          <table className="w-full text-left text-sm print:text-[11px]">
            <thead className="bg-gray-50 text-gray-500 uppercase text-[10px] font-bold tracking-wider print:bg-white print:text-black print:border-b-[1.5px] print:border-black">
              <tr>
                <th className="px-6 py-4 border-b border-gray-100 print:px-2 print:py-4">Waktu & Inspektor</th>
                <th className="px-4 py-4 border-b border-gray-100 print:px-2 print:py-4">Kendaraan</th>
                <th className="px-4 py-4 border-b border-gray-100 print:px-2 print:py-4">Ringkasan Checklist</th>
                <th className="px-4 py-4 border-b border-gray-100 text-center print:px-2 print:py-4">Foto</th>
                <th className="px-6 py-4 border-b border-gray-100 text-center print:hidden">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50 print:divide-gray-300">
              {loading ? (
                <tr><td colSpan="5" className="px-6 py-10 text-center animate-pulse text-blue-500 font-bold">Memuat data inspeksi...</td></tr>
              ) : currentItems.length === 0 ? (
                <tr><td colSpan="5" className="px-6 py-16 text-center text-gray-400 font-medium">Tidak ada data inspeksi ditemukan.</td></tr>
              ) : (
                currentItems.map((item) => {
                  const rusak = Object.entries(item.checklist || {}).filter(([_, v]) => v === 'Rusak').map(([k]) => k);
                  const tdkAda = Object.entries(item.checklist || {}).filter(([_, v]) => v === 'Tidak ada').map(([k]) => k);
                  const isAman = rusak.length === 0 && tdkAda.length === 0;

                  return (
                    <tr key={item.id} className="hover:bg-blue-50/20 transition-colors print:break-inside-avoid print:border-b print:border-gray-200">
                      
                      {/* Kolom 1: Waktu & Inspektor */}
                      <td className="px-6 py-4 align-top print:px-2 print:py-5 whitespace-nowrap">
                        <div className="print:hidden flex flex-col gap-2.5">
                          <div className="flex items-center gap-1.5 text-gray-500 text-[11px] font-bold bg-gray-100 w-fit px-2 py-1 rounded-md">
                            <Calendar size={12} className="text-gray-400" />
                            {new Date(item.waktu).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' })}
                          </div>
                          <div className="flex items-center gap-2.5 mt-1">
                            <div className="w-8 h-8 rounded-full bg-blue-50 flex items-center justify-center text-blue-600 shrink-0">
                              <User size={14} />
                            </div>
                            <div>
                              <p className="font-bold text-gray-800 text-xs">{item.profiles?.nama || 'Tanpa Nama'}</p>
                              <p className="text-[9px] text-gray-400 uppercase tracking-wider font-medium">{item.profiles?.nip || '-'}</p>
                            </div>
                          </div>
                        </div>
                        <div className="hidden print:flex flex-col gap-3">
                          <p className="font-bold text-black text-xs">{new Date(item.waktu).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' }).replace(/\./g, '.')}</p>
                          <p className="font-bold text-black text-xs">{item.profiles?.nama || 'Tanpa Nama'}</p>
                        </div>
                      </td>

                      {/* Kolom 2: Kendaraan */}
                      <td className="px-4 py-4 align-top print:px-2 print:py-5">
                        <p className="font-bold text-gray-800 text-sm flex items-center gap-1.5 print:text-black">
                          <Car size={14} className="text-blue-500 print:hidden"/> {item.jenis_kendaraan}
                        </p>
                      </td>

                      {/* Kolom 3: Ringkasan Checklist */}
                      <td className="px-4 py-4 align-top print:px-2 print:py-5">
                        {isAman ? (
                          <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider border bg-green-50 text-green-600 border-green-200 print:bg-transparent print:border-green-600 print:text-green-600">
                            <CheckCircle2 size={12} className="print:hidden"/> Kondisi Baik (25/25)
                          </span>
                        ) : (
                          <div className="space-y-1.5">
                            {rusak.length > 0 && (
                              <p className="text-[10px] text-red-600 leading-relaxed font-medium print:text-red-700">
                                <span className="font-bold bg-red-100 px-1.5 py-0.5 rounded mr-1 print:bg-transparent print:border print:border-red-600">Rusak:</span> {rusak.join(', ')}
                              </p>
                            )}
                            {tdkAda.length > 0 && (
                              <p className="text-[10px] text-yellow-700 leading-relaxed font-medium print:text-yellow-700">
                                <span className="font-bold bg-yellow-100 px-1.5 py-0.5 rounded mr-1 print:bg-transparent print:border print:border-yellow-600">Tdk Ada:</span> {tdkAda.join(', ')}
                              </p>
                            )}
                          </div>
                        )}
                        {item.keterangan && (
                          <p className="mt-2 text-[10px] text-gray-500 bg-gray-50 p-2 rounded-lg border border-gray-100 italic line-clamp-2 print:bg-transparent print:border-gray-300 print:text-black" title={item.keterangan}>
                            "{item.keterangan}"
                          </p>
                        )}
                      </td>

                      {/* Kolom 4: Foto */}
                      <td className="px-4 py-4 align-top text-center print:px-2 print:py-5">
                        {item.foto_url ? (
                          <div className="flex justify-center gap-1 flex-wrap max-w-[80px] mx-auto print:max-w-full print:justify-start">
                            {item.foto_url.split(',').map((url, idx) => (
                              <a key={idx} href={url} target="_blank" rel="noreferrer" className="w-8 h-8 rounded overflow-hidden border border-gray-200 hover:opacity-80 transition-opacity print:w-14 print:h-14 print:rounded-md print:border-gray-300">
                                <img src={url} alt="Bukti" className="w-full h-full object-cover" />
                              </a>
                            ))}
                          </div>
                        ) : <span className="text-gray-300 text-xs">-</span>}
                      </td>

                      {/* Kolom 5: Aksi (Hanya Web) */}
                      <td className="px-6 py-4 align-top text-center print:hidden">
                        <div className="flex justify-center gap-2">
                          <button onClick={() => setDetailModal({ isOpen: true, item: item })} className="p-2 bg-indigo-50 text-indigo-600 rounded-xl hover:bg-indigo-600 hover:text-white transition-colors" title="Lihat Detail">
                            <Eye size={16} />
                          </button>
                          <button onClick={() => setDeleteId(item.id)} className="p-2 bg-red-50 text-red-500 rounded-xl hover:bg-red-500 hover:text-white transition-colors" title="Hapus Laporan">
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* --- FOOTER PAGINATION --- */}
        {!loading && filteredData.length > 0 && (
          <div className="border-t border-gray-100 p-4 bg-gray-50/50 flex flex-col sm:flex-row items-center justify-between gap-4 print:hidden">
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

      {/* MODAL DETAIL HASIL INSPEKSI (Sembunyi saat cetak) */}
      {detailModal.isOpen && detailModal.item && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 print:hidden">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl border border-gray-100 flex flex-col max-h-[90vh]">
            <div className="p-5 border-b border-gray-100 flex justify-between items-center bg-gray-50/50 rounded-t-3xl">
              <div>
                <h3 className="font-bold text-gray-800 flex items-center gap-2">
                  <ClipboardCheck className="text-blue-500" size={18}/> Detail Checklist Kendaraan
                </h3>
                <p className="text-[10px] text-gray-500 mt-1">Inspektor: {detailModal.item.profiles?.nama} • {new Date(detailModal.item.waktu).toLocaleString('id-ID')}</p>
              </div>
              <button onClick={() => setDetailModal({ isOpen: false, item: null })} className="p-1.5 bg-gray-100 text-gray-500 hover:bg-red-100 hover:text-red-500 rounded-full transition-colors">
                <X size={18} />
              </button>
            </div>
            
            <div className="p-6 overflow-y-auto">
              <div className="mb-5 bg-blue-50 p-4 rounded-xl border border-blue-100 flex items-center gap-3">
                 <div className="bg-white p-2 rounded-lg"><Car className="text-blue-600" size={24}/></div>
                 <div>
                   <p className="text-[10px] font-bold text-blue-500 uppercase tracking-wider">Kendaraan Inspeksi</p>
                   <p className="font-black text-blue-800">{detailModal.item.jenis_kendaraan}</p>
                 </div>
              </div>

              <p className="font-bold border-b pb-1 mb-3 text-gray-800 uppercase tracking-wider text-[11px]">Hasil 25 Item Checklist</p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-6">
                {Object.entries(detailModal.item.checklist || {}).map(([key, value]) => (
                  <div key={key} className={`p-2 rounded-lg border text-xs flex justify-between items-center ${
                    value === 'Baik' ? 'bg-green-50/50 border-green-100' : 
                    value === 'Rusak' ? 'bg-red-50 border-red-200 font-bold' : 
                    'bg-yellow-50 border-yellow-200 font-bold'
                  }`}>
                    <span className="text-gray-600 truncate mr-2" title={key}>{key}</span>
                    <span className={`text-[9px] px-1.5 py-0.5 rounded uppercase tracking-wider ${
                      value === 'Baik' ? 'text-green-600' : 
                      value === 'Rusak' ? 'bg-red-100 text-red-700' : 
                      'bg-yellow-100 text-yellow-700'
                    }`}>
                      {value}
                    </span>
                  </div>
                ))}
              </div>

              {detailModal.item.keterangan && (
                <div className="mb-5">
                  <p className="font-bold border-b pb-1 mb-2 text-gray-800 uppercase tracking-wider text-[11px]">Keterangan Tambahan</p>
                  <div className="p-4 rounded-xl bg-gray-50 border border-gray-100 text-xs text-gray-600 font-medium whitespace-pre-line">
                    {detailModal.item.keterangan}
                  </div>
                </div>
              )}

              {detailModal.item.foto_url && (
                <div>
                  <p className="font-bold border-b pb-1 mb-3 text-gray-800 uppercase tracking-wider text-[11px]">Foto Dokumentasi</p>
                  <div className="flex gap-2 flex-wrap">
                    {detailModal.item.foto_url.split(',').map((url, idx) => (
                      <a key={idx} href={url} target="_blank" rel="noreferrer" className="block w-24 h-24 rounded-xl overflow-hidden border-2 border-gray-200 hover:border-blue-500 hover:shadow-lg transition-all">
                        <img src={url} alt={`Bukti ${idx+1}`} className="w-full h-full object-cover" />
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL HAPUS (Sembunyi saat print) */}
      {deleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4 print:hidden">
          <div className="bg-white p-6 rounded-3xl shadow-2xl max-w-sm w-full text-center border border-gray-100">
            <div className="w-16 h-16 bg-red-50 text-red-500 rounded-full flex items-center justify-center mx-auto mb-4">
              <AlertTriangle size={32} />
            </div>
            <h3 className="text-xl font-bold text-gray-800 mb-2">Hapus Laporan?</h3>
            <p className="text-sm text-gray-500 mb-6">Laporan inspeksi kendaraan ini akan dihapus permanen.</p>
            <div className="flex gap-3">
              <button onClick={() => setDeleteId(null)} className="flex-1 py-3 rounded-xl font-bold text-gray-600 bg-gray-100 hover:bg-gray-200">Batal</button>
              <button onClick={executeDelete} className="flex-1 py-3 rounded-xl font-bold text-white bg-red-600 hover:bg-red-700">Ya, Hapus</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}