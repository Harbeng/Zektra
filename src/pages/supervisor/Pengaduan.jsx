import React, { useState, useEffect, useRef } from 'react';
import { supabase } from '../../config/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import toast from 'react-hot-toast';
import { Search, User, Calendar, Trash2, AlertTriangle, Loader2, MessageSquareWarning, Image as ImageIcon, CheckCircle2, History, Download, ChevronDown, FileSpreadsheet, Printer, ChevronLeft, ChevronRight } from 'lucide-react';
import { logActivity } from '../../utils/logHelper';
import { sendNotification } from '../../utils/notificationHelper';

export default function PengaduanSupervisor() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [pengaduanList, setPengaduanList] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeTab, setActiveTab] = useState('Menunggu'); // Tab: 'Menunggu' atau 'Selesai'
  
  const [selesaiId, setSelesaiId] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);

  // State & Ref untuk Dropdown Export
  const [showExportMenu, setShowExportMenu] = useState(false);
  const exportMenuRef = useRef(null);

  // --- STATE UNTUK PAGINATION ---
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10); // Default tampil 10 data

  const fetchPengaduan = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('pengaduan') 
        .select(`
          *,
          profiles (nama, nip, role)
        `)
        .order('waktu', { ascending: false });

      if (error) throw error;
      setPengaduanList(data || []);
    } catch (error) {
      toast.error("Gagal mengambil data pengaduan");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { 
    fetchPengaduan(); 

    // Deteksi klik di luar dropdown untuk menutup menu export
    const handleClickOutside = (event) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(event.target)) {
        setShowExportMenu(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Reset pagination jika ganti tab, search, atau ganti limit
  useEffect(() => {
    setCurrentPage(1);
  }, [activeTab, searchTerm, itemsPerPage]);

  // --- Filter Data Berdasarkan Tab dan Pencarian ---
  const filteredData = pengaduanList.filter(item => {
    const matchStatus = (item.status || 'Menunggu') === activeTab;
    const matchSearch = item.profiles?.nama?.toLowerCase().includes(searchTerm.toLowerCase());
    return matchStatus && matchSearch;
  });

  // --- LOGIKA PAGINATION ---
  const totalPages = Math.ceil(filteredData.length / itemsPerPage);
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentItems = filteredData.slice(indexOfFirstItem, indexOfLastItem);

  const paginateNext = () => { if (currentPage < totalPages) setCurrentPage(currentPage + 1); };
  const paginatePrev = () => { if (currentPage > 1) setCurrentPage(currentPage - 1); };

  // --- FUNGSI UPDATE STATUS KE "SELESAI" ---
  const executeSelesai = async () => {
    if (!selesaiId) return;
    setIsProcessing(true);

    const targetData = pengaduanList.find(p => p.id === selesaiId);

    try {
      const { error } = await supabase
        .from('pengaduan')
        .update({ status: 'Selesai' })
        .eq('id', selesaiId);

      if (error) throw error;
      
      await logActivity(
        user.id, 'UPDATE', 'Review Pengaduan', `Menindaklanjuti laporan pengaduan "${targetData?.jenis_pengaduan}" dari ${targetData?.profiles?.nama}`
      );

      // --- EKSEKUSI NOTIFIKASI BALASAN KE USER ---
      if (targetData?.user_id) {
        await sendNotification(
          targetData.user_id,
          '✅ Laporan Ditindaklanjuti', 
          `Laporan pengaduan Anda mengenai "${targetData.jenis_pengaduan}" telah selesai ditinjau dan ditindaklanjuti oleh Supervisor.`, 
          'success'
        );
      }

      toast.success('Pengaduan berhasil ditandai Selesai!');
      fetchPengaduan();
    } catch (error) {
      toast.error('Gagal memproses: ' + error.message);
    } finally {
      setIsProcessing(false);
      setSelesaiId(null);
    }
  };

  const exportToExcel = () => {
    // Export menggunakan semua data di tab saat ini, bukan hanya currentItems
    if (filteredData.length === 0) return toast.error(`Tidak ada data ${activeTab} untuk diekspor`);

    const headers = [
      "Waktu Laporan", "Nama Pengirim", "NIP Pengirim", "Role/Jabatan", 
      "Jenis Pengaduan", "Keterangan Lengkap", "Status Tindak Lanjut", "Link Lampiran Foto"
    ];

    const rows = filteredData.map(item => [
      `"${new Date(item.waktu).toLocaleString('id-ID')}"`,
      `"${item.profiles?.nama || 'Tanpa Nama'}"`,
      `"${item.profiles?.nip || '-'}"`,
      `"${item.profiles?.role || '-'}"`,
      `"${item.jenis_pengaduan}"`,
      `"${(item.keterangan || '').replace(/"/g, '""')}"`,
      `"${item.status || 'Menunggu'}"`,
      `"${item.foto_url ? item.foto_url.split(',').join('\n') : '-'}"`
    ]);

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map(e => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.href = encodedUri;
    link.download = `Laporan_Pengaduan_${activeTab}_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    toast.success("File Excel berhasil diunduh!");
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-20 relative animate-in fade-in duration-300 print:m-0 print:p-0 print:w-full print:max-w-full">
      
      {/* PENGATURAN KERTAS UNTUK PDF */}
      <style type="text/css" media="print">
        {`
          @page { size: landscape; margin: 15mm; }
          body { -webkit-print-color-adjust: exact; print-color-adjust: exact; background-color: white !important; }
        `}
      </style>

      {/* HEADER CETAK (Hanya Muncul di PDF) */}
      <div className="hidden print:block text-center border-b-[3px] border-black pb-5 mb-8">
        <h1 className="text-2xl font-black uppercase tracking-widest text-black">Laporan Pengaduan & Temuan K3L - {activeTab}</h1>
        <p className="text-sm mt-2 text-black">Periode Cetak: {new Date().toLocaleString('id-ID', {day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit'}).replace(/\./g, '.')}</p>
      </div>

      {/* HEADER WEB (Sembunyi saat print) */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-3xl shadow-sm border border-gray-100 print:hidden">
        <div>
          <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
            <MessageSquareWarning className="text-blue-600" /> Daftar Pengaduan / Temuan
          </h1>
          <p className="text-sm text-gray-500 mt-1">Pantau dan tindaklanjuti laporan K3L dari pelaksana pekerjaan</p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto">
          {/* Pencarian */}
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
            <input 
              type="text" placeholder="Cari Nama Pengirim..." value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 outline-none text-xs shadow-sm transition-all bg-white"
            />
          </div>

          {/* Tombol Export Dropdown */}
          <div className="relative w-full sm:w-auto" ref={exportMenuRef}>
            <button 
              type="button" 
              onClick={() => setShowExportMenu(!showExportMenu)}
              className="flex items-center justify-center gap-2 px-5 py-2.5 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700 transition-all shadow-md shadow-blue-200 text-xs whitespace-nowrap h-full w-full"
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

      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden print:border-none print:shadow-none print:rounded-none flex flex-col">
        
        {/* --- TABS (Sembunyi saat print) --- */}
        <div className="flex border-b border-gray-100 p-2 gap-2 bg-gray-50/50 print:hidden">
          <button 
            onClick={() => setActiveTab('Menunggu')}
            className={`flex-1 flex justify-center items-center gap-2 py-3 rounded-xl font-bold text-sm transition-all ${
              activeTab === 'Menunggu' ? 'bg-white text-blue-600 shadow-sm border border-gray-100' : 'text-gray-500 hover:bg-gray-100 hover:text-gray-700'
            }`}
          >
            <AlertTriangle size={18} /> Antrean Tindak Lanjut
            {activeTab === 'Menunggu' && <span className="bg-blue-100 text-blue-700 px-2 py-0.5 rounded text-[10px] ml-1">{filteredData.length}</span>}
          </button>
          <button 
            onClick={() => setActiveTab('Selesai')}
            className={`flex-1 flex justify-center items-center gap-2 py-3 rounded-xl font-bold text-sm transition-all ${
              activeTab === 'Selesai' ? 'bg-white text-green-600 shadow-sm border border-gray-100' : 'text-gray-500 hover:bg-gray-100 hover:text-gray-700'
            }`}
          >
            <History size={18} /> Riwayat Selesai
          </button>
        </div>

        <div className="overflow-x-auto pb-4 print:overflow-visible"> 
          <table className="w-full text-left text-sm print:text-[11px]">
            <thead className="bg-white text-gray-400 uppercase text-[10px] font-bold tracking-wider border-b border-gray-100 print:bg-white print:text-black print:border-black print:border-b-[1.5px]">
              <tr>
                <th className="px-6 py-5 print:px-2 print:py-4">Waktu & Pengirim</th>
                <th className="px-4 py-5 print:px-2 print:py-4 min-w-[200px]">Jenis Pengaduan & Keterangan</th>
                <th className="px-4 py-5 text-center print:px-2 print:py-4">Lampiran</th>
                <th className="px-6 py-5 text-center print:px-2 print:py-4 print:hidden">{activeTab === 'Menunggu' ? 'Aksi' : 'Status'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50 print:divide-gray-300">
              {loading ? (
                <tr><td colSpan="4" className="px-6 py-10 text-center animate-pulse text-blue-500 font-bold">Memuat data pengaduan...</td></tr>
              ) : currentItems.length === 0 ? (
                <tr><td colSpan="4" className="px-6 py-16 text-center text-gray-400 font-medium">Tidak ada data {activeTab} di temukan / Tidak ada hasil pencarian.</td></tr>
              ) : (
                currentItems.map((item) => (
                  <tr key={item.id} className="hover:bg-blue-50/20 transition-colors bg-white print:break-inside-avoid print:border-b print:border-gray-200">
                    
                    {/* Waktu & Pengirim */}
                    <td className="px-6 py-5 whitespace-nowrap align-top print:px-2 print:py-5">
                      <div className="print:hidden flex flex-col gap-3">
                        <div className="flex items-center gap-1.5 text-gray-500 text-[11px] font-bold bg-gray-50 w-fit px-2.5 py-1.5 rounded-lg border border-gray-100">
                          <Calendar size={12} className="text-gray-400" />
                          {new Date(item.waktu).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}
                        </div>
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-full bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 shrink-0">
                            <User size={18} />
                          </div>
                          <div>
                            <p className="font-bold text-gray-800 text-sm">{item.profiles?.nama || 'Tanpa Nama'}</p>
                            <p className="text-[10px] text-gray-400 uppercase tracking-wider font-bold mt-0.5">{item.profiles?.role || '-'}</p>
                          </div>
                        </div>
                      </div>
                      <div className="hidden print:flex flex-col gap-3">
                        <p className="font-bold text-black text-xs">{new Date(item.waktu).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' }).replace(/\./g, '.')}</p>
                        <p className="font-bold text-black text-xs">{item.profiles?.nama || 'Tanpa Nama'}</p>
                        <p className="text-gray-500 text-[10px]">{item.profiles?.role || '-'}</p>
                      </div>
                    </td>

                    {/* Keterangan */}
                    <td className="px-4 py-5 align-top">
                      <span className="inline-block px-2 py-1 mb-2 rounded-md bg-orange-50 text-orange-700 text-[10px] font-bold uppercase tracking-wider border border-orange-100 print:bg-transparent print:border-black print:text-black">
                        {item.jenis_pengaduan}
                      </span>
                      <p className="text-xs text-gray-600 leading-relaxed line-clamp-4 print:text-black print:line-clamp-none">{item.keterangan || '-'}</p>
                    </td>

                    {/* Lampiran Foto */}
                    <td className="px-4 py-5 align-top text-center print:px-2 print:py-5">
                      {item.foto_url ? (
                        <div className="flex flex-wrap justify-center gap-1 print:justify-start">
                          {item.foto_url.split(',').map((url, index) => (
                            <a key={index} href={url} target="_blank" rel="noreferrer" className="w-8 h-8 rounded-lg border border-gray-200 overflow-hidden block hover:opacity-80 transition-opacity print:w-14 print:h-14 print:rounded-md print:border-gray-300" title={`Foto ${index+1}`}>
                              <img src={url} alt="Bukti" className="w-full h-full object-cover" />
                            </a>
                          ))}
                        </div>
                      ) : <span className="inline-block mt-1 text-[10px] font-bold text-gray-300 bg-gray-50 px-3 py-1.5 rounded-lg border border-dashed border-gray-200 uppercase print:bg-transparent print:border-none print:text-black">Tidak Ada</span>}
                    </td>

                    {/* Aksi / Status */}
                    <td className="px-6 py-5 align-top text-center print:hidden">
                      {activeTab === 'Menunggu' ? (
                        <button 
                          onClick={() => setSelesaiId(item.id)} 
                          className="inline-flex items-center justify-center p-2.5 bg-green-50 text-green-600 rounded-xl hover:bg-green-600 hover:text-white transition-all mt-1 shadow-sm border border-green-100 hover:border-green-600" 
                          title="Tandai Sudah Ditindaklanjuti"
                        >
                          <CheckCircle2 size={18} />
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-[10px] font-bold uppercase tracking-wider border bg-green-50 text-green-700 border-green-200 print:bg-transparent print:border-black print:text-black">
                          <CheckCircle2 size={14} className="print:hidden"/> Selesai
                        </span>
                      )}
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

      {/* MODAL KONFIRMASI SELESAI (Sembunyi saat print) */}
      {selesaiId && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 backdrop-blur-sm p-4 print:hidden">
          <div className="bg-white p-6 rounded-3xl shadow-2xl max-w-sm w-full text-center border border-gray-100 animate-in zoom-in-95">
              <div className="w-16 h-16 bg-green-50 border border-green-100 text-green-500 rounded-full flex items-center justify-center mx-auto mb-4"><CheckCircle2 size={32} /></div>
              <h3 className="text-xl font-bold text-gray-800 mb-2">Tutup Laporan?</h3>
              <p className="text-sm text-gray-500 mb-8 leading-relaxed">Tandai pengaduan ini telah selesai ditindaklanjuti. Laporan akan dipindah ke Riwayat dan Pelapor akan diberi notifikasi.</p>
              <div className="flex gap-3 w-full">
                <button onClick={() => setSelesaiId(null)} disabled={isProcessing} className="flex-1 py-3 rounded-xl font-bold text-gray-600 bg-gray-100 hover:bg-gray-200 transition-colors">Batal</button>
                <button onClick={executeSelesai} disabled={isProcessing} className="flex-1 py-3 rounded-xl font-bold text-white bg-green-600 hover:bg-green-700 shadow-lg flex items-center justify-center gap-2">
                  {isProcessing ? <Loader2 size={18} className="animate-spin" /> : 'Ya, Selesai'}
                </button>
              </div>
          </div>
        </div>
      )}
    </div>
  );
}