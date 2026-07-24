import { useState, useEffect, useRef } from 'react';
import { supabase } from '../../config/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import { uploadFile } from '../../utils/uploadHelper';
import toast from 'react-hot-toast';
import { logActivity } from '../../utils/logHelper';
import { notifySupervisors } from '../../utils/notificationHelper';
import { ChevronLeft, ChevronRight, MessageSquareWarning, Image as ImageIcon, History, Plus, X, Download, FileSpreadsheet, Printer, ChevronDown } from 'lucide-react';

export default function Pengaduan() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [pengaduanList, setPengaduanList] = useState([]);
  
  const [formData, setFormData] = useState({
    jenis_pengaduan: 'Kondisi Tidak Aman (Unsafe Condition)',
    waktu: '',
    keterangan: '',
  });
  const [files, setFiles] = useState([]);

  // --- STATE UNTUK MODAL FORM ---
  const [showAddModal, setShowAddModal] = useState(false);

  // State & Ref untuk Dropdown Export
  const [showExportMenu, setShowExportMenu] = useState(false);
  const exportMenuRef = useRef(null);

  // --- STATE UNTUK PAGINATION ---
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10); // Default tampil 10 data

  const fetchPengaduan = async () => {
    if (!user) return;

    const { data, error } = await supabase
      .from('pengaduan')
      .select('*')
      .eq('user_id', user.id) // Filter agar hanya memunculkan milik user ini saja
      .order('waktu', { ascending: false }); 

    if (error) console.error("Error fetching pengaduan:", error);
    else setPengaduanList(data || []);
  };

  useEffect(() => {
    fetchPengaduan();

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
  const totalPages = Math.ceil(pengaduanList.length / itemsPerPage);
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentItems = pengaduanList.slice(indexOfFirstItem, indexOfLastItem);

  const paginateNext = () => { if (currentPage < totalPages) setCurrentPage(currentPage + 1); };
  const paginatePrev = () => { if (currentPage > 1) setCurrentPage(currentPage - 1); };

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleFileChange = (e) => {
    setFiles(Array.from(e.target.files));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      let fotoUrlString = null;
      if (files.length > 0) {
        const uploadPromises = files.map((file) => uploadFile(file, 'pengaduan'));
        const fotoUrls = await Promise.all(uploadPromises);
        fotoUrlString = fotoUrls.join(',');
      }

      const { error } = await supabase.from('pengaduan').insert([
        {
          user_id: user.id,
          jenis_pengaduan: formData.jenis_pengaduan,
          waktu: formData.waktu ? new Date(formData.waktu).toISOString() : new Date().toISOString(),
          keterangan: formData.keterangan,
          foto_url: fotoUrlString,
          status: 'Menunggu' // Default status saat baru dibuat
        }
      ]);

      if (error) throw error;

      await logActivity(
        user.id, 'CREATE', 'Pengaduan/Temuan', `Mengirimkan laporan temuan baru: ${formData.jenis_pengaduan}`
      );

      let ikonNotif = '🚨'; 
      let levelNotif = 'warning'; 

      if (formData.jenis_pengaduan === 'Kecelakaan Kerja') {
        ikonNotif = '🚑'; 
        levelNotif = 'warning'; 
      } else if (formData.jenis_pengaduan === 'Peralatan Rusak') {
        ikonNotif = '🛠️';
        levelNotif = 'info';
      } else if (formData.jenis_pengaduan === 'Hampir Celaka (Near Miss)') {
        ikonNotif = '⚠️';
      } else if (formData.jenis_pengaduan === 'Lainnya') {
        ikonNotif = '📌';
        levelNotif = 'info';
      }

      await notifySupervisors(
        `${ikonNotif} Laporan: ${formData.jenis_pengaduan}`, 
        `Pekerja Lapangan ${user.user_metadata?.nama || 'Umum'} mengirimkan laporan pengaduan baru. Mohon segera ditindaklanjuti.`, 
        levelNotif
      );

      toast.success('Pengaduan berhasil dikirim!');
      
      setFormData({ jenis_pengaduan: 'Kondisi Tidak Aman (Unsafe Condition)', waktu: '', keterangan: '' });
      setFiles([]);
      setShowAddModal(false); // Tutup modal setelah berhasil
      fetchPengaduan();

    } catch (error) {
      toast.error('Gagal mengirim pengaduan: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const exportToExcel = () => {
    if (pengaduanList.length === 0) return toast.error("Tidak ada data untuk diekspor");

    const headers = ["Waktu Kejadian", "Jenis Pengaduan", "Keterangan Detail", "Status Tindak Lanjut", "Link Foto"];

    const rows = pengaduanList.map(item => [
      `"${new Date(item.waktu).toLocaleString('id-ID')}"`,
      `"${item.jenis_pengaduan}"`,
      `"${(item.keterangan || '').replace(/"/g, '""')}"`,
      `"${item.status || 'Menunggu'}"`,
      `"${item.foto_url ? item.foto_url.split(',').join('\n') : '-'}"`
    ]);

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map(e => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `Riwayat_Pengaduan_Saya_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    toast.success("File Excel berhasil diunduh!");
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300 pb-10 max-w-7xl mx-auto print:m-0 print:p-0 print:w-full print:max-w-full">
      
      {/* PENGATURAN KERTAS UNTUK PDF */}
      <style type="text/css" media="print">
        {`
          @page { size: landscape; margin: 15mm; }
          body { -webkit-print-color-adjust: exact; print-color-adjust: exact; background-color: white !important; }
        `}
      </style>

      {/* HEADER CETAK (Hanya Muncul di PDF) */}
      <div className="hidden print:block text-center border-b-[3px] border-black pb-5 mb-8">
        <h1 className="text-2xl font-black uppercase tracking-widest text-black">Riwayat Pengaduan K3L Saya</h1>
        <p className="text-sm mt-2 text-black">Periode Cetak: {new Date().toLocaleString('id-ID', {day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit'}).replace(/\./g, '.')}</p>
      </div>

      {/* HEADER WEB (Sembunyi saat print) */}
      <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm flex items-center gap-4 print:hidden">
        <div className="p-3 bg-red-50 text-red-600 rounded-xl shrink-0"><MessageSquareWarning size={28} /></div>
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Daftar Pengaduan K3</h1>
          <p className="text-sm text-gray-500 mt-1">Pantau status laporan potensi bahaya atau kecelakaan kerja yang telah Anda buat.</p>
        </div>
      </div>

      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden flex flex-col print:border-none print:shadow-none print:rounded-none">
        
        {/* HEADER TABEL + ACTION BAR */}
        <div className="p-6 border-b border-gray-100 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-gray-50/50 print:hidden">
          <h2 className="text-lg font-bold text-gray-800 flex items-center gap-2">
            <History className="text-gray-400" size={20}/> Riwayat Pengaduan Anda
          </h2>

          <div className="flex flex-col sm:flex-row gap-3">
            {/* Tombol Buat Pengaduan */}
            <button 
              type="button" 
              onClick={() => setShowAddModal(true)}
              className="flex items-center justify-center gap-2 px-5 py-2.5 bg-red-600 text-white rounded-xl font-bold hover:bg-red-700 transition-all shadow-md shadow-red-200 text-xs whitespace-nowrap"
            >
              <Plus size={16} /> Buat Pengaduan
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

        <div className="overflow-x-auto pb-4">
          <table className="w-full text-left text-sm print:text-[11px]">
            <thead className="bg-white text-[10px] uppercase font-bold text-gray-400 tracking-wider border-b border-gray-100 print:bg-white print:text-black print:border-black print:border-b-[1.5px]">
              <tr>
                <th className="px-6 py-5 print:px-2 print:py-4">Waktu Kejadian</th>
                <th className="px-6 py-5 print:px-2 print:py-4">Jenis Pengaduan</th>
                <th className="px-6 py-5 print:px-2 print:py-4">Keterangan</th>
                <th className="px-6 py-5 text-center print:px-2 print:py-4">Status</th>
                <th className="px-6 py-5 text-center print:px-2 print:py-4">Bukti Foto</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50 print:divide-gray-300">
              {pengaduanList.length === 0 ? (
                <tr><td colSpan="5" className="px-6 py-16 text-center font-medium text-gray-400">Belum ada riwayat pengaduan.</td></tr>
              ) : (
                currentItems.map((item) => (
                  <tr key={item.id} className="bg-white hover:bg-blue-50/20 transition-colors print:break-inside-avoid print:border-b print:border-gray-200">
                    <td className="px-6 py-5 font-bold text-gray-700 align-top whitespace-nowrap print:text-black print:px-2 print:py-5">
                      <div className="print:hidden">
                        {new Date(item.waktu).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}
                      </div>
                      <div className="hidden print:block text-xs">
                        {new Date(item.waktu).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' }).replace(/\./g, '.')}
                      </div>
                    </td>
                    <td className="px-6 py-5 align-top print:px-2 print:py-5">
                      <span className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-orange-50 border border-orange-200 text-orange-700 uppercase tracking-wider whitespace-nowrap print:bg-transparent print:border-none print:text-black print:px-0">
                        {item.jenis_pengaduan}
                      </span>
                    </td>
                    <td className="px-6 py-5 max-w-sm align-top print:px-2 print:py-5">
                      <p className="text-xs leading-relaxed line-clamp-3 hover:line-clamp-none transition-all print:text-black print:line-clamp-none">{item.keterangan}</p>
                    </td>
                    <td className="px-6 py-5 align-top text-center print:px-2 print:py-5">
                      {/* --- INDIKATOR STATUS --- */}
                      <span className={`inline-flex px-3 py-1.5 rounded-xl text-[10px] font-bold uppercase tracking-wider border whitespace-nowrap print:bg-transparent print:border-black print:text-black ${
                        item.status === 'Selesai' 
                          ? 'bg-green-50 text-green-700 border-green-200' 
                          : 'bg-yellow-50 text-yellow-700 border-yellow-200'
                      }`}>
                        {item.status || 'Menunggu'}
                      </span>
                    </td>
                    <td className="px-6 py-5 align-top text-center print:px-2 print:py-5">
                      {item.foto_url ? (
                        <div className="flex flex-wrap justify-center gap-1.5 print:justify-start">
                          {item.foto_url.split(',').map((url, index) => (
                            <a key={index} href={url} target="_blank" rel="noreferrer" className="flex items-center justify-center w-8 h-8 bg-blue-50 text-blue-600 border border-blue-100 rounded-lg hover:bg-blue-600 hover:text-white transition-colors print:w-14 print:h-14 print:rounded-md print:border-gray-300" title={`Lihat Foto ${index+1}`}>
                              <img src={url} alt="Bukti" className="hidden print:block w-full h-full object-cover" />
                              <ImageIcon size={14} className="print:hidden" />
                            </a>
                          ))}
                        </div>
                      ) : (
                        <span className="text-gray-300 text-xs">-</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* --- FOOTER PAGINATION --- */}
        {pengaduanList.length > 0 && (
          <div className="border-t border-gray-100 p-4 bg-gray-50/50 flex flex-col sm:flex-row items-center justify-between gap-4 mt-auto print:hidden">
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

      {/* --- MODAL FORM PENGADUAN --- */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm animate-in fade-in duration-200 print:hidden p-4">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl border border-gray-100 flex flex-col max-h-[90vh]">
            
            {/* Modal Header */}
            <div className="p-5 border-b border-gray-100 flex justify-between items-center bg-gray-50/50 rounded-t-3xl">
              <h3 className="font-bold text-red-800 flex items-center gap-2">
                <Plus size={18} className="text-red-600"/> 
                Buat Laporan / Pengaduan K3 Baru
              </h3>
              <button onClick={() => setShowAddModal(false)} className="p-1.5 bg-gray-100 text-gray-500 hover:bg-red-100 hover:text-red-500 rounded-full transition-colors">
                <X size={18} />
              </button>
            </div>

            {/* Modal Body / Form */}
            <div className="p-6 overflow-y-auto">
              <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                
                <div className="sm:col-span-2">
                  <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1">Jenis Temuan/Pengaduan</label>
                  <select name="jenis_pengaduan" value={formData.jenis_pengaduan} onChange={handleChange} className="mt-1 w-full rounded-xl border border-gray-200 p-3 outline-none focus:ring-2 focus:ring-red-500 bg-gray-50 focus:bg-white text-sm transition-colors cursor-pointer font-medium">
                    <option value="Kondisi Tidak Aman (Unsafe Condition)">Kondisi Tidak Aman (Unsafe Condition)</option>
                    <option value="Tindakan Tidak Aman (Unsafe Action)">Tindakan Tidak Aman (Unsafe Action)</option>
                    <option value="Hampir Celaka (Near Miss)">Hampir Celaka (Near Miss)</option>
                    <option value="Kecelakaan Kerja">Kecelakaan Kerja</option>
                    <option value="Peralatan Rusak">Peralatan Rusak</option>
                    <option value="Lainnya">Lainnya</option>
                  </select>
                </div>
                
                <div className="sm:col-span-2">
                  <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1">Waktu Kejadian</label>
                  <input type="datetime-local" name="waktu" value={formData.waktu} onChange={handleChange} required className="mt-1 w-full rounded-xl border border-gray-200 p-3 outline-none focus:ring-2 focus:ring-red-500 bg-gray-50 focus:bg-white text-sm transition-colors" />
                </div>

                <div className="sm:col-span-2">
                  <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1">Keterangan / Detail Kronologi</label>
                  <textarea name="keterangan" value={formData.keterangan} onChange={handleChange} required rows="3" placeholder="Jelaskan secara detail temuan atau pengaduan Anda..." className="mt-1 w-full rounded-xl border border-gray-200 p-3 outline-none focus:ring-2 focus:ring-red-500 bg-gray-50 focus:bg-white text-sm transition-colors resize-none"></textarea>
                </div>

                <div className="sm:col-span-2">
                  <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1">Upload Bukti Foto (Opsional, Bisa Lebih dari 1)</label>
                  <input id="file-upload-pengaduan" type="file" accept="image/*" multiple onChange={handleFileChange} className="mt-1 w-full p-2 border rounded-xl text-xs bg-gray-50 text-gray-500 file:mr-4 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:font-bold file:bg-red-100 file:text-red-700 hover:file:bg-red-200 cursor-pointer transition-colors" />
                  {files.length > 0 && (
                    <p className="text-[10px] text-red-600 font-bold mt-1.5 ml-1">{files.length} file siap diupload</p>
                  )}
                </div>

                <div className="sm:col-span-2 flex gap-3 mt-4 pt-4 border-t border-gray-100">
                  <button type="button" onClick={() => setShowAddModal(false)} className="flex-1 bg-gray-100 text-gray-600 py-3.5 rounded-xl font-bold hover:bg-gray-200 transition-colors flex items-center justify-center">
                    Batal
                  </button>
                  <button type="submit" disabled={loading} className="flex-1 text-white py-3.5 rounded-xl font-bold transition-colors shadow-lg shadow-red-200 flex items-center justify-center gap-2 bg-red-600 hover:bg-red-700 disabled:bg-gray-400 disabled:shadow-none">
                    {loading ? 'Mengirim Data...' : 'Kirim Pengaduan'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}