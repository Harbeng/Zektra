import { useState, useEffect, useRef } from 'react';
import { supabase } from '../../config/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import toast from 'react-hot-toast';
import { PackageCheck, Clock, User, CheckCircle2, ShieldAlert, X, Info, History, Calendar, FileSpreadsheet, Printer, Download, ChevronDown, Search, ChevronLeft, ChevronRight } from 'lucide-react';
import { logActivity } from '../../utils/logHelper';
import { sendNotification } from '../../utils/notificationHelper';

export default function PeminjamanAPD() {
  const { user } = useAuth(); 
  const [loans, setLoans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('Aktif'); 
  const [searchTerm, setSearchTerm] = useState('');
  
  const [returnModal, setReturnModal] = useState({ isOpen: false, data: null });
  const [returnForm, setReturnForm] = useState({ baik: 0, rusak: 0, hilang: 0 });

  // State & Ref untuk Dropdown Export
  const [showExportMenu, setShowExportMenu] = useState(false);
  const exportMenuRef = useRef(null);

  // --- STATE UNTUK PAGINATION ---
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10); // Default tampil 10 data

  const fetchLoans = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('peminjaman_apd')
        .select(`
          *,
          list_apd (nama_apd, jenis_apd, jumlah_rusak, jumlah_hilang),
          profiles (nama, nip)
        `)
        .order('tanggal_pinjam', { ascending: false }); 

      if (error) throw error;
      setLoans(data || []);
    } catch (error) {
      toast.error('Gagal mengambil data sirkulasi APD');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { 
    fetchLoans(); 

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

  // Logika Pencarian
  const filteredLoans = loans.filter(item => {
    const searchLower = searchTerm.toLowerCase();
    return (
      item.profiles?.nama?.toLowerCase().includes(searchLower) ||
      item.profiles?.nip?.toLowerCase().includes(searchLower) ||
      item.list_apd?.nama_apd?.toLowerCase().includes(searchLower)
    );
  });

  const activeLoansFiltered = filteredLoans.filter(item => item.status === 'Dipinjam' || item.status === 'Menunggu Validasi');
  const historyLoansFiltered = filteredLoans.filter(item => item.status === 'Dikembalikan');

  // --- LOGIKA PAGINATION ---
  const activeDataToPaginate = activeTab === 'Aktif' ? activeLoansFiltered : historyLoansFiltered;
  const totalPages = Math.ceil(activeDataToPaginate.length / itemsPerPage);
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentItems = activeDataToPaginate.slice(indexOfFirstItem, indexOfLastItem);

  const paginateNext = () => { if (currentPage < totalPages) setCurrentPage(currentPage + 1); };
  const paginatePrev = () => { if (currentPage > 1) setCurrentPage(currentPage - 1); };


  const openReturnModal = (item) => {
    let parsedKondisi = { baik: item.jumlah_pinjam, rusak: 0, hilang: 0 };
    
    if (item.kondisi_kembali && item.kondisi_kembali.startsWith('{')) {
      try {
        parsedKondisi = JSON.parse(item.kondisi_kembali);
      } catch (e) { console.error("Gagal parse kondisi_kembali"); }
    }

    setReturnModal({ isOpen: true, data: item });
    setReturnForm({
      baik: parsedKondisi.baik,
      rusak: parsedKondisi.rusak,
      hilang: parsedKondisi.hilang
    });
  };

  const handleReturnProcess = async () => {
    const item = returnModal.data;
    const totalInput = Number(returnForm.baik) + Number(returnForm.rusak) + Number(returnForm.hilang);

    if (totalInput !== item.jumlah_pinjam) {
      return toast.error(`Total input (${totalInput}) harus sama dengan jumlah pinjam (${item.jumlah_pinjam})!`);
    }

    try {
      const rincianFinal = `Tervalidasi -> Baik: ${returnForm.baik}, Rusak: ${returnForm.rusak}, Hilang: ${returnForm.hilang}`;
      
      const { error: updateError } = await supabase
        .from('peminjaman_apd')
        .update({
          status: 'Dikembalikan',
          kondisi_kembali: rincianFinal 
        })
        .eq('id', item.id);

      if (updateError) throw updateError;

      if (Number(returnForm.rusak) > 0 || Number(returnForm.hilang) > 0) {
        const updatePayload = {
          jumlah_rusak: (item.list_apd.jumlah_rusak || 0) + Number(returnForm.rusak),
          jumlah_hilang: (item.list_apd.jumlah_hilang || 0) + Number(returnForm.hilang)
        };

        const { error: stockError } = await supabase
          .from('list_apd')
          .update(updatePayload)
          .eq('id', item.apd_id);
          
        if (stockError) throw stockError;
      }

      await logActivity(
        user.id, 'UPDATE', 'Sirkulasi APD', 
        `Mengesahkan validasi pengembalian APD (${item.list_apd?.nama_apd}) dari ${item.profiles?.nama}.`
      );

      if (item.user_id) {
        await sendNotification(
          item.user_id,
          '✅ Pengembalian APD Divalidasi', 
          `Pengembalian APD (${item.list_apd?.nama_apd}) Anda telah divalidasi oleh Supervisor. Status Anda sekarang sudah clear/bersih.`, 
          'success'
        );
      }

      toast.success('Pengembalian APD berhasil divalidasi!');
      setReturnModal({ isOpen: false, data: null });
      fetchLoans(); 
    } catch (error) {
      toast.error('Gagal: ' + error.message);
    }
  };

  const exportToExcel = () => {
    // Export semua data dari tab aktif yang terekam filter pencarian
    const dataToExport = activeTab === 'Aktif' ? activeLoansFiltered : historyLoansFiltered;
    if (dataToExport.length === 0) return toast.error(`Tidak ada data ${activeTab} untuk diekspor`);

    const headers = [
      "Tanggal Pinjam", "Tgl Kembali/Validasi", "Nama Peminjam", "NIP", 
      "Barang APD", "Jenis/Varian", "Jumlah Pinjam", "Tujuan Pinjam", "Status", "Kondisi Kembali"
    ];

    const rows = dataToExport.map(item => [
      `"${new Date(item.tanggal_pinjam).toLocaleString('id-ID')}"`,
      item.tanggal_kembali ? `"${new Date(item.tanggal_kembali).toLocaleString('id-ID')}"` : "-",
      `"${item.profiles?.nama || 'Tanpa Nama'}"`,
      `"${item.profiles?.nip || '-'}"`,
      `"${item.list_apd?.nama_apd}"`,
      `"${item.list_apd?.jenis_apd || '-'}"`,
      item.jumlah_pinjam,
      `"${(item.keterangan || '').replace(/"/g, '""')}"`,
      `"${item.status}"`,
      `"${(item.kondisi_kembali || '-').replace(/"/g, '""')}"`
    ]);

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map(e => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.href = encodedUri;
    link.download = `Sirkulasi_APD_${activeTab}_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    toast.success("File Excel berhasil diunduh!");
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6 animate-in fade-in duration-300 pb-10 relative print:m-0 print:p-0 print:w-full print:max-w-full">
      
      {/* PENGATURAN KERTAS UNTUK PDF */}
      <style type="text/css" media="print">
        {`
          @page { size: landscape; margin: 15mm; }
          body { -webkit-print-color-adjust: exact; print-color-adjust: exact; background-color: white !important; }
        `}
      </style>

      {/* HEADER CETAK (Hanya Muncul di PDF) */}
      <div className="hidden print:block text-center border-b-[3px] border-black pb-5 mb-8">
        <h1 className="text-2xl font-black uppercase tracking-widest text-black">Laporan Sirkulasi APD - {activeTab}</h1>
        <p className="text-sm mt-2 text-black">Periode Cetak: {new Date().toLocaleString('id-ID', {day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit'}).replace(/\./g, '.')}</p>
      </div>

      {/* HEADER WEB */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-3xl border border-gray-100 shadow-sm print:hidden">
        <div>
          <h2 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
            <PackageCheck className="text-blue-600" /> Kontrol Sirkulasi APD
          </h2>
          <p className="text-sm text-gray-500 mt-1">Pantau peminjaman dan validasi pengembalian APD.</p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto">
          {/* Kolom Pencarian */}
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
            <input 
              type="text" placeholder="Cari Peminjam / APD..." 
              value={searchTerm} 
              onChange={(e) => setSearchTerm(e.target.value)} 
              className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-gray-200 outline-none text-xs focus:ring-2 focus:ring-blue-500 transition-all bg-white" 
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

      {/* --- KOTAK UTAMA (TABS + KONTEN) --- */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden flex flex-col print:border-none print:shadow-none print:rounded-none">
        
        {/* TABS (DIBUAT FULL WIDTH) - Sembunyi saat print */}
        <div className="flex border-b border-gray-100 p-2 gap-2 bg-gray-50/50 print:hidden">
          <button 
            onClick={() => setActiveTab('Aktif')}
            className={`flex-1 flex justify-center items-center gap-2 py-3 rounded-xl font-bold text-sm transition-all ${
              activeTab === 'Aktif' ? 'bg-white text-blue-600 shadow-sm border border-gray-100' : 'text-gray-500 hover:bg-gray-100 hover:text-gray-700'
            }`}
          >
            <Clock size={18} /> Sirkulasi Aktif
            {activeTab === 'Aktif' && <span className="bg-blue-100 text-blue-700 px-2 py-0.5 rounded text-[10px] ml-1">{activeLoansFiltered.length}</span>}
          </button>
          <button 
            onClick={() => setActiveTab('Riwayat')}
            className={`flex-1 flex justify-center items-center gap-2 py-3 rounded-xl font-bold text-sm transition-all ${
              activeTab === 'Riwayat' ? 'bg-white text-green-600 shadow-sm border border-gray-100' : 'text-gray-500 hover:bg-gray-100 hover:text-gray-700'
            }`}
          >
            <History size={18} /> Riwayat Selesai
          </button>
        </div>

        {/* --- KONTEN TAB AKTIF --- */}
        {activeTab === 'Aktif' && (
          <div className="overflow-x-auto pb-4 print:overflow-visible">
            <table className="w-full text-left text-sm print:text-[11px]">
              <thead className="bg-white text-gray-400 uppercase text-[10px] font-bold tracking-wider border-b border-gray-100 print:bg-white print:text-black print:border-black print:border-b-[1.5px]">
                <tr>
                  <th className="px-6 py-5 print:px-2 print:py-4">Tgl Peminjaman & Peminjam</th>
                  <th className="px-6 py-5 min-w-[200px] print:px-2 print:py-4">Barang APD & Tujuan</th>
                  <th className="px-6 py-5 text-center print:px-2 print:py-4">Status Peminjaman</th>
                  <th className="px-6 py-5 text-center print:hidden">Aksi / Tindak Lanjut</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50 print:divide-gray-300">
                {loading ? (
                  <tr><td colSpan="4" className="px-6 py-10 text-center animate-pulse text-blue-500 font-bold">Memuat data sirkulasi aktif...</td></tr>
                ) : currentItems.length === 0 ? (
                  <tr><td colSpan="4" className="px-6 py-16 text-center text-gray-400 font-medium">Tidak ada sirkulasi peminjaman yang aktif saat ini.</td></tr>
                ) : (
                  currentItems.map((item) => (
                    <tr key={item.id} className="hover:bg-blue-50/20 transition-colors bg-white print:break-inside-avoid print:border-b print:border-gray-200">
                      <td className="px-6 py-5 align-top whitespace-nowrap print:px-2 print:py-5">
                        <div className="print:hidden flex flex-col gap-2.5">
                          <div className="flex items-center gap-1.5 text-gray-500 text-[11px] font-bold bg-gray-50 w-fit px-2.5 py-1.5 rounded-lg border border-gray-100">
                            <Calendar size={12} className="text-gray-400" />
                            {new Date(item.tanggal_pinjam).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}
                          </div>
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 shrink-0">
                              <User size={14} />
                            </div>
                            <div>
                              <p className="font-bold text-gray-800 text-xs">{item.profiles?.nama}</p>
                              <p className="text-[9px] text-gray-400 uppercase tracking-wider font-bold mt-0.5">{item.profiles?.nip}</p>
                            </div>
                          </div>
                        </div>
                        <div className="hidden print:flex flex-col gap-3">
                          <p className="font-bold text-black text-xs">{new Date(item.tanggal_pinjam).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' }).replace(/\./g, '.')}</p>
                          <p className="font-bold text-black text-xs">{item.profiles?.nama}</p>
                        </div>
                      </td>
                      <td className="px-6 py-5 align-top print:px-2 print:py-5">
                        <p className="font-bold text-gray-800 text-sm print:text-black">
                          {item.list_apd?.nama_apd} <span className="text-blue-600 ml-1 font-black print:text-black">x{item.jumlah_pinjam}</span>
                        </p>
                        <p className="text-[10px] text-gray-400 uppercase mt-0.5 mb-2 font-bold tracking-wider print:text-gray-600">{item.list_apd?.jenis_apd || '-'}</p>
                        <p className="text-xs text-gray-600 line-clamp-2 print:text-black print:line-clamp-none" title={item.keterangan}>Tujuan: {item.keterangan}</p>
                      </td>
                      <td className="px-6 py-5 align-top text-center print:px-2 print:py-5">
                        <span className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-[10px] font-bold uppercase tracking-wider border whitespace-nowrap print:bg-transparent print:border-black print:text-black ${
                          item.status === 'Menunggu Validasi' ? 'text-indigo-700 bg-indigo-50 border-indigo-200' : 'text-yellow-700 bg-yellow-50 border-yellow-200'
                        }`}>
                          {item.status === 'Menunggu Validasi' ? <ShieldAlert size={14} className="print:hidden"/> : <Clock size={14} className="print:hidden"/>} 
                          {item.status}
                        </span>
                      </td>
                      <td className="px-6 py-5 align-top text-center print:hidden">
                        {item.status === 'Menunggu Validasi' ? (
                          <button 
                            onClick={() => openReturnModal(item)}
                            className="inline-flex items-center justify-center p-2.5 bg-indigo-50 text-indigo-600 rounded-xl hover:bg-indigo-600 hover:text-white transition-all mt-1 shadow-sm border border-indigo-100 hover:border-indigo-600" 
                            title="Lakukan Validasi"
                          >
                            <CheckCircle2 size={18} />
                          </button>
                        ) : (
                          <span className="text-[10px] font-bold text-gray-400 mt-2 block">Belum Dikembalikan</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* --- KONTEN TAB RIWAYAT --- */}
        {activeTab === 'Riwayat' && (
          <div className="overflow-x-auto pb-4 print:overflow-visible">
            <table className="w-full text-left text-sm print:text-[11px]">
              <thead className="bg-white text-gray-400 uppercase text-[10px] font-bold tracking-wider border-b border-gray-100 print:bg-white print:text-black print:border-black print:border-b-[1.5px]">
                <tr>
                  <th className="px-6 py-5 border-b border-gray-100 print:px-2 print:py-4">Waktu & Peminjam</th>
                  <th className="px-6 py-5 border-b border-gray-100 min-w-[200px] print:px-2 print:py-4">APD & Tujuan</th>
                  <th className="px-6 py-5 border-b border-gray-100 print:px-2 print:py-4">Rincian Validasi Pengembalian</th>
                  <th className="px-6 py-5 border-b border-gray-100 text-center print:px-2 print:py-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50 print:divide-gray-300">
                {loading ? (
                  <tr><td colSpan="4" className="px-6 py-10 text-center animate-pulse text-green-500 font-bold">Memuat riwayat...</td></tr>
                ) : currentItems.length === 0 ? (
                  <tr><td colSpan="4" className="px-6 py-16 text-center text-gray-400 font-medium">Belum ada riwayat pengembalian APD.</td></tr>
                ) : (
                  currentItems.map((item) => (
                    <tr key={item.id} className="hover:bg-green-50/20 transition-colors bg-white print:break-inside-avoid print:border-b print:border-gray-200">
                      <td className="px-6 py-5 align-top whitespace-nowrap print:px-2 print:py-5">
                        <div className="print:hidden flex flex-col gap-2.5">
                          <div className="flex items-center gap-1.5 text-gray-500 text-[11px] font-bold bg-gray-50 w-fit px-2.5 py-1.5 rounded-lg border border-gray-100">
                            <Calendar size={12} className="text-gray-400" />
                            {new Date(item.tanggal_kembali).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}
                          </div>
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-green-50 border border-green-100 flex items-center justify-center text-green-600 shrink-0">
                              <User size={14} />
                            </div>
                            <div>
                              <p className="font-bold text-gray-800 text-xs">{item.profiles?.nama}</p>
                              <p className="text-[9px] text-gray-400 uppercase tracking-wider font-bold mt-0.5">{item.profiles?.nip}</p>
                            </div>
                          </div>
                        </div>
                        <div className="hidden print:flex flex-col gap-3">
                          <p className="font-bold text-black text-xs">{new Date(item.tanggal_kembali).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' }).replace(/\./g, '.')}</p>
                          <p className="font-bold text-black text-xs">{item.profiles?.nama}</p>
                        </div>
                      </td>
                      <td className="px-6 py-5 align-top print:px-2 print:py-5">
                        <p className="font-bold text-gray-800 text-sm print:text-black">
                          {item.list_apd?.nama_apd} <span className="text-green-600 ml-1 font-black print:text-black">x{item.jumlah_pinjam}</span>
                        </p>
                        <p className="text-[10px] text-gray-400 uppercase mt-0.5 mb-2 font-bold tracking-wider print:text-gray-600">{item.list_apd?.jenis_apd || '-'}</p>
                        <p className="text-xs text-gray-600 line-clamp-2 print:text-black print:line-clamp-none" title={item.keterangan}>Tujuan: {item.keterangan}</p>
                      </td>
                      <td className="px-6 py-5 align-top print:px-2 print:py-5">
                        <div className="bg-green-50 text-green-800 text-xs p-3 rounded-xl border border-green-100 font-medium whitespace-pre-line print:bg-transparent print:border-gray-300 print:text-black">
                          {item.kondisi_kembali}
                        </div>
                      </td>
                      <td className="px-6 py-5 align-top text-center print:px-2 print:py-5">
                        <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-[10px] font-bold uppercase tracking-wider border bg-green-50 text-green-700 border-green-200 print:bg-transparent print:border-black print:text-black">
                          <CheckCircle2 size={14} className="print:hidden"/> Selesai
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* --- FOOTER PAGINATION --- */}
        {!loading && activeDataToPaginate.length > 0 && (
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

      {/* MODAL VALIDASI SUPERVISOR (Sembunyi saat print) */}
      {returnModal.isOpen && returnModal.data && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 print:hidden">
          <div className="bg-white p-6 rounded-3xl shadow-2xl max-w-sm w-full border border-gray-100 animate-in zoom-in-95">
             <div className="flex justify-between items-center mb-5">
                <div>
                  <h3 className="font-bold text-gray-800">Validasi Fisik</h3>
                  <p className="text-[10px] text-gray-400 font-bold uppercase">Laporan dari: {returnModal.data.profiles?.nama}</p>
                </div>
                <button onClick={() => setReturnModal({ isOpen: false, data: null })} className="text-gray-400 hover:bg-red-50 p-1 rounded-full"><X size={20}/></button>
             </div>

             <div className="space-y-4 mb-6">
                <InputNumber label="Kondisi Baik (Masuk Gudang)" value={returnForm.baik} onChange={(val) => setReturnForm({...returnForm, baik: val})} color="green" />
                <InputNumber label="Kondisi Rusak / Robek" value={returnForm.rusak} onChange={(val) => setReturnForm({...returnForm, rusak: val})} color="orange" />
                <InputNumber label="Jumlah Hilang" value={returnForm.hilang} onChange={(val) => setReturnForm({...returnForm, hilang: val})} color="red" />
             </div>

             <div className="bg-amber-50 p-3 rounded-xl border border-amber-100 mb-6 flex items-start gap-2">
                <Info size={14} className="text-amber-500 shrink-0 mt-0.5" />
                <p className="text-[10px] text-amber-700 leading-relaxed font-medium">
                  Angka di atas adalah hasil input pekerja. Anda berhak mengubah angka tersebut jika saat dicek fisiknya tidak sesuai.
                </p>
             </div>

             <button 
               onClick={handleReturnProcess}
               className="w-full bg-blue-600 text-white py-4 rounded-2xl font-bold hover:bg-blue-700 transition-all shadow-lg shadow-blue-200"
             >
               Approve Validasi
             </button>
          </div>
        </div>
      )}
    </div>
  );
}

function InputNumber({ label, value, onChange, color }) {
  const colors = {
    green: "focus:ring-green-500 border-green-100 bg-green-50/30 text-green-700",
    orange: "focus:ring-orange-500 border-orange-100 bg-orange-50/30 text-orange-700",
    red: "focus:ring-red-500 border-red-100 bg-red-50/30 text-red-700"
  };

  return (
    <div>
      <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider ml-1">{label}</label>
      <input 
        type="number" min="0" value={value} onChange={(e) => onChange(e.target.value)}
        className={`w-full mt-1 p-3 rounded-xl border outline-none font-bold text-sm transition-all focus:ring-2 ${colors[color]}`}
      />
    </div>
  );
}