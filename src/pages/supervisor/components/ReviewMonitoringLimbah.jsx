import { useState, useEffect, useRef } from 'react';
import { supabase } from '../../../config/supabaseClient';
import { useAuth } from '../../../context/AuthContext'; 
import toast from 'react-hot-toast';
import { 
  Recycle, Search, FileSpreadsheet, Trash2, Calendar, User, 
  Printer, AlertTriangle, Download, ChevronDown, ChevronLeft, ChevronRight 
} from 'lucide-react';
import { logActivity } from '../../../utils/logHelper';
// --- INJEKSI NOTIFIKASI ---
import { sendNotification } from '../../../utils/notificationHelper';

export default function ReviewMonitoringLimbah() {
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
    const { data: res } = await supabase.from('monitoring_limbah').select('*, profiles (nama, nip), list_limbah(nama_limbah, satuan, kategori)').order('waktu', { ascending: false });
    if (res) setData(res);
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
  const filteredData = data.filter(item => 
    item.list_limbah?.nama_limbah?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    item.profiles?.nama?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const totalPages = Math.ceil(filteredData.length / itemsPerPage);
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentItems = filteredData.slice(indexOfFirstItem, indexOfLastItem);

  const paginateNext = () => { if (currentPage < totalPages) setCurrentPage(currentPage + 1); };
  const paginatePrev = () => { if (currentPage > 1) setCurrentPage(currentPage - 1); };

  const exportToExcel = () => {
    // Export menggunakan data filter (semua halaman)
    if (filteredData.length === 0) return toast.error("Tidak ada data");
    const headers = ["Waktu", "Petugas", "Jenis Limbah", "Kategori", "Jumlah", "Satuan", "Kondisi TPS", "Link Foto"];
    const rows = filteredData.map(item => [
      `"${new Date(item.waktu).toLocaleString('id-ID')}"`,
      `"${item.profiles?.nama || 'Tanpa Nama'}"`,
      `"${item.list_limbah?.nama_limbah}"`,
      `"${item.list_limbah?.kategori}"`,
      item.jumlah,
      `"${item.list_limbah?.satuan}"`,
      `"${item.kondisi_tps}"`,
      `"${item.foto_url ? item.foto_url.split(',').join('\n') : '-'}"`
    ]);

    const csvContent = [headers.join(","), ...rows.map(e => e.join(","))].join("\n");
    const blob = new Blob(["\uFEFF" + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a"); link.href = url; link.download = `Laporan_Limbah_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(link); link.click(); document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success("Data limbah diekspor!");
  };

  const executeDelete = async () => {
    const targetData = data.find(d => d.id === deleteId);
    
    // Perbaikan select() untuk mendeteksi RLS
    const { data: deletedData, error } = await supabase.from('monitoring_limbah').delete().eq('id', deleteId).select();
    
    if (error) {
      toast.error('Gagal menghapus data.');
    } else if (!deletedData || deletedData.length === 0) {
      toast.error('Akses ditolak (RLS). Pastikan izin Hapus sudah dibuka di Supabase.');
    } else { 
      if (targetData) {
        await logActivity(user.id, 'DELETE', 'Review Limbah', `Menghapus laporan limbah TPS (${targetData.list_limbah?.nama_limbah}) yang dicatat oleh ${targetData.profiles?.nama}`);

        if(targetData.user_id) {
          await sendNotification(
            targetData.user_id,
            '🗑️ Laporan Dihapus',
            `Laporan Pencatatan Limbah Anda (${targetData.list_limbah?.nama_limbah}) telah dihapus oleh Supervisor karena kesalahan data.`,
            'warning'
          );
        }
      }
      toast.success('Data dihapus!'); 
      fetchData(); 
    }
    setDeleteId(null);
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
        <h1 className="text-2xl font-black uppercase tracking-widest text-black">Laporan Akumulasi Limbah TPS</h1>
        <p className="text-sm mt-2 text-black">Periode Cetak: {new Date().toLocaleString('id-ID', {day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit'}).replace(/\./g, '.')}</p>
      </div>

      {/* HEADER WEB (Sembunyi saat cetak) */}
      <div className="flex flex-col md:flex-row justify-between gap-4 bg-white p-5 rounded-3xl border border-gray-100 shadow-sm print:hidden">
        <div>
          <h2 className="text-lg font-bold text-gray-800 flex items-center gap-2"><Recycle className="text-emerald-600" /> Review Akumulasi Limbah</h2>
          <p className="text-xs text-gray-500 mt-1">Pantau grafik dan volume buangan limbah harian</p>
        </div>
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
            <input 
              type="text" placeholder="Cari limbah / petugas..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} 
              className="pl-9 pr-4 py-2.5 rounded-xl border border-gray-200 outline-none w-full sm:w-64 text-xs transition-all focus:ring-2 focus:ring-emerald-500" 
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

      {/* TABEL */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden flex flex-col print:border-none print:shadow-none print:rounded-none">
        <div className="overflow-x-auto print:overflow-visible pb-4">
          <table className="w-full text-left text-sm print:text-xs">
            {/* KEPALA TABEL */}
            <thead className="bg-gray-50 text-gray-500 uppercase text-[10px] font-bold tracking-wider print:bg-white print:text-black print:border-b-[1.5px] print:border-black">
              <tr>
                <th className="px-6 py-4 print:px-2 print:py-4">Waktu & Petugas</th>
                <th className="px-4 py-4 print:px-2 print:py-4">Jenis Limbah</th>
                <th className="px-4 py-4 print:px-2 print:py-4 text-center">Volume</th>
                <th className="px-4 py-4 print:px-2 print:py-4 text-center">Status TPS</th>
                <th className="px-4 py-4 print:px-2 print:py-4 text-center">Foto</th>
                <th className="px-6 py-4 text-center print:hidden">Aksi</th>
              </tr>
            </thead>
            
            {/* BADAN TABEL */}
            <tbody className="divide-y divide-gray-50 print:divide-gray-300">
              {loading ? (
                <tr><td colSpan="6" className="text-center py-10 text-emerald-600 font-bold animate-pulse">Memuat data limbah...</td></tr>
              ) : currentItems.length === 0 ? (
                <tr><td colSpan="6" className="text-center py-16 text-gray-400 font-medium">Tidak ada laporan limbah ditemukan.</td></tr>
              ) : (
                currentItems.map(item => (
                  <tr key={item.id} className="hover:bg-emerald-50/20 transition-colors print:break-inside-avoid print:border-b print:border-gray-200">
                    
                    {/* Kolom 1: Waktu & Petugas */}
                    <td className="px-6 py-4 print:px-2 print:py-6 align-middle whitespace-nowrap">
                      {/* Tampilan Web */}
                      <div className="print:hidden flex flex-col gap-1.5">
                        <div className="flex items-center gap-1.5 text-gray-500 text-[11px] font-bold bg-gray-100 w-fit px-2 py-1 rounded-md">
                          <Calendar size={12}/> {new Date(item.waktu).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' })}
                        </div>
                        <div className="flex items-center gap-2">
                          <User size={14} className="text-emerald-600"/>
                          <p className="font-bold text-gray-800 text-xs">{item.profiles?.nama}</p>
                        </div>
                      </div>
                      {/* Tampilan Print */}
                      <div className="hidden print:flex flex-col gap-3">
                        <p className="font-bold text-black text-xs">{new Date(item.waktu).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' }).replace(/\./g, '.')}</p>
                        <p className="font-bold text-black text-xs">{item.profiles?.nama}</p>
                      </div>
                    </td>

                    {/* Kolom 2: Jenis Limbah */}
                    <td className="px-4 py-4 print:px-2 print:py-6 align-middle">
                      <p className="font-bold text-gray-800 text-sm print:text-black print:text-sm">{item.list_limbah?.nama_limbah}</p>
                      <p className="text-[9px] text-gray-400 uppercase tracking-widest print:text-gray-500 mt-1">{item.list_limbah?.kategori}</p>
                    </td>

                    {/* Kolom 3: Volume */}
                    <td className="px-4 py-4 print:px-2 print:py-6 text-center align-middle">
                      <span className="font-black text-emerald-600 text-lg print:text-black print:text-lg">{item.jumlah}</span> 
                      <span className="text-xs text-gray-500 print:text-black ml-1">{item.list_limbah?.satuan}</span>
                    </td>

                    {/* Kolom 4: Status TPS */}
                    <td className="px-4 py-4 print:px-2 print:py-6 text-center align-middle">
                      <span className={`px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-widest border 
                        ${item.kondisi_tps === 'Aman' ? 'bg-green-50 text-green-600 border-green-200 print:bg-transparent print:border-green-600 print:text-green-600' : 
                        item.kondisi_tps === 'Penuh' ? 'bg-yellow-50 text-yellow-600 border-yellow-200 print:bg-transparent print:border-yellow-500 print:text-yellow-600' : 
                        'bg-red-50 text-red-600 border-red-200 print:bg-transparent print:border-red-600 print:text-red-600'}`}>
                        {item.kondisi_tps}
                      </span>
                    </td>

                    {/* Kolom 5: Foto */}
                    <td className="px-4 py-4 print:px-2 print:py-6 text-center align-middle">
                      {item.foto_url ? (
                        <div className="flex justify-center gap-1 flex-wrap max-w-[80px] mx-auto print:max-w-full print:justify-start">
                          {item.foto_url.split(',').map((url, i) => (
                            <img key={i} src={url} alt="Limbah" className="w-10 h-10 object-cover rounded print:w-14 print:h-14 print:rounded-md border border-gray-200 print:border-gray-300 shadow-sm print:shadow-none" />
                          ))}
                        </div>
                      ) : <span className="text-gray-300 text-xs">-</span>}
                    </td>

                    {/* Kolom 6: Aksi (Hanya Web) */}
                    <td className="px-6 py-4 text-center align-middle print:hidden">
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
                className="border border-gray-200 rounded-lg p-1.5 outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer bg-white"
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
          <div className="bg-white p-6 rounded-3xl text-center max-w-sm w-full border border-gray-100 shadow-2xl">
            <div className="w-16 h-16 bg-red-50 text-red-500 rounded-full flex items-center justify-center mx-auto mb-4">
              <AlertTriangle size={32} />
            </div>
            <h3 className="font-bold text-xl text-gray-800 mb-2">Hapus Data?</h3>
            <p className="text-sm text-gray-500 mb-6">Tindakan ini tidak bisa dibatalkan. Laporan akan dihapus permanen.</p>
            <div className="flex gap-3">
              <button onClick={()=>setDeleteId(null)} className="flex-1 py-3 bg-gray-100 font-bold rounded-xl text-gray-600 hover:bg-gray-200 transition-colors">Batal</button>
              <button onClick={executeDelete} className="flex-1 py-3 bg-red-600 font-bold text-white rounded-xl hover:bg-red-700 transition-colors shadow-lg shadow-red-200">Ya, Hapus</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}