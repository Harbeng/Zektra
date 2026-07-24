import { useState, useEffect, useRef } from 'react';
import { supabase } from '../../config/supabaseClient';
import { useAuth } from '../../context/AuthContext'; 
import toast from 'react-hot-toast';
import { FileText, Search, User, Download, Calendar, ChevronDown, Loader2, CheckCircle2, XCircle, Clock, Trash2, AlertTriangle, FileSpreadsheet, Printer, ChevronLeft, ChevronRight } from 'lucide-react';
import { logActivity } from '../../utils/logHelper';
// --- INJEKSI NOTIFIKASI ---
import { sendNotification } from '../../utils/notificationHelper';

export default function DokumenK3Supervisor() {
  const { user } = useAuth(); 
  const [loading, setLoading] = useState(true);
  const [dokumenList, setDokumenList] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  
  const [deleteId, setDeleteId] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // State & Ref untuk Dropdown Export
  const [showExportMenu, setShowExportMenu] = useState(false);
  const exportMenuRef = useRef(null);

  // --- STATE UNTUK PAGINATION ---
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10); // Default tampil 10 data

  const fetchDokumen = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('dokumen_k3')
        .select(`*, profiles (nama, nip)`)
        .order('waktu', { ascending: false });

      if (error) throw error;
      setDokumenList(data);
    } catch (error) {
      toast.error("Gagal mengambil data dokumen K3");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { 
    fetchDokumen(); 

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
  const filteredData = dokumenList.filter(item => 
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

  // --- HANDLER UBAH STATUS (APPROVE/REJECT) ---
  const handleUpdateStatus = async (id, fieldName, newStatus) => {
    const targetData = dokumenList.find(d => d.id === id);

    const { data, error } = await supabase
      .from('dokumen_k3')
      .update({ [fieldName]: newStatus })
      .eq('id', id)
      .select(); 

    if (error) throw error;
    if (!data || data.length === 0) {
      throw new Error("Akses ditolak oleh Database. Pastikan RLS di tabel dokumen_k3 sudah dimatikan.");
    }
    
    if (targetData) {
      const typeDoc = fieldName.replace('status_', '').toUpperCase();
      await logActivity(
        user.id, 'UPDATE', 'Persetujuan Dokumen K3', `Mengubah status dokumen ${typeDoc} milik ${targetData.profiles?.nama} menjadi: ${newStatus}`
      );

      // --- EKSEKUSI NOTIFIKASI BALASAN KE USER UMUM ---
      if (targetData.user_id) {
        if (newStatus === 'Disetujui') {
          sendNotification(
            targetData.user_id,
            '✅ Dokumen Disetujui', 
            `Dokumen ${typeDoc} Anda telah di-review dan disetujui oleh Supervisor.`, 
            'success'
          );
        } else if (newStatus === 'Ditolak') {
          sendNotification(
            targetData.user_id,
            '❌ Dokumen Ditolak', 
            `Dokumen ${typeDoc} Anda ditolak. Silakan cek menu Dokumen K3 dan lakukan revisi file.`, 
            'warning'
          );
        }
      }
    }

    toast.success(`Status berhasil diubah menjadi ${newStatus}`);
  };

  // --- HANDLER HAPUS DOKUMEN ---
  const executeDelete = async () => {
    if (!deleteId) return;
    setIsDeleting(true);

    const targetData = dokumenList.find(d => d.id === deleteId);

    try {
      const { error } = await supabase
        .from('dokumen_k3')
        .delete()
        .eq('id', deleteId);

      if (error) throw error;
      
      if (targetData) {
        await logActivity(
          user.id, 'DELETE', 'Review Dokumen K3', `Menghapus bundel pelaporan dokumen K3 milik ${targetData.profiles?.nama}`
        );

        // --- EKSEKUSI NOTIFIKASI PENGHAPUSAN (OPSIONAL) ---
        if (targetData.user_id) {
          sendNotification(
            targetData.user_id,
            '🗑️ Laporan Dihapus', 
            `Bundel laporan dokumen K3 Anda dihapus oleh Supervisor. Silakan hubungi Supervisor terkait jika ada kendala.`, 
            'warning'
          );
        }
      }

      toast.success('Data laporan dokumen berhasil dihapus!');
      fetchDokumen(); 
    } catch (error) {
      toast.error('Gagal menghapus dokumen: ' + error.message);
    } finally {
      setIsDeleting(false);
      setDeleteId(null);
    }
  };

  const exportToExcel = () => {
    // Export semua data filter, bukan hanya halaman aktif
    if (filteredData.length === 0) return toast.error("Tidak ada data untuk diekspor");

    const headers = [
      "Waktu Pengiriman", "Nama Pengirim", "NIP Pengirim", 
      "Status IBBPR", "Link File IBBPR",
      "Status SOP/IK", "Link File SOP/IK",
      "Status Sertifikat K3", "Link File Sertifikat K3",
      "Status Sertifikat Pengawas", "Link File Sertifikat Pengawas"
    ];

    const rows = filteredData.map(item => [
      `"${new Date(item.waktu).toLocaleString('id-ID')}"`,
      `"${item.profiles?.nama || 'Tanpa Nama'}"`,
      `"${item.profiles?.nip || '-'}"`,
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
    link.download = `Review_Dokumen_K3_${new Date().toISOString().split('T')[0]}.csv`;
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
        <h1 className="text-2xl font-black uppercase tracking-widest text-black">Laporan Status Review Dokumen K3</h1>
        <p className="text-sm mt-2 text-black">Periode Cetak: {new Date().toLocaleString('id-ID', {day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit'}).replace(/\./g, '.')}</p>
      </div>

      {/* HEADER WEB & FILTER (Sembunyi saat print) */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 print:hidden">
        <div>
          <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
            <FileText className="text-blue-600" /> Review Dokumen K3
          </h1>
          <p className="text-sm text-gray-500">Periksa kelengkapan, berikan persetujuan, atau hapus dokumen</p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto">
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
            <input 
              type="text" placeholder="Cari Nama Pengirim / NIP..." value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10 pr-4 py-2.5 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 outline-none w-full text-sm shadow-sm transition-all bg-white"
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

      {/* TABEL DATA */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-visible print:border-none print:shadow-none print:rounded-none flex flex-col">
        <div className="overflow-x-auto pb-4 print:pb-0 print:overflow-visible"> 
          <table className="w-full text-left text-sm print:text-xs">
            <thead className="bg-gray-50/80 text-gray-500 uppercase text-[10px] font-bold tracking-wider print:bg-white print:text-black print:border-b-[1.5px] print:border-black">
              <tr>
                <th className="px-6 py-5 border-b border-gray-100 rounded-tl-3xl print:px-2 print:py-4">Waktu & Pengirim</th>
                <th className="px-3 py-5 border-b border-gray-100 text-center print:px-2 print:py-4">D1: IBBPR</th>
                <th className="px-3 py-5 border-b border-gray-100 text-center print:px-2 print:py-4">D2: SOP / IK</th>
                <th className="px-3 py-5 border-b border-gray-100 text-center print:px-2 print:py-4">D3: Sertifikat K3</th>
                <th className="px-3 py-5 border-b border-gray-100 text-center print:px-2 print:py-4">D4: Sert. Pengawas</th>
                <th className="px-5 py-5 border-b border-gray-100 text-center rounded-tr-3xl print:hidden">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50 print:divide-gray-300">
              {loading ? (
                <tr><td colSpan="6" className="px-6 py-10 text-center animate-pulse text-blue-500 font-bold">Memuat dokumen...</td></tr>
              ) : currentItems.length === 0 ? (
                <tr><td colSpan="6" className="px-6 py-16 text-center text-gray-400 font-medium">Tidak ada dokumen yang ditemukan / Tidak ada hasil pencarian.</td></tr>
              ) : (
                currentItems.map((item) => (
                  <tr key={item.id} className="hover:bg-blue-50/20 transition-colors print:break-inside-avoid print:border-b print:border-gray-200">
                    <td className="px-6 py-5 whitespace-nowrap print:px-2 print:py-5 align-middle">
                      <div className="print:hidden flex flex-col gap-3">
                        <div className="flex items-center gap-1.5 text-gray-500 text-xs font-bold bg-gray-100/80 w-fit px-2.5 py-1.5 rounded-lg border border-gray-200">
                          <Calendar size={12} className="text-gray-500" />
                          {new Date(item.waktu).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}
                        </div>
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-full bg-blue-100 border border-blue-200 flex items-center justify-center text-blue-600 shrink-0">
                            <User size={18} />
                          </div>
                          <div>
                            <p className="font-bold text-gray-800 text-sm">{item.profiles?.nama || 'Tanpa Nama'}</p>
                            <p className="text-[10px] text-gray-500 uppercase tracking-wider font-bold mt-0.5">{item.profiles?.nip || '-'}</p>
                          </div>
                        </div>
                      </div>
                      {/* Tampilan Khusus Print */}
                      <div className="hidden print:flex flex-col gap-2">
                        <p className="font-bold text-black">{new Date(item.waktu).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' }).replace(/\./g, '.')}</p>
                        <p className="font-bold text-black">{item.profiles?.nama || 'Tanpa Nama'}</p>
                      </div>
                    </td>
                    
                    <td className="px-3 py-4 align-top print:align-middle"><ReviewCell url={item.url_ibbpr} status={item.status_ibbpr} onUpdate={(val) => handleUpdateStatus(item.id, 'status_ibbpr', val)} /></td>
                    <td className="px-3 py-4 align-top print:align-middle"><ReviewCell url={item.url_sop_ik} status={item.status_sop_ik} onUpdate={(val) => handleUpdateStatus(item.id, 'status_sop_ik', val)} /></td>
                    <td className="px-3 py-4 align-top print:align-middle"><ReviewCell url={item.url_sertifikat_pengawas_k3} status={item.status_sertifikat_pengawas_k3} onUpdate={(val) => handleUpdateStatus(item.id, 'status_sertifikat_pengawas_k3', val)} /></td>
                    <td className="px-3 py-4 align-top print:align-middle"><ReviewCell url={item.url_sertifikat_pengawas_pekerjaan} status={item.status_sertifikat_pengawas_pekerjaan} onUpdate={(val) => handleUpdateStatus(item.id, 'status_sertifikat_pengawas_pekerjaan', val)} /></td>
                    
                    <td className="px-5 py-4 align-middle text-center print:hidden">
                      <button 
                        onClick={() => setDeleteId(item.id)}
                        className="inline-flex items-center justify-center p-2.5 bg-red-50 text-red-500 rounded-xl hover:bg-red-500 hover:text-white hover:shadow-md hover:shadow-red-200 transition-all"
                        title="Hapus Dokumen"
                      >
                        <Trash2 size={18} />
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

      {/* --- MODAL KONFIRMASI HAPUS (Sembunyi saat print) --- */}
      {deleteId && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 backdrop-blur-sm animate-in fade-in duration-200 print:hidden">
          <div className="bg-white p-6 rounded-3xl shadow-2xl max-w-sm w-full mx-4 border border-gray-100">
            <div className="flex flex-col items-center text-center">
              <div className="w-16 h-16 bg-red-50 text-red-500 rounded-full flex items-center justify-center mb-4">
                <AlertTriangle size={32} />
              </div>
              <h3 className="text-xl font-bold text-gray-800 mb-2">Hapus Laporan?</h3>
              <p className="text-sm text-gray-500 mb-8 leading-relaxed">
                Apakah Anda yakin ingin menghapus data laporan dokumen K3 ini? Tindakan ini tidak dapat dibatalkan.
              </p>
              <div className="flex gap-3 w-full">
                <button 
                  onClick={() => setDeleteId(null)} 
                  disabled={isDeleting}
                  className="flex-1 py-3 rounded-xl font-bold text-gray-600 bg-gray-100 hover:bg-gray-200 transition-colors"
                >
                  Batal
                </button>
                <button 
                  onClick={executeDelete} 
                  disabled={isDeleting}
                  className="flex-1 py-3 rounded-xl font-bold text-white bg-red-600 hover:bg-red-700 transition-colors shadow-lg shadow-red-200 flex items-center justify-center gap-2"
                >
                  {isDeleting ? <Loader2 size={18} className="animate-spin" /> : 'Ya, Hapus'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

// --- CUSTOM DROPDOWN REVIEW ---
function ReviewCell({ url, status, onUpdate }) {
  const [localStatus, setLocalStatus] = useState(status || 'Menunggu');
  const [isSaving, setIsSaving] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    setLocalStatus(status || 'Menunggu');
  }, [status]);

  if (!url) return (
    <div className="flex flex-col items-center justify-center h-full pt-4">
      <span className="text-[10px] font-bold text-gray-400 bg-gray-50 px-4 py-2 rounded-xl border border-dashed border-gray-200 uppercase tracking-widest print:bg-transparent print:border-none print:text-black print:p-0">
        Kosong
      </span>
    </div>
  );

  const handleSelect = async (newVal) => {
    setIsOpen(false); 
    if (newVal === localStatus) return; 
    
    const oldVal = localStatus;
    setLocalStatus(newVal); 
    setIsSaving(true);      
    
    try {
      await onUpdate(newVal);
    } catch (error) {
      setLocalStatus(oldVal); 
      toast.error(error.message); 
    } finally {
      setIsSaving(false);
    }
  };

  const statusConfig = {
    'Menunggu': { icon: <Clock size={14} className="print:hidden"/>, theme: 'bg-amber-50 text-amber-700 border-amber-300 hover:bg-amber-100', label: 'Menunggu' },
    'Disetujui': { icon: <CheckCircle2 size={14} className="print:hidden"/>, theme: 'bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100', label: 'Disetujui' },
    'Ditolak': { icon: <XCircle size={14} className="print:hidden"/>, theme: 'bg-rose-50 text-rose-700 border-rose-300 hover:bg-rose-100', label: 'Ditolak' }
  };

  const currentConfig = statusConfig[localStatus];

  return (
    <div className="flex flex-col items-center gap-3 w-full max-w-[130px] mx-auto" ref={dropdownRef}>
      
      {/* Tombol Buka File (Sembunyi saat dicetak) */}
      <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center justify-center gap-2 px-3 py-2 bg-white border border-gray-200 text-blue-600 rounded-xl hover:bg-blue-50 hover:border-blue-300 hover:shadow-md transition-all text-xs font-bold shadow-sm w-full group print:hidden">
        <Download size={14} className="group-hover:-translate-y-0.5 group-hover:scale-110 transition-all duration-300" /> Buka File
      </a>
      
      {/* Tampilan Status Khusus Print */}
      <div className="hidden print:block text-center font-bold text-[10px] uppercase">
        {currentConfig.label}
      </div>

      {/* Interaksi Dropdown Web */}
      <div className="relative w-full print:hidden">
        <button 
          onClick={() => setIsOpen(!isOpen)}
          disabled={isSaving}
          className={`flex items-center justify-between w-full text-[10px] font-bold uppercase tracking-wider rounded-xl px-2.5 py-2 border transition-all shadow-sm focus:ring-2 focus:ring-offset-2 disabled:opacity-60 disabled:cursor-wait ${currentConfig.theme}`}
        >
          <span className="flex items-center gap-1.5">{currentConfig.icon}{currentConfig.label}</span>
          {isSaving ? <Loader2 size={14} className="animate-spin opacity-70" /> : <ChevronDown size={14} className={`transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />}
        </button>

        {isOpen && (
          <div className="absolute z-50 w-[110%] left-1/2 -translate-x-1/2 mt-1.5 bg-white border border-gray-100 rounded-xl shadow-xl overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200">
            <ul className="flex flex-col text-xs font-bold uppercase tracking-wider p-1">
              <li onClick={() => handleSelect('Disetujui')} className="flex items-center gap-2 px-3 py-2.5 rounded-lg cursor-pointer transition-colors text-emerald-700 hover:bg-emerald-50"><CheckCircle2 size={14} /> Disetujui</li>
              <li onClick={() => handleSelect('Menunggu')} className="flex items-center gap-2 px-3 py-2.5 rounded-lg cursor-pointer transition-colors text-amber-700 hover:bg-amber-50"><Clock size={14} /> Menunggu</li>
              <li onClick={() => handleSelect('Ditolak')} className="flex items-center gap-2 px-3 py-2.5 rounded-lg cursor-pointer transition-colors text-rose-700 hover:bg-rose-50"><XCircle size={14} /> Ditolak</li>
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}