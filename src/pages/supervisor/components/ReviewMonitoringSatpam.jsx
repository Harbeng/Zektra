import { useState, useEffect, useRef } from 'react';
import { supabase } from '../../../config/supabaseClient';
import { useAuth } from '../../../context/AuthContext'; 
import toast from 'react-hot-toast';
import { Badge, Search, FileSpreadsheet, Trash2, Calendar, User, FileText, AlertTriangle, Printer, Download, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { logActivity } from '../../../utils/logHelper';
// --- INJEKSI NOTIFIKASI ---
import { sendNotification } from '../../../utils/notificationHelper';

export default function ReviewMonitoringSatpam() {
  const { user } = useAuth(); 
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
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
        .from('monitoring_satpam')
        .select(`
          *,
          profiles (nama, nip)
        `)
        .order('waktu', { ascending: false });

      if (error) throw error;
      setData(res || []);
    } catch (error) {
      toast.error('Gagal mengambil data buku jurnal satpam');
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
    item.keterangan?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    item.profiles?.nama?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const totalPages = Math.ceil(filteredData.length / itemsPerPage);
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentItems = filteredData.slice(indexOfFirstItem, indexOfLastItem);

  const paginateNext = () => { if (currentPage < totalPages) setCurrentPage(currentPage + 1); };
  const paginatePrev = () => { if (currentPage > 1) setCurrentPage(currentPage - 1); };

  const exportToExcel = () => {
    // Export menggunakan data filter (semua halaman), bukan hanya currentItems
    if (filteredData.length === 0) return toast.error("Tidak ada data untuk diekspor");

    const headers = ["Waktu Laporan", "Nama Petugas", "NIP", "Uraian / Keterangan", "Link Dokumentasi"];
    const rows = filteredData.map(item => {
      const linkFoto = item.foto_url ? item.foto_url.split(',').join('\n') : "Tidak ada foto";
      return [
        `"${new Date(item.waktu).toLocaleString('id-ID')}"`,
        `"${item.profiles?.nama || 'Tanpa Nama'}"`,
        `"${item.profiles?.nip || '-'}"`,
        `"${(item.keterangan || '').replace(/"/g, '""')}"`,
        `"${linkFoto}"` 
      ];
    });

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map(e => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `Buku_Jurnal_Satpam_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    toast.success("Buku Jurnal berhasil diekspor ke Excel!");
  };

  const executeDelete = async () => {
    if (!deleteId) return;
    const targetData = data.find(d => d.id === deleteId);

    try {
      const { data: deletedData, error } = await supabase
        .from('monitoring_satpam')
        .delete()
        .eq('id', deleteId)
        .select();

      if (error) throw error;

      if (!deletedData || deletedData.length === 0) {
        throw new Error("Akses ditolak (RLS). Pastikan SQL izin Hapus sudah dijalankan di Supabase.");
      }

      if (targetData) {
        await logActivity(user.id, 'DELETE', 'Review Satpam', `Menghapus laporan jurnal keamanan yang diinput oleh ${targetData.profiles?.nama}`);

        if(targetData.user_id) {
          await sendNotification(
            targetData.user_id,
            '🗑️ Jurnal Patroli Dihapus',
            `Catatan jurnal patroli keamanan Anda pada ${new Date(targetData.waktu).toLocaleDateString('id-ID')} telah dihapus oleh Supervisor (kemungkinan salah input).`,
            'warning'
          );
        }
      }

      toast.success('Laporan berhasil dihapus!');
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
        <h1 className="text-2xl font-black uppercase tracking-widest text-black">Buku Jurnal Keamanan (Satpam)</h1>
        <p className="text-sm mt-2 text-black">Periode Cetak: {new Date().toLocaleString('id-ID', {day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit'}).replace(/\./g, '.')}</p>
      </div>

      {/* HEADER & PENCARIAN WEB */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-5 rounded-3xl border border-gray-100 shadow-sm print:hidden">
        <div>
          <h2 className="text-lg font-bold text-gray-800 flex items-center gap-2">
            <Badge className="text-indigo-600" /> Buku Jurnal Keamanan
          </h2>
          <p className="text-xs text-gray-500 mt-1">Review laporan harian, patroli, dan temuan dari petugas keamanan</p>
        </div>
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
            <input 
              type="text" placeholder="Cari Petugas / Uraian..." value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 pr-4 py-2.5 rounded-xl border border-gray-200 focus:ring-2 focus:ring-indigo-500 outline-none w-full sm:w-64 text-xs transition-all"
            />
          </div>

          {/* Tombol Export Dropdown */}
          <div className="relative" ref={exportMenuRef}>
            <button 
              type="button" 
              onClick={() => setShowExportMenu(!showExportMenu)}
              className="flex items-center justify-center gap-2 px-5 py-2.5 bg-indigo-600 text-white rounded-xl font-bold hover:bg-indigo-700 transition-all shadow-md shadow-indigo-200 text-xs whitespace-nowrap h-full"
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
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden flex flex-col print:border-none print:shadow-none print:rounded-none">
        <div className="overflow-x-auto pb-4 print:overflow-visible">
          <table className="w-full text-left text-sm print:text-[11px]">
            <thead className="bg-gray-50 text-gray-500 uppercase text-[10px] font-bold tracking-wider print:bg-white print:text-black print:border-b-[1.5px] print:border-black">
              <tr>
                <th className="px-6 py-4 border-b border-gray-100 print:px-2 print:py-4">Waktu & Petugas</th>
                <th className="px-4 py-4 border-b border-gray-100 min-w-[300px] print:px-2 print:py-4">Uraian Laporan</th>
                <th className="px-4 py-4 border-b border-gray-100 text-center print:px-2 print:py-4">Dokumentasi</th>
                <th className="px-6 py-4 border-b border-gray-100 text-center print:hidden">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50 print:divide-gray-300">
              {loading ? (
                <tr><td colSpan="4" className="px-6 py-10 text-center animate-pulse text-indigo-500 font-bold">Memuat buku jurnal...</td></tr>
              ) : currentItems.length === 0 ? (
                <tr><td colSpan="4" className="px-6 py-16 text-center text-gray-400 font-medium">Tidak ada laporan jurnal ditemukan.</td></tr>
              ) : (
                currentItems.map((item) => (
                  <tr key={item.id} className="hover:bg-indigo-50/20 transition-colors print:break-inside-avoid print:border-b print:border-gray-200">
                    
                    <td className="px-6 py-4 whitespace-nowrap align-top print:px-2 print:py-5">
                      {/* Tampilan Web */}
                      <div className="print:hidden flex flex-col gap-2.5">
                        <div className="flex items-center gap-1.5 text-gray-500 text-[11px] font-bold bg-gray-100 w-fit px-2 py-1 rounded-md">
                          <Calendar size={12} className="text-gray-400" />
                          {new Date(item.waktu).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' })}
                        </div>
                        <div className="flex items-center gap-2.5 mt-1">
                          <div className="w-8 h-8 rounded-full bg-indigo-50 flex items-center justify-center text-indigo-600 shrink-0">
                            <User size={14} />
                          </div>
                          <div>
                            <p className="font-bold text-gray-800 text-xs">{item.profiles?.nama || 'Tanpa Nama'}</p>
                            <p className="text-[9px] text-gray-400 uppercase tracking-wider font-medium">{item.profiles?.nip || '-'}</p>
                          </div>
                        </div>
                      </div>
                      {/* Tampilan Print */}
                      <div className="hidden print:flex flex-col gap-3">
                        <p className="font-bold text-black text-xs">{new Date(item.waktu).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' }).replace(/\./g, '.')}</p>
                        <p className="font-bold text-black text-xs">{item.profiles?.nama || 'Tanpa Nama'}</p>
                      </div>
                    </td>

                    <td className="px-4 py-4 align-top print:px-2 print:py-5">
                      <div className="flex gap-2 items-start">
                        <FileText className="text-gray-300 shrink-0 mt-0.5 print:hidden" size={16}/>
                        <p className="text-xs text-gray-700 leading-relaxed whitespace-pre-line line-clamp-4 hover:line-clamp-none transition-all print:line-clamp-none print:text-black">
                          {item.keterangan}
                        </p>
                      </div>
                    </td>

                    <td className="px-4 py-4 align-top text-center print:px-2 print:py-5">
                      {item.foto_url ? (
                        <div className="flex justify-center gap-1 flex-wrap max-w-[120px] mx-auto print:max-w-full print:justify-start">
                          {item.foto_url.split(',').map((url, idx) => (
                            <a key={idx} href={url} target="_blank" rel="noreferrer" className="w-8 h-8 rounded overflow-hidden border border-gray-200 hover:opacity-80 transition-opacity print:w-14 print:h-14 print:rounded-md print:border-gray-300" title={`Lihat Foto ${idx+1}`}>
                              <img src={url} alt="Bukti" className="w-full h-full object-cover" />
                            </a>
                          ))}
                        </div>
                      ) : <span className="text-gray-300 text-xs">-</span>}
                    </td>

                    <td className="px-6 py-4 align-top text-center print:hidden">
                      <button onClick={() => setDeleteId(item.id)} className="p-2 bg-red-50 text-red-500 rounded-xl hover:bg-red-500 hover:text-white transition-colors" title="Hapus Laporan">
                        <Trash2 size={16} />
                      </button>
                    </td>

                  </tr>
                ))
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
                className="border border-gray-200 rounded-lg p-1.5 outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer bg-white"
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

      {/* MODAL HAPUS (Sembunyi saat cetak) */}
      {deleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4 print:hidden">
          <div className="bg-white p-6 rounded-3xl shadow-2xl max-w-sm w-full text-center border border-gray-100">
            <div className="w-16 h-16 bg-red-50 text-red-500 rounded-full flex items-center justify-center mx-auto mb-4">
              <AlertTriangle size={32} />
            </div>
            <h3 className="text-xl font-bold text-gray-800 mb-2">Hapus Laporan Jurnal?</h3>
            <p className="text-sm text-gray-500 mb-6">Laporan ini akan dihapus permanen dan tidak bisa dikembalikan.</p>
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