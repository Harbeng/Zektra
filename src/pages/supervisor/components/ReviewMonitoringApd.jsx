import { useState, useEffect, useRef } from 'react';
import { supabase } from '../../../config/supabaseClient';
import { useAuth } from '../../../context/AuthContext';
import toast from 'react-hot-toast';
import { ClipboardList, FileSpreadsheet, Search, ShieldCheck, Trash2, AlertTriangle, Printer, Download, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { logActivity } from '../../../utils/logHelper';
// --- INJEKSI NOTIFIKASI ---
import { sendNotification } from '../../../utils/notificationHelper';

export default function ReviewMonitoringApd() {
  const { user } = useAuth();
  const [auditData, setAuditData] = useState([]);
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
    const { data, error } = await supabase
      .from('monitoring_apd')
      .select('*, list_apd (nama_apd, jenis_apd), profiles (nama, nip)')
      .order('created_at', { ascending: false });
    
    if (!error) setAuditData(data || []);
    setLoading(false);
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
  const filteredAudit = auditData.filter(item => 
    item.list_apd?.nama_apd?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    item.profiles?.nama?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const totalPages = Math.ceil(filteredAudit.length / itemsPerPage);
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentItems = filteredAudit.slice(indexOfFirstItem, indexOfLastItem);

  const paginateNext = () => { if (currentPage < totalPages) setCurrentPage(currentPage + 1); };
  const paginatePrev = () => { if (currentPage > 1) setCurrentPage(currentPage - 1); };


  const exportToExcel = () => {
    // Export menggunakan data filter (semua halaman), bukan hanya currentItems
    if (filteredAudit.length === 0) return toast.error("Tidak ada data audit");
    const headers = ["Tanggal", "APD", "Varian", "Sistem", "Fisik Baik", "Fisik Rusak", "Selisih/Hilang", "Inspektor"];
    const rows = filteredAudit.map(item => [
      `"${item.tanggal_inspeksi}"`,
      `"${item.list_apd?.nama_apd}"`,
      `"${item.list_apd?.jenis_apd || '-'}"`,
      item.jumlah_sistem,
      item.jumlah_fisik_baik,
      item.jumlah_fisik_rusak,
      (item.jumlah_sistem - (item.jumlah_fisik_baik + item.jumlah_fisik_rusak)),
      `"${item.profiles?.nama || 'Tanpa Nama'}"`
    ]);
    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map(e => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `Laporan_Audit_APD_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success("Excel berhasil diunduh!");
  };

  const executeDelete = async () => {
    if (!deleteId) return;
    const targetData = auditData.find(d => d.id === deleteId);

    try {
      // Ditambahkan .select() untuk mendeteksi Silent Failure RLS
      const { data: deletedData, error } = await supabase
        .from('monitoring_apd')
        .delete()
        .eq('id', deleteId)
        .select();
        
      if (error) throw error;
      if (!deletedData || deletedData.length === 0) {
        throw new Error("Akses ditolak (RLS). Pastikan SQL izin Hapus sudah dijalankan di Supabase.");
      }
      
      if (targetData) {
        await logActivity(user.id, 'DELETE', 'Review APD', `Menghapus laporan audit stok APD (${targetData.list_apd?.nama_apd}) yang dibuat oleh ${targetData.profiles?.nama}`);

        if(targetData.user_id) {
          await sendNotification(
            targetData.user_id,
            '🗑️ Laporan Audit Dihapus',
            `Laporan Audit Fisik APD (${targetData.list_apd?.nama_apd}) Anda dihapus oleh Supervisor karena ada kesalahan data. Silakan audit ulang.`,
            'warning'
          );
        }
      }

      toast.success('Laporan audit berhasil dihapus!');
      fetchData();
    } catch (error) {
      toast.error('Gagal menghapus data: ' + error.message);
    } finally {
      setDeleteId(null);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300 relative print:m-0 print:p-0 print:w-full">
      
      {/* PENGATURAN KERTAS UNTUK PDF */}
      <style type="text/css" media="print">
        {`
          @page { size: portrait; margin: 15mm; }
          body { -webkit-print-color-adjust: exact; print-color-adjust: exact; background-color: white !important; }
        `}
      </style>

      {/* HEADER CETAK (Hanya Muncul di PDF) */}
      <div className="hidden print:block text-center border-b-[3px] border-black pb-5 mb-8">
        <h1 className="text-2xl font-black uppercase tracking-widest text-black">Laporan Audit Fisik Stok APD</h1>
        <p className="text-sm mt-2 text-black">Periode Cetak: {new Date().toLocaleString('id-ID', {day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit'}).replace(/\./g, '.')}</p>
      </div>

      {/* HEADER WEB (Sembunyi saat cetak) */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-5 rounded-3xl border border-gray-100 shadow-sm print:hidden">
        <div>
          <h2 className="text-lg font-bold text-gray-800 flex items-center gap-2">
            <ShieldCheck className="text-green-600" /> Hasil Audit Stok APD
          </h2>
          <p className="text-xs text-gray-500 mt-1">Laporan kecocokan stok fisik gudang vs sistem</p>
        </div>
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={14} />
            <input 
              type="text" placeholder="Cari Item/Inspektor..." value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 pr-4 py-2.5 rounded-xl border border-gray-200 text-xs outline-none focus:ring-2 focus:ring-green-500 w-full sm:w-64"
            />
          </div>

          {/* Tombol Export Dropdown */}
          <div className="relative" ref={exportMenuRef}>
            <button 
              type="button" 
              onClick={() => setShowExportMenu(!showExportMenu)}
              className="flex items-center justify-center gap-2 px-5 py-2.5 bg-green-600 text-white rounded-xl font-bold hover:bg-green-700 transition-all shadow-md shadow-green-200 text-xs whitespace-nowrap h-full"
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
      <div className="bg-white rounded-3xl border border-gray-100 overflow-hidden shadow-sm print:border-none print:shadow-none print:rounded-none flex flex-col">
        <div className="overflow-x-auto print:overflow-visible pb-4">
          <table className="w-full text-left text-xs print:text-[11px]">
            <thead className="bg-gray-50 text-gray-500 font-bold uppercase tracking-wider print:bg-white print:text-black print:border-b-[1.5px] print:border-black">
              <tr>
                <th className="px-6 py-4 border-b border-gray-100 print:px-2 print:py-4">Tgl & Inspektor</th>
                <th className="px-4 py-4 border-b border-gray-100 print:px-2 print:py-4">Item APD</th>
                <th className="px-4 py-4 text-center border-b border-gray-100 print:px-2 print:py-4">Sistem</th>
                <th className="px-4 py-4 text-center text-green-600 border-b border-gray-100 print:text-green-700 print:px-2 print:py-4">Fisik Baik</th>
                <th className="px-4 py-4 text-center text-red-500 border-b border-gray-100 print:text-red-700 print:px-2 print:py-4">Rusak</th>
                <th className="px-4 py-4 text-center bg-orange-50 text-orange-700 border-b border-gray-100 print:bg-transparent print:text-orange-700 print:px-2 print:py-4">Hilang</th>
                <th className="px-6 py-4 text-center border-b border-gray-100 print:hidden">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50 print:divide-gray-300">
              {loading ? (
                <tr><td colSpan="7" className="text-center py-10 text-green-600 font-bold animate-pulse">Memuat data audit...</td></tr>
              ) : currentItems.length === 0 ? (
                <tr><td colSpan="7" className="text-center py-16 text-gray-400">Belum ada laporan audit masuk.</td></tr>
              ) : (
                currentItems.map((item) => {
                  const hilang = item.jumlah_sistem - (item.jumlah_fisik_baik + item.jumlah_fisik_rusak);
                  return (
                    <tr key={item.id} className="hover:bg-gray-50 transition-colors print:break-inside-avoid print:border-b print:border-gray-200">
                      
                      <td className="px-6 py-4 align-middle print:px-2 print:py-5">
                        <div className="print:hidden">
                          <p className="font-bold text-gray-700">{item.profiles?.nama || 'Tanpa Nama'}</p>
                          <p className="text-[10px] text-gray-400 mt-1">{new Date(item.tanggal_inspeksi).toLocaleDateString('id-ID', {day: 'numeric', month: 'short', year: 'numeric'})}</p>
                        </div>
                        <div className="hidden print:block">
                          <p className="font-bold text-black text-xs">{new Date(item.tanggal_inspeksi).toLocaleDateString('id-ID', {day: 'numeric', month: 'short', year: 'numeric'})}</p>
                          <p className="text-black text-xs font-medium mt-0.5">{item.profiles?.nama || 'Tanpa Nama'}</p>
                        </div>
                      </td>

                      <td className="px-4 py-4 align-middle print:px-2 print:py-5">
                        <p className="font-bold text-gray-800 print:text-black">{item.list_apd?.nama_apd}</p>
                        <p className="text-[10px] text-gray-400 uppercase mt-1 print:text-gray-500">{item.list_apd?.jenis_apd || '-'}</p>
                      </td>
                      
                      <td className="px-4 py-4 text-center font-bold text-gray-400 align-middle print:text-black print:px-2 print:py-5">{item.jumlah_sistem}</td>
                      <td className="px-4 py-4 text-center font-bold text-green-600 align-middle print:text-green-700 print:px-2 print:py-5">{item.jumlah_fisik_baik}</td>
                      <td className="px-4 py-4 text-center font-bold text-red-500 align-middle print:text-red-700 print:px-2 print:py-5">{item.jumlah_fisik_rusak}</td>
                      <td className="px-4 py-4 text-center bg-orange-50 font-black text-orange-700 align-middle print:bg-transparent print:text-orange-700 print:px-2 print:py-5">{hilang > 0 ? hilang : 0}</td>
                      
                      <td className="px-6 py-4 text-center align-middle print:hidden">
                        <button onClick={() => setDeleteId(item.id)} className="p-2 bg-red-50 text-red-500 rounded-xl hover:bg-red-500 hover:text-white transition-colors" title="Hapus Laporan">
                          <Trash2 size={16} />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* --- FOOTER PAGINATION --- */}
        {!loading && filteredAudit.length > 0 && (
          <div className="border-t border-gray-100 p-4 bg-gray-50/50 flex flex-col sm:flex-row items-center justify-between gap-4 print:hidden">
            <div className="flex items-center gap-2 text-xs text-gray-500 font-medium">
              Tampilkan: 
              <select 
                value={itemsPerPage} 
                onChange={(e) => setItemsPerPage(Number(e.target.value))}
                className="border border-gray-200 rounded-lg p-1.5 outline-none focus:ring-2 focus:ring-green-500 cursor-pointer"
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

      {/* MODAL HAPUS */}
      {deleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4 print:hidden">
          <div className="bg-white p-6 rounded-3xl shadow-2xl max-w-sm w-full text-center border border-gray-100">
            <div className="w-16 h-16 bg-red-50 text-red-500 rounded-full flex items-center justify-center mx-auto mb-4">
              <AlertTriangle size={32} />
            </div>
            <h3 className="text-xl font-bold text-gray-800 mb-2">Hapus Laporan?</h3>
            <p className="text-sm text-gray-500 mb-6">Laporan audit ini akan dihapus permanen dari sistem.</p>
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