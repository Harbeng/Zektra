import { useState, useEffect, useRef } from 'react';
import { supabase } from '../../../config/supabaseClient';
import { useAuth } from '../../../context/AuthContext'; 
import toast from 'react-hot-toast';
import { 
  Search, Calendar, Eye, Trash2, AlertTriangle, 
  FileSpreadsheet, ClipboardCheck, X, User, Printer, 
  ChevronDown, Download, ChevronLeft, ChevronRight 
} from 'lucide-react';
import { logActivity } from '../../../utils/logHelper';
// --- INJEKSI NOTIFIKASI ---
import { sendNotification } from '../../../utils/notificationHelper';

export default function ReviewMonitoringApar() {
  const { user } = useAuth(); 
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  
  const [detailModal, setDetailModal] = useState({ isOpen: false, item: null });
  const [deleteId, setDeleteId] = useState(null);

  // State & Ref untuk Dropdown Export
  const [showExportMenu, setShowExportMenu] = useState(false);
  const exportMenuRef = useRef(null);

  // --- STATE UNTUK PAGINATION ---
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10); // Default tampil 10 data

  const fetchData = async () => {
    setLoading(true);
    try {
      const { data: res, error } = await supabase
        .from('monitoring_apar')
        .select(`
          *,
          profiles (nama, nip)
        `)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setData(res || []);
    } catch (error) {
      toast.error('Gagal mengambil data monitoring APAR');
    } finally {
      setLoading(false);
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
  }, []);

  // Reset ke halaman 1 jika user mengetik di kolom pencarian atau mengubah limit
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, itemsPerPage]);

  // --- LOGIKA FILTER & PAGINATION ---
  const filteredData = data.filter(item => 
    item.no_apar?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    item.lokasi_apar?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    item.profiles?.nama?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const totalPages = Math.ceil(filteredData.length / itemsPerPage);
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentItems = filteredData.slice(indexOfFirstItem, indexOfLastItem);

  const paginateNext = () => { if (currentPage < totalPages) setCurrentPage(currentPage + 1); };
  const paginatePrev = () => { if (currentPage > 1) setCurrentPage(currentPage - 1); };

  const exportToExcel = () => {
    // Export semua data yang difilter (bukan hanya yang ada di halaman saat ini)
    if (filteredData.length === 0) return toast.error("Tidak ada data untuk diekspor");

    const headers = [
      "Tanggal Inspeksi", "No APAR", "Lokasi Kantor", "Lokasi APAR", "Merek", "Tipe", "Berat (kg)", 
      "Tekanan Tabung", "Kondisi Tabung", "Pin Segel", "Selang", "Nozel", "Petunjuk APAR", 
      "Segitiga APAR", "Penempatan", "Tanggal Isi Ulang", "Status Kondisi", "Keterangan Tambahan", 
      "Nama Inspektor", "NIP Inspektor"
    ];

    const rows = filteredData.map(item => [
      item.tanggal_inspeksi,
      item.no_apar,
      `"${item.lokasi_kantor}"`, 
      `"${item.lokasi_apar}"`,
      item.merek,
      item.tipe,
      item.berat,
      item.tekanan_tabung,
      item.tabung,
      item.pin_segel,
      item.selang,
      item.nozel,
      item.petunjuk_apar,
      item.segitiga_apar,
      item.larangan_penempatan,
      item.tanggal_isi_ulang || '-',
      item.status_kondisi,
      `"${(item.keterangan || '').replace(/"/g, '""')}"`, 
      `"${item.profiles?.nama || 'Tanpa Nama'}"`,
      `"${item.profiles?.nip || '-'}"`
    ]);

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map(e => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `Laporan_Inspeksi_APAR_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    toast.success("File Excel berhasil diunduh!");
  };

  const executeDelete = async () => {
    if (!deleteId) return;
    const targetData = data.find(d => d.id === deleteId);

    try {
      const { data: deletedData, error } = await supabase
        .from('monitoring_apar')
        .delete()
        .eq('id', deleteId)
        .select();
        
      if (error) throw error;
      if (!deletedData || deletedData.length === 0) {
        throw new Error("Akses ditolak (RLS). Pastikan SQL izin Hapus sudah dijalankan di Supabase.");
      }
      
      if (targetData) {
        await logActivity(user.id, 'DELETE', 'Review APAR', `Menghapus laporan inspeksi APAR No. ${targetData.no_apar} (Oleh: ${targetData.profiles?.nama})`);

        if(targetData.user_id) {
          await sendNotification(
            targetData.user_id,
            '🗑️ Laporan Inspeksi Dihapus',
            `Laporan inspeksi APAR No. ${targetData.no_apar} milik Anda telah dihapus oleh Supervisor (kemungkinan data tidak valid/duplikat).`,
            'warning'
          );
        }
      }

      toast.success('Data inspeksi berhasil dihapus!');
      fetchData();
    } catch (error) {
      toast.error('Gagal menghapus data: ' + error.message);
    } finally {
      setDeleteId(null);
    }
  };

  return (
    <div className="space-y-6 relative animate-in fade-in duration-300 print:m-0 print:p-0 print:w-full">
      
      {/* PENGATURAN KERTAS UNTUK PDF */}
      <style type="text/css" media="print">
        {`
          @page { size: portrait; margin: 15mm; }
          body { -webkit-print-color-adjust: exact; print-color-adjust: exact; background-color: white !important; }
        `}
      </style>

      {/* HEADER CETAK (Hanya Muncul di PDF) */}
      <div className="hidden print:block text-center border-b-[3px] border-black pb-5 mb-8">
        <h1 className="text-2xl font-black uppercase tracking-widest text-black">Laporan Inspeksi APAR</h1>
        <p className="text-sm mt-2 text-black">Periode Cetak: {new Date().toLocaleString('id-ID', {day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit'}).replace(/\./g, '.')}</p>
      </div>

      {/* HEADER WEB & PENCARIAN (Sembunyi saat cetak) */}
      <div className="flex flex-col md:flex-row justify-between gap-4 bg-white p-5 rounded-3xl border border-gray-100 shadow-sm print:hidden">
        <div>
          <h2 className="text-lg font-bold text-gray-800 flex items-center gap-2">
            <ClipboardCheck className="text-blue-600" /> Hasil Inspeksi APAR
          </h2>
          <p className="text-xs text-gray-500 mt-1">Review laporan kondisi APAR dari pelaksana lapangan</p>
        </div>
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
            <input 
              type="text" placeholder="Cari No APAR / Inspektor..." value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 pr-4 py-2.5 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 outline-none w-full sm:w-64 text-xs transition-all"
            />
          </div>
          
          {/* Tombol Export Dropdown */}
          <div className="relative" ref={exportMenuRef}>
            <button 
              type="button" 
              onClick={() => setShowExportMenu(!showExportMenu)}
              className="flex items-center justify-center gap-2 px-5 py-2.5 bg-indigo-600 text-white rounded-xl font-bold hover:bg-indigo-700 transition-all shadow-md shadow-indigo-200 text-xs whitespace-nowrap h-full"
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
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden print:border-none print:shadow-none print:rounded-none flex flex-col">
        <div className="overflow-x-auto print:overflow-visible pb-4">
          <table className="w-full text-left text-sm print:text-xs">
            <thead className="bg-gray-50 text-gray-500 uppercase text-[10px] font-bold tracking-wider print:bg-white print:text-black print:border-b-[1.5px] print:border-black">
              <tr>
                <th className="px-6 py-4 print:px-2 print:py-4">Tgl Inspeksi & Inspektor</th>
                <th className="px-4 py-4 print:px-2 print:py-4">Data APAR</th>
                <th className="px-4 py-4 print:px-2 print:py-4 text-center">Status Kondisi</th>
                <th className="px-4 py-4 print:px-2 print:py-4 text-center">Foto</th>
                <th className="px-6 py-4 text-center print:hidden">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50 print:divide-gray-300">
              {loading ? (
                <tr><td colSpan="5" className="px-6 py-10 text-center animate-pulse text-blue-500 font-bold">Memuat data inspeksi...</td></tr>
              ) : currentItems.length === 0 ? (
                <tr><td colSpan="5" className="px-6 py-16 text-center text-gray-400 font-medium">Tidak ada data inspeksi ditemukan.</td></tr>
              ) : (
                currentItems.map((item) => (
                  <tr key={item.id} className="hover:bg-blue-50/20 transition-colors print:break-inside-avoid print:border-b print:border-gray-200">
                    
                    <td className="px-6 py-4 print:px-2 print:py-6 align-middle whitespace-nowrap">
                      {/* Tampilan Web */}
                      <div className="print:hidden flex flex-col gap-2.5">
                        <div className="flex items-center gap-1.5 text-gray-500 text-[11px] font-bold bg-gray-100 w-fit px-2 py-1 rounded-md">
                          <Calendar size={12} className="text-gray-400" />
                          {new Date(item.tanggal_inspeksi).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}
                        </div>
                        <div className="flex items-center gap-2.5 mt-1">
                          <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 shrink-0">
                            <User size={14} />
                          </div>
                          <div>
                            <p className="font-bold text-gray-800 text-xs">{item.profiles?.nama || 'Tanpa Nama'}</p>
                            <p className="text-[9px] text-gray-400 uppercase tracking-wider font-medium">{item.profiles?.nip || '-'}</p>
                          </div>
                        </div>
                      </div>
                      {/* Tampilan Print */}
                      <div className="hidden print:flex flex-col gap-3">
                        <p className="font-bold text-black text-xs">{new Date(item.tanggal_inspeksi).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
                        <p className="font-bold text-black text-xs">{item.profiles?.nama || 'Tanpa Nama'}</p>
                      </div>
                    </td>

                    <td className="px-4 py-4 print:px-2 print:py-6 align-middle">
                      <p className="font-bold text-blue-700 text-sm print:text-black">APAR No. {item.no_apar}</p>
                      <p className="text-[11px] text-gray-600 mt-0.5 print:text-black">{item.lokasi_apar}</p>
                      <p className="text-[10px] text-gray-400 mt-1 print:text-gray-500">{item.merek} - {item.berat}kg</p>
                    </td>

                    <td className="px-4 py-4 print:px-2 print:py-6 align-middle text-center">
                      <span className={`inline-flex px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider border 
                        ${item.status_kondisi === 'Baik' ? 'bg-green-50 text-green-600 border-green-200 print:bg-transparent print:border-green-600 print:text-green-600' 
                        : 'bg-red-50 text-red-600 border-red-200 print:bg-transparent print:border-red-600 print:text-red-600'}`}>
                        {item.status_kondisi}
                      </span>
                    </td>

                    <td className="px-4 py-4 print:px-2 print:py-6 align-middle text-center">
                      {item.foto_url ? (
                        <div className="flex justify-center gap-1 flex-wrap max-w-[80px] mx-auto print:max-w-full print:justify-start">
                          {item.foto_url.split(',').map((url, idx) => (
                            <a key={idx} href={url} target="_blank" rel="noreferrer" className="w-8 h-8 rounded overflow-hidden border border-gray-200 hover:opacity-80 transition-opacity print:w-14 print:h-14 print:rounded-md print:border-gray-300">
                              <img src={url} alt="Bukti" className="w-full h-full object-cover" />
                            </a>
                          ))}
                        </div>
                      ) : <span className="text-gray-300 text-xs">-</span>}
                    </td>

                    <td className="px-6 py-4 align-middle text-center print:hidden">
                      <div className="flex justify-center gap-2">
                        <button onClick={() => setDetailModal({ isOpen: true, item: item })} className="p-2 bg-indigo-50 text-indigo-600 rounded-xl hover:bg-indigo-600 hover:text-white transition-colors" title="Lihat Detail">
                          <Eye size={16} />
                        </button>
                        <button onClick={() => setDeleteId(item.id)} className="p-2 bg-red-50 text-red-500 rounded-xl hover:bg-red-500 hover:text-white transition-colors" title="Hapus Laporan">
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
        {!loading && filteredData.length > 0 && (
          <div className="border-t border-gray-100 p-4 bg-gray-50/50 flex flex-col sm:flex-row items-center justify-between gap-4 print:hidden">
            <div className="flex items-center gap-2 text-xs text-gray-500 font-medium">
              Tampilkan: 
              <select 
                value={itemsPerPage} 
                onChange={(e) => setItemsPerPage(Number(e.target.value))}
                className="border border-gray-200 rounded-lg p-1.5 outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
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

      {/* MODAL DETAIL HASIL INSPEKSI */}
      {detailModal.isOpen && detailModal.item && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 print:hidden">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg border border-gray-100 flex flex-col max-h-[90vh]">
            <div className="p-5 border-b border-gray-100 flex justify-between items-center bg-gray-50/50 rounded-t-3xl">
              <div>
                <h3 className="font-bold text-gray-800 flex items-center gap-2"><ClipboardCheck className="text-blue-500" size={18}/> Form Inspeksi Lengkap</h3>
                <p className="text-[10px] text-gray-500 mt-1">Oleh: {detailModal.item.profiles?.nama} ({new Date(detailModal.item.created_at).toLocaleString('id-ID')})</p>
              </div>
              <button onClick={() => setDetailModal({ isOpen: false, item: null })} className="p-1.5 bg-gray-100 text-gray-500 hover:bg-red-100 hover:text-red-500 rounded-full transition-colors"><X size={18} /></button>
            </div>
            
            <div className="p-6 overflow-y-auto text-xs text-gray-700">
              <span className={`inline-flex px-3 py-1 mb-5 rounded-lg text-xs font-bold uppercase tracking-wider border ${detailModal.item.status_kondisi === 'Baik' ? 'bg-green-50 text-green-600 border-green-200' : 'bg-red-50 text-red-600 border-red-200'}`}>
                Status Keseluruhan: {detailModal.item.status_kondisi}
              </span>
              
              <div className="mb-5">
                <p className="font-bold border-b pb-1 mb-3 text-gray-800 uppercase tracking-wider text-[10px]">Identitas APAR</p>
                <div className="grid grid-cols-2 gap-y-3 bg-gray-50 p-4 rounded-xl border border-gray-100">
                  <div><p className="text-gray-400 text-[10px] mb-0.5">No. APAR</p><p className="font-bold">{detailModal.item.no_apar}</p></div>
                  <div><p className="text-gray-400 text-[10px] mb-0.5">Lokasi Kantor</p><p className="font-bold">{detailModal.item.lokasi_kantor}</p></div>
                  <div><p className="text-gray-400 text-[10px] mb-0.5">Lokasi Spesifik APAR</p><p className="font-bold">{detailModal.item.lokasi_apar}</p></div>
                  <div><p className="text-gray-400 text-[10px] mb-0.5">Merek / Tipe</p><p className="font-bold">{detailModal.item.merek} / {detailModal.item.tipe}</p></div>
                  <div><p className="text-gray-400 text-[10px] mb-0.5">Berat</p><p className="font-bold">{detailModal.item.berat} kg</p></div>
                </div>
              </div>

              <div className="mb-5">
                <p className="font-bold border-b pb-1 mb-3 text-gray-800 uppercase tracking-wider text-[10px]">Hasil Checklist Pengecekan</p>
                <div className="grid grid-cols-2 gap-y-3 bg-gray-50 p-4 rounded-xl border border-gray-100">
                  <DetailItem label="Tekanan Tabung" value={detailModal.item.tekanan_tabung} />
                  <DetailItem label="Kondisi Tabung" value={detailModal.item.tabung} />
                  <DetailItem label="Pin Segel" value={detailModal.item.pin_segel} />
                  <DetailItem label="Selang" value={detailModal.item.selang} />
                  <DetailItem label="Nozel" value={detailModal.item.nozel} />
                  <DetailItem label="Petunjuk APAR" value={detailModal.item.petunjuk_apar} />
                  <DetailItem label="Segitiga APAR" value={detailModal.item.segitiga_apar} />
                  <DetailItem label="Penempatan" value={detailModal.item.larangan_penempatan} />
                </div>
              </div>

              <div className="mb-5">
                <p className="font-bold border-b pb-1 mb-3 text-gray-800 uppercase tracking-wider text-[10px]">Informasi Waktu APAR</p>
                <div className="grid grid-cols-2 gap-y-3 bg-blue-50 p-4 rounded-xl border border-blue-100">
                  <div>
                    <p className="text-blue-500 text-[10px] mb-0.5 font-bold uppercase tracking-wider">Tgl Isi Ulang</p>
                    <p className="font-bold text-blue-900">{detailModal.item.tanggal_isi_ulang ? new Date(detailModal.item.tanggal_isi_ulang).toLocaleDateString('id-ID', {day: 'numeric', month: 'long', year: 'numeric'}) : 'Belum di-set / Tidak Ada'}</p>
                  </div>
                  <div>
                    <p className="text-blue-500 text-[10px] mb-0.5 font-bold uppercase tracking-wider">Tgl Inspeksi (Cek Fisik)</p>
                    <p className="font-bold text-blue-900">{detailModal.item.tanggal_inspeksi ? new Date(detailModal.item.tanggal_inspeksi).toLocaleDateString('id-ID', {day: 'numeric', month: 'long', year: 'numeric'}) : '-'}</p>
                  </div>
                </div>
              </div>

              <div className="mb-5">
                <p className="font-bold border-b pb-1 mb-2 text-gray-800 uppercase tracking-wider text-[10px]">Catatan Temuan Khusus</p>
                <div className="bg-orange-50 p-4 rounded-xl border border-orange-100 text-orange-800 font-medium whitespace-pre-line">
                  {detailModal.item.keterangan || 'Tidak ada catatan tambahan yang diberikan oleh inspektor.'}
                </div>
              </div>

              {detailModal.item.foto_url && (
                <div className="mb-2">
                  <p className="font-bold border-b pb-1 mb-3 text-gray-800 uppercase tracking-wider text-[10px]">Foto Bukti Lapangan</p>
                  <div className="flex gap-2 flex-wrap">
                    {detailModal.item.foto_url.split(',').map((url, idx) => (
                      <a key={idx} href={url} target="_blank" rel="noreferrer" className="block w-20 h-20 rounded-xl overflow-hidden border-2 border-gray-200 hover:border-blue-500 hover:shadow-lg transition-all">
                        <img src={url} alt={`Bukti ${idx+1}`} className="w-full h-full object-cover" />
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL HAPUS */}
      {deleteId && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 backdrop-blur-sm p-4 print:hidden">
          <div className="bg-white p-6 rounded-3xl shadow-2xl max-w-sm w-full text-center border border-gray-100">
            <div className="w-16 h-16 bg-red-50 text-red-500 rounded-full flex items-center justify-center mx-auto mb-4">
              <AlertTriangle size={32} />
            </div>
            <h3 className="text-xl font-bold text-gray-800 mb-2">Hapus Laporan?</h3>
            <p className="text-sm text-gray-500 mb-6">Laporan inspeksi ini akan dihapus permanen.</p>
            <div className="flex gap-3">
              <button onClick={() => setDeleteId(null)} className="flex-1 py-3 rounded-xl font-bold text-gray-600 bg-gray-100 hover:bg-gray-200">Batal</button>
              <button onClick={executeDelete} className="flex-1 py-3 rounded-xl font-bold text-white bg-red-600 hover:bg-red-700">Ya, Hapus</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function DetailItem({ label, value }) {
  const isGood = value?.toLowerCase().includes('baik') || value?.toLowerCase().includes('ada') || value?.toLowerCase().includes('aman');
  return (
    <div>
      <p className="text-gray-400 text-[10px] mb-0.5">{label}</p>
      <p className={`font-bold ${isGood ? 'text-green-600' : 'text-red-500'}`}>{value}</p>
    </div>
  );
}