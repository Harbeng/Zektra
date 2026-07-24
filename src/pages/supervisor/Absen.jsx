import { useState, useEffect, useRef } from 'react';
import { supabase } from '../../config/supabaseClient';
import { useAuth } from '../../context/AuthContext'; 
import toast from 'react-hot-toast';
import { Fingerprint, Search, ExternalLink, User, Trash2, AlertTriangle, Calendar, FileSpreadsheet, Printer, Download, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { logActivity } from '../../utils/logHelper';

export default function AbsenSupervisor() {
  const { user } = useAuth(); 
  const [loading, setLoading] = useState(true);
  const [absenList, setAbsenList] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  
  // State untuk Modal Hapus
  const [deleteId, setDeleteId] = useState(null);

  // State & Ref untuk Dropdown Export
  const [showExportMenu, setShowExportMenu] = useState(false);
  const exportMenuRef = useRef(null);

  // --- STATE UNTUK PAGINATION ---
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10); // Default tampil 10 data

  const fetchAllAbsen = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('absensi')
      .select(`*, profiles (nama, nip)`)
      .order('waktu', { ascending: false });

    if (error) {
      toast.error("Gagal mengambil data absensi");
    } else {
      setAbsenList(data || []);
    }
    setLoading(false);
  };

  useEffect(() => { 
    fetchAllAbsen(); 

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

  // --- LOGIKA FILTER PENCARIAN ---
  const filteredData = absenList.filter(item => 
    item.profiles?.nama?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    item.profiles?.nip?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  // --- LOGIKA PAGINATION ---
  const totalPages = Math.ceil(filteredData.length / itemsPerPage);
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentItems = filteredData.slice(indexOfFirstItem, indexOfLastItem);

  const paginateNext = () => { if (currentPage < totalPages) setCurrentPage(currentPage + 1); };
  const paginatePrev = () => { if (currentPage > 1) setCurrentPage(currentPage - 1); };

  // --- HANDLER HAPUS DATA ---
  const executeDelete = async () => {
    if (!deleteId) return;

    const targetData = absenList.find(a => a.id === deleteId);

    try {
      // TAMBAHKAN .select() di akhir untuk mengecek apakah data benar-benar terhapus
      const { data, error } = await supabase
        .from('absensi')
        .delete()
        .eq('id', deleteId)
        .select(); 

      if (error) throw error;

      // CEK: Jika data kosong, berarti RLS Supabase memblokir penghapusan
      if (!data || data.length === 0) {
        throw new Error("Akses ditolak oleh database (Cek RLS Policy Supabase Anda).");
      }

      // --- SENSOR LOG AKTIVITAS (DELETE ABSENSI) ---
      await logActivity(
        user.id, 
        'DELETE', 
        'Review Absensi', 
        `Menghapus data absensi milik ${targetData?.profiles?.nama || 'Staf'}`
      );

      toast.success('Data absensi berhasil dihapus!');
      fetchAllAbsen();
    } catch (error) {
      toast.error(error.message || 'Gagal menghapus data.');
    } finally {
      setDeleteId(null);
    }
  };

  const exportToExcel = () => {
    // Export semua data filter, bukan hanya halaman aktif
    if (filteredData.length === 0) return toast.error("Tidak ada data absensi untuk diekspor");

    const headers = ["Waktu Absen", "Nama Staff", "NIP", "Suhu Tubuh (°C)", "Tekanan Darah", "Status Kehadiran", "Keterangan", "Link Foto Dokumentasi"];
    
    const rows = filteredData.map(item => [
      `"${new Date(item.waktu).toLocaleString('id-ID')}"`,
      `"${item.profiles?.nama || 'Unknown'}"`,
      `"${item.profiles?.nip || '-'}"`,
      item.suhu_tubuh,
      `"${item.tekanan_darah}"`,
      `"${item.status}"`,
      `"${(item.keterangan || '').replace(/"/g, '""')}"`,
      `"${item.foto_dokumentasi || '-'}"`
    ]);

    const csvContent = [headers.join(","), ...rows.map(e => e.join(","))].join("\n");
    const blob = new Blob(["\uFEFF" + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `Laporan_Absensi_Staff_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    
    toast.success("File Excel berhasil diunduh!");
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-10 relative animate-in fade-in duration-300 print:m-0 print:p-0 print:w-full print:max-w-full">
      
      {/* PENGATURAN KERTAS UNTUK PDF */}
      <style type="text/css" media="print">
        {`
          @page { size: portrait; margin: 15mm; }
          body { -webkit-print-color-adjust: exact; print-color-adjust: exact; background-color: white !important; }
        `}
      </style>

      {/* HEADER CETAK (Hanya Muncul di PDF) */}
      <div className="hidden print:block text-center border-b-[3px] border-black pb-5 mb-8">
        <h1 className="text-2xl font-black uppercase tracking-widest text-black">Laporan Monitoring Absensi Staff</h1>
        <p className="text-sm mt-2 text-black">Periode Cetak: {new Date().toLocaleString('id-ID', {day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit'}).replace(/\./g, '.')}</p>
      </div>

      {/* HEADER WEB & PENCARIAN (Sembunyi saat cetak) */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-5 rounded-3xl border border-gray-100 shadow-sm print:hidden">
        <div>
          <h1 className="text-lg font-bold text-gray-800 flex items-center gap-2">
            <Fingerprint className="text-blue-600" /> Monitoring Absensi Staff
          </h1>
          <p className="text-xs text-gray-500 mt-1">Rekapitulasi kehadiran dan kondisi kesehatan Staff Operasional</p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
            <input 
              type="text" placeholder="Cari Nama / NIP..." value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 pr-4 py-2.5 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 outline-none w-full sm:w-64 text-xs transition-all bg-white"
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
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden print:border-none print:shadow-none print:rounded-none flex flex-col">
        <div className="overflow-x-auto print:overflow-visible pb-4">
          <table className="w-full text-left text-sm print:text-[11px]">
            <thead className="bg-gray-50 text-gray-500 uppercase text-[10px] font-bold tracking-wider print:bg-white print:text-black print:border-b-[1.5px] print:border-black">
              <tr>
                <th className="px-6 py-4 print:px-2 print:py-4">Waktu & Staff</th>
                <th className="px-4 py-4 text-center print:px-2 print:py-4">Suhu & Tensi</th>
                <th className="px-4 py-4 text-center print:px-2 print:py-4">Status</th>
                <th className="px-6 py-4 print:px-2 print:py-4">Keterangan</th>
                <th className="px-4 py-4 text-center print:px-2 print:py-4">Foto</th>
                <th className="px-6 py-4 text-center print:hidden">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 print:divide-gray-300">
              {loading ? (
                <tr><td colSpan="6" className="px-6 py-10 text-center animate-pulse text-blue-600 font-bold">Memuat data...</td></tr>
              ) : currentItems.length === 0 ? (
                <tr><td colSpan="6" className="px-6 py-10 text-center text-gray-400 font-medium">Tidak ada data absensi / Tidak ada hasil pencarian.</td></tr>
              ) : (
                currentItems.map((item) => (
                  <tr key={item.id} className="hover:bg-blue-50/20 transition-colors group print:break-inside-avoid print:border-b print:border-gray-200">
                    
                    <td className="px-6 py-4 whitespace-nowrap align-middle print:px-2 print:py-5">
                      {/* Tampilan Web */}
                      <div className="print:hidden flex flex-col gap-2.5">
                         <div className="flex items-center gap-1.5 text-gray-500 text-[11px] font-bold bg-gray-100 w-fit px-2 py-1 rounded-md">
                            <Calendar size={12} className="text-gray-400"/> {new Date(item.waktu).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' })}
                         </div>
                         <div className="flex items-center gap-2">
                            <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 font-bold text-xs shrink-0">{item.profiles?.nama?.charAt(0)}</div>
                            <p className="font-bold text-gray-800 text-xs">{item.profiles?.nama || 'Unknown'}</p>
                         </div>
                      </div>
                      {/* Tampilan Cetak */}
                      <div className="hidden print:flex flex-col gap-2">
                        <p className="font-bold text-black text-xs">{new Date(item.waktu).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' }).replace(/\./g, '.')}</p>
                        <p className="font-bold text-black text-xs">{item.profiles?.nama || 'Unknown'}</p>
                      </div>
                    </td>

                    <td className="px-4 py-4 text-center align-middle print:px-2 print:py-5">
                      <p className="font-black text-gray-700 text-xs print:text-black">{item.suhu_tubuh}°C</p>
                      <p className="text-[10px] text-gray-400 font-bold uppercase mt-1 print:text-gray-600">{item.tekanan_darah}</p>
                    </td>

                    <td className="px-4 py-4 text-center align-middle print:px-2 print:py-5">
                      <span className={`px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider border print:border-black ${
                        item.status === 'Hadir' ? 'bg-green-50 text-green-700 border-green-200 print:bg-transparent print:text-black' : 'bg-red-50 text-red-700 border-red-200 print:bg-transparent print:text-black'
                      }`}>
                        {item.status}
                      </span>
                    </td>

                    <td className="px-6 py-4 text-gray-600 align-middle text-xs print:px-2 print:py-5 print:text-black">
                      <p className="max-w-xs whitespace-pre-line leading-relaxed">
                        {item.keterangan || '-'}
                      </p>
                    </td>

                    <td className="px-4 py-4 text-center align-middle print:px-2 print:py-5">
                      {item.foto_dokumentasi ? (
                        <div className="flex justify-center print:justify-start">
                          <a href={item.foto_dokumentasi} target="_blank" rel="noreferrer" className="block w-10 h-10 rounded-lg overflow-hidden border border-gray-200 hover:opacity-80 transition-opacity print:w-14 print:h-14 print:rounded-md print:border-gray-300">
                            <img src={item.foto_dokumentasi} alt="Dokumentasi" className="w-full h-full object-cover" />
                          </a>
                        </div>
                      ) : <span className="text-gray-300 text-xs">-</span>}
                    </td>

                    <td className="px-6 py-4 text-center align-middle print:hidden">
                      <button 
                        onClick={() => setDeleteId(item.id)}
                        className="p-2 bg-red-50 text-red-500 rounded-xl hover:bg-red-500 hover:text-white transition-colors"
                        title="Hapus Absensi"
                      >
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

      {/* MODAL HAPUS (Sembunyi saat cetak) */}
      {deleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4 print:hidden">
          <div className="bg-white p-6 rounded-3xl shadow-2xl max-w-sm w-full text-center border border-gray-100">
            <div className="w-16 h-16 bg-red-50 text-red-500 rounded-full flex items-center justify-center mx-auto mb-4">
              <AlertTriangle size={32} />
            </div>
            <h3 className="text-xl font-bold text-gray-800 mb-2">Hapus Absensi?</h3>
            <p className="text-sm text-gray-500 mb-6">Data ini akan dihapus permanen dari riwayat kehadiran.</p>
            <div className="flex gap-3">
              <button onClick={() => setDeleteId(null)} className="flex-1 py-3 rounded-xl font-bold text-gray-600 bg-gray-100 hover:bg-gray-200 transition-colors">Batal</button>
              <button onClick={executeDelete} className="flex-1 py-3 rounded-xl font-bold text-white bg-red-600 hover:bg-red-700 transition-colors shadow-lg shadow-red-200">Ya, Hapus</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}