import { useState, useEffect, useRef } from 'react';
import { supabase } from '../../../config/supabaseClient';
import { useAuth } from '../../../context/AuthContext'; 
import { uploadFile } from '../../../utils/uploadHelper';
import toast from 'react-hot-toast';
import { Plus, Edit, Trash2, X, AlertTriangle, Shield, HardHat, FileSpreadsheet, Printer, Download, ChevronDown, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { logActivity } from '../../../utils/logHelper';

export default function TabApd() {
  const { user } = useAuth(); 
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [files, setFiles] = useState([]);
  const [searchTerm, setSearchTerm] = useState(''); 
  
  const [form, setForm] = useState({ 
    nama_apd: '', 
    jenis_apd: '', 
    jumlah: '' 
  });

  const [editId, setEditId] = useState(null);
  const [deleteId, setDeleteId] = useState(null);
  const [existingFoto, setExistingFoto] = useState(null);

  // --- STATE UNTUK MODAL FORM (TAMBAH/EDIT) ---
  const [showFormModal, setShowFormModal] = useState(false);

  // State & Ref untuk Dropdown Export
  const [showExportMenu, setShowExportMenu] = useState(false);
  const exportMenuRef = useRef(null);

  // --- STATE UNTUK PAGINATION ---
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10); // Default tampil 10 data

  const fetchData = async () => {
    const { data: res, error } = await supabase
      .from('list_apd')
      .select('*')
      .order('created_at', { ascending: false });
    
    if (error) toast.error('Gagal memuat data APD');
    else setData(res || []);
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
    item.nama_apd?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    item.jenis_apd?.toLowerCase().includes(searchTerm.toLowerCase())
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
    setForm({ nama_apd: '', jenis_apd: '', jumlah: '' });
    setExistingFoto(null);
    setEditId(null);
    setFiles([]);
    setShowFormModal(true);
  };

  const handleEditClick = (item) => {
    setForm({
      nama_apd: item.nama_apd || '',
      jenis_apd: item.jenis_apd || '',
      jumlah: item.jumlah || ''
    });
    setExistingFoto(item.foto_url); 
    setEditId(item.id);
    setFiles([]); 
    setShowFormModal(true);
  };

  const handleCancelForm = () => {
    setShowFormModal(false);
    setForm({ nama_apd: '', jenis_apd: '', jumlah: '' });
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
        const uploadPromises = files.map(f => uploadFile(f, 'list-apd'));
        urls = (await Promise.all(uploadPromises)).join(',');
      }

      const payload = { 
        nama_apd: form.nama_apd.toUpperCase(), 
        jenis_apd: form.jenis_apd.toUpperCase(),
        jumlah: parseInt(form.jumlah),
        foto_url: urls 
      };

      if (editId) {
        const { error } = await supabase.from('list_apd').update(payload).eq('id', editId);
        if (error) throw error;
        
        await logActivity(user.id, 'UPDATE', 'Master APD', `Memperbarui data inventaris APD: ${payload.nama_apd}`);
        toast.success('Master Data APD diperbarui!');
      } else {
        const { error } = await supabase.from('list_apd').insert([payload]);
        if (error) throw error;

        await logActivity(user.id, 'CREATE', 'Master APD', `Menambahkan stok APD baru: ${payload.nama_apd} (${payload.jumlah} Pcs)`);
        toast.success('Master Data APD baru tersimpan!');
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

    const { data: deletedData, error } = await supabase.from('list_apd').delete().eq('id', deleteId).select();
    
    if (error) {
      toast.error('Gagal menghapus data! Pastikan tidak ada peminjaman yang terikat.');
    } else if (!deletedData || deletedData.length === 0) {
      toast.error("Akses ditolak (RLS). Pastikan SQL izin Hapus sudah dijalankan.");
    } else { 
      if (targetData) await logActivity(user.id, 'DELETE', 'Master APD', `Menghapus APD ${targetData.nama_apd} dari gudang inventaris`);
      toast.success('Data APD dihapus!'); 
      fetchData(); 
    }
    setDeleteId(null);
  };

  const exportToExcel = () => {
    if (filteredData.length === 0) return toast.error("Tidak ada data untuk diekspor");

    const headers = [
      "Nama APD", "Varian / Jenis", "Total Aset (Pcs)", 
      "Kondisi Bagus", "Kondisi Rusak", "Kondisi Hilang", "Link Foto"
    ];

    const rows = filteredData.map(item => {
      const rusak = item.jumlah_rusak || 0;
      const hilang = item.jumlah_hilang || 0;
      const bagus = item.jumlah - rusak - hilang;

      return [
        `"${item.nama_apd}"`,
        `"${item.jenis_apd}"`,
        item.jumlah,
        bagus,
        rusak,
        hilang,
        `"${item.foto_url ? item.foto_url.split(',').join('\n') : '-'}"`
      ];
    });

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map(e => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `Master_Data_APD_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    toast.success("File Excel berhasil diunduh!");
  };

  return (
    <div className="space-y-6 relative animate-in fade-in duration-300 print:space-y-0 print:m-0 print:p-0 print:w-full">
      
      {/* PENGATURAN KERTAS UNTUK PDF */}
      <style type="text/css" media="print">
        {`
          @page { size: portrait; margin: 15mm; }
          body { -webkit-print-color-adjust: exact; print-color-adjust: exact; background-color: white !important; }
        `}
      </style>

      {/* HEADER CETAK (Hanya Muncul di PDF) */}
      <div className="hidden print:block text-center border-b-[3px] border-black pb-5 mb-8">
        <h1 className="text-2xl font-black uppercase tracking-widest text-black">Master Data Inventaris APD</h1>
        <p className="text-sm mt-2 text-black">Periode Cetak: {new Date().toLocaleString('id-ID', {day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit'}).replace(/\./g, '.')}</p>
      </div>

      {/* --- TABEL DATA APD & ACTION BAR --- */}
      <div className="bg-white border border-gray-100 rounded-3xl overflow-hidden shadow-sm print:border-none print:shadow-none print:rounded-none print:mt-0 flex flex-col">
        
        {/* HEADER TABEL + PENCARIAN + TAMBAH + EXPORT */}
        <div className="p-5 border-b border-gray-100 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-gray-50/50 print:hidden">
          <div className="flex items-center gap-2">
            <HardHat className="text-green-600" size={20} />
            <h2 className="font-bold text-gray-800 text-lg">Inventaris Master APD</h2>
          </div>
          
          <div className="flex flex-col sm:flex-row gap-3">
            {/* Pencarian */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
              <input 
                type="text" placeholder="Cari Nama/Varian APD..." 
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-9 pr-4 py-2.5 rounded-xl border border-gray-200 text-xs outline-none focus:ring-2 focus:ring-green-500 w-full sm:w-64 bg-white"
              />
            </div>

            {/* Tombol Tambah Data APD */}
            <button 
              type="button" 
              onClick={openAddModal}
              className="flex items-center justify-center gap-2 px-5 py-2.5 bg-green-600 text-white rounded-xl font-bold hover:bg-green-700 transition-all shadow-md shadow-green-200 text-xs whitespace-nowrap"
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
          <table className="w-full text-sm text-left print:text-xs">
            <thead className="bg-gray-50 text-gray-500 uppercase text-[10px] font-bold tracking-wider print:bg-white print:text-black print:border-b-[1.5px] print:border-black">
              <tr>
                <th className="p-4 border-b border-gray-100 print:px-2 print:py-4">Nama & Varian APD</th>
                <th className="p-4 border-b border-gray-100 text-center print:px-2 print:py-4">Total Aset</th>
                <th className="p-4 border-b border-gray-100 text-center print:px-2 print:py-4">Kondisi (Bagus / Rusak / Hilang)</th>
                <th className="p-4 border-b border-gray-100 text-center print:px-2 print:py-4">Foto Referensi</th>
                <th className="p-4 border-b border-gray-100 text-center w-36 print:hidden">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50 print:divide-gray-300">
              {currentItems.length === 0 ? (
                <tr><td colSpan="5" className="p-16 text-center text-gray-400 font-medium">Belum ada master data APD / Tidak ada hasil pencarian.</td></tr>
              ) : (
                currentItems.map(item => {
                  const rusak = item.jumlah_rusak || 0;
                  const hilang = item.jumlah_hilang || 0;
                  const bagus = item.jumlah - rusak - hilang;

                  return (
                    <tr key={item.id} className="hover:bg-green-50/30 transition-colors print:break-inside-avoid print:border-b print:border-gray-200">
                      <td className="p-4 print:px-2 print:py-6 align-middle">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-full bg-green-50 text-green-600 flex items-center justify-center shrink-0 border border-green-100 print:hidden">
                            <Shield size={18} />
                          </div>
                          <div>
                            <p className="font-black text-gray-800 tracking-tight print:text-black">{item.nama_apd}</p>
                            <p className="text-xs font-bold text-green-600 uppercase mt-0.5 print:text-gray-600">{item.jenis_apd}</p>
                          </div>
                        </div>
                      </td>

                      <td className="p-4 text-center align-middle print:px-2 print:py-6">
                        <span className="text-lg font-black text-gray-700 print:text-black">{item.jumlah}</span>
                        <span className="text-xs text-gray-400 ml-1 print:text-black">Pcs</span>
                      </td>

                      <td className="p-4 align-middle print:px-2 print:py-6">
                        <div className="flex justify-center gap-3 text-xs">
                          <div className="text-center" title="Kondisi Bagus/Layak Pakai">
                            <p className="text-gray-400 font-medium mb-1 print:text-black print:mb-0">Bagus</p>
                            <span className="bg-green-100 text-green-700 px-3 py-1 rounded-lg font-bold print:bg-transparent print:text-green-700 print:border print:border-green-600 print:mt-1 print:inline-block">{bagus}</span>
                          </div>
                          <div className="text-center" title="Kondisi Rusak/Kotor (Dilaporkan saat monitoring/pengembalian)">
                            <p className="text-gray-400 font-medium mb-1 print:text-black print:mb-0">Rusak</p>
                            <span className={`${rusak > 0 ? 'bg-orange-100 text-orange-700' : 'bg-gray-100 text-gray-500'} px-3 py-1 rounded-lg font-bold print:bg-transparent print:border ${rusak > 0 ? 'print:border-orange-600 print:text-orange-700' : 'print:border-gray-400 print:text-gray-500'} print:mt-1 print:inline-block`}>{rusak}</span>
                          </div>
                          <div className="text-center" title="Jumlah Hilang (Ditemukan selisih saat audit/monitoring)">
                            <p className="text-gray-400 font-medium mb-1 print:text-black print:mb-0">Hilang</p>
                            <span className={`${hilang > 0 ? 'bg-red-100 text-red-700' : 'bg-gray-100 text-gray-500'} px-3 py-1 rounded-lg font-bold print:bg-transparent print:border ${hilang > 0 ? 'print:border-red-600 print:text-red-700' : 'print:border-gray-400 print:text-gray-500'} print:mt-1 print:inline-block`}>{hilang}</span>
                          </div>
                        </div>
                      </td>

                      <td className="p-4 text-center align-middle print:px-2 print:py-6">
                        {item.foto_url ? (
                          <div className="flex justify-center gap-1 print:justify-start">
                            {item.foto_url.split(',').map((u, i) => (
                              <a key={i} href={u} target="_blank" rel="noreferrer" className="w-10 h-10 rounded-lg border border-gray-200 overflow-hidden hover:scale-110 transition-transform print:w-14 print:h-14 print:rounded-md print:border-gray-300">
                                <img src={u} alt="APD" className="w-full h-full object-cover"/>
                              </a>
                            ))}
                          </div>
                        ) : <span className="text-gray-300 text-xs">-</span>}
                      </td>

                      <td className="p-4 text-center align-middle print:hidden">
                        <div className="flex justify-center gap-1.5">
                          <button onClick={() => handleEditClick(item)} className="p-2 text-blue-500 bg-blue-50 hover:bg-blue-600 hover:text-white rounded-lg transition-colors border border-blue-100" title="Edit Master Data"><Edit size={16} /></button>
                          <button onClick={() => setDeleteId(item.id)} className="p-2 text-red-500 bg-red-50 hover:bg-red-600 hover:text-white rounded-lg transition-colors border border-red-100" title="Hapus"><Trash2 size={16} /></button>
                        </div>
                      </td>
                    </tr>
                  );
                })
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
                className="border border-gray-200 rounded-lg p-1.5 outline-none focus:ring-2 focus:ring-green-500 cursor-pointer bg-white"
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
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md border border-gray-100 flex flex-col max-h-[90vh]">
            
            {/* Modal Header */}
            <div className="p-5 border-b border-gray-100 flex justify-between items-center bg-gray-50/50 rounded-t-3xl">
              <h3 className={`font-bold flex items-center gap-2 ${editId ? 'text-yellow-700' : 'text-green-800'}`}>
                {editId ? <Edit size={18}/> : <Plus size={18}/>} 
                {editId ? 'Edit Stok APD' : 'Input Master Stok APD Baru'}
              </h3>
              <button onClick={handleCancelForm} className="p-1.5 bg-gray-100 text-gray-500 hover:bg-red-100 hover:text-red-500 rounded-full transition-colors">
                <X size={18} />
              </button>
            </div>

            {/* Modal Body / Form */}
            <div className="p-6 overflow-y-auto">
              <form onSubmit={handleSubmit} className="space-y-4">
                
                <div>
                  <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1">Nama APD</label>
                  <input 
                    required list="nama-apd-list" placeholder="Contoh: HELM SAFETY" 
                    value={form.nama_apd} onChange={e=>setForm({...form, nama_apd: e.target.value})} 
                    className={`w-full mt-1 p-3 border rounded-xl text-sm outline-none bg-gray-50 focus:bg-white focus:ring-2 ${editId ? 'focus:border-yellow-500 focus:ring-yellow-200' : 'focus:border-green-500 focus:ring-green-200'} transition-colors`} 
                  />
                  <datalist id="nama-apd-list">
                    <option value="HELM SAFETY" />
                    <option value="SEPATU SAFETY" />
                    <option value="ROMPI KERJA" />
                    <option value="FULL BODY HARNESS" />
                    <option value="SARUNG TANGAN" />
                    <option value="KACAMATA SAFETY" />
                  </datalist>
                </div>

                <div>
                  <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1">Varian / Warna</label>
                  <input 
                    required placeholder="Contoh: BIRU" 
                    value={form.jenis_apd} onChange={e=>setForm({...form, jenis_apd: e.target.value})} 
                    className={`w-full mt-1 p-3 border rounded-xl text-sm outline-none bg-gray-50 focus:bg-white focus:ring-2 ${editId ? 'focus:border-yellow-500 focus:ring-yellow-200' : 'focus:border-green-500 focus:ring-green-200'} transition-colors`} 
                  />
                </div>
                
                <div>
                  <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1">Jumlah Beli/Aset Awal</label>
                  <input 
                    required type="number" min="1" placeholder="Jumlah Total Beli/Aset (Pcs)" 
                    value={form.jumlah} onChange={e=>setForm({...form, jumlah: e.target.value})} 
                    className={`w-full mt-1 p-3 border rounded-xl text-sm outline-none bg-gray-50 focus:bg-white focus:ring-2 ${editId ? 'focus:border-yellow-500 focus:ring-yellow-200' : 'focus:border-green-500 focus:ring-green-200'} transition-colors`} 
                  />
                </div>

                <div>
                  <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1">Foto Referensi APD</label>
                  <input 
                    id="input-foto-apd" type="file" multiple accept="image/*" 
                    onChange={e=>setFiles(Array.from(e.target.files))} 
                    className="w-full mt-1 p-2 border rounded-xl text-xs bg-gray-50 text-gray-500 file:mr-4 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:font-bold file:bg-green-100 file:text-green-700 hover:file:bg-green-200 cursor-pointer transition-colors" 
                  />
                  {editId && <span className="text-[10px] text-gray-500 mt-1.5 italic block">*Kosongkan jika foto tidak diubah</span>}
                </div>

                <div className="flex gap-3 mt-6 pt-4 border-t border-gray-100">
                  <button type="button" onClick={handleCancelForm} className="flex-1 bg-gray-100 text-gray-600 py-3.5 rounded-xl font-bold hover:bg-gray-200 transition-colors flex items-center justify-center">
                    Batal
                  </button>
                  <button type="submit" disabled={loading} className={`flex-1 text-white py-3.5 rounded-xl font-bold transition-colors shadow-lg flex items-center justify-center gap-2 ${editId ? 'bg-yellow-500 hover:bg-yellow-600 shadow-yellow-200' : 'bg-green-600 hover:bg-green-700 shadow-green-200'}`}>
                    {loading ? 'Menyimpan...' : (editId ? 'Update Master' : 'Simpan Master')}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* --- MODAL KONFIRMASI HAPUS (Sembunyi saat print) --- */}
      {deleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm animate-in fade-in duration-200 print:hidden">
          <div className="bg-white p-6 rounded-3xl shadow-2xl max-w-sm w-full mx-4 animate-in zoom-in-95 duration-200 border border-gray-100">
            <div className="flex flex-col items-center text-center">
              <div className="w-16 h-16 bg-red-50 text-red-500 rounded-full flex items-center justify-center mx-auto mb-4">
                <AlertTriangle size={32} />
              </div>
              <h3 className="text-xl font-bold text-gray-800 mb-2">Hapus Data APD?</h3>
              <p className="text-sm text-gray-500 mb-8 leading-relaxed">
                Apakah Anda yakin? Seluruh data stok untuk APD ini akan hilang dari sistem.
              </p>
              <div className="flex gap-3 w-full">
                <button onClick={() => setDeleteId(null)} className="flex-1 py-3 rounded-xl font-bold text-gray-600 bg-gray-100 hover:bg-gray-200 transition-colors">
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