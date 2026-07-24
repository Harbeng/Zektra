import { useState, useEffect, useRef } from 'react';
import { supabase } from '../../config/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import { uploadFile } from '../../utils/uploadHelper';
import toast from 'react-hot-toast';
import { Contact, Search, LogIn, LogOut, Camera, Calendar, FileSpreadsheet, CheckCircle2, X, ChevronLeft, ChevronRight, Plus, Download, ChevronDown, Printer, UserCircle } from 'lucide-react';
import { logActivity } from '../../utils/logHelper';
// --- INJEKSI NOTIFIKASI ---
import { notifySupervisors } from '../../utils/notificationHelper';

export default function BukuTamuStaff() {
  const { user } = useAuth();
  const [dataTamu, setDataTamu] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterDate, setFilterDate] = useState('');

  // --- STATE UNTUK MODAL FORM DATANG ---
  const [showAddModal, setShowAddModal] = useState(false);

  // State & Ref untuk Dropdown Export
  const [showExportMenu, setShowExportMenu] = useState(false);
  const exportMenuRef = useRef(null);

  // State Form Datang
  const [formData, setFormData] = useState({
    tanggal: new Date().toISOString().split('T')[0],
    nama: '', no_hp: '', instansi: '', tujuan: '',
    waktu_datang: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false }),
    keterangan: ''
  });
  const [fileDatang, setFileDatang] = useState(null);

  // State Modal Pulang
  const [checkoutModal, setCheckoutModal] = useState({ isOpen: false, item: null });
  const [waktuKeluar, setWaktuKeluar] = useState(new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false }));
  const [fileKeluar, setFileKeluar] = useState(null);

  // --- STATE UNTUK PAGINATION ---
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10); // Default tampil 10 data agar tabel lebar

  const fetchTamu = async () => {
    let query = supabase.from('buku_tamu').select('*').order('created_at', { ascending: false });
    if (filterDate) query = query.eq('tanggal', filterDate);
    
    const { data, error } = await query;
    if (!error) setDataTamu(data || []);
  };

  useEffect(() => { 
    fetchTamu(); 

    // Deteksi klik di luar dropdown untuk menutup menu export
    const handleClickOutside = (event) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(event.target)) {
        setShowExportMenu(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [filterDate]);

  // Reset pagination ke halaman 1 jika pencarian atau limit berubah
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, itemsPerPage, filterDate]);

  const handleSubmitDatang = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      let fotoDatangUrl = null;
      if (fileDatang) fotoDatangUrl = await uploadFile(fileDatang, 'buku_tamu');

      const { error } = await supabase.from('buku_tamu').insert([{
        user_id: user.id, ...formData, foto_datang: fotoDatangUrl
      }]);

      if (error) throw error;
      await logActivity(user.id, 'CREATE', 'Buku Tamu', `Mencatat kedatangan tamu: ${formData.nama} dari ${formData.instansi}`);
      
      // --- NOTIFIKASI TAMU DATANG KE SUPERVISOR ---
      await notifySupervisors(
        '👤 Kedatangan Tamu Baru',
        `Tamu bernama ${formData.nama} dari ${formData.instansi} telah tiba. Tujuan: ${formData.tujuan}.`,
        'info'
      );

      toast.success('Data tamu berhasil dicatat!');
      
      setFormData({ ...formData, nama: '', no_hp: '', instansi: '', tujuan: '', keterangan: '', waktu_datang: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false }) });
      setFileDatang(null);
      setShowAddModal(false);
      fetchTamu();
    } catch (error) { toast.error(error.message); } finally { setLoading(false); }
  };

  const handleCheckout = async () => {
    if (!fileKeluar) return toast.error("Foto kepulangan tamu wajib diupload!");
    setLoading(true);
    try {
      const fotoKeluarUrl = await uploadFile(fileKeluar, 'buku_tamu');
      const { error } = await supabase.from('buku_tamu')
        .update({ waktu_keluar: waktuKeluar, foto_keluar: fotoKeluarUrl })
        .eq('id', checkoutModal.item.id);

      if (error) throw error;
      await logActivity(user.id, 'UPDATE', 'Buku Tamu', `Mencatat kepulangan tamu: ${checkoutModal.item.nama}`);
      
      // --- NOTIFIKASI TAMU KELUAR KE SUPERVISOR ---
      await notifySupervisors(
        '👋 Kepulangan Tamu',
        `Tamu bernama ${checkoutModal.item.nama} dari ${checkoutModal.item.instansi} telah selesai berkunjung dan keluar area.`,
        'info'
      );

      toast.success('Kepulangan tamu berhasil dicatat!');
      
      setCheckoutModal({ isOpen: false, item: null });
      setFileKeluar(null);
      fetchTamu();
    } catch (error) { toast.error(error.message); } finally { setLoading(false); }
  };

  const exportToExcel = () => {
    if (dataTamu.length === 0) return toast.error("Tidak ada data untuk diekspor");

    const headers = ["Tanggal", "Nama Tamu", "No. HP", "Asal/Instansi", "Tujuan", "Jam Datang", "Jam Keluar", "Keterangan", "Foto Datang", "Foto Keluar"];

    const rows = dataTamu.map(item => [
      `"${new Date(item.tanggal).toLocaleDateString('id-ID')}"`,
      `"${item.nama}"`,
      `"${item.no_hp}"`,
      `"${item.instansi}"`,
      `"${(item.tujuan || '').replace(/"/g, '""')}"`,
      `"${item.waktu_datang || '-'}"`,
      `"${item.waktu_keluar || '-'}"`,
      `"${(item.keterangan || '').replace(/"/g, '""')}"`,
      `"${item.foto_datang || '-'}"`,
      `"${item.foto_keluar || '-'}"`
    ]);

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map(e => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.href = encodedUri;
    link.download = `Data_Buku_Tamu_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    toast.success("File Excel berhasil diunduh!");
  };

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

  return (
    <div className="max-w-[90rem] mx-auto space-y-6 animate-in fade-in duration-300 pb-10 print:m-0 print:p-0 print:w-full print:max-w-full">
      
      {/* PENGATURAN KERTAS UNTUK PDF */}
      <style type="text/css" media="print">
        {`
          @page { size: landscape; margin: 15mm; }
          body { -webkit-print-color-adjust: exact; print-color-adjust: exact; background-color: white !important; }
        `}
      </style>

      {/* HEADER CETAK (Hanya Muncul di PDF) */}
      <div className="hidden print:block text-center border-b-[3px] border-black pb-5 mb-8">
        <h1 className="text-2xl font-black uppercase tracking-widest text-black">Data Buku Tamu / Visitor Log</h1>
        <p className="text-sm mt-2 text-black">Periode Cetak: {new Date().toLocaleString('id-ID', {day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit'}).replace(/\./g, '.')}</p>
      </div>

      {/* HEADER WEB (Sembunyi saat print) */}
      <div className="flex items-center gap-4 bg-white p-6 rounded-3xl border border-gray-100 shadow-sm print:hidden">
        <div className="p-3 bg-indigo-50 text-indigo-600 rounded-xl"><Contact size={28} /></div>
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Buku Tamu / Visitor Log</h1>
          <p className="text-sm text-gray-500 mt-1">Catat data kedatangan dan kepulangan pihak eksternal</p>
        </div>
      </div>

      {/* TABEL DATA KESELURUHAN */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 flex flex-col h-full min-h-[500px] overflow-hidden print:border-none print:shadow-none print:rounded-none">
        
        {/* HEADER TABEL + ACTION BAR */}
        <div className="p-6 border-b border-gray-100 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-gray-50/50 print:hidden">
          
          {/* Filter Group Kiri */}
          <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto">
            <div className="relative flex-1 sm:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
              <input 
                type="text" placeholder="Cari nama atau instansi..." 
                value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} 
                className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-gray-200 focus:ring-2 focus:ring-indigo-500 outline-none text-xs bg-white" 
              />
            </div>
            <div className="relative w-full sm:w-40">
              <input 
                type="date" value={filterDate} onChange={(e) => setFilterDate(e.target.value)} 
                className="w-full px-3 py-2.5 rounded-xl border border-gray-200 focus:ring-2 focus:ring-indigo-500 outline-none text-xs text-gray-600 bg-white" 
              />
            </div>
          </div>
          
          {/* Action Group Kanan */}
          <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto">
            <button 
              type="button" 
              onClick={() => setShowAddModal(true)}
              className="flex items-center justify-center gap-2 px-5 py-2.5 bg-indigo-600 text-white rounded-xl font-bold hover:bg-indigo-700 transition-all shadow-md shadow-indigo-200 text-xs whitespace-nowrap"
            >
              <Plus size={16} /> Catat Tamu Masuk
            </button>

            {/* Tombol Export Dropdown */}
            <div className="relative" ref={exportMenuRef}>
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

        <div className="overflow-x-auto pb-4 flex-1 print:overflow-visible">
          <table className="w-full text-left text-sm print:text-[11px]">
            <thead className="bg-white text-gray-400 uppercase text-[10px] font-bold tracking-wider border-b border-gray-100 print:bg-white print:text-black print:border-black print:border-b-[1.5px]">
              <tr>
                <th className="px-6 py-5 print:px-2 print:py-4">Tamu & Asal</th>
                <th className="px-6 py-5 print:px-2 print:py-4">Waktu Kunjungan</th>
                <th className="px-6 py-5 min-w-[200px] print:px-2 print:py-4">Tujuan</th>
                <th className="px-6 py-5 text-center print:hidden">Status / Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50 bg-gray-50/30 print:divide-gray-300">
              {currentItems.length === 0 ? (
                <tr><td colSpan="4" className="px-6 py-16 text-center text-gray-400 font-medium">Tidak ada data tamu ditemukan.</td></tr>
              ) : (
                currentItems.map(item => (
                  <tr key={item.id} className="hover:bg-indigo-50/20 transition-colors bg-white print:break-inside-avoid print:border-b print:border-gray-200">
                    <td className="px-6 py-5 align-top print:px-2 print:py-5">
                      <p className="font-bold text-gray-800 text-sm print:text-black">{item.nama}</p>
                      <p className="text-[10px] text-gray-400 font-bold uppercase mt-0.5 print:text-gray-600">{item.instansi}</p>
                      <p className="text-xs text-indigo-600 mt-1 font-medium print:text-black">{item.no_hp}</p>
                    </td>
                    
                    <td className="px-6 py-5 align-top whitespace-nowrap print:px-2 print:py-5">
                      <p className="text-xs text-gray-600 font-bold flex items-center gap-1.5 mb-2 print:text-black"><Calendar size={12} className="print:hidden"/> {new Date(item.tanggal).toLocaleDateString('id-ID')}</p>
                      <div className="space-y-2">
                         <span className="text-[10px] font-bold bg-green-50 text-green-700 px-2.5 py-1 rounded-md border border-green-200 flex items-center gap-1 w-fit print:bg-transparent print:border-black print:text-black">
                           <LogIn size={12} className="print:hidden"/> Masuk: <span className="text-sm ml-1 print:text-[11px]">{item.waktu_datang}</span>
                         </span>
                         {item.waktu_keluar ? (
                           <span className="text-[10px] font-bold bg-gray-100 text-gray-600 px-2.5 py-1 rounded-md border border-gray-200 flex items-center gap-1 w-fit print:bg-transparent print:border-black print:text-black">
                             <LogOut size={12} className="print:hidden"/> Keluar: <span className="text-sm ml-1 print:text-[11px]">{item.waktu_keluar}</span>
                           </span>
                         ) : <span className="text-[10px] text-yellow-600 bg-yellow-50 px-2.5 py-1 rounded-md font-bold border border-yellow-200 italic print:bg-transparent print:border-black print:text-black w-fit block">Masih di dalam</span>}
                      </div>
                    </td>

                    <td className="px-6 py-5 align-top print:px-2 print:py-5">
                      <p className="text-xs text-gray-700 leading-relaxed print:text-black max-w-sm">{item.tujuan}</p>
                      {item.keterangan && <p className="text-[10px] text-gray-400 italic mt-1.5 print:text-gray-500 max-w-sm">Note: {item.keterangan}</p>}
                    </td>

                    <td className="px-6 py-5 align-top text-center print:hidden">
                      {item.waktu_keluar ? (
                        <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-[10px] font-bold uppercase tracking-wider border bg-gray-50 text-gray-500 border-gray-200 shadow-sm">
                          <CheckCircle2 size={14}/> Selesai Kunjungan
                        </span>
                      ) : (
                        <button 
                          onClick={() => { setCheckoutModal({isOpen: true, item}); setWaktuKeluar(new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false })); }} 
                          className="px-4 py-2.5 bg-red-50 text-red-600 border border-red-100 hover:bg-red-600 hover:text-white rounded-xl text-[11px] font-bold transition-all shadow-sm flex items-center justify-center gap-1.5 mx-auto"
                        >
                          <LogOut size={14}/> Tandai Keluar
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* --- FOOTER PAGINATION --- */}
        {filteredData.length > 0 && (
          <div className="border-t border-gray-100 p-4 bg-gray-50/50 flex flex-col sm:flex-row items-center justify-between gap-4 mt-auto print:hidden">
            <div className="flex items-center gap-2 text-xs text-gray-500 font-medium">
              Tampilkan: 
              <select 
                value={itemsPerPage} 
                onChange={(e) => setItemsPerPage(Number(e.target.value))}
                className="border border-gray-200 rounded-lg p-1.5 outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer bg-white"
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
          MODAL: FORM KEDATANGAN TAMU
          ========================================= */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200 print:hidden">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl border border-gray-100 flex flex-col max-h-[95vh] overflow-hidden">
            
            {/* Modal Header */}
            <div className="p-5 border-b border-gray-100 flex justify-between items-center bg-indigo-50/80">
              <h2 className="text-lg font-bold text-indigo-800 flex items-center gap-2">
                <LogIn className="text-indigo-600" size={20} /> Form Kedatangan Tamu
              </h2>
              <button 
                onClick={() => {
                  setShowAddModal(false); 
                  setFileDatang(null);
                  setFormData({ ...formData, nama: '', no_hp: '', instansi: '', tujuan: '', keterangan: '', waktu_datang: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false }) });
                }} 
                className="p-2 bg-white border border-gray-200 text-gray-500 hover:bg-red-50 hover:text-red-500 hover:border-red-200 rounded-full transition-colors shadow-sm"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto bg-gray-50/30">
              <form id="form-datang" onSubmit={handleSubmitDatang} className="space-y-5">
                
                <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-sm space-y-4">
                  <h3 className="text-xs font-bold text-gray-800 uppercase tracking-wider border-b border-gray-100 pb-2 mb-2 flex items-center gap-1.5"><Calendar size={14}/> Waktu Kunjungan</h3>
                  <div className="grid grid-cols-2 gap-4">
                    <Input field="tanggal" type="date" label="Tanggal" val={formData.tanggal} set={setFormData} obj={formData} />
                    <Input field="waktu_datang" type="time" label="Jam Datang" val={formData.waktu_datang} set={setFormData} obj={formData} />
                  </div>
                </div>

                <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-sm space-y-4">
                  <h3 className="text-xs font-bold text-gray-800 uppercase tracking-wider border-b border-gray-100 pb-2 mb-2 flex items-center gap-1.5"><UserCircle size={14}/> Identitas Tamu</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Input field="nama" label="Nama Lengkap Tamu" val={formData.nama} set={setFormData} obj={formData} req />
                    <Input field="no_hp" label="No. HP / Whatsapp" val={formData.no_hp} set={setFormData} obj={formData} req />
                    <div className="md:col-span-2">
                      <Input field="instansi" label="Asal Instansi / Perusahaan" val={formData.instansi} set={setFormData} obj={formData} req />
                    </div>
                  </div>
                </div>

                <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-sm space-y-4">
                  <h3 className="text-xs font-bold text-gray-800 uppercase tracking-wider border-b border-gray-100 pb-2 mb-2 flex items-center gap-1.5"><FileSpreadsheet size={14}/> Keperluan & Bukti</h3>
                  
                  <div>
                    <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1 mb-1 block">Tujuan / Keperluan Kunjungan</label>
                    <textarea 
                      required value={formData.tujuan} onChange={e => setFormData({...formData, tujuan: e.target.value})} 
                      className="w-full p-3 rounded-xl border border-gray-200 outline-none text-sm bg-gray-50 focus:bg-white focus:ring-2 focus:ring-indigo-500 transition-colors resize-none" 
                      rows="2" placeholder="Misal: Meeting dengan Bpk. Budi..."
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1 mb-1 block">Dokumentasi (Foto ID Card / Wajah)</label>
                    <div className="relative">
                       <Camera className="absolute left-3 top-2.5 text-gray-400" size={16} />
                       <input 
                         id="foto_datang_input" type="file" accept="image/*" required 
                         onChange={e => setFileDatang(e.target.files[0])} 
                         className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-xl text-xs bg-gray-50 file:mr-4 file:py-1.5 file:px-4 file:rounded-lg file:border-0 file:font-bold file:bg-indigo-100 file:text-indigo-700 hover:file:bg-indigo-200 cursor-pointer transition-colors" 
                       />
                    </div>
                  </div>

                  <Input field="keterangan" label="Keterangan Tambahan (Opsional)" val={formData.keterangan} set={setFormData} obj={formData} />
                </div>
                
              </form>
            </div>

            {/* Modal Footer */}
            <div className="p-5 border-t border-gray-100 bg-white">
              <button 
                type="submit" form="form-datang" disabled={loading} 
                className="w-full bg-indigo-600 text-white py-4 rounded-xl font-bold hover:bg-indigo-700 transition-all flex items-center justify-center gap-2 shadow-lg shadow-indigo-200 disabled:bg-gray-400 disabled:shadow-none text-lg"
              >
                <LogIn size={20}/> {loading ? 'Menyimpan...' : 'Catat Kedatangan Tamu'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* --- MODAL PENCATATAN KELUAR --- */}
      {checkoutModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200 print:hidden">
          <div className="bg-white p-6 rounded-3xl shadow-2xl max-w-sm w-full border border-gray-100">
             <div className="flex justify-between items-center mb-5 border-b border-gray-100 pb-3">
                <div>
                  <h3 className="font-bold text-red-700 flex items-center gap-2"><LogOut size={18}/> Catat Kepulangan</h3>
                  <p className="text-[10px] text-gray-500 font-bold uppercase tracking-wider mt-1">{checkoutModal.item?.nama}</p>
                </div>
                <button onClick={() => {setCheckoutModal({ isOpen: false, item: null }); setFileKeluar(null);}} className="text-gray-400 hover:bg-red-50 p-1.5 rounded-full hover:text-red-500 transition-colors">
                  <X size={18}/>
                </button>
             </div>
             
             <div className="space-y-5 mb-6">
                <div>
                  <label className="text-[10px] font-bold text-gray-500 uppercase ml-1">Jam Keluar</label>
                  <input type="time" value={waktuKeluar} onChange={(e) => setWaktuKeluar(e.target.value)} className="w-full mt-1.5 p-3 rounded-xl border border-gray-200 outline-none font-bold text-sm bg-gray-50 focus:ring-2 focus:ring-red-500" />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-gray-500 uppercase ml-1">Foto Bukti Kepulangan (ID Card Dikembalikan)</label>
                  <input type="file" accept="image/*" required onChange={e => setFileKeluar(e.target.files[0])} className="w-full mt-1.5 p-2 text-xs text-gray-500 border border-gray-200 rounded-xl bg-gray-50 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-[10px] file:font-bold file:bg-red-100 file:text-red-700 hover:file:bg-red-200 cursor-pointer" />
                </div>
             </div>
             
             <button onClick={handleCheckout} disabled={loading} className="w-full bg-red-600 text-white py-3.5 rounded-2xl font-bold hover:bg-red-700 transition-all shadow-lg shadow-red-200 disabled:bg-gray-400 disabled:shadow-none flex justify-center items-center gap-2">
               {loading ? 'Memproses...' : 'Konfirmasi Kepulangan'}
             </button>
          </div>
        </div>
      )}
    </div>
  );
}

// Sub Komponen Input Standard
function Input({ field, type = "text", label, val, set, obj, req = false }) {
  return (
    <div>
      <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1 mb-1 block">{label}</label>
      <input type={type} required={req} value={val} onChange={e => set({...obj, [field]: e.target.value})} className="w-full p-3 rounded-xl border border-gray-200 outline-none text-sm bg-gray-50 focus:bg-white focus:ring-2 focus:ring-indigo-500 transition-colors" />
    </div>
  );
}