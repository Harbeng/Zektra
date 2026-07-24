import { useState, useEffect, useRef } from 'react';
import { supabase } from '../../../config/supabaseClient';
import { useAuth } from '../../../context/AuthContext'; 
import toast from 'react-hot-toast';
import { Edit, Trash2, X, AlertTriangle, Recycle, FileSpreadsheet, Printer, Download, ChevronDown, Search, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { logActivity } from '../../../utils/logHelper';

export default function TabLimbah() {
  const { user } = useAuth(); 
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState(''); 
  
  const [form, setForm] = useState({ nama_limbah: '', kategori: 'B3', satuan: 'Kg' });
  const [editId, setEditId] = useState(null);
  const [deleteId, setDeleteId] = useState(null);

  // --- STATE UNTUK MODAL FORM (TAMBAH/EDIT) ---
  const [showFormModal, setShowFormModal] = useState(false);

  // State & Ref untuk Dropdown Export
  const [showExportMenu, setShowExportMenu] = useState(false);
  const exportMenuRef = useRef(null);

  // --- STATE UNTUK PAGINATION ---
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10); // Default tampil 10 data

  const fetchData = async () => {
    const { data: res } = await supabase.from('list_limbah').select('*').order('created_at', { ascending: false });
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
    item.nama_limbah?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    item.kategori?.toLowerCase().includes(searchTerm.toLowerCase())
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
    setForm({ nama_limbah: '', kategori: 'B3', satuan: 'Kg' });
    setEditId(null);
    setShowFormModal(true);
  };

  const handleEditClick = (item) => {
    setForm({
      nama_limbah: item.nama_limbah || '',
      kategori: item.kategori || 'B3',
      satuan: item.satuan || 'Kg'
    });
    setEditId(item.id);
    setShowFormModal(true);
  };

  const handleCancelForm = () => {
    setShowFormModal(false);
    setForm({ nama_limbah: '', kategori: 'B3', satuan: 'Kg' });
    setEditId(null);
  };


  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const payload = { nama_limbah: form.nama_limbah, kategori: form.kategori, satuan: form.satuan };

      if (editId) {
        const { error } = await supabase.from('list_limbah').update(payload).eq('id', editId);
        if (error) throw error;

        await logActivity(user.id, 'UPDATE', 'Master Limbah', `Memperbarui katalog limbah: ${payload.nama_limbah}`);
        toast.success('Katalog Limbah diperbarui!');
      } else {
        const { error } = await supabase.from('list_limbah').insert([payload]);
        if (error) throw error;

        await logActivity(user.id, 'CREATE', 'Master Limbah', `Menambahkan katalog limbah baru: ${payload.nama_limbah}`);
        toast.success('Katalog Limbah ditambahkan!');
      }

      handleCancelForm();
      fetchData();
    } catch (err) { toast.error(err.message); } 
    finally { setLoading(false); }
  };

  const executeDelete = async () => {
    if (!deleteId) return;
    const targetData = data.find(d => d.id === deleteId);

    // Menggunakan .select() untuk mendeteksi RLS Silent Failure
    const { data: deletedData, error } = await supabase.from('list_limbah').delete().eq('id', deleteId).select();
    
    if (error) {
      toast.error('Gagal menghapus data!');
    } else if (!deletedData || deletedData.length === 0) {
      toast.error("Akses ditolak (RLS). Pastikan SQL izin Hapus sudah dijalankan di Supabase.");
    } else { 
      if (targetData) await logActivity(user.id, 'DELETE', 'Master Limbah', `Menghapus katalog limbah ${targetData.nama_limbah}`);
      toast.success('Katalog dihapus!'); 
      fetchData(); 
    }
    setDeleteId(null);
  };

  const exportToExcel = () => {
    if (filteredData.length === 0) return toast.error("Tidak ada data untuk diekspor");

    const headers = ["Nama Limbah", "Kategori", "Satuan Ukur"];
    const rows = filteredData.map(item => [
      `"${item.nama_limbah}"`,
      `"${item.kategori}"`,
      `"${item.satuan}"`
    ]);

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map(e => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `Master_Data_Katalog_Limbah_${new Date().toISOString().split('T')[0]}.csv`);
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
        <h1 className="text-2xl font-black uppercase tracking-widest text-black">Master Data Katalog Limbah TPS</h1>
        <p className="text-sm mt-2 text-black">Periode Cetak: {new Date().toLocaleString('id-ID', {day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit'}).replace(/\./g, '.')}</p>
      </div>

      {/* TABEL HASIL */}
      <div className="bg-white border border-gray-100 rounded-3xl overflow-hidden shadow-sm print:border-none print:shadow-none print:rounded-none print:mt-0 flex flex-col">
        
        {/* HEADER TABEL + PENCARIAN + TAMBAH + ACTION BAR (DROPDOWN) */}
        <div className="p-5 border-b border-gray-100 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-emerald-50/50 print:hidden">
          <div className="flex items-center gap-2">
            <Recycle className="text-emerald-600" size={20} />
            <h2 className="font-bold text-gray-800">Katalog Jenis Limbah TPS</h2>
          </div>
          
          <div className="flex flex-col sm:flex-row gap-3">
            {/* Pencarian */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
              <input 
                type="text" placeholder="Cari Nama / Kategori..." 
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-9 pr-4 py-2.5 rounded-xl border border-gray-200 text-xs outline-none focus:ring-2 focus:ring-emerald-500 w-full sm:w-64 bg-white"
              />
            </div>

            {/* Tombol Tambah Data */}
            <button 
              type="button" 
              onClick={openAddModal}
              className="flex items-center justify-center gap-2 px-5 py-2.5 bg-emerald-600 text-white rounded-xl font-bold hover:bg-emerald-700 transition-all shadow-md shadow-emerald-200 text-xs whitespace-nowrap"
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
                <th className="p-4 border-b border-gray-100 print:px-2 print:py-4">Nama Limbah</th>
                <th className="p-4 border-b border-gray-100 text-center print:px-2 print:py-4">Kategori</th>
                <th className="p-4 border-b border-gray-100 text-center print:px-2 print:py-4">Satuan Ukur</th>
                <th className="p-4 border-b border-gray-100 text-center w-36 print:hidden">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50 print:divide-gray-300">
              {currentItems.length === 0 ? (
                <tr><td colSpan="4" className="p-16 text-center text-gray-400 font-medium">Belum ada katalog limbah / Tidak ada hasil pencarian.</td></tr>
              ) : currentItems.map(item => (
                <tr key={item.id} className="border-b border-gray-50 hover:bg-emerald-50/30 print:break-inside-avoid print:border-b print:border-gray-200 transition-colors">
                  <td className="p-4 font-bold text-gray-800 print:text-black print:px-2 print:py-5 align-middle">{item.nama_limbah}</td>
                  <td className="p-4 text-center print:px-2 print:py-5 align-middle">
                    <span className={`px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider border ${
                      item.kategori === 'B3' || item.kategori === 'Medis' ? 'bg-red-50 text-red-600 border-red-200 print:bg-transparent print:border-red-600 print:text-red-600' : 'bg-green-50 text-green-600 border-green-200 print:bg-transparent print:border-green-600 print:text-green-600'
                    }`}>
                      {item.kategori}
                    </span>
                  </td>
                  <td className="p-4 text-center font-bold text-gray-500 print:text-black print:px-2 print:py-5 align-middle">{item.satuan}</td>
                  <td className="p-4 text-center print:hidden align-middle">
                    <div className="flex justify-center gap-1.5">
                      <button onClick={() => handleEditClick(item)} className="p-2 text-blue-500 bg-blue-50 hover:bg-blue-600 hover:text-white rounded-lg transition-colors border border-blue-100" title="Edit"><Edit size={16} /></button>
                      <button onClick={() => setDeleteId(item.id)} className="p-2 text-red-500 bg-red-50 hover:bg-red-600 hover:text-white rounded-lg transition-colors border border-red-100" title="Hapus"><Trash2 size={16} /></button>
                    </div>
                  </td>
                </tr>
              ))}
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
                className="border border-gray-200 rounded-lg p-1.5 outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer bg-white"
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
              <h3 className={`font-bold flex items-center gap-2 ${editId ? 'text-yellow-700' : 'text-emerald-800'}`}>
                {editId ? <Edit size={18}/> : <Plus size={18}/>} 
                {editId ? 'Edit Master Limbah' : 'Input Master Limbah Baru'}
              </h3>
              <button onClick={handleCancelForm} className="p-1.5 bg-gray-100 text-gray-500 hover:bg-red-100 hover:text-red-500 rounded-full transition-colors">
                <X size={18} />
              </button>
            </div>

            {/* Modal Body / Form */}
            <div className="p-6 overflow-y-auto">
              <form onSubmit={handleSubmit} className="space-y-4">
                
                <div>
                  <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1">Nama Limbah</label>
                  <input 
                    required placeholder="Misal: Oli Bekas, Majun Terkontaminasi..." 
                    value={form.nama_limbah} onChange={e=>setForm({...form, nama_limbah: e.target.value})} 
                    className={`w-full mt-1 p-3 border rounded-xl text-sm outline-none bg-gray-50 focus:bg-white focus:ring-2 ${editId ? 'focus:border-yellow-500 focus:ring-yellow-200' : 'focus:border-emerald-500 focus:ring-emerald-200'} transition-colors`} 
                  />
                </div>

                <div>
                  <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1">Kategori</label>
                  <select 
                    value={form.kategori} onChange={e=>setForm({...form, kategori: e.target.value})} 
                    className={`w-full mt-1 p-3 border rounded-xl text-sm outline-none bg-gray-50 focus:bg-white focus:ring-2 ${editId ? 'focus:border-yellow-500 focus:ring-yellow-200' : 'focus:border-emerald-500 focus:ring-emerald-200'} transition-colors cursor-pointer`}
                  >
                    <option value="B3">Limbah B3</option>
                    <option value="Non-B3">Limbah Non-B3</option>
                    <option value="Domestik">Domestik</option>
                    <option value="Medis">Limbah Medis</option>
                  </select>
                </div>

                <div>
                  <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1">Satuan Ukur</label>
                  <select 
                    value={form.satuan} onChange={e=>setForm({...form, satuan: e.target.value})} 
                    className={`w-full mt-1 p-3 border rounded-xl text-sm outline-none bg-gray-50 focus:bg-white focus:ring-2 ${editId ? 'focus:border-yellow-500 focus:ring-yellow-200' : 'focus:border-emerald-500 focus:ring-emerald-200'} transition-colors cursor-pointer`}
                  >
                    <option value="Kg">Kg</option>
                    <option value="Liter">Liter</option>
                    <option value="Ton">Ton</option>
                    <option value="Pcs">Pcs</option>
                  </select>
                </div>

                <div className="flex gap-3 mt-6 pt-4 border-t border-gray-100">
                  <button type="button" onClick={handleCancelForm} className="flex-1 bg-gray-100 text-gray-600 py-3.5 rounded-xl font-bold hover:bg-gray-200 transition-colors flex items-center justify-center">
                    Batal
                  </button>
                  <button type="submit" disabled={loading} className={`flex-1 text-white py-3.5 rounded-xl font-bold transition-colors shadow-lg flex items-center justify-center gap-2 ${editId ? 'bg-yellow-500 hover:bg-yellow-600 shadow-yellow-200' : 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-200'}`}>
                    {loading ? 'Menyimpan...' : (editId ? 'Update Master' : 'Simpan Master')}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* MODAL HAPUS (Sembunyi saat print) */}
      {deleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4 print:hidden animate-in fade-in duration-200">
          <div className="bg-white p-6 rounded-3xl shadow-2xl max-w-sm w-full text-center border border-gray-100">
            <div className="w-16 h-16 bg-red-50 text-red-500 rounded-full flex items-center justify-center mx-auto mb-4"><AlertTriangle size={32} /></div>
            <h3 className="text-xl font-bold text-gray-800 mb-2">Hapus Katalog?</h3>
            <p className="text-sm text-gray-500 mb-6">Data ini akan dihapus permanen.</p>
            <div className="flex gap-3">
              <button onClick={() => setDeleteId(null)} className="flex-1 py-3 rounded-xl font-bold text-gray-600 bg-gray-100 hover:bg-gray-200 transition-colors">Batal</button>
              <button onClick={executeDelete} className="flex-1 py-3 rounded-xl font-bold text-white bg-red-600 hover:bg-red-700 transition-colors shadow-lg shadow-red-200">Ya, Hapus</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}