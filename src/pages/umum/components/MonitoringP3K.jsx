import { useState, useEffect } from 'react';
import { supabase } from '../../../config/supabaseClient';
import { useAuth } from '../../../context/AuthContext';
import { uploadFile } from '../../../utils/uploadHelper';
import toast from 'react-hot-toast';
import { ClipboardCheck, Camera, History, QrCode, X, Info, CheckSquare, Cross, Eye, ChevronLeft, ChevronRight, AlertTriangle } from 'lucide-react';
import { Scanner } from '@yudiel/react-qr-scanner';
import { logActivity } from '../../../utils/logHelper';
// --- INJEKSI NOTIFIKASI ---
import { notifySupervisors } from '../../../utils/notificationHelper';

export default function MonitoringP3K() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState([]);
  
  const [showScanner, setShowScanner] = useState(false);
  const [scannedP3K, setScannedP3K] = useState(null);
  const [detailModal, setDetailModal] = useState({ isOpen: false, data: null });

  // --- STATE UNTUK MODAL FORM INSPEKSI ---
  const [showFormModal, setShowFormModal] = useState(false);

  const [formData, setFormData] = useState({
    lokasi_kantor: '', lokasi_p3k: '', tipe_kotak: '',
    kondisi_kotak: 'Baik',
    kelengkapan_isi: 'Lengkap Sesuai Standar',
    status_kadaluarsa: 'Semua Obat Aman',
    keterangan_restock: '',
    tanggal_inspeksi: new Date().toISOString().split('T')[0],
  });
  
  const [files, setFiles] = useState([]);

  // --- STATE UNTUK PAGINATION ---
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10); // Default tampil 10 data karena layout lebar

  const fetchHistory = async () => {
    const { data, error } = await supabase.from('monitoring_p3k').select('*').eq('user_id', user.id).order('created_at', { ascending: false });
    if (!error) setHistory(data || []);
  };

  useEffect(() => { fetchHistory(); }, [user]);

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


  const handleChange = (e) => setFormData({ ...formData, [e.target.name]: e.target.value });

  const checkP3KAlreadyInspected = async (lokasiP3kToCheck) => {
    const today = new Date();
    const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1).toISOString().split('T')[0];
    const endOfMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).toISOString().split('T')[0];

    const { data, error } = await supabase.from('monitoring_p3k').select('id')
      .eq('lokasi_p3k', lokasiP3kToCheck).gte('tanggal_inspeksi', startOfMonth).lte('tanggal_inspeksi', endOfMonth);
    if (error) return false; 
    return data && data.length > 0;
  };

  const handleScan = async (result) => {
    if (result && result.length > 0) {
      const qrText = result[0].rawValue;
      if (qrText.startsWith('ZEKTRA-P3K:')) {
        const p3kId = qrText.split(':')[1];
        const { data, error } = await supabase.from('list_p3k').select('*').eq('id', p3kId).single();

        if (data && !error) {
          const isInspected = await checkP3KAlreadyInspected(data.lokasi_p3k);
          if (isInspected) {
            toast.error(`Kotak P3K di ${data.lokasi_p3k} SUDAH diinspeksi bulan ini!`);
            setShowScanner(false); return;
          }
          toast.success(`Berhasil memindai Kotak P3K: ${data.lokasi_p3k}`);
          setScannedP3K(data);
          setFormData(prev => ({ ...prev, lokasi_kantor: data.lokasi_kantor || '', lokasi_p3k: data.lokasi_p3k || '', tipe_kotak: data.tipe_kotak || '' }));
          setShowScanner(false);
          setShowFormModal(true); // Tampilkan modal form inspeksi
        } else toast.error("Data Kotak P3K tidak ditemukan!");
      } else toast.error("QR Code tidak valid untuk P3K!");
    }
  };

  const handleCloseForm = () => {
    setShowFormModal(false);
    setScannedP3K(null);
    setFiles([]);
    setFormData({
      lokasi_kantor: '', lokasi_p3k: '', tipe_kotak: '',
      kondisi_kotak: 'Baik', kelengkapan_isi: 'Lengkap Sesuai Standar', status_kadaluarsa: 'Semua Obat Aman',
      keterangan_restock: '', tanggal_inspeksi: new Date().toISOString().split('T')[0]
    });
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.lokasi_p3k) return toast.error("Lokasi Kotak P3K wajib diisi!");
    setLoading(true);

    try {
      const isInspected = await checkP3KAlreadyInspected(formData.lokasi_p3k);
      if (isInspected) {
        setLoading(false); return toast.error(`Gagal! Kotak P3K ${formData.lokasi_p3k} sudah diinspeksi bulan ini.`);
      }

      let fotoUrlString = null;
      if (files.length > 0) {
        const uploadPromises = files.map(file => uploadFile(file, `monitoring-p3k`));
        fotoUrlString = (await Promise.all(uploadPromises)).join(',');
      }

      let statusUmum = 'Baik';
      if (formData.kondisi_kotak !== 'Baik' || formData.kelengkapan_isi !== 'Lengkap Sesuai Standar' || formData.status_kadaluarsa !== 'Semua Obat Aman') {
        statusUmum = 'Perlu Restock / Perbaikan';
      }

      const { error } = await supabase.from('monitoring_p3k').insert([{
        user_id: user.id, ...formData, status_kondisi: statusUmum, foto_url: fotoUrlString
      }]);

      if (error) throw error;

      await logActivity(
        user.id, 
        'CREATE', 
        'Inspeksi P3K', 
        `Melaporkan inspeksi kotak P3K di area: ${formData.lokasi_p3k} dengan status akhir: ${statusUmum}.`
      );

      // --- EKSEKUSI NOTIFIKASI KE SUPERVISOR (SUDAH DI-AWAIT) ---
      const isAman = statusUmum === 'Baik';
      await notifySupervisors(
        '⚕️ Laporan Inspeksi P3K', 
        `Pekerja Lapangan ${user.user_metadata?.nama || 'Umum'} mengirim laporan Kotak P3K di ${formData.lokasi_p3k}. Status: ${statusUmum}.`, 
        isAman ? 'info' : 'warning'
      );

      toast.success(`Inspeksi P3K Berhasil dilaporkan!`);
      handleCloseForm();
      fetchHistory();
    } catch (error) { toast.error("Gagal menyimpan: " + error.message); } finally { setLoading(false); }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6 animate-in fade-in duration-300 pb-10">
      
      {/* HEADER & SCANNER SECTION (Tampilan Depan Utama) */}
      <div className="bg-white p-6 md:p-8 rounded-3xl shadow-sm border border-gray-100 flex flex-col md:flex-row items-center justify-between gap-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
            <QrCode className="text-red-600" size={28} /> Inspeksi P3K Bulanan
          </h1>
          <p className="text-sm text-gray-500 mt-2 max-w-xl leading-relaxed">
            Lakukan inspeksi kelengkapan kotak P3K setiap bulan agar siap digunakan saat darurat. Silakan pindai QR Code yang menempel pada kotak untuk memulai inspeksi.
          </p>
        </div>

        <div className="w-full md:w-auto">
          {!showScanner ? (
            <button 
              type="button" onClick={() => setShowScanner(true)}
              className="w-full md:w-auto px-8 py-4 bg-red-600 text-white rounded-2xl font-bold hover:bg-red-700 transition-all flex items-center justify-center gap-2 shadow-lg shadow-red-200"
            >
              <Camera size={20} /> Mulai Pindai P3K
            </button>
          ) : (
            <div className="rounded-2xl overflow-hidden border-4 border-red-200 relative bg-black shadow-xl w-full max-w-sm md:w-64 mx-auto md:mx-0 animate-in zoom-in-95">
              <button 
                onClick={() => setShowScanner(false)}
                className="absolute top-2 right-2 z-10 bg-black/50 text-white p-1.5 rounded-full hover:bg-red-500 transition-colors"
              >
                <X size={16} />
              </button>
              <Scanner onScan={handleScan} />
              <p className="text-center text-xs text-white bg-black/50 absolute bottom-0 w-full py-2 font-medium">Arahkan kamera ke QR P3K</p>
            </div>
          )}
        </div>
      </div>

      {/* RIWAYAT PELAPORAN (Tampilan Bawah Utama) */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 flex flex-col min-h-[500px] overflow-hidden">
        <div className="p-6 border-b border-gray-100 bg-gray-50/50 flex items-center gap-2">
          <History className="text-gray-400" size={20} />
          <h2 className="font-bold text-gray-800 text-lg">Riwayat Inspeksi P3K Saya</h2>
        </div>

        <div className="overflow-x-auto flex-1">
          <table className="w-full text-left text-sm">
            <thead className="bg-white text-[10px] uppercase font-bold text-gray-400 tracking-wider border-b border-gray-100">
              <tr>
                <th className="px-6 py-5">Tanggal Inspeksi</th>
                <th className="px-6 py-5">Lokasi P3K</th>
                <th className="px-6 py-5">Tipe Kotak</th>
                <th className="px-6 py-5 text-center">Status Kelengkapan</th>
                <th className="px-6 py-5 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {history.length === 0 ? (
                <tr>
                  <td colSpan="5" className="px-6 py-16 text-center text-gray-400 font-medium text-sm">
                    Anda belum pernah melakukan inspeksi P3K.
                  </td>
                </tr>
              ) : (
                currentItems.map((item) => (
                  <tr key={item.id} className="hover:bg-red-50/20 transition-colors">
                    <td className="px-6 py-5 whitespace-nowrap">
                      <p className="font-bold text-gray-700">
                        {new Date(item.tanggal_inspeksi).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}
                      </p>
                      <p className="text-[10px] text-gray-400 mt-0.5">Disimpan: {new Date(item.created_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</p>
                    </td>
                    <td className="px-6 py-5">
                      <p className="font-bold text-red-700 flex items-center gap-1.5"><Cross size={14}/> {item.lokasi_p3k}</p>
                      <p className="text-[10px] text-gray-500 mt-0.5 leading-relaxed">{item.lokasi_kantor}</p>
                    </td>
                    <td className="px-6 py-5">
                      <span className="font-semibold text-gray-700 bg-gray-100 px-3 py-1 rounded-lg text-xs">{item.tipe_kotak}</span>
                    </td>
                    <td className="px-6 py-5 text-center">
                      <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[10px] font-bold uppercase tracking-wider border whitespace-nowrap ${item.status_kondisi === 'Baik' ? 'bg-green-50 text-green-700 border-green-200' : 'bg-red-50 text-red-700 border-red-200'}`}>
                        {item.status_kondisi === 'Baik' ? <ClipboardCheck size={14}/> : <AlertTriangle size={14}/>}
                        {item.status_kondisi === 'Baik' ? 'Lengkap & Aman' : 'Butuh Restock'}
                      </span>
                    </td>
                    <td className="px-6 py-5 text-center">
                      <button 
                        onClick={() => setDetailModal({ isOpen: true, data: item })}
                        className="inline-flex items-center gap-1.5 font-bold text-red-600 hover:text-white bg-red-50 hover:bg-red-600 px-3 py-2 rounded-xl transition-colors text-xs border border-red-100"
                      >
                        <Eye size={14}/> Lihat Detail
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* --- FOOTER PAGINATION --- */}
        {history.length > 0 && (
          <div className="border-t border-gray-100 p-4 bg-gray-50/50 flex flex-col sm:flex-row items-center justify-between gap-4 mt-auto">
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

      {/* =========================================
          MODAL: FORM INSPEKSI P3K (Tampil saat Scan QR) 
          ========================================= */}
      {showFormModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-4xl border border-gray-100 flex flex-col max-h-[95vh] overflow-hidden">
            
            {/* Modal Header */}
            <div className="p-5 border-b border-gray-100 flex justify-between items-center bg-gray-50/80">
              <div>
                <h2 className="text-lg font-bold text-gray-800 flex items-center gap-2">
                  <CheckSquare className="text-red-600" size={20} /> Form Inspeksi P3K
                </h2>
                <p className="text-[10px] text-gray-500 mt-1 uppercase tracking-wider font-bold">Lokasi: <span className="text-red-600">{formData.lokasi_p3k}</span></p>
              </div>
              <button onClick={handleCloseForm} className="p-2 bg-white border border-gray-200 text-gray-500 hover:bg-red-50 hover:text-red-500 hover:border-red-200 rounded-full transition-colors shadow-sm">
                <X size={18} />
              </button>
            </div>

            {/* Modal Body (Scrollable) */}
            <div className="p-6 overflow-y-auto bg-gray-50/30">
              <form id="form-inspeksi" onSubmit={handleSubmit} className="space-y-6">
                
                {/* Section 1: Data Kotak P3K (Read Only) */}
                <div className="bg-red-50/50 p-5 rounded-2xl border border-red-100">
                  <h3 className="text-xs font-bold text-red-800 uppercase tracking-wider mb-4 flex items-center gap-1.5"><Info size={14}/> Informasi Identitas (Read-Only)</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <InputLabel label="Lokasi Kantor" name="lokasi_kantor" value={formData.lokasi_kantor} onChange={handleChange} readOnly={true} />
                    <InputLabel label="Lokasi Kotak P3K" name="lokasi_p3k" value={formData.lokasi_p3k} onChange={handleChange} readOnly={true} />
                    <InputLabel label="Tipe Standar Kotak" name="tipe_kotak" value={formData.tipe_kotak} onChange={handleChange} readOnly={true} />
                  </div>
                </div>

                {/* Section 2: Checklist */}
                <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-sm">
                  <h3 className="text-xs font-bold text-gray-800 uppercase tracking-wider mb-4 border-b border-gray-100 pb-2">Checklist Kelengkapan</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <SelectOption label="1. Kondisi Fisik Kotak" name="kondisi_kotak" value={formData.kondisi_kotak} onChange={handleChange} options={['Baik', 'Kotor / Berdebu', 'Rusak / Pecah']} />
                    <SelectOption label="2. Kelengkapan Isi Obat/Alat" name="kelengkapan_isi" value={formData.kelengkapan_isi} onChange={handleChange} options={['Lengkap Sesuai Standar', 'Ada yang Kurang', 'Kosong']} />
                    <SelectOption label="3. Status Kadaluarsa" name="status_kadaluarsa" value={formData.status_kadaluarsa} onChange={handleChange} options={['Semua Obat Aman', 'Ada Obat Expired (Wajib Ganti)']} />
                  </div>
                </div>

                {/* Section 3: Keterangan & File */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div className="space-y-4">
                    <InputLabel label="Tanggal Inspeksi P3K" name="tanggal_inspeksi" type="date" value={formData.tanggal_inspeksi} onChange={handleChange} required />
                    
                    <div>
                      <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1">Dokumentasi (Foto Isi Kotak P3K)</label>
                      <input 
                        type="file" multiple accept="image/*" required
                        onChange={(e) => setFiles(Array.from(e.target.files))}
                        className="w-full mt-1 p-2 text-xs text-gray-500 file:mr-4 file:py-1.5 file:px-4 file:rounded-lg file:border-0 file:font-bold file:bg-red-100 file:text-red-700 hover:file:bg-red-200 border border-gray-200 rounded-xl bg-white cursor-pointer transition-colors"
                      />
                    </div>
                  </div>
                  <div className="space-y-4">
                    <div>
                      <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1">Catatan Barang Restock (Opsional)</label>
                      <textarea 
                        name="keterangan_restock" value={formData.keterangan_restock} onChange={handleChange}
                        className="w-full mt-1 p-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-red-500 outline-none text-xs bg-gray-50 focus:bg-white resize-none transition-colors h-full min-h-[105px]"
                        placeholder="Sebutkan obat/alat yang habis atau expired di sini agar supervisor bisa menyediakannya..."
                      />
                    </div>
                  </div>
                </div>

              </form>
            </div>
            
            {/* Modal Footer */}
            <div className="p-5 border-t border-gray-100 bg-white">
              <button 
                type="submit" form="form-inspeksi" disabled={loading} 
                className="w-full bg-red-600 text-white py-3.5 rounded-xl font-bold hover:bg-red-700 transition-all flex items-center justify-center gap-2 shadow-lg shadow-red-200 disabled:bg-gray-400 disabled:shadow-none"
              >
                <ClipboardCheck size={18} /> {loading ? 'Menyimpan Data...' : 'Selesaikan Inspeksi & Kirim Laporan'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* --- MODAL DETAIL (HISTORY) --- */}
      {detailModal.isOpen && detailModal.data && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md border border-gray-100 flex flex-col max-h-[90vh]">
            <div className="p-5 border-b border-gray-100 flex justify-between items-center bg-gray-50/50 rounded-t-3xl">
              <div>
                <h3 className="font-bold text-gray-800 flex items-center gap-2">
                  <ClipboardCheck className="text-red-500" size={18}/> Detail Laporan P3K
                </h3>
                <p className="text-[10px] text-gray-500 mt-1">{new Date(detailModal.data.created_at).toLocaleString('id-ID')}</p>
              </div>
              <button onClick={() => setDetailModal({ isOpen: false, data: null })} className="p-1.5 bg-white border border-gray-200 shadow-sm text-gray-500 hover:bg-red-50 hover:text-red-500 rounded-full transition-colors">
                <X size={18} />
              </button>
            </div>
            
            <div className="p-6 overflow-y-auto text-xs text-gray-700">
              <span className={`inline-flex px-3 py-1.5 mb-5 rounded-lg text-xs font-bold uppercase tracking-wider border ${detailModal.data.status_kondisi === 'Baik' ? 'bg-green-50 text-green-700 border-green-200' : 'bg-red-50 text-red-700 border-red-200'}`}>
                Status Keseluruhan: {detailModal.data.status_kondisi === 'Baik' ? 'Lengkap & Aman' : 'Butuh Restock'}
              </span>
              
              <div className="mb-5 bg-gray-50 p-4 rounded-xl border border-gray-100">
                <p className="font-bold border-b border-gray-200 pb-2 mb-3 text-gray-800 flex items-center gap-1.5"><Info size={14}/> Identitas Kotak P3K</p>
                <div className="space-y-3">
                  <div className="grid grid-cols-3 gap-2">
                    <p className="text-gray-500">Lokasi Kotak:</p><p className="font-bold text-red-700 col-span-2">{detailModal.data.lokasi_p3k}</p>
                    <p className="text-gray-500">Lokasi Kantor:</p><p className="font-bold col-span-2">{detailModal.data.lokasi_kantor}</p>
                    <p className="text-gray-500">Tipe Kotak:</p><p className="font-bold col-span-2">{detailModal.data.tipe_kotak}</p>
                  </div>
                </div>
              </div>

              <div className="mb-4">
                <p className="font-bold border-b border-gray-100 pb-2 mb-3 text-gray-800 flex items-center gap-1.5"><CheckSquare size={14}/> Hasil Checklist</p>
                <div className="grid grid-cols-1 gap-y-3">
                  <div>
                    <p className="text-gray-500 mb-0.5">Kondisi Fisik Kotak:</p>
                    <p className="font-semibold">{detailModal.data.kondisi_kotak}</p>
                  </div>
                  <div>
                    <p className="text-gray-500 mb-0.5">Kelengkapan Isi (Obat/Alat):</p>
                    <p className="font-semibold">{detailModal.data.kelengkapan_isi}</p>
                  </div>
                  <div>
                    <p className="text-gray-500 mb-0.5">Status Kadaluarsa:</p>
                    <p className="font-semibold">{detailModal.data.status_kadaluarsa}</p>
                  </div>
                </div>
              </div>

              {detailModal.data.keterangan_restock && (
                 <div className="mt-4 bg-yellow-50 border border-yellow-100 p-3 rounded-xl text-yellow-800">
                    <p className="font-bold mb-1 flex items-center gap-1"><AlertTriangle size={14}/> Catatan Restock Barang:</p>
                    <p>{detailModal.data.keterangan_restock}</p>
                 </div>
              )}

              {detailModal.data.foto_url && (
                <div className="mt-5 border-t border-gray-100 pt-4">
                  <p className="text-xs font-bold text-gray-500 uppercase mb-3 flex items-center gap-1.5"><Camera size={14}/> Lampiran Foto:</p>
                  <div className="flex gap-2 flex-wrap">
                    {detailModal.data.foto_url.split(',').map((url, idx) => (
                      <a key={idx} href={url} target="_blank" rel="noreferrer" className="block w-16 h-16 rounded-xl overflow-hidden border border-gray-200 hover:border-red-500 hover:shadow-md transition-all">
                        <img src={url} alt="Bukti" className="w-full h-full object-cover" />
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// --- SUB KOMPONEN ---
function InputLabel({ label, name, value, onChange, readOnly = false, type = "text", required = false }) {
  return (
    <div>
      <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1">{label}</label>
      <input type={type} name={name} value={value} onChange={onChange} required={required} readOnly={readOnly}
        className={`w-full mt-1 p-2.5 rounded-xl border outline-none text-xs transition-colors ${readOnly ? 'bg-gray-100 text-gray-500 border-gray-100 cursor-not-allowed' : 'bg-white border-gray-200 focus:ring-2 focus:ring-red-500'}`} />
    </div>
  );
}

function SelectOption({ label, name, value, onChange, options }) {
  return (
    <div>
      <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1">{label}</label>
      <select name={name} value={value} onChange={onChange} className={`w-full mt-1 p-2.5 rounded-xl border outline-none text-xs font-bold cursor-pointer transition-colors ${
        value === 'Baik' || value === 'Lengkap Sesuai Standar' || value === 'Semua Obat Aman' ? 'bg-green-50 text-green-700 border-green-200' : 
        'bg-red-50 text-red-700 border-red-200'
      }`}>
        {options.map(opt => <option key={opt} value={opt}>{opt}</option>)}
      </select>
    </div>
  );
}