import { useState, useEffect, useRef } from 'react';
import { supabase } from '../../../config/supabaseClient';
import { useAuth } from '../../../context/AuthContext';
import { uploadFile } from '../../../utils/uploadHelper';
import toast from 'react-hot-toast';
import { Plus, Edit, Trash2, X, AlertTriangle, QrCode, Download, Cross, FileSpreadsheet, Printer, ChevronDown, Search, ChevronLeft, ChevronRight } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { logActivity } from '../../../utils/logHelper';

export default function TabP3K() {
  const { user } = useAuth();
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [files, setFiles] = useState([]);
  const [searchTerm, setSearchTerm] = useState(''); 
  
  const [form, setForm] = useState({ lokasi_kantor: '', lokasi_p3k: '', tipe_kotak: '', keterangan: '' });

  const [editId, setEditId] = useState(null);
  const [deleteId, setDeleteId] = useState(null);
  const [existingFoto, setExistingFoto] = useState(null);
  const [qrModal, setQrModal] = useState({ isOpen: false, p3k: null });

  // --- STATE UNTUK MODAL FORM (TAMBAH/EDIT) ---
  const [showFormModal, setShowFormModal] = useState(false);

  // State & Ref untuk Dropdown Export
  const [showExportMenu, setShowExportMenu] = useState(false);
  const exportMenuRef = useRef(null);
  const qrRef = useRef();

  // --- STATE UNTUK PAGINATION ---
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10); // Default tampil 10 data

  const fetchData = async () => {
    const { data: res } = await supabase.from('list_p3k').select('*').order('created_at', { ascending: false });
    if (res) setData(res);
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

  // --- LOGIKA FILTER PENCARIAN ---
  const filteredData = data.filter(item => 
    item.lokasi_kantor?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    item.lokasi_p3k?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    item.tipe_kotak?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  // --- LOGIKA PAGINATION ---
  const totalPages = Math.ceil(filteredData.length / itemsPerPage);
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentItems = filteredData.slice(indexOfFirstItem, indexOfLastItem);

  const paginateNext = () => { if (currentPage < totalPages) setCurrentPage(currentPage + 1); };
  const paginatePrev = () => { if (currentPage > 1) setCurrentPage(currentPage - 1); };

  // --- HANDLER MODAL FORM ---
  const openAddModal = () => {
    setForm({ lokasi_kantor: '', lokasi_p3k: '', tipe_kotak: '', keterangan: '' });
    setExistingFoto(null);
    setEditId(null);
    setFiles([]);
    setShowFormModal(true);
  };

  const handleEditClick = (item) => {
    setForm({
      lokasi_kantor: item.lokasi_kantor || '',
      lokasi_p3k: item.lokasi_p3k || '',
      tipe_kotak: item.tipe_kotak || '',
      keterangan: item.keterangan || ''
    });
    setExistingFoto(item.foto_url); 
    setEditId(item.id);
    setFiles([]); 
    setShowFormModal(true);
  };

  const handleCancelForm = () => {
    setShowFormModal(false);
    setForm({ lokasi_kantor: '', lokasi_p3k: '', tipe_kotak: '', keterangan: '' });
    setExistingFoto(null);
    setEditId(null);
    setFiles([]);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      let urls = existingFoto;

      if (files.length > 0) {
        const uploadPromises = files.map(f => uploadFile(f, 'list-p3k'));
        urls = (await Promise.all(uploadPromises)).join(',');
      }

      const payload = { ...form, foto_url: urls };

      if (editId) {
        const { error } = await supabase.from('list_p3k').update(payload).eq('id', editId);
        if (error) throw error;
        await logActivity(user.id, 'UPDATE', 'Master P3K', `Memperbarui data kotak P3K di: ${payload.lokasi_p3k}`);
        toast.success('Data P3K diperbarui!');
      } else {
        const { error } = await supabase.from('list_p3k').insert([payload]);
        if (error) throw error;
        await logActivity(user.id, 'CREATE', 'Master P3K', `Menambahkan data kotak P3K baru di: ${payload.lokasi_p3k}`);
        toast.success('Data P3K tersimpan!');
      }

      handleCancelForm();
      fetchData();
    } catch (err) { 
      toast.error(err.message); 
    } finally { 
      setLoading(false); 
    }
  };

  const executeDelete = async () => {
    if (!deleteId) return;

    const targetData = data.find(d => d.id === deleteId);

    // Menggunakan .select() untuk mendeteksi RLS
    const { data: deletedData, error } = await supabase.from('list_p3k').delete().eq('id', deleteId).select();
    
    if (error) {
      toast.error('Gagal menghapus data!');
    } else if (!deletedData || deletedData.length === 0) {
      toast.error("Akses ditolak (RLS). Pastikan SQL izin Hapus sudah dijalankan.");
    } else { 
      if (targetData) await logActivity(user.id, 'DELETE', 'Master P3K', `Menghapus data kotak P3K di ${targetData.lokasi_p3k}`);
      toast.success('Data P3K dihapus!'); 
      fetchData(); 
    }
    setDeleteId(null);
  };

  const downloadQRCode = () => {
    const canvas = qrRef.current.querySelector("svg");
    const svgData = new XMLSerializer().serializeToString(canvas);
    const blob = new Blob([svgData], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `QR-P3K-${qrModal.p3k?.lokasi_p3k}.svg`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('QR Code P3K berhasil diunduh!');
  };

  const exportToExcel = () => {
    if (filteredData.length === 0) return toast.error("Tidak ada data untuk diekspor");

    const headers = ["Lokasi Kantor", "Lokasi Spesifik Kotak", "Tipe Kotak P3K", "Keterangan Tambahan", "Link Foto"];

    const rows = filteredData.map(item => [
      `"${item.lokasi_kantor}"`,
      `"${item.lokasi_p3k}"`, 
      `"${item.tipe_kotak}"`,
      `"${(item.keterangan || '').replace(/"/g, '""')}"`, 
      `"${item.foto_url ? item.foto_url.split(',').join('\n') : '-'}"`
    ]);

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map(e => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `Master_Data_Kotak_P3K_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    toast.success("File Excel berhasil diunduh!");
  };

  return (
    <div className="space-y-6 relative animate-in fade-in duration-300 print:m-0 print:p-0 print:w-full print:space-y-0">
      
      {/* PENGATURAN KERTAS UNTUK PDF */}
      <style type="text/css" media="print">
        {`
          @page { size: portrait; margin: 15mm; }
          body { -webkit-print-color-adjust: exact; print-color-adjust: exact; background-color: white !important; }
        `}
      </style>

      {/* HEADER CETAK (Hanya Muncul di PDF) */}
      <div className="hidden print:block text-center border-b-[3px] border-black pb-5 mb-8">
        <h1 className="text-2xl font-black uppercase tracking-widest text-black">Master Data Kotak P3K</h1>
        <p className="text-sm mt-2 text-black">Periode Cetak: {new Date().toLocaleString('id-ID', {day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit'}).replace(/\./g, '.')}</p>
      </div>

      {/* TABEL DATA P3K & ACTION BAR */}
      <div className="bg-white border border-gray-100 rounded-3xl overflow-hidden shadow-sm print:border-none print:shadow-none print:rounded-none print:mt-0 flex flex-col">
        
        {/* HEADER TABEL + PENCARIAN + TAMBAH + EXPORT */}
        <div className="p-5 border-b border-gray-100 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-gray-50/50 print:hidden">
          <div className="flex items-center gap-2">
            <Cross className="text-red-600" size={20} />
            <h2 className="font-bold text-gray-800">Inventaris Master P3K</h2>
          </div>
          
          <div className="flex flex-col sm:flex-row gap-3">
            {/* Pencarian */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
              <input 
                type="text" placeholder="Cari Lokasi / Tipe Kotak..." 
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-9 pr-4 py-2.5 rounded-xl border border-gray-200 text-xs outline-none focus:ring-2 focus:ring-red-500 w-full sm:w-64 bg-white"
              />
            </div>

            {/* Tombol Tambah Data */}
            <button 
              type="button" 
              onClick={openAddModal}
              className="flex items-center justify-center gap-2 px-5 py-2.5 bg-red-600 text-white rounded-xl font-bold hover:bg-red-700 transition-all shadow-md shadow-red-200 text-xs whitespace-nowrap"
            >
              <Plus size={16} /> Tambah Data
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

        <div className="overflow-x-auto print:overflow-visible pb-4">
          <table className="w-full text-sm text-left border-collapse print:text-xs">
            <thead className="bg-gray-50 text-gray-500 uppercase text-[10px] font-bold tracking-wider print:bg-white print:text-black print:border-b-[1.5px] print:border-black">
              <tr>
                <th className="p-4 border-b border-gray-100 print:px-2 print:py-4">Lokasi Kantor & Detail</th>
                <th className="p-4 border-b border-gray-100 print:px-2 print:py-4">Tipe Kotak P3K</th>
                <th className="p-4 border-b border-gray-100 print:px-2 print:py-4">Keterangan Tambahan</th>
                <th className="p-4 border-b border-gray-100 text-center print:px-2 print:py-4">Foto</th>
                <th className="p-4 border-b border-gray-100 text-center w-36 print:hidden">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50 print:divide-gray-300">
              {currentItems.length === 0 ? (
                <tr><td colSpan="5" className="p-8 text-center text-gray-400 font-medium">Belum ada master data Kotak P3K / Tidak ada hasil pencarian.</td></tr>
              ) : (
                currentItems.map(item => (
                  <tr key={item.id} className="hover:bg-red-50/30 transition-colors print:break-inside-avoid print:border-b print:border-gray-200">
                    
                    <td className="p-4 align-top print:px-2 print:py-6">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-red-100 text-red-600 flex items-center justify-center shrink-0 print:hidden">
                          <Cross size={18} />
                        </div>
                        <div>
                          <p className="font-bold text-gray-800 print:text-black">{item.lokasi_p3k}</p>
                          <p className="text-xs text-gray-500 mt-1 print:text-gray-600">{item.lokasi_kantor}</p>
                        </div>
                      </div>
                    </td>

                    <td className="p-4 align-middle print:px-2 print:py-6">
                      <span className="font-semibold text-red-600 bg-red-50 px-3 py-1.5 rounded-lg border border-red-100 print:bg-transparent print:border-none print:px-0 print:text-red-700">{item.tipe_kotak}</span>
                    </td>

                    <td className="p-4 text-xs text-gray-600 align-middle print:px-2 print:py-6 print:text-black">
                      {item.keterangan || '-'}
                    </td>

                    <td className="p-4 text-center align-middle print:px-2 print:py-6">
                      {item.foto_url ? (
                        <div className="flex justify-center gap-1 flex-wrap print:justify-start">
                          {item.foto_url.split(',').map((u, i) => (
                            <a key={i} href={u} target="_blank" rel="noreferrer" className="w-10 h-10 rounded-lg border border-gray-200 overflow-hidden hover:opacity-80 transition-opacity print:w-14 print:h-14 print:rounded-md print:border-gray-300">
                              <img src={u} alt="P3K" className="w-full h-full object-cover"/>
                            </a>
                          ))}
                        </div>
                      ) : <span className="text-gray-300 text-xs">-</span>}
                    </td>

                    <td className="p-4 text-center align-middle print:hidden">
                      <div className="flex justify-center gap-1.5">
                        <button onClick={() => setQrModal({ isOpen: true, p3k: item })} className="p-2 text-indigo-600 bg-indigo-50 hover:bg-indigo-600 hover:text-white rounded-lg transition-colors border border-indigo-100" title="QR Code P3K"><QrCode size={16} /></button>
                        <button onClick={() => handleEditClick(item)} className="p-2 text-blue-500 bg-blue-50 hover:bg-blue-600 hover:text-white rounded-lg transition-colors border border-blue-100" title="Edit"><Edit size={16} /></button>
                        <button onClick={() => setDeleteId(item.id)} className="p-2 text-red-500 bg-red-50 hover:bg-red-600 hover:text-white rounded-lg transition-colors border border-red-100" title="Hapus"><Trash2 size={16} /></button>
                      </div>
                    </td>

                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* --- FOOTER PAGINATION --- */}
        {filteredData.length > 0 && (
          <div className="border-t border-gray-100 p-4 bg-gray-50/50 flex flex-col sm:flex-row items-center justify-between gap-4 print:hidden">
            <div className="flex items-center gap-2 text-xs text-gray-500 font-medium">
              Tampilkan: 
              <select 
                value={itemsPerPage} 
                onChange={(e) => setItemsPerPage(Number(e.target.value))}
                className="border border-gray-200 rounded-lg p-1.5 outline-none focus:ring-2 focus:ring-red-500 cursor-pointer bg-white"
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

      {/* --- MODAL FORM (TAMBAH / EDIT) --- */}
      {showFormModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-in fade-in duration-200 print:hidden">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg border border-gray-100 flex flex-col max-h-[90vh]">
            
            {/* Modal Header */}
            <div className="p-5 border-b border-gray-100 flex justify-between items-center bg-gray-50/50 rounded-t-3xl">
              <h3 className={`font-bold flex items-center gap-2 ${editId ? 'text-yellow-700' : 'text-red-800'}`}>
                {editId ? <Edit size={18}/> : <Plus size={18}/>} 
                {editId ? 'Edit Data Kotak P3K' : 'Input Kotak P3K Baru'}
              </h3>
              <button onClick={handleCancelForm} className="p-1.5 bg-gray-100 text-gray-500 hover:bg-red-100 hover:text-red-500 rounded-full transition-colors">
                <X size={18} />
              </button>
            </div>

            {/* Modal Body / Form */}
            <div className="p-6 overflow-y-auto">
              <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                
                <div className="sm:col-span-2">
                  <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1">Lokasi Kantor</label>
                  <input required placeholder="Misal: UP2D" value={form.lokasi_kantor} onChange={e=>setForm({...form, lokasi_kantor: e.target.value})} className={`w-full mt-1 p-3 border rounded-xl text-sm outline-none bg-gray-50 focus:bg-white focus:ring-2 ${editId ? 'focus:ring-yellow-500' : 'focus:ring-red-500'} transition-colors`} />
                </div>

                <div className="sm:col-span-2">
                  <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1">Detail Lokasi Spesifik</label>
                  <input required placeholder="Misal: Dinding Lobby" value={form.lokasi_p3k} onChange={e=>setForm({...form, lokasi_p3k: e.target.value})} className={`w-full mt-1 p-3 border rounded-xl text-sm outline-none bg-gray-50 focus:bg-white focus:ring-2 ${editId ? 'focus:ring-yellow-500' : 'focus:ring-red-500'} transition-colors`} />
                </div>

                <div className="sm:col-span-2">
                  <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1">Tipe Standar Kotak</label>
                  <select required value={form.tipe_kotak} onChange={e=>setForm({...form, tipe_kotak: e.target.value})} className={`w-full mt-1 p-3 border rounded-xl text-sm outline-none bg-gray-50 focus:bg-white focus:ring-2 ${editId ? 'focus:ring-yellow-500' : 'focus:ring-red-500'} transition-colors cursor-pointer`}>
                    <option value="" disabled>Pilih Tipe Kotak...</option>
                    <option value="Tipe A (Untuk 25 Pekerja)">Tipe A (Untuk 25 Pekerja)</option>
                    <option value="Tipe B (Untuk 50 Pekerja)">Tipe B (Untuk 50 Pekerja)</option>
                    <option value="Tipe C (Untuk 100 Pekerja)">Tipe C (Untuk 100 Pekerja)</option>
                    <option value="Kotak Khusus Kendaraan">Kotak Khusus Kendaraan</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1">Keterangan (Opsional)</label>
                  <input placeholder="Keterangan..." value={form.keterangan} onChange={e=>setForm({...form, keterangan: e.target.value})} className={`w-full mt-1 p-3 border rounded-xl text-sm outline-none bg-gray-50 focus:bg-white focus:ring-2 ${editId ? 'focus:ring-yellow-500' : 'focus:ring-red-500'} transition-colors`} />
                </div>
                
                <div className="sm:col-span-2">
                  <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1">Foto Referensi P3K</label>
                  <input 
                    type="file" multiple accept="image/*" 
                    onChange={e=>setFiles(Array.from(e.target.files))} 
                    className="w-full mt-1 p-2 border rounded-xl text-xs bg-gray-50 text-gray-500 file:mr-4 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:font-bold file:bg-red-100 file:text-red-700 hover:file:bg-red-200 cursor-pointer transition-colors" 
                  />
                  {editId && <span className="text-[10px] text-gray-500 mt-1.5 italic block">*Kosongkan jika foto tidak diubah</span>}
                </div>

                <div className="sm:col-span-2 flex gap-3 mt-4 pt-4 border-t border-gray-100">
                  <button type="button" onClick={handleCancelForm} className="flex-1 bg-gray-100 text-gray-600 py-3.5 rounded-xl font-bold hover:bg-gray-200 transition-colors flex items-center justify-center">
                    Batal
                  </button>
                  <button type="submit" disabled={loading} className={`flex-1 text-white py-3.5 rounded-xl font-bold transition-colors shadow-lg flex items-center justify-center gap-2 ${editId ? 'bg-yellow-500 hover:bg-yellow-600 shadow-yellow-200' : 'bg-red-600 hover:bg-red-700 shadow-red-200'}`}>
                    {loading ? 'Menyimpan...' : (editId ? 'Update P3K' : 'Simpan P3K')}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* MODAL QR CODE P3K (Sembunyi saat print) */}
      {qrModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-in fade-in duration-200 print:hidden">
          <div className="bg-white p-6 rounded-3xl shadow-2xl max-w-sm w-full border border-gray-100 flex flex-col items-center">
            <div className="w-full flex justify-between items-center mb-4">
              <h3 className="font-bold text-gray-800 flex items-center gap-2"><QrCode size={18} className="text-red-500"/> QR Code P3K</h3>
              <button onClick={() => setQrModal({ isOpen: false, p3k: null })} className="text-gray-400 hover:text-red-500 bg-gray-50 rounded-full p-1.5"><X size={18}/></button>
            </div>
            
            <div ref={qrRef} className="p-4 bg-white border-2 border-red-100 rounded-2xl shadow-inner mb-4">
              <QRCodeSVG 
                value={`ZEKTRA-P3K:${qrModal.p3k?.id}`} 
                size={200} bgColor={"#ffffff"} fgColor={"#dc2626"} level={"H"} 
              />
            </div>
            
            <div className="text-center mb-6 w-full px-4 py-3 bg-red-50 rounded-xl border border-red-100">
              <p className="text-xs text-red-500 font-bold uppercase tracking-wider mb-1">{qrModal.p3k?.tipe_kotak}</p>
              <p className="text-lg font-black text-red-700 leading-tight">{qrModal.p3k?.lokasi_p3k}</p>
              <p className="text-[11px] text-gray-600 font-medium mt-1">{qrModal.p3k?.lokasi_kantor}</p>
            </div>

            <button onClick={downloadQRCode} className="w-full py-3.5 rounded-xl font-bold text-white bg-red-600 hover:bg-red-700 transition-colors shadow-lg flex items-center justify-center gap-2">
              <Download size={18} /> Download QR Code P3K
            </button>
          </div>
        </div>
      )}

      {/* MODAL HAPUS (Sembunyi saat print) */}
      {deleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4 animate-in fade-in duration-200 print:hidden">
          <div className="bg-white p-6 rounded-3xl shadow-2xl max-w-sm w-full text-center border border-gray-100">
            <div className="w-16 h-16 bg-red-50 text-red-500 rounded-full flex items-center justify-center mx-auto mb-4"><AlertTriangle size={32} /></div>
            <h3 className="text-xl font-bold text-gray-800 mb-2">Hapus Data P3K?</h3>
            <p className="text-sm text-gray-500 mb-6">Data fisik Kotak P3K ini akan dihapus dari sistem.</p>
            <div className="flex gap-3">
              <button onClick={() => setDeleteId(null)} className="flex-1 py-3 rounded-xl font-bold text-gray-600 bg-gray-100 hover:bg-gray-200 transition-colors">Batal</button>
              <button onClick={executeDelete} className="flex-1 py-3 rounded-xl font-bold text-white bg-red-600 hover:bg-red-700 shadow-lg shadow-red-200">Ya, Hapus</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}