import { useState, useEffect, useRef } from 'react';
import { supabase } from '../../../config/supabaseClient';
import { useAuth } from '../../../context/AuthContext'; 
import { uploadFile } from '../../../utils/uploadHelper';
import toast from 'react-hot-toast';
import { Plus, Edit, Trash2, X, AlertTriangle, QrCode, Download, FileSpreadsheet, Printer, FireExtinguisher, ChevronDown, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react'; 
import { logActivity } from '../../../utils/logHelper';

export default function TabApar() {
  const { user } = useAuth(); 
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [files, setFiles] = useState([]);
  const [form, setForm] = useState({ lokasi_kantor: '', lokasi_apar: '', no_apar: '', merek: '', tipe: '', berat: '', keterangan: '' });
  const [searchTerm, setSearchTerm] = useState('');

  const [editId, setEditId] = useState(null);
  const [deleteId, setDeleteId] = useState(null);
  const [existingFoto, setExistingFoto] = useState(null);
  const [qrModal, setQrModal] = useState({ isOpen: false, apar: null });
  
  // --- STATE UNTUK MODAL FORM (TAMBAH/EDIT) ---
  const [showFormModal, setShowFormModal] = useState(false);

  // State & Ref untuk Dropdown Export
  const [showExportMenu, setShowExportMenu] = useState(false);
  const exportMenuRef = useRef(null);
  const qrRef = useRef(); 

  // --- STATE UNTUK PAGINATION ---
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10); 

  const fetchData = async () => {
    const { data: res } = await supabase.from('list_apar').select('*').order('created_at', { ascending: false });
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
    item.no_apar?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    item.lokasi_apar?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    item.merek?.toLowerCase().includes(searchTerm.toLowerCase())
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
    setForm({ lokasi_kantor: '', lokasi_apar: '', no_apar: '', merek: '', tipe: '', berat: '', keterangan: '' });
    setExistingFoto(null);
    setEditId(null);
    setFiles([]);
    setShowFormModal(true);
  };

  const handleEditClick = (item) => {
    setForm({
      lokasi_kantor: item.lokasi_kantor || '',
      lokasi_apar: item.lokasi_apar || '',
      no_apar: item.no_apar || '',
      merek: item.merek || '',
      tipe: item.tipe || '',
      berat: item.berat || '',
      keterangan: item.keterangan || ''
    });
    setExistingFoto(item.foto_url); 
    setEditId(item.id);
    setFiles([]); 
    setShowFormModal(true);
  };

  const handleCancelForm = () => {
    setShowFormModal(false);
    setForm({ lokasi_kantor: '', lokasi_apar: '', no_apar: '', merek: '', tipe: '', berat: '', keterangan: '' });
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
        const uploadPromises = files.map(f => uploadFile(f, 'list-apar'));
        urls = (await Promise.all(uploadPromises)).join(',');
      }

      const payload = { ...form, foto_url: urls };

      if (editId) {
        const { error } = await supabase.from('list_apar').update(payload).eq('id', editId);
        if (error) throw error;
        await logActivity(user.id, 'UPDATE', 'Master APAR', `Mengubah data inventaris APAR No: ${form.no_apar}`);
        toast.success('Data APAR diperbarui!');
      } else {
        const { error } = await supabase.from('list_apar').insert([payload]);
        if (error) throw error;
        await logActivity(user.id, 'CREATE', 'Master APAR', `Menambahkan inventaris APAR baru No: ${form.no_apar}`);
        toast.success('Data APAR tersimpan!');
      }

      handleCancelForm(); // Tutup modal dan reset state
      fetchData();
    } catch (err) { 
      toast.error(err.message); 
    } finally { 
      setLoading(false); 
    }
  };

  const confirmDelete = (id) => setDeleteId(id);
  const cancelDelete = () => setDeleteId(null);

  const executeDelete = async () => {
    if (!deleteId) return;
    const targetData = data.find(d => d.id === deleteId);
    
    // Perbaikan select() untuk RLS
    const { data: deletedData, error } = await supabase.from('list_apar').delete().eq('id', deleteId).select();
    
    if (error) {
      toast.error('Gagal menghapus data!');
    } else if (!deletedData || deletedData.length === 0) {
      toast.error('Akses ditolak (RLS). Pastikan izin Hapus sudah dibuka di Supabase.');
    } else {
      if (targetData) await logActivity(user.id, 'DELETE', 'Master APAR', `Menghapus APAR No: ${targetData.no_apar} dari inventaris`);
      toast.success('Data APAR dihapus!');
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
    link.download = `QR-APAR-${qrModal.apar?.no_apar}.svg`; 
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('QR Code berhasil diunduh!');
  };

  const exportToExcel = () => {
    if (filteredData.length === 0) return toast.error("Tidak ada data untuk diekspor");

    const headers = [
      "No APAR", "Lokasi Kantor", "Lokasi Spesifik", "Merek", "Tipe", "Berat (kg)", "Keterangan", "Link Foto"
    ];

    const rows = filteredData.map(item => [
      `"${item.no_apar}"`,
      `"${item.lokasi_kantor}"`, 
      `"${item.lokasi_apar}"`,
      `"${item.merek}"`,
      `"${item.tipe}"`,
      item.berat,
      `"${(item.keterangan || '').replace(/"/g, '""')}"`, 
      `"${item.foto_url ? item.foto_url.split(',').join('\n') : '-'}"`
    ]);

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map(e => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `Master_Data_APAR_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    toast.success("File Excel berhasil diunduh!");
  };

  return (
    <div className="space-y-6 relative print:m-0 print:p-0 print:w-full print:space-y-0">
      
      {/* PENGATURAN KERTAS UNTUK PDF */}
      <style type="text/css" media="print">
        {`
          @page { size: portrait; margin: 15mm; }
          body { -webkit-print-color-adjust: exact; print-color-adjust: exact; background-color: white !important; }
        `}
      </style>

      {/* HEADER CETAK (Hanya Muncul di PDF) */}
      <div className="hidden print:block text-center border-b-[3px] border-black pb-5 mb-8">
        <h1 className="text-2xl font-black uppercase tracking-widest text-black">Master Data Inventaris APAR</h1>
        <p className="text-sm mt-2 text-black">Periode Cetak: {new Date().toLocaleString('id-ID', {day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit'}).replace(/\./g, '.')}</p>
      </div>

      {/* TABEL HASIL & ACTION BAR HEADER */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden print:border-none print:shadow-none print:rounded-none flex flex-col">
        
        {/* HEADER TABEL + PENCARIAN + TAMBAH + EXPORT */}
        <div className="p-5 border-b border-gray-100 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-blue-50/30 print:hidden">
          <div className="flex items-center gap-2">
            <FireExtinguisher className="text-blue-600" size={20} />
            <h2 className="font-bold text-gray-800 text-lg">Inventaris Master APAR</h2>
          </div>
          
          <div className="flex flex-col sm:flex-row gap-3">
            {/* Pencarian */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
              <input 
                type="text" placeholder="Cari No APAR/Lokasi/Merek..." 
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-9 pr-4 py-2.5 rounded-xl border border-gray-200 text-xs outline-none focus:ring-2 focus:ring-blue-500 w-full sm:w-64 bg-white"
              />
            </div>

            {/* Tombol Tambah Data APAR */}
            <button 
              type="button" 
              onClick={openAddModal}
              className="flex items-center justify-center gap-2 px-5 py-2.5 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700 transition-all shadow-md shadow-blue-200 text-xs whitespace-nowrap"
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
          <table className="w-full text-left text-sm print:text-xs">
            <thead className="bg-gray-50 text-gray-500 uppercase text-[10px] font-bold tracking-wider print:bg-white print:text-black print:border-b-[1.5px] print:border-black">
              <tr>
                <th className="px-6 py-4 print:px-2 print:py-4">No APAR</th>
                <th className="px-4 py-4 print:px-2 print:py-4">Lokasi Kantor & Detail</th>
                <th className="px-4 py-4 print:px-2 print:py-4">Merek / Tipe</th>
                <th className="px-4 py-4 print:px-2 print:py-4 text-center">Berat</th>
                <th className="px-4 py-4 print:px-2 print:py-4 text-center">Foto</th>
                <th className="px-6 py-4 text-center print:hidden">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50 print:divide-gray-300">
              {currentItems.length === 0 ? (
                <tr><td colSpan="6" className="px-6 py-16 text-center text-gray-400 font-medium">Belum ada master data APAR / Tidak ada hasil pencarian.</td></tr>
              ) : (
                currentItems.map(item => (
                  <tr key={item.id} className="hover:bg-blue-50/20 transition-colors bg-white print:break-inside-avoid print:border-b print:border-gray-200">
                    <td className="px-6 py-4 align-top print:px-2 print:py-5">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100 shrink-0 print:hidden">
                          <FireExtinguisher size={18} />
                        </div>
                        <span className="font-black text-blue-600 print:text-black">{item.no_apar}</span>
                      </div>
                    </td>
                    <td className="px-4 py-4 align-top print:px-2 print:py-5">
                      <p className="font-bold text-gray-800 print:text-black">{item.lokasi_kantor}</p>
                      <p className="text-[10px] text-gray-500 mt-1 print:text-gray-600 leading-relaxed">{item.lokasi_apar}</p>
                    </td>
                    <td className="px-4 py-4 align-top print:px-2 print:py-5">
                      <p className="font-bold text-gray-800 print:text-black">{item.merek}</p>
                      <p className="text-[10px] text-gray-400 uppercase tracking-widest mt-1 print:text-gray-500">{item.tipe}</p>
                    </td>
                    <td className="px-4 py-4 align-top text-center print:px-2 print:py-5">
                      <span className="font-bold text-gray-700 print:text-black">{item.berat} kg</span>
                    </td>
                    <td className="px-4 py-4 align-top text-center print:px-2 print:py-5">
                      {item.foto_url ? (
                        <div className="flex flex-wrap justify-center gap-1.5 print:justify-start">
                          {item.foto_url.split(',').map((u, i) => (
                            <a key={i} href={u} target="_blank" rel="noreferrer" className="w-8 h-8 rounded border border-gray-200 overflow-hidden block hover:opacity-80 transition-opacity print:w-14 print:h-14 print:rounded-md print:border-gray-300">
                              <img src={u} alt="APAR" className="w-full h-full object-cover" />
                            </a>
                          ))}
                        </div>
                      ) : <span className="text-gray-300 text-xs">-</span>}
                    </td>
                    <td className="px-6 py-4 align-top text-center print:hidden">
                      <div className="flex justify-center gap-1.5">
                        <button onClick={() => setQrModal({ isOpen: true, apar: item })} className="p-2 text-indigo-600 bg-indigo-50 hover:bg-indigo-600 hover:text-white rounded-xl transition-colors" title="Tampilkan QR Code">
                          <QrCode size={16} />
                        </button>
                        <button onClick={() => handleEditClick(item)} className="p-2 text-blue-500 bg-blue-50 hover:bg-blue-600 hover:text-white rounded-xl transition-colors" title="Edit Data">
                          <Edit size={16} />
                        </button>
                        <button onClick={() => confirmDelete(item.id)} className="p-2 text-red-500 bg-red-50 hover:bg-red-600 hover:text-white rounded-xl transition-colors" title="Hapus Data">
                          <Trash2 size={16} />
                        </button>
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

      {/* --- MODAL FORM (TAMBAH / EDIT) --- */}
      {showFormModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-in fade-in duration-200 print:hidden">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl border border-gray-100 flex flex-col max-h-[90vh]">
            
            {/* Modal Header */}
            <div className="p-5 border-b border-gray-100 flex justify-between items-center bg-gray-50/50 rounded-t-3xl">
              <h3 className={`font-bold flex items-center gap-2 ${editId ? 'text-yellow-700' : 'text-blue-800'}`}>
                {editId ? <Edit size={18}/> : <Plus size={18}/>} 
                {editId ? 'Edit Data APAR' : 'Input Data Master APAR Baru'}
              </h3>
              <button onClick={handleCancelForm} className="p-1.5 bg-gray-100 text-gray-500 hover:bg-red-100 hover:text-red-500 rounded-full transition-colors">
                <X size={18} />
              </button>
            </div>

            {/* Modal Body / Form */}
            <div className="p-6 overflow-y-auto">
              <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-4">
                
                <div>
                  <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1">Lokasi Kantor</label>
                  <input required placeholder="Contoh: Gedung A" value={form.lokasi_kantor} onChange={e=>setForm({...form, lokasi_kantor: e.target.value})} className={`w-full mt-1 p-3 border rounded-xl text-sm outline-none bg-gray-50 focus:bg-white focus:ring-2 ${editId ? 'focus:ring-yellow-500' : 'focus:ring-blue-500'}`} />
                </div>

                <div>
                  <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1">Lokasi Spesifik</label>
                  <input required placeholder="Contoh: Lantai 2, Lorong Kanan" value={form.lokasi_apar} onChange={e=>setForm({...form, lokasi_apar: e.target.value})} className={`w-full mt-1 p-3 border rounded-xl text-sm outline-none bg-gray-50 focus:bg-white focus:ring-2 ${editId ? 'focus:ring-yellow-500' : 'focus:ring-blue-500'}`} />
                </div>

                <div>
                  <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1">No Urut APAR</label>
                  <input required placeholder="Nomor APAR" value={form.no_apar} onChange={e=>setForm({...form, no_apar: e.target.value})} className={`w-full mt-1 p-3 border rounded-xl text-sm outline-none bg-gray-50 focus:bg-white focus:ring-2 ${editId ? 'focus:ring-yellow-500' : 'focus:ring-blue-500'}`} />
                </div>

                <div>
                  <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1">Merek APAR</label>
                  <input required placeholder="Merek APAR" value={form.merek} onChange={e=>setForm({...form, merek: e.target.value})} className={`w-full mt-1 p-3 border rounded-xl text-sm outline-none bg-gray-50 focus:bg-white focus:ring-2 ${editId ? 'focus:ring-yellow-500' : 'focus:ring-blue-500'}`} />
                </div>

                <div>
                  <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1">Jenis/Tipe Isi</label>
                  <input required placeholder="Powder / CO2 / Foam" value={form.tipe} onChange={e=>setForm({...form, tipe: e.target.value})} className={`w-full mt-1 p-3 border rounded-xl text-sm outline-none bg-gray-50 focus:bg-white focus:ring-2 ${editId ? 'focus:ring-yellow-500' : 'focus:ring-blue-500'}`} />
                </div>

                <div>
                  <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1">Berat Netto (kg)</label>
                  <input required type="number" step="0.1" placeholder="Berat (kg)" value={form.berat} onChange={e=>setForm({...form, berat: e.target.value})} className={`w-full mt-1 p-3 border rounded-xl text-sm outline-none bg-gray-50 focus:bg-white focus:ring-2 ${editId ? 'focus:ring-yellow-500' : 'focus:ring-blue-500'}`} />
                </div>

                <div className="md:col-span-2">
                  <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1">Keterangan Tambahan</label>
                  <input placeholder="Keterangan..." value={form.keterangan} onChange={e=>setForm({...form, keterangan: e.target.value})} className={`w-full mt-1 p-3 border rounded-xl text-sm outline-none bg-gray-50 focus:bg-white focus:ring-2 ${editId ? 'focus:ring-yellow-500' : 'focus:ring-blue-500'}`} />
                </div>

                <div className="md:col-span-2">
                  <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1">Foto Referensi APAR</label>
                  <input 
                    type="file" multiple accept="image/*" 
                    onChange={e=>setFiles(Array.from(e.target.files))} 
                    className="w-full mt-1 p-2 border rounded-xl text-xs bg-gray-50 file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:font-bold file:bg-blue-100 file:text-blue-700 cursor-pointer" 
                  />
                  {editId && <span className="text-[10px] text-gray-500 mt-1 italic font-medium block">*Kosongkan jika foto tidak diubah</span>}
                </div>

                <div className="md:col-span-2 flex gap-3 mt-4 pt-4 border-t border-gray-100">
                  <button type="button" onClick={handleCancelForm} className="bg-gray-100 text-gray-600 px-6 py-3.5 rounded-xl font-bold hover:bg-gray-200 transition-colors flex items-center justify-center gap-2">
                    Batal
                  </button>
                  <button type="submit" disabled={loading} className={`flex-1 text-white py-3.5 rounded-xl font-bold transition-colors shadow-lg flex items-center justify-center gap-2 ${editId ? 'bg-yellow-500 hover:bg-yellow-600 shadow-yellow-200' : 'bg-blue-600 hover:bg-blue-700 shadow-blue-200'}`}>
                    {loading ? 'Menyimpan...' : (editId ? 'Update Data APAR' : 'Simpan Data APAR')}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* --- MODAL QR CODE (Sembunyi saat print) --- */}
      {qrModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm animate-in fade-in duration-200 print:hidden">
          <div className="bg-white p-6 rounded-3xl shadow-2xl max-w-sm w-full mx-4 animate-in zoom-in-95 duration-200 border border-gray-100 flex flex-col items-center">
            <div className="w-full flex justify-between items-center mb-4">
              <h3 className="font-bold text-gray-800 flex items-center gap-2"><QrCode size={18} className="text-blue-500"/> QR Code APAR</h3>
              <button onClick={() => setQrModal({ isOpen: false, apar: null })} className="text-gray-400 hover:text-red-500 bg-gray-50 rounded-full p-1"><X size={18}/></button>
            </div>
            
            <div ref={qrRef} className="p-4 bg-white border-2 border-gray-100 rounded-2xl shadow-inner mb-4">
              <QRCodeSVG 
                value={`ZEKTRA-APAR:${qrModal.apar?.id}`} 
                size={200}
                bgColor={"#ffffff"}
                fgColor={"#000000"}
                level={"H"} 
              />
            </div>
            
            <div className="text-center mb-6 w-full px-4 py-3 bg-blue-50 rounded-xl border border-blue-100">
              <p className="text-xs text-gray-500 font-bold uppercase tracking-wider mb-1">NO. APAR:</p>
              <p className="text-lg font-black text-blue-700">{qrModal.apar?.no_apar}</p>
              <p className="text-[11px] text-gray-600 font-medium mt-1">{qrModal.apar?.lokasi_apar}</p>
            </div>

            <button 
              onClick={downloadQRCode}
              className="w-full py-3 rounded-xl font-bold text-white bg-blue-600 hover:bg-blue-700 transition-colors shadow-lg flex items-center justify-center gap-2"
            >
              <Download size={18} /> Download QR Code
            </button>
          </div>
        </div>
      )}

      {/* CUSTOM POPUP CONFIRMATION DELETE (Sembunyi saat print) */}
      {deleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm animate-in fade-in duration-200 print:hidden">
          <div className="bg-white p-6 rounded-3xl shadow-2xl max-w-sm w-full mx-4 animate-in zoom-in-95 duration-200 border border-gray-100">
            <div className="flex flex-col items-center text-center">
              <div className="w-16 h-16 bg-red-50 text-red-500 rounded-full flex items-center justify-center mb-4">
                <AlertTriangle size={32} />
              </div>
              <h3 className="text-xl font-bold text-gray-800 mb-2">Hapus Data APAR?</h3>
              <p className="text-sm text-gray-500 mb-8 leading-relaxed">
                Tindakan ini tidak dapat dibatalkan. Data inventaris APAR ini akan dihapus permanen dari sistem.
              </p>
              <div className="flex gap-3 w-full">
                <button onClick={cancelDelete} className="flex-1 py-3 rounded-xl font-bold text-gray-600 bg-gray-100 hover:bg-gray-200 transition-colors">
                  Batal
                </button>
                <button onClick={executeDelete} className="flex-1 py-3 rounded-xl font-bold text-white bg-red-600 hover:bg-red-700 transition-colors shadow-lg shadow-red-200">
                  Ya, Hapus
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}