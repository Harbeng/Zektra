import { useState, useEffect, useRef } from 'react';
import { supabase } from '../../config/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import { uploadFile } from '../../utils/uploadHelper';
import toast from 'react-hot-toast';
import { logActivity } from '../../utils/logHelper';
import { notifySupervisors } from '../../utils/notificationHelper';
import { ChevronLeft, ChevronRight, Fingerprint, Calendar, Activity, ClipboardCheck, Thermometer, UserCheck, Plus, Download, ChevronDown, FileSpreadsheet, Printer, X } from 'lucide-react';

export default function Absen() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [absenList, setAbsenList] = useState([]);
  
  // State untuk form
  const [formData, setFormData] = useState({
    suhu_tubuh: '',
    tekanan_darah: '',
    status: 'Hadir',
    keterangan: '',
  });
  const [file, setFile] = useState(null);

  // --- STATE UNTUK MODAL FORM ---
  const [showAddModal, setShowAddModal] = useState(false);

  // State & Ref untuk Dropdown Export
  const [showExportMenu, setShowExportMenu] = useState(false);
  const exportMenuRef = useRef(null);

  // --- STATE UNTUK PAGINATION ---
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10); // Default tampil 10 data

  // Fungsi untuk mengambil data absen (HANYA MILIK USER YANG LOGIN)
  const fetchAbsen = async () => {
    if (!user) return;
    
    const { data, error } = await supabase
      .from('absensi')
      .select('*')
      .eq('user_id', user.id) // Filter berdasarkan ID user yang login
      .order('waktu', { ascending: false }); 

    if (error) console.error(error);
    else setAbsenList(data || []);
  };

  useEffect(() => {
    fetchAbsen();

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
  const totalPages = Math.ceil(absenList.length / itemsPerPage);
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentItems = absenList.slice(indexOfFirstItem, indexOfLastItem);

  const paginateNext = () => { if (currentPage < totalPages) setCurrentPage(currentPage + 1); };
  const paginatePrev = () => { if (currentPage > 1) setCurrentPage(currentPage - 1); };

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleCloseForm = () => {
    setShowAddModal(false);
    setFormData({ suhu_tubuh: '', tekanan_darah: '', status: 'Hadir', keterangan: '' });
    setFile(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      let fotoUrl = null;
      if (file) {
        fotoUrl = await uploadFile(file, 'absensi');
      }

      const { error } = await supabase.from('absensi').insert([
        {
          user_id: user.id,
          suhu_tubuh: formData.suhu_tubuh,
          tekanan_darah: formData.tekanan_darah,
          status: formData.status,
          keterangan: formData.keterangan,
          foto_dokumentasi: fotoUrl,
        }
      ]);

      if (error) throw error;

      await logActivity(
        user.id, 
        'CREATE', 
        'Absensi', 
        `Mengisi daftar hadir harian dengan status: ${formData.status}`
      );

      // --- EKSEKUSI NOTIFIKASI EARLY WARNING SYSTEM ---
      // Hanya tembak notif ke Supervisor JIKA suhu tubuh tinggi atau statusnya SAKIT
      if (Number(formData.suhu_tubuh) > 37.5 || formData.status === 'Sakit') {
         notifySupervisors(
            '🤒 Peringatan Kesehatan Staff', 
            `Peringatan: Staff operasional ${user.user_metadata?.nama || 'Tanpa Nama'} melakukan absensi harian dengan kondisi kurang sehat (Status: ${formData.status}, Suhu: ${formData.suhu_tubuh}°C).`, 
            'warning'
         );
      }

      toast.success('Absen berhasil disimpan!');
      handleCloseForm();
      fetchAbsen(); 

    } catch (error) {
      toast.error('Gagal menyimpan absen: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const exportToExcel = () => {
    if (absenList.length === 0) return toast.error("Tidak ada data untuk diekspor");

    const headers = ["Waktu Absen", "Status Kehadiran", "Suhu Tubuh (°C)", "Tekanan Darah", "Keterangan", "Link Foto"];

    const rows = absenList.map(item => [
      `"${new Date(item.waktu).toLocaleString('id-ID')}"`,
      `"${item.status}"`,
      item.suhu_tubuh,
      `"${item.tekanan_darah}"`,
      `"${(item.keterangan || '').replace(/"/g, '""')}"`,
      `"${item.foto_dokumentasi || '-'}"`
    ]);

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map(e => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.href = encodedUri;
    link.download = `Riwayat_Absensi_Saya_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    toast.success("File Excel berhasil diunduh!");
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-10 animate-in fade-in duration-300 print:m-0 print:p-0 print:w-full print:max-w-full">
      
      {/* PENGATURAN KERTAS UNTUK PDF */}
      <style type="text/css" media="print">
        {`
          @page { size: portrait; margin: 15mm; }
          body { -webkit-print-color-adjust: exact; print-color-adjust: exact; background-color: white !important; }
        `}
      </style>

      {/* HEADER CETAK (Hanya Muncul di PDF) */}
      <div className="hidden print:block text-center border-b-[3px] border-black pb-5 mb-8">
        <h1 className="text-2xl font-black uppercase tracking-widest text-black">
          Riwayat Absensi Harian {user?.user_metadata?.nama || ''}
        </h1>
        <p className="text-sm mt-2 text-black">Periode Cetak: {new Date().toLocaleString('id-ID', {day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit'}).replace(/\./g, '.')}</p>
      </div>

      {/* HEADER WEB (Sembunyi saat print) */}
      <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm flex items-center gap-4 print:hidden">
        <div className="p-3 bg-blue-50 text-blue-600 rounded-xl shrink-0"><Fingerprint size={28} /></div>
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Absensi Harian & Kesehatan</h1>
          <p className="text-sm text-gray-500 mt-1">Catat kehadiran dan kondisi kesehatan Anda sebelum memulai pekerjaan.</p>
        </div>
      </div>

      {/* TABEL RIWAYAT ABSENSI */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 flex flex-col min-h-[500px] overflow-hidden print:border-none print:shadow-none print:rounded-none print:overflow-visible print:block">
        
        {/* HEADER TABEL + ACTION BAR */}
        <div className="p-6 border-b border-gray-100 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-gray-50/50 print:hidden">
          <h2 className="text-lg font-bold text-gray-800 flex items-center gap-2">
            <ClipboardCheck className="text-gray-400" size={20} /> Riwayat Absensi Anda
          </h2>

          <div className="flex flex-col sm:flex-row gap-3">
            {/* Tombol Buat Absensi */}
            <button 
              type="button" 
              onClick={() => setShowAddModal(true)}
              className="flex items-center justify-center gap-2 px-5 py-2.5 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700 transition-all shadow-md shadow-blue-200 text-xs whitespace-nowrap"
            >
              <Plus size={16} /> Isi Absensi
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
        
        <div className="overflow-x-auto pb-4 flex-1 print:overflow-visible">
          <table className="w-full text-left text-sm print:text-[11px]">
            <thead className="bg-white text-gray-400 uppercase text-[10px] font-bold tracking-wider border-b border-gray-100 print:bg-white print:text-black print:border-black print:border-b-[1.5px]">
              <tr>
                <th className="px-6 py-5 print:px-2 print:py-4">Waktu Absen</th>
                <th className="px-6 py-5 print:px-2 print:py-4">Status</th>
                <th className="px-6 py-5 text-center print:px-2 print:py-4">Kesehatan (Suhu & Tensi)</th>
                <th className="px-6 py-5 print:px-2 print:py-4">Keterangan</th>
                <th className="px-6 py-5 text-center print:px-2 print:py-4">Foto</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50 print:divide-gray-300">
              {absenList.length === 0 ? (
                <tr><td colSpan="5" className="px-6 py-16 text-center text-gray-400 font-medium">Belum ada data riwayat absensi.</td></tr>
              ) : (
                currentItems.map((item) => (
                  <tr key={item.id} className="hover:bg-blue-50/20 transition-colors print:break-inside-avoid print:border-b print:border-gray-200">
                    <td className="px-6 py-5 whitespace-nowrap print:px-2 print:py-5">
                      <div className="print:hidden flex items-center gap-1.5 text-gray-600 font-bold bg-gray-50 w-fit px-3 py-1.5 rounded-xl border border-gray-100">
                        <Calendar size={14} className="text-gray-400"/>
                        {new Date(item.waktu).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}
                      </div>
                      <div className="hidden print:block text-black font-bold">
                        {new Date(item.waktu).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' }).replace(/\./g, '.')}
                      </div>
                    </td>
                    <td className="px-6 py-5 print:px-2 print:py-5">
                      <span className={`inline-flex px-3 py-1.5 rounded-xl text-[10px] font-bold uppercase tracking-wider border print:bg-transparent print:border-black print:text-black ${
                        item.status === 'Hadir' ? 'bg-green-50 text-green-700 border-green-200' : 
                        item.status === 'Sakit' ? 'bg-red-50 text-red-700 border-red-200' : 
                        'bg-yellow-50 text-yellow-700 border-yellow-200'
                      }`}>
                        {item.status}
                      </span>
                    </td>
                    <td className="px-6 py-5 text-center print:px-2 print:py-5">
                      <p className="font-bold text-gray-700 print:text-black">{item.suhu_tubuh}°C</p>
                      <p className="text-[10px] text-gray-400 font-bold uppercase mt-0.5 print:text-gray-600">{item.tekanan_darah}</p>
                    </td>
                    <td className="px-6 py-5 text-xs text-gray-600 max-w-[200px] truncate print:text-black print:max-w-none print:whitespace-normal print:overflow-visible" title={item.keterangan}>
                      {item.keterangan || '-'}
                    </td>
                    <td className="px-6 py-5 text-center print:px-2 print:py-5">
                      {item.foto_dokumentasi ? (
                        <div className="flex justify-center print:justify-start">
                          <a href={item.foto_dokumentasi} target="_blank" rel="noreferrer" className="block w-10 h-10 rounded-xl overflow-hidden border border-gray-200 hover:opacity-80 transition-opacity print:w-14 print:h-14 print:border-gray-300">
                            <img src={item.foto_dokumentasi} alt="Selfie" className="w-full h-full object-cover" />
                          </a>
                        </div>
                      ) : <span className="text-gray-300 text-xs">-</span>}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* --- FOOTER PAGINATION --- */}
        {absenList.length > 0 && (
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
          MODAL: FORM ABSENSI
          ========================================= */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm animate-in fade-in duration-200 print:hidden p-4">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl border border-gray-100 flex flex-col max-h-[95vh] overflow-hidden">
            
            {/* Modal Header */}
            <div className="p-5 border-b border-gray-100 flex justify-between items-center bg-blue-50/80">
              <h2 className="text-lg font-bold text-blue-800 flex items-center gap-2">
                <Fingerprint className="text-blue-600" size={20} /> Form Absensi Harian
              </h2>
              <button onClick={handleCloseForm} className="p-2 bg-white border border-gray-200 text-gray-500 hover:bg-red-50 hover:text-red-500 hover:border-red-200 rounded-full transition-colors shadow-sm">
                <X size={18} />
              </button>
            </div>

            {/* Modal Body / Form */}
            <div className="p-6 overflow-y-auto bg-gray-50/30">
              <form id="form-absen" onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-6">
                
                <div className="space-y-4">
                  <div>
                    <label className="text-xs font-bold text-gray-500 uppercase tracking-wider flex items-center gap-1.5 ml-1 mb-1.5">
                      <Thermometer size={14} className="text-blue-500"/> Suhu Tubuh (°C)
                    </label>
                    <input 
                      type="number" step="0.1" name="suhu_tubuh" 
                      value={formData.suhu_tubuh} onChange={handleChange} required 
                      className="w-full rounded-xl border border-gray-200 p-3.5 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none text-sm bg-white transition-all shadow-sm" 
                      placeholder="Misal: 36.5" 
                    />
                  </div>
                  
                  <div>
                    <label className="text-xs font-bold text-gray-500 uppercase tracking-wider flex items-center gap-1.5 ml-1 mb-1.5">
                      <Activity size={14} className="text-rose-500"/> Tekanan Darah
                    </label>
                    <input 
                      type="text" name="tekanan_darah" 
                      value={formData.tekanan_darah} onChange={handleChange} required 
                      className="w-full rounded-xl border border-gray-200 p-3.5 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none text-sm bg-white transition-all shadow-sm" 
                      placeholder="Misal: 120/80" 
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-gray-500 uppercase tracking-wider flex items-center gap-1.5 ml-1 mb-1.5">
                      <UserCheck size={14} className="text-emerald-500"/> Status Kehadiran
                    </label>
                    <select 
                      name="status" value={formData.status} onChange={handleChange} 
                      className="w-full rounded-xl border border-gray-200 p-3.5 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none text-sm bg-white transition-all cursor-pointer font-medium shadow-sm"
                    >
                      <option value="Hadir">Hadir</option>
                      <option value="Izin">Izin</option>
                      <option value="Sakit">Sakit</option>
                      <option value="Cuti">Cuti</option>
                      <option value="Tidak Hadir">Tidak Hadir</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-4">
                  <div>
                    <label className="text-xs font-bold text-gray-500 uppercase tracking-wider flex items-center gap-1.5 ml-1 mb-1.5">
                      Upload Dokumentasi / Selfie
                    </label>
                    <input 
                      id="file-upload" type="file" accept="image/*" 
                      onChange={(e) => setFile(e.target.files[0])} 
                      className="w-full p-2 border border-gray-200 bg-white rounded-xl text-sm file:mr-4 file:py-1.5 file:px-4 file:rounded-lg file:border-0 file:font-bold file:bg-blue-100 file:text-blue-700 hover:file:bg-blue-200 transition-all cursor-pointer shadow-sm" 
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-gray-500 uppercase tracking-wider flex items-center gap-1.5 ml-1 mb-1.5">
                      Keterangan (Opsional)
                    </label>
                    <textarea 
                      name="keterangan" value={formData.keterangan} onChange={handleChange} rows="4" 
                      className="w-full rounded-xl border border-gray-200 p-3.5 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none text-sm bg-white transition-all resize-none shadow-sm"
                      placeholder="Tambahkan catatan jika diperlukan..."
                    ></textarea>
                  </div>
                </div>

              </form>
            </div>

            {/* Modal Footer */}
            <div className="p-5 border-t border-gray-100 bg-white">
              <button 
                type="submit" form="form-absen" disabled={loading} 
                className="w-full bg-blue-600 text-white py-4 px-4 rounded-xl font-bold text-lg hover:bg-blue-700 disabled:opacity-70 disabled:cursor-not-allowed shadow-lg shadow-blue-200 transition-all"
              >
                {loading ? 'Menyimpan Data...' : 'Simpan Absensi'}
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}