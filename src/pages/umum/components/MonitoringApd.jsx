import { useState, useEffect, useRef } from 'react';
import { supabase } from '../../../config/supabaseClient';
import { useAuth } from '../../../context/AuthContext';
import toast from 'react-hot-toast';
import { ClipboardCheck, History, ShieldCheck, AlertCircle, Send, Calculator, ChevronLeft, ChevronRight, Plus, X, Download, ChevronDown, FileSpreadsheet, Printer } from 'lucide-react';
import { logActivity } from '../../../utils/logHelper';
// --- INJEKSI NOTIFIKASI ---
import { notifySupervisors } from '../../../utils/notificationHelper';

export default function MonitoringApd() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  
  const [apdList, setApdList] = useState([]);
  const [selectedApd, setSelectedApd] = useState(null);
  const [history, setHistory] = useState([]);

  // --- STATE UNTUK MODAL FORM ---
  const [showAddModal, setShowAddModal] = useState(false);

  // State & Ref untuk Dropdown Export
  const [showExportMenu, setShowExportMenu] = useState(false);
  const exportMenuRef = useRef(null);

  const [formData, setFormData] = useState({
    apd_id: '',
    fisik_baik: 0,
    fisik_rusak: 0,
    keterangan: '',
    tanggal_inspeksi: new Date().toISOString().split('T')[0]
  });

  // --- STATE UNTUK PAGINATION ---
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10); // Default 10 data untuk layout full-width

  const fetchData = async () => {
    try {
      const { data: historyData } = await supabase
        .from('monitoring_apd')
        .select('*, list_apd(nama_apd, jenis_apd)')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });
      setHistory(historyData || []);

      const { data: masterApd } = await supabase.from('list_apd').select('*');

      const { data: activeLoans } = await supabase
        .from('peminjaman_apd')
        .select('apd_id, jumlah_pinjam')
        .eq('status', 'Dipinjam');

      const calculatedApd = masterApd.map(apd => {
        const totalDipinjam = activeLoans
          ?.filter(loan => loan.apd_id === apd.id)
          .reduce((sum, loan) => sum + loan.jumlah_pinjam, 0) || 0;
        
        const qtySistem = (apd.jumlah || 0) - (apd.jumlah_rusak || 0) - (apd.jumlah_hilang || 0) - totalDipinjam;
        
        return { ...apd, qtySistem };
      });

      setApdList(calculatedApd);
    } catch (error) {
      toast.error('Gagal mengambil data sistem');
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
  }, [user]);

  // Reset pagination ke halaman 1 jika limit diubah
  useEffect(() => {
    setCurrentPage(1);
  }, [itemsPerPage]);

  // --- LOGIKA PAGINATION ---
  const totalPages = Math.ceil(history.length / itemsPerPage);
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentItems = history.slice(indexOfFirstItem, indexOfLastItem);

  const paginateNext = () => { if (currentPage < totalPages) setCurrentPage(currentPage + 1); };
  const paginatePrev = () => { if (currentPage > 1) setCurrentPage(currentPage - 1); };

  const handleSelectApd = (e) => {
    const apdId = e.target.value;
    const detail = apdList.find(item => item.id === apdId);
    setSelectedApd(detail);
    
    setFormData({ 
      ...formData, 
      apd_id: apdId, 
      fisik_baik: detail ? detail.qtySistem : 0, 
      fisik_rusak: 0 
    });
  };

  const totalFisik = Number(formData.fisik_baik) + Number(formData.fisik_rusak);
  const selisihHilang = selectedApd ? selectedApd.qtySistem - totalFisik : 0;

  const handleCloseForm = () => {
    setShowAddModal(false);
    setSelectedApd(null);
    setFormData({ apd_id: '', fisik_baik: 0, fisik_rusak: 0, keterangan: '', tanggal_inspeksi: new Date().toISOString().split('T')[0] });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedApd) return toast.error('Pilih APD terlebih dahulu!');
    if (totalFisik > selectedApd.qtySistem) {
      return toast.error(`Total fisik (${totalFisik}) tidak boleh melebihi data sistem (${selectedApd.qtySistem})!`);
    }

    setLoading(true);
    try {
      const { error: auditError } = await supabase.from('monitoring_apd').insert([{
        user_id: user.id,
        apd_id: selectedApd.id,
        jumlah_sistem: selectedApd.qtySistem,
        jumlah_fisik_baik: formData.fisik_baik,
        jumlah_fisik_rusak: formData.fisik_rusak,
        keterangan: formData.keterangan,
        tanggal_inspeksi: formData.tanggal_inspeksi
      }]);

      if (auditError) throw auditError;

      if (Number(formData.fisik_rusak) > 0 || selisihHilang > 0) {
        const updatePayload = {
          jumlah_rusak: (selectedApd.jumlah_rusak || 0) + Number(formData.fisik_rusak),
          jumlah_hilang: (selectedApd.jumlah_hilang || 0) + selisihHilang
        };

        const { error: stockError } = await supabase
          .from('list_apd')
          .update(updatePayload)
          .eq('id', selectedApd.id);
          
        if (stockError) throw stockError;
      }

      await logActivity(
        user.id, 
        'CREATE', 
        'Audit Stok APD', 
        `Melaporkan hasil Stock Opname APD (${selectedApd.nama_apd}). Fisik Baik: ${formData.fisik_baik}, Rusak: ${formData.fisik_rusak}, Hilang: ${selisihHilang}`
      );

      // --- EKSEKUSI NOTIFIKASI KE SUPERVISOR (SUDAH DI-AWAIT) ---
      const adaMasalah = Number(formData.fisik_rusak) > 0 || selisihHilang > 0;
      await notifySupervisors(
        '🦺 Laporan Audit/Inspeksi APD', 
        `Pekerja Lapangan ${user.user_metadata?.nama || 'Umum'} telah melakukan Stock Opname APD (${selectedApd.nama_apd}). ${adaMasalah ? 'Ditemukan barang rusak/hilang.' : 'Kondisi aman.'}`, 
        adaMasalah ? 'warning' : 'info'
      );

      toast.success('Audit fisik APD berhasil dilaporkan!');
      handleCloseForm();
      fetchData(); 
    } catch (error) {
      toast.error('Gagal menyimpan audit: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const exportToExcel = () => {
    if (history.length === 0) return toast.error("Tidak ada data untuk diekspor");

    const headers = [
      "Tanggal Inspeksi", "Nama APD", "Jenis/Varian", "Stok Sistem", 
      "Fisik Baik", "Fisik Rusak", "Selisih Hilang", "Status Keseluruhan", "Catatan Khusus"
    ];

    const rows = history.map(item => {
      const isAman = item.jumlah_sistem === item.jumlah_fisik_baik;
      const hilang = item.jumlah_sistem - (item.jumlah_fisik_baik + item.jumlah_fisik_rusak);
      return [
        `"${new Date(item.tanggal_inspeksi).toLocaleDateString('id-ID')}"`,
        `"${item.list_apd?.nama_apd || '-'}"`,
        `"${item.list_apd?.jenis_apd || '-'}"`,
        item.jumlah_sistem,
        item.jumlah_fisik_baik,
        item.jumlah_fisik_rusak,
        hilang,
        `"${isAman ? 'Aman' : 'Ada Masalah'}"`,
        `"${(item.keterangan || '').replace(/"/g, '""')}"`
      ];
    });

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map(e => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `Riwayat_Audit_APD_Saya_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    toast.success("File Excel berhasil diunduh!");
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6 animate-in fade-in duration-300 pb-10 print:m-0 print:p-0 print:w-full print:max-w-full">
      
      {/* PENGATURAN KERTAS UNTUK PDF */}
      <style type="text/css" media="print">
        {`
          @page { size: landscape; margin: 15mm; }
          body { -webkit-print-color-adjust: exact; print-color-adjust: exact; background-color: white !important; }
        `}
      </style>

      {/* HEADER CETAK (Hanya Muncul di PDF) */}
      <div className="hidden print:block text-center border-b-[3px] border-black pb-5 mb-8">
        <h1 className="text-2xl font-black uppercase tracking-widest text-black">Riwayat Audit Stok APD {user?.user_metadata?.nama || ''}</h1>
        <p className="text-sm mt-2 text-black">Periode Cetak: {new Date().toLocaleString('id-ID', {day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit'}).replace(/\./g, '.')}</p>
      </div>

      {/* HEADER WEB (Sembunyi saat print) */}
      <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm flex items-center gap-4 print:hidden">
        <div className="p-3 bg-green-50 text-green-600 rounded-xl shrink-0"><ClipboardCheck size={28} /></div>
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Audit Fisik APD</h1>
          <p className="text-sm text-gray-500 mt-1">Lakukan pengecekan fisik (Stock Opname) ketersediaan APD di lapangan.</p>
        </div>
      </div>

      {/* TABEL DATA KESELURUHAN */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 flex flex-col h-full min-h-[500px] overflow-hidden print:border-none print:shadow-none print:rounded-none">
        
        {/* HEADER TABEL + ACTION BAR */}
        <div className="p-6 border-b border-gray-100 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-gray-50/50 print:hidden">
          <h2 className="text-lg font-bold text-gray-800 flex items-center gap-2">
            <History className="text-gray-400" size={20} /> Riwayat Audit Anda
          </h2>
          
          <div className="flex flex-col sm:flex-row gap-3">
            {/* Tombol Buat Laporan Audit */}
            <button 
              type="button" 
              onClick={() => setShowAddModal(true)}
              className="flex items-center justify-center gap-2 px-5 py-2.5 bg-green-600 text-white rounded-xl font-bold hover:bg-green-700 transition-all shadow-md shadow-green-200 text-xs whitespace-nowrap"
            >
              <Plus size={16} /> Lakukan Audit Fisik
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
        
        {/* LIST RIWAYAT */}
        <div className="space-y-0 flex-1 overflow-y-auto bg-gray-50/30">
          {history.length === 0 ? (
            <div className="p-16 text-center text-gray-400 font-medium text-sm">
              Belum ada riwayat audit stok APD.
            </div>
          ) : (
            currentItems.map((item) => {
              const isAman = item.jumlah_sistem === item.jumlah_fisik_baik;
              const hilang = item.jumlah_sistem - (item.jumlah_fisik_baik + item.jumlah_fisik_rusak);
              
              return (
                <div key={item.id} className="p-5 border-b border-gray-100 flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4 hover:bg-green-50/30 transition-colors bg-white print:break-inside-avoid print:border-gray-200">
                  <div className="flex gap-4 items-start">
                    <div className={`p-3 rounded-xl shrink-0 mt-1 border print:hidden ${isAman ? 'bg-green-50 border-green-200 text-green-600' : 'bg-red-50 border-red-200 text-red-600'}`}>
                      <ShieldCheck size={20} />
                    </div>
                    <div>
                      <h4 className="font-black text-gray-800 tracking-tight print:text-black">
                        {item.list_apd?.nama_apd}
                      </h4>
                      <p className="text-xs font-bold text-gray-500 uppercase mt-0.5 mb-2 print:text-gray-600">{item.list_apd?.jenis_apd || '-'}</p>
                      
                      <div className="flex flex-wrap gap-3 text-[10px] font-bold">
                        <span className="bg-gray-50 px-2 py-1 rounded border border-gray-200 text-gray-600 print:border-black print:text-black">Sistem: {item.jumlah_sistem}</span>
                        <span className="bg-green-50 px-2 py-1 rounded border border-green-100 text-green-700 print:bg-transparent print:border-black print:text-black">Baik: {item.jumlah_fisik_baik}</span>
                        {item.jumlah_fisik_rusak > 0 && <span className="bg-orange-50 px-2 py-1 rounded border border-orange-100 text-orange-700 print:bg-transparent print:border-black print:text-black">Rusak: {item.jumlah_fisik_rusak}</span>}
                        {hilang > 0 && <span className="bg-red-50 px-2 py-1 rounded border border-red-100 text-red-700 print:bg-transparent print:border-black print:text-black">Hilang: {hilang}</span>}
                      </div>

                      {item.keterangan && (
                        <p className="text-[10px] text-gray-500 mt-2 italic print:text-black">Catatan: {item.keterangan}</p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col sm:items-end gap-2 border-t sm:border-t-0 border-gray-100 pt-3 sm:pt-0">
                    <span className={`px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider border text-center print:border-black print:text-black print:bg-transparent ${isAman ? 'bg-green-50 text-green-700 border-green-200' : 'bg-red-50 text-red-700 border-red-200'}`}>
                      {isAman ? 'Aman' : 'Ada Masalah'}
                    </span>
                    <p className="text-[10px] text-gray-400 font-medium text-right mt-1 print:text-black">
                      {new Date(item.tanggal_inspeksi).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}
                    </p>
                  </div>

                </div>
              );
            })
          )}
        </div>

        {/* --- FOOTER PAGINATION --- */}
        {history.length > 0 && (
          <div className="border-t border-gray-100 p-4 bg-gray-50/50 flex flex-col sm:flex-row items-center justify-between gap-4 mt-auto print:hidden">
            <div className="flex items-center gap-2 text-xs text-gray-500 font-medium">
              Tampilkan: 
              <select 
                value={itemsPerPage} 
                onChange={(e) => setItemsPerPage(Number(e.target.value))}
                className="border border-gray-200 rounded-lg p-1.5 outline-none focus:ring-2 focus:ring-green-500 cursor-pointer bg-white"
              >
                <option value={5}>5</option>
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={50}>50</option>
                <option value={1000}>Semua</option>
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

      {/* =========================================
          MODAL: FORM AUDIT APD 
          ========================================= */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200 print:hidden">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl border border-gray-100 flex flex-col max-h-[95vh] overflow-hidden">
            
            {/* Modal Header */}
            <div className="p-5 border-b border-gray-100 flex justify-between items-center bg-green-50/80">
              <h2 className="text-lg font-bold text-green-800 flex items-center gap-2">
                <ClipboardCheck className="text-green-600" size={20} /> Form Audit Fisik APD
              </h2>
              <button onClick={handleCloseForm} className="p-2 bg-white border border-gray-200 text-gray-500 hover:bg-red-50 hover:text-red-500 hover:border-red-200 rounded-full transition-colors shadow-sm">
                <X size={18} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto bg-gray-50/30">
              <form id="form-audit" onSubmit={handleSubmit} className="space-y-5">
                
                <div>
                  <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider ml-1">Pilih APD yang Dicek</label>
                  <select 
                    required value={formData.apd_id} onChange={handleSelectApd}
                    className="w-full mt-1.5 p-3.5 rounded-xl border border-gray-200 focus:ring-2 focus:ring-green-500 outline-none text-sm bg-white transition-colors cursor-pointer font-medium shadow-sm"
                  >
                    <option value="" disabled>-- Pilih APD --</option>
                    {apdList.map(apd => (
                      <option key={apd.id} value={apd.id}>
                        {apd.nama_apd} {apd.jenis_apd ? `- ${apd.jenis_apd}` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                {selectedApd && (
                  <div className="bg-green-50 p-4 rounded-xl border border-green-200 flex items-center justify-between shadow-inner">
                    <div className="flex items-center gap-2 text-green-800">
                      <Calculator size={18} />
                      <span className="text-xs font-bold uppercase tracking-wider">Target Aset di Sistem:</span>
                    </div>
                    <span className="text-xl font-black text-green-700">{selectedApd.qtySistem} Pcs</span>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1">Fisik Baik</label>
                    <input 
                      type="number" min="0" required disabled={!selectedApd}
                      value={formData.fisik_baik} onChange={(e) => setFormData({...formData, fisik_baik: e.target.value})}
                      className="w-full mt-1.5 p-3.5 rounded-xl border border-gray-200 focus:ring-2 focus:ring-green-500 outline-none text-lg font-black text-green-700 bg-white transition-colors disabled:bg-gray-100 disabled:opacity-50"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1">Fisik Rusak</label>
                    <input 
                      type="number" min="0" required disabled={!selectedApd}
                      value={formData.fisik_rusak} onChange={(e) => setFormData({...formData, fisik_rusak: e.target.value})}
                      className="w-full mt-1.5 p-3.5 rounded-xl border border-gray-200 focus:ring-2 focus:ring-orange-500 outline-none text-lg font-black text-orange-600 bg-white transition-colors disabled:bg-gray-100 disabled:opacity-50"
                    />
                  </div>
                </div>

                {selectedApd && (
                  <div className={`p-4 rounded-xl border flex justify-between items-center transition-colors ${selisihHilang > 0 ? 'bg-red-50 border-red-200' : 'bg-white border-gray-200'}`}>
                    <span className={`text-xs font-bold uppercase tracking-wider ${selisihHilang > 0 ? 'text-red-700' : 'text-gray-500'}`}>
                      Selisih (Hilang):
                    </span>
                    <span className={`text-lg font-black ${selisihHilang > 0 ? 'text-red-600' : 'text-gray-400'}`}>
                      {selisihHilang} Pcs
                    </span>
                  </div>
                )}

                {selisihHilang > 0 && (
                  <p className="text-[11px] text-red-600 flex items-start gap-1.5 font-medium bg-red-100/50 p-3 rounded-xl border border-red-100">
                    <AlertCircle size={16} className="shrink-0 mt-0.5 text-red-500"/> 
                    Perhatian: Selisih hilang akan otomatis memotong total master stok saat Anda mengirim laporan ini. Pastikan Anda telah menghitung ulang dengan benar.
                  </p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider ml-1">Tanggal Inspeksi</label>
                    <input type="date" required value={formData.tanggal_inspeksi} onChange={(e) => setFormData({...formData, tanggal_inspeksi: e.target.value})} className="w-full mt-1.5 p-3.5 rounded-xl border border-gray-200 focus:ring-2 focus:ring-green-500 outline-none text-sm bg-white" />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider ml-1">Catatan (Opsional)</label>
                    <textarea 
                      value={formData.keterangan} onChange={(e) => setFormData({...formData, keterangan: e.target.value})}
                      placeholder="Misal: 1 Helm pecah..."
                      className="w-full mt-1.5 p-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-green-500 outline-none text-sm bg-white transition-colors resize-none h-[50px]"
                    />
                  </div>
                </div>

              </form>
            </div>

            {/* Modal Footer */}
            <div className="p-5 border-t border-gray-100 bg-white">
              <button 
                type="submit" form="form-audit" disabled={loading || !selectedApd}
                className="w-full bg-green-600 text-white py-4 rounded-xl font-bold hover:bg-green-700 transition-all flex items-center justify-center gap-2 shadow-lg shadow-green-200 disabled:bg-gray-300 disabled:shadow-none"
              >
                <Send size={18} /> {loading ? 'Memproses Laporan...' : 'Kirim Laporan Audit'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}