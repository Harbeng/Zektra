import { useState, useEffect, useRef } from 'react';
import { supabase } from '../../config/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import { uploadFile } from '../../utils/uploadHelper';
import toast from 'react-hot-toast';
import { FileText, Upload, Calendar, FileCheck, Info, Download, CheckCircle2, XCircle, Clock, X, Loader2, Search, FileSpreadsheet, Printer, ChevronDown, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { logActivity } from '../../utils/logHelper';
// --- INJEKSI NOTIFIKASI ---
import { notifySupervisors } from '../../utils/notificationHelper';

export default function DokumenK3() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [dokumenList, setDokumenList] = useState([]);
  const [isFetching, setIsFetching] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  
  const [waktu, setWaktu] = useState('');
  const [files, setFiles] = useState({ doc1: null, doc2: null, doc3: null, doc4: null });

  // --- STATE UNTUK MODAL UPLOAD BARU ---
  const [showAddModal, setShowAddModal] = useState(false);

  // State & Ref untuk Dropdown Export
  const [showExportMenu, setShowExportMenu] = useState(false);
  const exportMenuRef = useRef(null);

  // State untuk Modal Re-Upload
  const [reuploadModal, setReuploadModal] = useState({ isOpen: false, id: null, docField: '', statusField: '', title: '' });
  const [reuploadFile, setReuploadFile] = useState(null);
  const [isReuploading, setIsReuploading] = useState(false);

  // --- STATE UNTUK PAGINATION ---
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10); // Default tampil 10 data

  const fetchDokumen = async () => {
    setIsFetching(true);
    try {
      const { data, error } = await supabase
        .from('dokumen_k3')
        .select('*')
        .eq('user_id', user.id) 
        .order('waktu', { ascending: false });
        
      if (error) throw error;
      setDokumenList(data || []);
    } catch (error) {
      console.error(error);
      toast.error('Gagal memuat riwayat dokumen');
    } finally {
      setIsFetching(false);
    }
  };

  useEffect(() => { 
    if (user?.id) fetchDokumen(); 

    // Deteksi klik di luar dropdown untuk menutup menu export
    const handleClickOutside = (event) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(event.target)) {
        setShowExportMenu(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [user]);

  // Reset pagination ke halaman 1 jika limit diubah
  useEffect(() => {
    setCurrentPage(1);
  }, [itemsPerPage]);

  // --- LOGIKA FILTER PENCARIAN ---
  const filteredData = dokumenList.filter(item => {
     return item.waktu?.includes(searchTerm);
  });

  // --- LOGIKA PAGINATION ---
  const totalPages = Math.ceil(filteredData.length / itemsPerPage);
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentItems = filteredData.slice(indexOfFirstItem, indexOfLastItem);

  const paginateNext = () => { if (currentPage < totalPages) setCurrentPage(currentPage + 1); };
  const paginatePrev = () => { if (currentPage > 1) setCurrentPage(currentPage - 1); };


  const handleFileChange = (e, key) => setFiles({ ...files, [key]: e.target.files[0] });

  // --- HANDLER UPLOAD BARU ---
  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      const uploadTasks = [
        files.doc1 ? uploadFile(files.doc1, 'dokumen-k3/ibbpr') : Promise.resolve(null),
        files.doc2 ? uploadFile(files.doc2, 'dokumen-k3/sop') : Promise.resolve(null),
        files.doc3 ? uploadFile(files.doc3, 'dokumen-k3/k3') : Promise.resolve(null),
        files.doc4 ? uploadFile(files.doc4, 'dokumen-k3/pengawas') : Promise.resolve(null),
      ];

      const [url1, url2, url3, url4] = await Promise.all(uploadTasks);

      const { error } = await supabase.from('dokumen_k3').insert([{
        user_id: user.id,
        waktu: waktu ? new Date(waktu).toISOString() : new Date().toISOString(),
        url_ibbpr: url1, 
        url_sop_ik: url2, 
        url_sertifikat_pengawas_k3: url3, 
        url_sertifikat_pengawas_pekerjaan: url4
      }]);

      if (error) throw error;

      await logActivity(
        user.id, 'CREATE', 'Manajemen Dokumen K3', 'Berhasil mengunggah bundel dokumen K3 baru untuk review.'
      );

      // --- EKSEKUSI NOTIFIKASI KE SUPERVISOR ---
      notifySupervisors(
        '📝 Dokumen K3 Baru', 
        `Pekerja Lapangan ${user.user_metadata?.nama || 'Umum'} telah mengunggah bundel dokumen IBBPR/SOP baru. Menunggu review Anda.`, 
        'info'
      );

      toast.success('Seluruh dokumen K3 berhasil diunggah!');
      setWaktu(''); 
      setFiles({ doc1: null, doc2: null, doc3: null, doc4: null }); 
      setShowAddModal(false); // Tutup modal setelah berhasil
      fetchDokumen(); 
    } catch (error) {
      toast.error('Gagal mengunggah: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  // --- HANDLER RE-UPLOAD DOKUMEN YANG DITOLAK ---
  const openReuploadModal = (id, docField, statusField, title) => {
    setReuploadModal({ isOpen: true, id, docField, statusField, title });
    setReuploadFile(null);
  };

  const closeReuploadModal = () => {
    setReuploadModal({ isOpen: false, id: null, docField: '', statusField: '', title: '' });
    setReuploadFile(null);
  };

  const handleReuploadSubmit = async (e) => {
    e.preventDefault();
    if (!reuploadFile) return toast.error("Silakan pilih file terlebih dahulu");
    
    setIsReuploading(true);
    try {
      let folderPath = 'dokumen-k3/lainnya';
      if (reuploadModal.docField === 'url_ibbpr') folderPath = 'dokumen-k3/ibbpr';
      if (reuploadModal.docField === 'url_sop_ik') folderPath = 'dokumen-k3/sop';
      if (reuploadModal.docField === 'url_sertifikat_pengawas_k3') folderPath = 'dokumen-k3/k3';
      if (reuploadModal.docField === 'url_sertifikat_pengawas_pekerjaan') folderPath = 'dokumen-k3/pengawas';

      const newUrl = await uploadFile(reuploadFile, folderPath);

      const { error } = await supabase
        .from('dokumen_k3')
        .update({ 
          [reuploadModal.docField]: newUrl,
          [reuploadModal.statusField]: 'Menunggu' 
        })
        .eq('id', reuploadModal.id);

      if (error) throw error;

      await logActivity(
        user.id, 'UPDATE', 'Manajemen Dokumen K3', `Mengunggah revisi perbaikan untuk dokumen: ${reuploadModal.title}`
      );

      // --- EKSEKUSI NOTIFIKASI KE SUPERVISOR (KASUS REVISI) ---
      notifySupervisors(
        '🔄 Revisi Dokumen K3', 
        `Pekerja Lapangan ${user.user_metadata?.nama || 'Umum'} telah mengunggah perbaikan untuk dokumen ${reuploadModal.title}. Menunggu review ulang Anda.`, 
        'info'
      );

      toast.success(`${reuploadModal.title} berhasil diunggah ulang!`);
      closeReuploadModal();
      fetchDokumen(); 
    } catch (error) {
      toast.error("Gagal mengunggah ulang: " + error.message);
    } finally {
      setIsReuploading(false);
    }
  };

  const exportToExcel = () => {
    if (filteredData.length === 0) return toast.error("Tidak ada data untuk diekspor");

    const headers = [
      "Waktu Pengiriman", "Status IBBPR", "Link File IBBPR",
      "Status SOP/IK", "Link File SOP/IK",
      "Status Sertifikat K3", "Link File Sertifikat K3",
      "Status Sertifikat Pengawas", "Link File Sertifikat Pengawas"
    ];

    const rows = filteredData.map(item => [
      `"${new Date(item.waktu).toLocaleString('id-ID')}"`,
      `"${item.status_ibbpr || 'Menunggu'}"`,
      `"${item.url_ibbpr || '-'}"`,
      `"${item.status_sop_ik || 'Menunggu'}"`,
      `"${item.url_sop_ik || '-'}"`,
      `"${item.status_sertifikat_pengawas_k3 || 'Menunggu'}"`,
      `"${item.url_sertifikat_pengawas_k3 || '-'}"`,
      `"${item.status_sertifikat_pengawas_pekerjaan || 'Menunggu'}"`,
      `"${item.url_sertifikat_pengawas_pekerjaan || '-'}"`
    ]);

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map(e => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.href = encodedUri;
    link.download = `Riwayat_Dokumen_K3_Saya_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    toast.success("File Excel berhasil diunduh!");
  };

  return (
    <div className="max-w-[90rem] mx-auto space-y-6 pb-20 relative animate-in fade-in duration-300 print:m-0 print:p-0 print:w-full print:max-w-full">
      
      {/* PENGATURAN KERTAS UNTUK PDF */}
      <style type="text/css" media="print">
        {`
          @page { size: landscape; margin: 15mm; }
          body { -webkit-print-color-adjust: exact; print-color-adjust: exact; background-color: white !important; }
        `}
      </style>

      {/* HEADER CETAK (Hanya Muncul di PDF) */}
      <div className="hidden print:block text-center border-b-[3px] border-black pb-5 mb-8">
        <h1 className="text-2xl font-black uppercase tracking-widest text-black">Riwayat Dokumen K3 Saya</h1>
        <p className="text-sm mt-2 text-black">Periode Cetak: {new Date().toLocaleString('id-ID', {day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit'}).replace(/\./g, '.')}</p>
      </div>

      {/* HEADER WEB & INFO (Sembunyi saat print) */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 print:hidden">
        <div>
          <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
            <FileText className="text-blue-600" /> Manajemen Dokumen K3
          </h1>
          <p className="text-sm text-gray-500">Unggah berkas kelengkapan K3 Anda dan pantau status persetujuannya</p>
        </div>
      </div>

      <div className="bg-blue-50 border border-blue-100 rounded-3xl p-5 flex gap-4 items-start shadow-sm print:hidden">
        <div className="p-2.5 bg-blue-600 rounded-xl text-white shadow-md">
          <Info size={24} />
        </div>
        <div className="w-full">
          <h3 className="font-bold text-blue-900 mb-2">Panduan Kode Dokumen:</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white px-3 py-2 rounded-lg border border-blue-100 shadow-sm text-xs"><span className="font-black text-blue-600 mr-1">D1:</span> IBBPR</div>
            <div className="bg-white px-3 py-2 rounded-lg border border-blue-100 shadow-sm text-xs"><span className="font-black text-blue-600 mr-1">D2:</span> SOP/IK</div>
            <div className="bg-white px-3 py-2 rounded-lg border border-blue-100 shadow-sm text-xs"><span className="font-black text-blue-600 mr-1">D3:</span> Sertifikat K3 / AK3U</div>
            <div className="bg-white px-3 py-2 rounded-lg border border-blue-100 shadow-sm text-xs"><span className="font-black text-blue-600 mr-1">D4:</span> Sert. Pengawas Pekerjaan</div>
          </div>
        </div>
      </div>

      {/* TABEL DATA KESELURUHAN (1 KOLOM PENUH) */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden flex flex-col print:border-none print:shadow-none print:rounded-none">
        
        {/* HEADER TABEL + ACTION BAR */}
        <div className="p-6 border-b border-gray-100 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-gray-50/50 print:hidden">
          <h2 className="font-bold text-gray-800 text-lg">Riwayat & Status Persetujuan Anda</h2>
          
          <div className="flex flex-col sm:flex-row gap-3">
            {/* Tombol Buka Modal Upload Baru */}
            <button 
              type="button" 
              onClick={() => setShowAddModal(true)}
              className="flex items-center justify-center gap-2 px-5 py-2.5 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700 transition-all shadow-md shadow-blue-200 text-xs whitespace-nowrap"
            >
              <Plus size={16} /> Upload Laporan Baru
            </button>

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
        
        <div className="overflow-x-auto pb-4 flex-1">
          <table className="w-full text-left text-sm print:text-[11px]">
            <thead className="bg-white text-gray-400 uppercase text-[10px] font-bold tracking-wider border-b border-gray-100 print:bg-white print:text-black print:border-black print:border-b-[1.5px]">
              <tr>
                <th className="px-6 py-5 print:px-2 print:py-4">Waktu Laporan</th>
                <th className="px-3 py-5 text-center print:px-2 print:py-4">D1: IBBPR</th>
                <th className="px-3 py-5 text-center print:px-2 print:py-4">D2: SOP / IK</th>
                <th className="px-3 py-5 text-center print:px-2 print:py-4">D3: Sert. K3</th>
                <th className="px-3 py-5 text-center print:px-2 print:py-4">D4: Pengawas</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50 bg-gray-50/10 print:divide-gray-300">
              {isFetching ? (
                <tr><td colSpan="5" className="px-6 py-16 text-center animate-pulse text-blue-500 font-bold">Memuat riwayat Anda...</td></tr>
              ) : currentItems.length === 0 ? (
                <tr><td colSpan="5" className="px-6 py-16 text-center text-gray-400 font-medium">Belum ada riwayat dokumen yang diunggah.</td></tr>
              ) : (
                currentItems.map((item) => (
                  <tr key={item.id} className="hover:bg-blue-50/20 transition-colors print:break-inside-avoid print:border-b print:border-gray-200">
                    <td className="px-6 py-5 text-gray-600 font-medium whitespace-nowrap align-top print:px-2 print:py-5">
                      <div className="print:hidden flex items-center gap-2 bg-white border border-gray-200 px-3 py-1.5 rounded-lg w-fit shadow-sm">
                        <Calendar size={14} className="text-blue-500" />
                        <span className="text-xs font-bold text-gray-700">
                          {new Date(item.waktu).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}
                        </span>
                      </div>
                      <div className="hidden print:block">
                        <p className="font-bold text-black text-xs">{new Date(item.waktu).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' }).replace(/\./g, '.')}</p>
                      </div>
                    </td>
                    <td className="px-3 py-5 align-top print:px-2 print:py-5">
                      <StatusBadge 
                        url={item.url_ibbpr} status={item.status_ibbpr} 
                        onReupload={() => openReuploadModal(item.id, 'url_ibbpr', 'status_ibbpr', 'D1 (IBBPR)')} 
                      />
                    </td>
                    <td className="px-3 py-5 align-top print:px-2 print:py-5">
                      <StatusBadge 
                        url={item.url_sop_ik} status={item.status_sop_ik} 
                        onReupload={() => openReuploadModal(item.id, 'url_sop_ik', 'status_sop_ik', 'D2 (SOP/IK)')} 
                      />
                    </td>
                    <td className="px-3 py-5 align-top print:px-2 print:py-5">
                      <StatusBadge 
                        url={item.url_sertifikat_pengawas_k3} status={item.status_sertifikat_pengawas_k3} 
                        onReupload={() => openReuploadModal(item.id, 'url_sertifikat_pengawas_k3', 'status_sertifikat_pengawas_k3', 'D3 (Sertifikat K3)')} 
                      />
                    </td>
                    <td className="px-3 py-5 align-top print:px-2 print:py-5">
                      <StatusBadge 
                        url={item.url_sertifikat_pengawas_pekerjaan} status={item.status_sertifikat_pengawas_pekerjaan} 
                        onReupload={() => openReuploadModal(item.id, 'url_sertifikat_pengawas_pekerjaan', 'status_sertifikat_pengawas_pekerjaan', 'D4 (Sert. Pengawas)')} 
                      />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* --- FOOTER PAGINATION --- */}
        {!isFetching && dokumenList.length > 0 && (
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

      {/* --- MODAL UPLOAD BARU --- */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm animate-in fade-in duration-200 print:hidden p-4">
          <div className="bg-white p-6 rounded-3xl shadow-2xl max-w-lg w-full border border-gray-100 flex flex-col max-h-[90vh]">
            <div className="flex justify-between items-center mb-5 border-b pb-3">
              <h2 className="text-lg font-bold text-gray-800 flex items-center gap-2">
                <Upload className="text-blue-500" size={20} /> Form Upload Laporan Baru
              </h2>
              <button onClick={() => setShowAddModal(false)} className="text-gray-400 hover:text-red-500 transition-colors p-1 bg-gray-50 rounded-full">
                <X size={18} />
              </button>
            </div>

            <div className="overflow-y-auto pr-1">
              <form onSubmit={handleSubmit} className="space-y-5">
                <div>
                  <label className="text-xs font-bold text-gray-500 uppercase tracking-wider ml-1">Waktu Pelaksanaan</label>
                  <div className="relative mt-1.5">
                    <Calendar className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                    <input type="datetime-local" required value={waktu} onChange={(e) => setWaktu(e.target.value)} className="w-full pl-10 pr-4 py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 outline-none text-sm transition-all bg-gray-50 focus:bg-white"/>
                  </div>
                </div>

                <div className="space-y-4 pt-2 border-t border-gray-100">
                  <FileUploadBox label="D1 (IBBPR)" onChange={(e) => handleFileChange(e, 'doc1')} />
                  <FileUploadBox label="D2 (SOP / IK)" onChange={(e) => handleFileChange(e, 'doc2')} />
                  <FileUploadBox label="D3 (Sertifikat Pengawas K3)" onChange={(e) => handleFileChange(e, 'doc3')} />
                  <FileUploadBox label="D4 (Sertifikat Pengawas Pekerjaan)" onChange={(e) => handleFileChange(e, 'doc4')} />
                </div>

                <button type="submit" disabled={loading} className="w-full bg-blue-600 text-white py-3.5 rounded-xl font-bold hover:bg-blue-700 transition-all shadow-lg shadow-blue-200 flex items-center justify-center gap-2 mt-4 disabled:bg-blue-400">
                  {loading ? <><Loader2 size={20} className="animate-spin"/> Mengunggah...</> : <><FileCheck size={20} /> Kirim Dokumen</>}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* --- MODAL RE-UPLOAD REVISI --- */}
      {reuploadModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm animate-in fade-in duration-200 print:hidden p-4">
          <div className="bg-white p-6 rounded-3xl shadow-2xl max-w-sm w-full border border-gray-100">
            <div className="flex justify-between items-center mb-5 border-b pb-3">
              <h3 className="text-lg font-bold text-gray-800 flex items-center gap-2">
                <Upload size={18} className="text-red-500" /> Upload Ulang Perbaikan
              </h3>
              <button onClick={closeReuploadModal} className="text-gray-400 hover:text-red-500 transition-colors p-1 bg-gray-50 rounded-full">
                <X size={18} />
              </button>
            </div>
            
            <form onSubmit={handleReuploadSubmit} className="space-y-4">
              <div className="bg-red-50 p-3 rounded-xl border border-red-100 mb-4 text-xs text-red-700 font-medium">
                Silakan unggah dokumen perbaikan untuk <span className="font-bold">{reuploadModal.title}</span>. Status dokumen akan kembali menjadi "Menunggu" setelah berhasil.
              </div>

              <div>
                <label className="text-[11px] font-bold text-gray-500 uppercase ml-1">Pilih File Baru</label>
                <input 
                  type="file" required 
                  onChange={(e) => setReuploadFile(e.target.files[0])}
                  className="w-full mt-1.5 text-xs text-gray-500 file:mr-4 file:py-2.5 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-red-100 file:text-red-700 hover:file:bg-red-200 cursor-pointer border border-gray-200 rounded-xl p-1.5 transition-colors bg-gray-50 focus:bg-white focus:border-red-500 outline-none"
                />
              </div>

              <div className="pt-3 flex gap-2">
                <button type="button" onClick={closeReuploadModal} className="flex-1 py-2.5 rounded-xl font-bold text-gray-600 bg-gray-100 hover:bg-gray-200 transition-colors text-sm">
                  Batal
                </button>
                <button type="submit" disabled={isReuploading} className="flex-1 py-2.5 rounded-xl font-bold text-white bg-red-600 hover:bg-red-700 transition-colors shadow-md flex items-center justify-center gap-2 text-sm disabled:bg-red-400">
                  {isReuploading ? <Loader2 size={16} className="animate-spin" /> : 'Kirim Revisi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}

function FileUploadBox({ label, onChange }) {
  return (
    <div className="space-y-1.5">
      <label className="text-[11px] font-bold text-gray-600 ml-1">{label}</label>
      <input 
        type="file" required onChange={onChange}
        className="w-full text-xs text-gray-500 file:mr-4 file:py-2.5 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-blue-100 file:text-blue-700 hover:file:bg-blue-200 cursor-pointer border border-gray-200 rounded-xl p-1.5 transition-colors bg-gray-50 focus:bg-white focus:border-blue-500 outline-none"
      />
    </div>
  );
}

function StatusBadge({ url, status, onReupload }) {
  if (!url) return <div className="text-center text-gray-300 text-xs font-medium py-2">- Kosong -</div>;

  const currentStatus = status || 'Menunggu';
  
  const config = {
    'Menunggu': { icon: <Clock size={12} className="print:hidden" />, bg: 'bg-yellow-50', text: 'text-yellow-700', border: 'border-yellow-200' },
    'Disetujui': { icon: <CheckCircle2 size={12} className="print:hidden"/>, bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200' },
    'Ditolak': { icon: <XCircle size={12} className="print:hidden"/>, bg: 'bg-rose-50', text: 'text-rose-700', border: 'border-rose-200' }
  };

  const style = config[currentStatus];

  return (
    <div className="flex flex-col items-center gap-2 w-full max-w-[120px] mx-auto">
      <a 
        href={url} target="_blank" rel="noreferrer" 
        className="print:hidden inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-white border border-gray-200 text-blue-600 rounded-xl hover:bg-blue-50 transition-colors text-[11px] font-bold shadow-sm w-full group"
      >
        <Download size={14} className="group-hover:-translate-y-0.5 transition-transform" /> Buka File
      </a>
      
      <div className="flex flex-col w-full gap-1.5">
        <span className={`inline-flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg border w-full text-[10px] font-bold uppercase tracking-wider shadow-sm print:bg-transparent print:border-black print:text-black ${style.bg} ${style.text} ${style.border}`}>
          {style.icon} {currentStatus}
        </span>
        
        {currentStatus === 'Ditolak' && (
          <button 
            onClick={onReupload}
            className="print:hidden mt-0.5 inline-flex items-center justify-center gap-1 w-full bg-red-100 hover:bg-red-200 text-red-700 border border-red-200 text-[10px] font-bold py-1.5 rounded-lg transition-colors"
          >
            <Upload size={12} /> Revisi File
          </button>
        )}
      </div>
    </div>
  );
}