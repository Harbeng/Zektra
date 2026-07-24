import { useState, useEffect, useRef } from 'react';
import { supabase } from '../../../config/supabaseClient';
import { useAuth } from '../../../context/AuthContext';
import { uploadFile } from '../../../utils/uploadHelper';
import toast from 'react-hot-toast';
import { Recycle, Camera, Send, History, AlertCircle, ChevronLeft, ChevronRight, Plus, X, Download, ChevronDown, FileSpreadsheet, Printer } from 'lucide-react';
import { logActivity } from '../../../utils/logHelper';
// --- INJEKSI NOTIFIKASI ---
import { notifySupervisors } from '../../../utils/notificationHelper';

export default function MonitoringLimbah() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  
  const [listLimbah, setListLimbah] = useState([]);
  const [history, setHistory] = useState([]);
  const [selectedLimbah, setSelectedLimbah] = useState(null);
  
  const [formData, setFormData] = useState({ limbah_id: '', jumlah: '', kondisi_tps: 'Aman', keterangan: '', waktu: new Date().toISOString().slice(0, 16) });
  const [files, setFiles] = useState([]);

  // --- STATE UNTUK MODAL FORM ---
  const [showAddModal, setShowAddModal] = useState(false);

  // State & Ref untuk Dropdown Export
  const [showExportMenu, setShowExportMenu] = useState(false);
  const exportMenuRef = useRef(null);

  // --- STATE UNTUK PAGINATION ---
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10); // Default tampil 10 data untuk layout lebar

  const fetchData = async () => {
    const { data: limbah } = await supabase.from('list_limbah').select('*');
    if (limbah) setListLimbah(limbah);

    const { data: riwayat } = await supabase
      .from('monitoring_limbah')
      .select('*, list_limbah(nama_limbah, satuan, kategori)')
      .eq('user_id', user.id)
      .order('waktu', { ascending: false });
    if (riwayat) setHistory(riwayat);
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


  const handleLimbahChange = (e) => {
    const id = e.target.value;
    const detail = listLimbah.find(l => l.id === id);
    setSelectedLimbah(detail);
    setFormData({ ...formData, limbah_id: id });
  };

  const handleCloseForm = () => {
    setShowAddModal(false);
    setSelectedLimbah(null);
    setFiles([]);
    setFormData({ limbah_id: '', jumlah: '', kondisi_tps: 'Aman', keterangan: '', waktu: new Date().toISOString().slice(0, 16) });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      let fotoUrlString = null;
      if (files.length > 0) {
        const uploadPromises = files.map((file) => uploadFile(file, 'limbah'));
        fotoUrlString = (await Promise.all(uploadPromises)).join(',');
      }

      const { error } = await supabase.from('monitoring_limbah').insert([{
        user_id: user.id,
        limbah_id: formData.limbah_id,
        jumlah: Number(formData.jumlah),
        kondisi_tps: formData.kondisi_tps,
        keterangan: formData.keterangan,
        foto_url: fotoUrlString,
        waktu: new Date(formData.waktu).toISOString()
      }]);

      if (error) throw error;

      await logActivity(
        user.id, 
        'CREATE', 
        'Limbah TPS', 
        `Mencatat volume limbah masuk (${selectedLimbah?.nama_limbah}) sejumlah ${formData.jumlah} ${selectedLimbah?.satuan} dengan kondisi TPS: ${formData.kondisi_tps}.`
      );

      // --- EKSEKUSI NOTIFIKASI KE SUPERVISOR DENGAN JUDUL DINAMIS ---
      const statusPenuhAtauBocor = formData.kondisi_tps === 'Penuh' || formData.kondisi_tps === 'Bocor';
      const kategoriLimbah = selectedLimbah?.kategori ? `Limbah ${selectedLimbah.kategori}` : 'Limbah';
      const iconJudul = selectedLimbah?.kategori === 'B3' ? '☣️' : '♻️';

      await notifySupervisors(
        `${iconJudul} Laporan Monitoring ${kategoriLimbah}`, 
        `Pekerja Lapangan ${user.user_metadata?.nama || 'Umum'} telah mencatat pemasukan ${selectedLimbah?.nama_limbah}. Kondisi wadah/TPS saat ini dilaporkan: ${formData.kondisi_tps}.`, 
        statusPenuhAtauBocor ? 'warning' : 'info'
      );

      toast.success('Laporan limbah TPS berhasil dikirim!');
      handleCloseForm();
      fetchData();
    } catch (error) { toast.error(error.message); } 
    finally { setLoading(false); }
  };

  const exportToExcel = () => {
    if (history.length === 0) return toast.error("Tidak ada data untuk diekspor");

    const headers = ["Waktu Catat", "Jenis Limbah", "Kategori", "Jumlah & Satuan", "Kondisi TPS", "Link Foto"];

    const rows = history.map(item => [
      `"${new Date(item.waktu).toLocaleString('id-ID')}"`,
      `"${item.list_limbah?.nama_limbah || '-'}"`,
      `"${item.list_limbah?.kategori || '-'}"`,
      `"${item.jumlah} ${item.list_limbah?.satuan}"`,
      `"${item.kondisi_tps}"`,
      `"${item.foto_url ? item.foto_url.split(',').join('\n') : '-'}"`
    ]);

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map(e => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.href = encodedUri;
    link.download = `Riwayat_Pencatatan_Limbah_Saya_${new Date().toISOString().split('T')[0]}.csv`;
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
        <h1 className="text-2xl font-black uppercase tracking-widest text-black">Riwayat Pencatatan Limbah {user?.user_metadata?.nama || ''}</h1>
        <p className="text-sm mt-2 text-black">Periode Cetak: {new Date().toLocaleString('id-ID', {day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit'}).replace(/\./g, '.')}</p>
      </div>

      {/* HEADER WEB (Sembunyi saat print) */}
      <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm flex items-center gap-4 print:hidden">
        <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl shrink-0"><Recycle size={28} /></div>
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Pencatatan Limbah TPS</h1>
          <p className="text-sm text-gray-500 mt-1">Catat volume limbah masuk beserta kondisi Tempat Penyimpanan Sementara (TPS).</p>
        </div>
      </div>

      {/* TABEL DATA KESELURUHAN */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 flex flex-col h-full min-h-[500px] overflow-hidden print:border-none print:shadow-none print:rounded-none">
        
        {/* HEADER TABEL + ACTION BAR */}
        <div className="p-6 border-b border-gray-100 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-gray-50/50 print:hidden">
          <h2 className="text-lg font-bold text-gray-800 flex items-center gap-2">
            <History className="text-gray-400" size={20} /> Riwayat Pencatatan Anda
          </h2>
          
          <div className="flex flex-col sm:flex-row gap-3">
            {/* Tombol Buka Modal Pencatatan Baru */}
            <button 
              type="button" 
              onClick={() => setShowAddModal(true)}
              className="flex items-center justify-center gap-2 px-5 py-2.5 bg-emerald-600 text-white rounded-xl font-bold hover:bg-emerald-700 transition-all shadow-md shadow-emerald-200 text-xs whitespace-nowrap"
            >
              <Plus size={16} /> Catat Limbah Baru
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
              Belum ada catatan limbah.
            </div>
          ) : (
            currentItems.map((item) => (
              <div key={item.id} className="p-5 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-emerald-50/30 transition-colors bg-white print:break-inside-avoid print:border-gray-200">
                <div className="flex gap-4 items-start">
                  <div className={`p-3 rounded-xl border shrink-0 print:hidden ${item.kondisi_tps === 'Aman' ? 'bg-green-50 border-green-200 text-green-600' : item.kondisi_tps === 'Penuh' ? 'bg-yellow-50 border-yellow-200 text-yellow-600' : 'bg-red-50 border-red-200 text-red-600'}`}>
                    {item.kondisi_tps === 'Bocor' ? <AlertCircle size={20}/> : <Recycle size={20} />}
                  </div>
                  <div>
                    <h4 className="font-bold text-gray-800 text-base print:text-black">
                      {item.list_limbah?.nama_limbah}
                    </h4>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="text-[10px] bg-gray-100 text-gray-600 px-2 py-0.5 rounded font-bold uppercase tracking-wider print:bg-transparent print:border-black print:text-black print:border">
                        {item.list_limbah?.kategori}
                      </span>
                      <span className="text-[10px] text-gray-400 print:text-gray-600">
                        {new Date(item.waktu).toLocaleString('id-ID', { dateStyle: 'long', timeStyle: 'short' })}
                      </span>
                    </div>
                    {item.foto_url && (
                      <div className="flex flex-wrap gap-2 mt-3 print:mt-1">
                        {item.foto_url.split(',').map((url, i) => (
                          <a key={i} href={url} target="_blank" rel="noreferrer" className="text-[10px] bg-emerald-50 border border-emerald-100 text-emerald-600 font-bold px-2 py-1 rounded hover:bg-emerald-600 hover:text-white transition-colors print:hidden">
                            Lihat Lampiran Foto {i+1}
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                
                <div className="text-left sm:text-right border-t sm:border-t-0 border-gray-100 pt-3 sm:pt-0 mt-1 sm:mt-0">
                  <span className="block font-black text-emerald-600 text-2xl print:text-black">
                    {item.jumlah} <span className="text-sm font-bold text-gray-500 print:text-black">{item.list_limbah?.satuan}</span>
                  </span>
                  <div className="mt-1">
                    <span className={`inline-block px-2 py-1 rounded-md text-[10px] font-bold border print:bg-transparent print:border-black print:text-black ${item.kondisi_tps === 'Aman' ? 'bg-green-50 text-green-700 border-green-100' : item.kondisi_tps === 'Penuh' ? 'bg-yellow-50 text-yellow-700 border-yellow-100' : 'bg-red-50 text-red-700 border-red-100'}`}>
                      Kondisi Wadah: {item.kondisi_tps}
                    </span>
                  </div>
                </div>
              </div>
            ))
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
                className="border border-gray-200 rounded-lg p-1.5 outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer bg-white"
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
          MODAL: FORM PENCATATAN LIMBAH BARU
          ========================================= */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200 print:hidden">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl border border-gray-100 flex flex-col max-h-[95vh] overflow-hidden">
            
            {/* Modal Header */}
            <div className="p-5 border-b border-gray-100 flex justify-between items-center bg-emerald-50/80">
              <h2 className="text-lg font-bold text-emerald-800 flex items-center gap-2">
                <Recycle className="text-emerald-600" size={20} /> Form Pencatatan Limbah
              </h2>
              <button onClick={handleCloseForm} className="p-2 bg-white border border-gray-200 text-gray-500 hover:bg-red-50 hover:text-red-500 hover:border-red-200 rounded-full transition-colors shadow-sm">
                <X size={18} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto bg-gray-50/30">
              <form id="form-limbah" onSubmit={handleSubmit} className="space-y-5">
                
                <div>
                  <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1">Jenis Limbah Masuk</label>
                  <select 
                    required value={formData.limbah_id} onChange={handleLimbahChange} 
                    className="w-full mt-1.5 p-3.5 rounded-xl border border-gray-200 focus:ring-2 focus:ring-emerald-500 outline-none text-sm bg-white transition-colors cursor-pointer font-medium shadow-sm"
                  >
                    <option value="" disabled>-- Pilih Limbah --</option>
                    {listLimbah.map(l => <option key={l.id} value={l.id}>{l.nama_limbah} ({l.kategori})</option>)}
                  </select>
                </div>

                <div className="flex flex-col sm:flex-row gap-4">
                  <div className="flex-1">
                    <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1">Jumlah Volume/Berat</label>
                    <input 
                      type="number" step="0.01" min="0" required 
                      value={formData.jumlah} onChange={e=>setFormData({...formData, jumlah: e.target.value})} 
                      placeholder="0" disabled={!selectedLimbah} 
                      className="w-full mt-1.5 p-3.5 rounded-xl border border-gray-200 focus:ring-2 focus:ring-emerald-500 outline-none text-lg font-black text-emerald-700 bg-white transition-colors disabled:bg-gray-100 disabled:opacity-50" 
                    />
                  </div>
                  <div className="w-full sm:w-32">
                    <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1">Satuan</label>
                    <input 
                      type="text" disabled 
                      value={selectedLimbah ? selectedLimbah.satuan : '-'} 
                      className="w-full mt-1.5 p-3.5 rounded-xl border border-gray-100 outline-none text-sm font-bold text-center bg-gray-100 text-gray-500" 
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1">Kondisi Wadah / TPS</label>
                    <select 
                      value={formData.kondisi_tps} onChange={e=>setFormData({...formData, kondisi_tps: e.target.value})} 
                      className={`w-full mt-1.5 p-3.5 rounded-xl border outline-none text-sm font-bold transition-colors cursor-pointer ${formData.kondisi_tps === 'Aman' ? 'bg-green-50 text-green-700 border-green-200' : formData.kondisi_tps === 'Penuh' ? 'bg-yellow-50 text-yellow-700 border-yellow-200' : 'bg-red-50 text-red-700 border-red-200'}`}
                    >
                      <option value="Aman">🟢 Wadah Aman / Tersedia</option>
                      <option value="Penuh">🟡 Wadah Hampir Penuh</option>
                      <option value="Bocor">🔴 Wadah Bocor / Tercemar</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1">Waktu Pencatatan</label>
                    <input 
                      type="datetime-local" required 
                      value={formData.waktu} onChange={e=>setFormData({...formData, waktu: e.target.value})} 
                      className="w-full mt-1.5 p-3.5 rounded-xl border border-gray-200 focus:ring-2 focus:ring-emerald-500 outline-none text-sm bg-white" 
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1">Foto Bukti TPS / Limbah</label>
                  <div className="relative mt-1.5">
                    <Camera className="absolute left-3 top-3 text-gray-400" size={16} />
                    <input 
                      type="file" accept="image/*" multiple required 
                      onChange={e=>setFiles(Array.from(e.target.files))} 
                      className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-xl text-xs bg-white text-gray-500 file:mr-4 file:py-1.5 file:px-4 file:rounded-lg file:border-0 file:font-bold file:bg-emerald-100 file:text-emerald-700 hover:file:bg-emerald-200 cursor-pointer transition-colors" 
                    />
                  </div>
                </div>

              </form>
            </div>

            {/* Modal Footer */}
            <div className="p-5 border-t border-gray-100 bg-white">
              <button 
                type="submit" form="form-limbah" disabled={loading} 
                className="w-full bg-emerald-600 text-white py-4 rounded-xl font-bold hover:bg-emerald-700 transition-all flex items-center justify-center gap-2 shadow-lg shadow-emerald-200 disabled:bg-gray-400 disabled:shadow-none"
              >
                <Send size={18} /> {loading ? 'Memproses Laporan...' : 'Catat Volume Limbah'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}