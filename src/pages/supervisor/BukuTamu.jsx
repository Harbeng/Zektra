import { useState, useEffect, useRef } from 'react';
import { supabase } from '../../config/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import toast from 'react-hot-toast';
import { Contact, Search, FileSpreadsheet, Trash2, Calendar, LogIn, LogOut, CheckCircle2, AlertTriangle, Image as ImageIcon, Download, ChevronDown, Printer, ChevronLeft, ChevronRight } from 'lucide-react';
import { logActivity } from '../../utils/logHelper';
// --- INJEKSI NOTIFIKASI ---
import { sendNotification } from '../../utils/notificationHelper';

export default function BukuTamuSupervisor() {
  const { user } = useAuth();
  const [dataTamu, setDataTamu] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterDate, setFilterDate] = useState('');
  const [deleteId, setDeleteId] = useState(null);

  // State & Ref untuk Dropdown Export
  const [showExportMenu, setShowExportMenu] = useState(false);
  const exportMenuRef = useRef(null);

  // --- STATE UNTUK PAGINATION ---
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10); // Default tampil 10 data

  const fetchTamu = async () => {
    setLoading(true);
    let query = supabase.from('buku_tamu').select('*').order('created_at', { ascending: false });
    if (filterDate) query = query.eq('tanggal', filterDate);
    const { data, error } = await query;
    if (!error) setDataTamu(data || []);
    setLoading(false);
  };

  useEffect(() => { 
    fetchTamu(); 
  }, [filterDate]);

  useEffect(() => {
    // Deteksi klik di luar dropdown untuk menutup menu export
    const handleClickOutside = (event) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(event.target)) {
        setShowExportMenu(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Reset ke halaman 1 jika pencarian, filter tanggal, atau limit berubah
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, filterDate, itemsPerPage]);

  // --- LOGIKA FILTER PENCARIAN ---
  const filteredData = dataTamu.filter(item => 
    item.nama.toLowerCase().includes(searchTerm.toLowerCase()) || 
    (item.instansi && item.instansi.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  // --- LOGIKA PAGINATION ---
  const totalPages = Math.ceil(filteredData.length / itemsPerPage);
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentItems = filteredData.slice(indexOfFirstItem, indexOfLastItem);

  const paginateNext = () => { if (currentPage < totalPages) setCurrentPage(currentPage + 1); };
  const paginatePrev = () => { if (currentPage > 1) setCurrentPage(currentPage - 1); };

  const executeDelete = async () => {
    const targetData = dataTamu.find(d => d.id === deleteId);
    try {
      // Tambahkan .select() di akhir agar bisa mendeteksi RLS
      const { data, error } = await supabase.from('buku_tamu').delete().eq('id', deleteId).select();
      if (error) throw error;
      if (!data || data.length === 0) throw new Error("Akses ditolak database (RLS).");
      
      await logActivity(user.id, 'DELETE', 'Buku Tamu', `Menghapus riwayat tamu: ${targetData.nama}`);
      
      // --- NOTIFIKASI HAPUS KE STAFF ---
      if(targetData.user_id) {
        await sendNotification(
          targetData.user_id,
          '🗑️ Data Tamu Dihapus',
          `Data kunjungan tamu ${targetData.nama} (${targetData.instansi}) tanggal ${new Date(targetData.tanggal).toLocaleDateString('id-ID')} telah dihapus oleh Supervisor.`,
          'warning'
        );
      }

      toast.success('Data tamu berhasil dihapus!');
      fetchTamu();
    } catch (error) { toast.error(error.message); } finally { setDeleteId(null); }
  };

  const exportToExcel = () => {
    // Export menggunakan seluruh data filter, bukan hanya halaman yang tampil
    if (filteredData.length === 0) return toast.error("Tidak ada data");
    const headers = ["Tanggal", "Jam Datang", "Jam Keluar", "Nama", "No HP", "Instansi", "Tujuan", "Keterangan", "Foto Datang", "Foto Keluar"];
    const rows = filteredData.map(item => [
      item.tanggal, item.waktu_datang, item.waktu_keluar || '-', 
      `"${item.nama}"`, `"${item.no_hp}"`, `"${item.instansi}"`, 
      `"${(item.tujuan || '').replace(/"/g, '""')}"`, `"${(item.keterangan || '').replace(/"/g, '""')}"`,
      item.foto_datang || '-', item.foto_keluar || '-'
    ]);
    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map(e => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.href = encodedUri;
    link.download = `Buku_Tamu_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(link); link.click(); document.body.removeChild(link);
    toast.success("Excel diunduh!");
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300 pb-10 max-w-7xl mx-auto relative print:m-0 print:p-0 print:w-full print:max-w-full">
      
      {/* PENGATURAN KERTAS UNTUK PDF */}
      <style type="text/css" media="print">
        {`
          @page { size: portrait; margin: 15mm; }
          body { -webkit-print-color-adjust: exact; print-color-adjust: exact; background-color: white !important; }
        `}
      </style>

      {/* HEADER CETAK (Hanya Muncul di PDF) */}
      <div className="hidden print:block text-center border-b-[3px] border-black pb-5 mb-8">
        <h1 className="text-2xl font-black uppercase tracking-widest text-black">Laporan Buku Tamu (Kunjungan)</h1>
        <p className="text-sm mt-2 text-black">Periode Cetak: {new Date().toLocaleString('id-ID', {day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit'}).replace(/\./g, '.')}</p>
      </div>

      {/* HEADER WEB & FILTER (Sembunyi saat print) */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-3xl border border-gray-100 shadow-sm print:hidden">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-blue-50 text-blue-600 rounded-xl"><Contact size={24} /></div>
          <div>
            <h1 className="text-xl font-bold text-gray-800">Review Buku Tamu</h1>
            <p className="text-sm text-gray-500 mt-1">Pantau seluruh riwayat tamu yang berkunjung</p>
          </div>
        </div>
        
        <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
            <input type="text" placeholder="Cari Nama/Instansi..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="w-full sm:w-56 pl-9 pr-4 py-2.5 rounded-xl border border-gray-200 outline-none text-xs focus:ring-2 focus:ring-blue-500 bg-white" />
          </div>
          <input type="date" value={filterDate} onChange={(e) => setFilterDate(e.target.value)} className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-gray-200 outline-none text-xs text-gray-600 focus:ring-2 focus:ring-blue-500 bg-white" />
          
          {/* Tombol Export Dropdown */}
          <div className="relative" ref={exportMenuRef}>
            <button 
              type="button" 
              onClick={() => setShowExportMenu(!showExportMenu)}
              className="flex items-center justify-center gap-2 px-5 py-2.5 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700 transition-all shadow-md shadow-blue-200 text-xs whitespace-nowrap h-full w-full sm:w-auto"
            >
              <Download size={16} /> Export <ChevronDown size={14} className={`transition-transform duration-200 ${showExportMenu ? 'rotate-180' : ''}`}/>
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
            <thead className="bg-gray-50 text-gray-400 uppercase text-[10px] font-bold tracking-wider border-b border-gray-100 print:bg-white print:text-black print:border-black">
              <tr>
                <th className="px-6 py-5 print:px-2 print:py-4">Tamu & Asal</th>
                <th className="px-6 py-5 print:px-2 print:py-4">Waktu Kunjungan</th>
                <th className="px-6 py-5 min-w-[200px] print:px-2 print:py-4 print:min-w-0">Tujuan & Keterangan</th>
                <th className="px-6 py-5 text-center print:hidden">Dokumentasi</th>
                <th className="px-6 py-5 text-center print:hidden">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50 print:divide-gray-300">
              {loading ? (
                <tr><td colSpan="5" className="px-6 py-10 text-center animate-pulse text-blue-500 font-bold">Memuat log tamu...</td></tr>
              ) : currentItems.length === 0 ? (
                <tr><td colSpan="5" className="px-6 py-16 text-center text-gray-400 font-medium">Tidak ada data tamu / Tidak ada hasil pencarian.</td></tr>
              ) : (
                currentItems.map(item => (
                  <tr key={item.id} className="hover:bg-blue-50/20 transition-colors bg-white print:break-inside-avoid print:border-b print:border-gray-200">
                    <td className="px-6 py-5 align-top print:px-2 print:py-4">
                      <p className="font-bold text-gray-800 text-sm print:text-black">{item.nama}</p>
                      <p className="text-[10px] text-gray-400 font-bold uppercase mt-0.5 print:text-gray-600">{item.instansi}</p>
                      <p className="text-xs text-blue-600 mt-1 print:text-black">{item.no_hp}</p>
                    </td>
                    <td className="px-6 py-5 align-top whitespace-nowrap print:px-2 print:py-4">
                      <p className="text-xs text-gray-600 font-medium flex items-center gap-1.5 mb-2 print:text-black"><Calendar size={12} className="print:hidden"/> {new Date(item.tanggal).toLocaleDateString('id-ID')}</p>
                      <div className="space-y-1.5">
                         <span className="text-[10px] font-bold bg-green-50 text-green-700 px-2.5 py-1 rounded-md border border-green-100 flex items-center gap-1.5 w-fit print:bg-transparent print:border-gray-400 print:text-black">
                           <LogIn size={12} className="print:hidden"/> Masuk: {item.waktu_datang}
                         </span>
                         {item.waktu_keluar ? (
                           <span className="text-[10px] font-bold bg-gray-100 text-gray-600 px-2.5 py-1 rounded-md border border-gray-200 flex items-center gap-1.5 w-fit print:bg-transparent print:border-gray-400 print:text-black">
                             <LogOut size={12} className="print:hidden"/> Keluar: {item.waktu_keluar}
                           </span>
                         ) : <span className="text-[10px] text-yellow-600 bg-yellow-50 px-2 py-0.5 rounded font-bold italic ml-1 print:bg-transparent print:border print:border-gray-400 print:text-black">Masih di dalam</span>}
                      </div>
                    </td>
                    <td className="px-6 py-5 align-top print:px-2 print:py-4">
                      <p className="text-xs text-gray-700 leading-relaxed print:text-black">{item.tujuan}</p>
                      {item.keterangan && <p className="text-[10px] text-gray-400 italic mt-1 print:text-gray-600">Note: {item.keterangan}</p>}
                    </td>
                    
                    {/* Dokumentasi disembunyikan saat print karena berupa tombol link */}
                    <td className="px-6 py-5 align-top text-center print:hidden">
                      <div className="flex flex-col gap-2 items-center justify-center">
                        {item.foto_datang && <a href={item.foto_datang} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-[10px] font-bold bg-green-50 text-green-600 border border-green-100 px-2 py-1 rounded hover:bg-green-600 hover:text-white transition-colors"><ImageIcon size={10}/> Foto Datang</a>}
                        {item.foto_keluar && <a href={item.foto_keluar} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-[10px] font-bold bg-gray-50 text-gray-600 border border-gray-200 px-2 py-1 rounded hover:bg-gray-600 hover:text-white transition-colors"><ImageIcon size={10}/> Foto Keluar</a>}
                      </div>
                    </td>

                    <td className="px-6 py-5 align-top text-center print:hidden">
                      <button onClick={() => setDeleteId(item.id)} className="p-2 bg-red-50 text-red-500 rounded-xl hover:bg-red-500 hover:text-white transition-colors" title="Hapus Data">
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

      {/* MODAL HAPUS (Sembunyi saat print) */}
      {deleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4 print:hidden">
          <div className="bg-white p-6 rounded-3xl max-w-sm w-full text-center border">
            <div className="w-16 h-16 bg-red-50 text-red-500 rounded-full flex items-center justify-center mx-auto mb-4"><AlertTriangle size={32} /></div>
            <h3 className="text-xl font-bold mb-2 text-gray-800">Hapus Data Tamu?</h3>
            <p className="text-sm text-gray-500 mb-6">Data ini akan dihapus permanen dari riwayat kunjungan.</p>
            <div className="flex gap-3 mt-6">
              <button onClick={() => setDeleteId(null)} className="flex-1 py-3 rounded-xl font-bold bg-gray-100 text-gray-600 hover:bg-gray-200 transition-colors">Batal</button>
              <button onClick={executeDelete} className="flex-1 py-3 rounded-xl font-bold bg-red-600 text-white hover:bg-red-700 transition-colors shadow-lg shadow-red-200">Ya, Hapus</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}