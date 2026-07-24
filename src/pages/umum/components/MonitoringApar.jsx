import { useState, useEffect } from 'react';
import { supabase } from '../../../config/supabaseClient';
import { useAuth } from '../../../context/AuthContext';
import { uploadFile } from '../../../utils/uploadHelper';
import toast from 'react-hot-toast';
import { ClipboardCheck, Camera, History, QrCode, X, Info, CheckSquare, Eye, ChevronLeft, ChevronRight, ShieldCheck, ShieldAlert } from 'lucide-react';
import { Scanner } from '@yudiel/react-qr-scanner';
import { logActivity } from '../../../utils/logHelper';
// --- INJEKSI NOTIFIKASI ---
import { notifySupervisors } from '../../../utils/notificationHelper';

export default function MonitoringApar() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState([]);
  
  const [showScanner, setShowScanner] = useState(false);
  const [scannedApar, setScannedApar] = useState(null);
  const [detailModal, setDetailModal] = useState({ isOpen: false, data: null });
  
  // --- STATE UNTUK MODAL FORM INSPEKSI ---
  const [showFormModal, setShowFormModal] = useState(false);

  const [formData, setFormData] = useState({
    lokasi_kantor: '', lokasi_apar: '', no_apar: '', merek: '', tipe: '', berat: '',
    tekanan_tabung: 'Baik', tabung: 'Baik', pin_segel: 'Baik', selang: 'Baik', nozel: 'Baik',
    petunjuk_apar: 'Ada & Jelas', segitiga_apar: 'Ada & Jelas', larangan_penempatan: 'Aman / Sesuai',
    tanggal_isi_ulang: '', tanggal_inspeksi: new Date().toISOString().split('T')[0], keterangan: '',
  });
  
  const [files, setFiles] = useState([]);

  // --- STATE UNTUK PAGINATION ---
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10); // Diubah default 10 karena layout sekarang full-width

  const fetchHistory = async () => {
    const { data, error } = await supabase
      .from('monitoring_apar')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });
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


  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const checkAparAlreadyInspected = async (noAparToCheck) => {
    const today = new Date();
    const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1).toISOString().split('T')[0];
    const endOfMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).toISOString().split('T')[0];

    const { data, error } = await supabase
      .from('monitoring_apar')
      .select('id, profiles(nama)')
      .eq('no_apar', noAparToCheck)
      .gte('tanggal_inspeksi', startOfMonth)
      .lte('tanggal_inspeksi', endOfMonth);

    if (error) return false; 
    return data && data.length > 0;
  };

  const handleScan = async (result) => {
    if (result && result.length > 0) {
      const qrText = result[0].rawValue;
      
      if (qrText.startsWith('ZEKTRA-APAR:')) {
        const aparId = qrText.split(':')[1];
        const { data, error } = await supabase.from('list_apar').select('*').eq('id', aparId).single();

        if (data && !error) {
          const isInspected = await checkAparAlreadyInspected(data.no_apar);
          if (isInspected) {
            toast.error(`APAR No. ${data.no_apar} SUDAH diinspeksi bulan ini! Hubungi Supervisor jika ada kesalahan.`, { duration: 5000 });
            setShowScanner(false);
            return; 
          }

          toast.success(`Berhasil memindai APAR No: ${data.no_apar}`);
          setScannedApar(data);
          setFormData(prev => ({
            ...prev,
            lokasi_kantor: data.lokasi_kantor || '', lokasi_apar: data.lokasi_apar || '',
            no_apar: data.no_apar || '', merek: data.merek || '', tipe: data.tipe || '', berat: data.berat || '',
          }));
          setShowScanner(false);
          setShowFormModal(true); // Tampilkan modal form inspeksi
        } else toast.error("Data APAR tidak ditemukan!");
      } else toast.error("QR Code tidak valid!");
    }
  };

  const handleCloseForm = () => {
    setShowFormModal(false);
    setScannedApar(null);
    setFiles([]);
    setFormData({
      lokasi_kantor: '', lokasi_apar: '', no_apar: '', merek: '', tipe: '', berat: '',
      tekanan_tabung: 'Baik', tabung: 'Baik', pin_segel: 'Baik', selang: 'Baik', nozel: 'Baik',
      petunjuk_apar: 'Ada & Jelas', segitiga_apar: 'Ada & Jelas', larangan_penempatan: 'Aman / Sesuai',
      tanggal_isi_ulang: '', tanggal_inspeksi: new Date().toISOString().split('T')[0], keterangan: ''
    });
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.no_apar) return toast.error("Nomor APAR wajib diisi!");
    setLoading(true);

    try {
      const isInspected = await checkAparAlreadyInspected(formData.no_apar);
      if (isInspected) {
        setLoading(false);
        return toast.error(`Gagal! APAR No. ${formData.no_apar} sudah diinspeksi bulan ini. Data ditolak.`);
      }

      let fotoUrlString = null;
      if (files.length > 0) {
        const uploadPromises = files.map(file => uploadFile(file, `monitoring-apar`));
        const urls = await Promise.all(uploadPromises);
        fotoUrlString = urls.join(',');
      }

      const isAdaYangRusak = Object.values(formData).includes('Rusak') || Object.values(formData).includes('Tidak Ada');
      const statusUmum = isAdaYangRusak ? 'Perlu Perbaikan' : 'Baik';

      const { error } = await supabase.from('monitoring_apar').insert([{
        user_id: user.id,
        ...formData,
        status_kondisi: statusUmum,
        foto_url: fotoUrlString
      }]);

      if (error) throw error;

      await logActivity(
        user.id, 
        'CREATE', 
        'Inspeksi APAR', 
        `Melakukan inspeksi APAR No. ${formData.no_apar} dengan status akhir: ${statusUmum}.`
      );

      // --- EKSEKUSI NOTIFIKASI KE SUPERVISOR ---
      await notifySupervisors(
        '🧯 Laporan Inspeksi APAR', 
        `Pekerja Lapangan ${user.user_metadata?.nama || 'Umum'} telah mengirim laporan inspeksi APAR No. ${formData.no_apar} dengan status: ${statusUmum}.`, 
        isAdaYangRusak ? 'warning' : 'info' 
      );

      toast.success(`Inspeksi APAR Berhasil dilaporkan!`);
      handleCloseForm();
      fetchHistory();
    } catch (error) {
      toast.error("Gagal menyimpan: " + error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6 animate-in fade-in duration-300 pb-10">
      
      {/* HEADER & SCANNER SECTION (Tampilan Depan Utama) */}
      <div className="bg-white p-6 md:p-8 rounded-3xl shadow-sm border border-gray-100 flex flex-col md:flex-row items-center justify-between gap-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
            <QrCode className="text-indigo-600" size={28} /> Inspeksi APAR Bulanan
          </h1>
          <p className="text-sm text-gray-500 mt-2 max-w-xl leading-relaxed">
            Lakukan inspeksi rutin untuk memastikan Alat Pemadam Api Ringan (APAR) selalu dalam kondisi siap pakai. Silakan pindai QR Code yang menempel pada tabung APAR untuk memulai.
          </p>
        </div>
        
        <div className="w-full md:w-auto">
          {!showScanner ? (
            <button 
              type="button" onClick={() => setShowScanner(true)}
              className="w-full md:w-auto px-8 py-4 bg-indigo-600 text-white rounded-2xl font-bold hover:bg-indigo-700 transition-all flex items-center justify-center gap-2 shadow-lg shadow-indigo-200"
            >
              <Camera size={20} /> Mulai Pindai APAR
            </button>
          ) : (
            <div className="rounded-2xl overflow-hidden border-4 border-indigo-200 relative bg-black shadow-xl w-full max-w-sm md:w-64 mx-auto md:mx-0 animate-in zoom-in-95">
              <button 
                onClick={() => setShowScanner(false)}
                className="absolute top-2 right-2 z-10 bg-black/50 text-white p-1.5 rounded-full hover:bg-red-500 transition-colors"
              >
                <X size={16} />
              </button>
              <Scanner onScan={handleScan} />
              <p className="text-center text-xs text-white bg-black/50 absolute bottom-0 w-full py-2 font-medium">Arahkan kamera ke QR APAR</p>
            </div>
          )}
        </div>
      </div>

      {/* RIWAYAT PELAPORAN (Tampilan Bawah Utama) */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 flex flex-col min-h-[500px] overflow-hidden">
        <div className="p-6 border-b border-gray-100 bg-gray-50/50 flex items-center gap-2">
          <History className="text-gray-400" size={20} />
          <h2 className="font-bold text-gray-800 text-lg">Riwayat Inspeksi Saya</h2>
        </div>
        
        <div className="overflow-x-auto flex-1">
          <table className="w-full text-left text-sm">
            <thead className="bg-white text-[10px] uppercase font-bold text-gray-400 tracking-wider border-b border-gray-100">
              <tr>
                <th className="px-6 py-5">Tanggal Inspeksi</th>
                <th className="px-6 py-5">Identitas APAR</th>
                <th className="px-6 py-5">Lokasi</th>
                <th className="px-6 py-5 text-center">Status</th>
                <th className="px-6 py-5 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {history.length === 0 ? (
                <tr>
                  <td colSpan="5" className="px-6 py-16 text-center text-gray-400 font-medium text-sm">
                    Anda belum pernah melakukan inspeksi APAR.
                  </td>
                </tr>
              ) : (
                currentItems.map((item) => (
                  <tr key={item.id} className="hover:bg-blue-50/20 transition-colors">
                    <td className="px-6 py-5 whitespace-nowrap">
                      <p className="font-bold text-gray-700">
                        {new Date(item.tanggal_inspeksi).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}
                      </p>
                      <p className="text-[10px] text-gray-400 mt-0.5">Disimpan: {new Date(item.created_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</p>
                    </td>
                    <td className="px-6 py-5">
                      <p className="font-bold text-indigo-700 text-sm">No. {item.no_apar}</p>
                      <p className="text-[10px] text-gray-500 uppercase tracking-wider mt-0.5">{item.merek} • {item.berat} kg</p>
                    </td>
                    <td className="px-6 py-5">
                      <p className="text-xs font-bold text-gray-700">{item.lokasi_kantor}</p>
                      <p className="text-[10px] text-gray-500 mt-0.5 leading-relaxed">{item.lokasi_apar}</p>
                    </td>
                    <td className="px-6 py-5 text-center">
                      <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[10px] font-bold uppercase tracking-wider border whitespace-nowrap ${item.status_kondisi === 'Baik' ? 'bg-green-50 text-green-700 border-green-200' : 'bg-red-50 text-red-700 border-red-200'}`}>
                        {item.status_kondisi === 'Baik' ? <ShieldCheck size={14}/> : <ShieldAlert size={14}/>}
                        {item.status_kondisi}
                      </span>
                    </td>
                    <td className="px-6 py-5 text-center">
                      <button 
                        onClick={() => setDetailModal({ isOpen: true, data: item })}
                        className="inline-flex items-center gap-1.5 font-bold text-indigo-600 hover:text-white bg-indigo-50 hover:bg-indigo-600 px-3 py-2 rounded-xl transition-colors text-xs border border-indigo-100"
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
                className="border border-gray-200 rounded-lg p-1.5 outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer bg-white"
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
          MODAL: FORM INSPEKSI (Tampil saat Scan QR) 
          ========================================= */}
      {showFormModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-4xl border border-gray-100 flex flex-col max-h-[95vh] overflow-hidden">
            
            {/* Modal Header */}
            <div className="p-5 border-b border-gray-100 flex justify-between items-center bg-gray-50/80">
              <div>
                <h2 className="text-lg font-bold text-gray-800 flex items-center gap-2">
                  <CheckSquare className="text-green-600" size={20} /> Form Inspeksi APAR
                </h2>
                <p className="text-[10px] text-gray-500 mt-1 uppercase tracking-wider font-bold">No. APAR: <span className="text-indigo-600">{formData.no_apar}</span></p>
              </div>
              <button onClick={handleCloseForm} className="p-2 bg-white border border-gray-200 text-gray-500 hover:bg-red-50 hover:text-red-500 hover:border-red-200 rounded-full transition-colors shadow-sm">
                <X size={18} />
              </button>
            </div>

            {/* Modal Body (Scrollable) */}
            <div className="p-6 overflow-y-auto bg-gray-50/30">
              <form id="form-inspeksi" onSubmit={handleSubmit} className="space-y-6">
                
                {/* Section 1: Data APAR (Read Only) */}
                <div className="bg-indigo-50/50 p-5 rounded-2xl border border-indigo-100">
                  <h3 className="text-xs font-bold text-indigo-800 uppercase tracking-wider mb-4 flex items-center gap-1.5"><Info size={14}/> Informasi Aset (Read-Only)</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                    <InputLabel label="Lokasi Kantor" name="lokasi_kantor" value={formData.lokasi_kantor} onChange={handleChange} readOnly={true} />
                    <InputLabel label="Detail Lokasi APAR" name="lokasi_apar" value={formData.lokasi_apar} onChange={handleChange} readOnly={true} />
                    <InputLabel label="Merek" name="merek" value={formData.merek} onChange={handleChange} readOnly={true} />
                    <InputLabel label="Tipe" name="tipe" value={formData.tipe} onChange={handleChange} readOnly={true} />
                    <InputLabel label="Berat (kg)" name="berat" value={formData.berat} type="number" onChange={handleChange} readOnly={true} />
                  </div>
                </div>

                {/* Section 2: Checklist */}
                <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-sm">
                  <h3 className="text-xs font-bold text-gray-800 uppercase tracking-wider mb-4 border-b border-gray-100 pb-2">Status Fisik & Komponen</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                    <SelectOption label="Tekanan Tabung" name="tekanan_tabung" value={formData.tekanan_tabung} onChange={handleChange} />
                    <SelectOption label="Kondisi Tabung" name="tabung" value={formData.tabung} onChange={handleChange} />
                    <SelectOption label="Pin Segel" name="pin_segel" value={formData.pin_segel} onChange={handleChange} />
                    <SelectOption label="Kondisi Selang" name="selang" value={formData.selang} onChange={handleChange} />
                    <SelectOption label="Kondisi Nozel" name="nozel" value={formData.nozel} onChange={handleChange} />
                    <SelectOption label="Petunjuk APAR" name="petunjuk_apar" value={formData.petunjuk_apar} onChange={handleChange} options={['Ada & Jelas', 'Rusak', 'Tidak Ada']} />
                    <SelectOption label="Segitiga APAR" name="segitiga_apar" value={formData.segitiga_apar} onChange={handleChange} options={['Ada & Jelas', 'Rusak', 'Tidak Ada']} />
                    <SelectOption label="Penempatan" name="larangan_penempatan" value={formData.larangan_penempatan} onChange={handleChange} options={['Aman / Sesuai', 'Terhalang', 'Tidak Sesuai']} />
                  </div>
                </div>

                {/* Section 3: Keterangan & File */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div className="space-y-4">
                    <InputLabel label="Tgl Isi Ulang (Bila Ada)" name="tanggal_isi_ulang" type="date" value={formData.tanggal_isi_ulang} onChange={handleChange} />
                    <InputLabel label="Tgl Inspeksi" name="tanggal_inspeksi" type="date" value={formData.tanggal_inspeksi} onChange={handleChange} required />
                  </div>
                  <div className="space-y-4">
                    <div>
                      <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1">Keterangan / Temuan Khusus</label>
                      <textarea 
                        name="keterangan" value={formData.keterangan} onChange={handleChange}
                        className="w-full mt-1 p-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 outline-none text-xs bg-gray-50 focus:bg-white resize-none transition-colors"
                        rows="2" placeholder="Catat kelainan jika ada..."
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1">Dokumentasi (Foto APAR)</label>
                      <input 
                        type="file" multiple accept="image/*" required
                        onChange={(e) => setFiles(Array.from(e.target.files))}
                        className="w-full mt-1 p-2 text-xs text-gray-500 file:mr-4 file:py-1.5 file:px-4 file:rounded-lg file:border-0 file:font-bold file:bg-blue-100 file:text-blue-700 hover:file:bg-blue-200 border border-gray-200 rounded-xl bg-white cursor-pointer transition-colors"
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
                className="w-full bg-green-600 text-white py-3.5 rounded-xl font-bold hover:bg-green-700 transition-all flex items-center justify-center gap-2 shadow-lg shadow-green-200 disabled:bg-gray-400 disabled:shadow-none"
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
                  <ClipboardCheck className="text-blue-500" size={18}/> Detail Laporan
                </h3>
                <p className="text-[10px] text-gray-500 mt-1">{new Date(detailModal.data.created_at).toLocaleString('id-ID')}</p>
              </div>
              <button onClick={() => setDetailModal({ isOpen: false, data: null })} className="p-1.5 bg-white border border-gray-200 shadow-sm text-gray-500 hover:bg-red-50 hover:text-red-500 rounded-full transition-colors">
                <X size={18} />
              </button>
            </div>
            
            <div className="p-6 overflow-y-auto text-xs text-gray-700">
              <span className={`inline-flex px-3 py-1.5 mb-5 rounded-lg text-xs font-bold uppercase tracking-wider border ${detailModal.data.status_kondisi === 'Baik' ? 'bg-green-50 text-green-700 border-green-200' : 'bg-red-50 text-red-700 border-red-200'}`}>
                Status Keseluruhan: {detailModal.data.status_kondisi}
              </span>
              
              <div className="mb-5 bg-gray-50 p-4 rounded-xl border border-gray-100">
                <p className="font-bold border-b border-gray-200 pb-2 mb-3 text-gray-800 flex items-center gap-1.5"><Info size={14}/> Identitas APAR</p>
                <div className="grid grid-cols-2 gap-y-3">
                  <p className="text-gray-500">No. APAR:</p><p className="font-bold text-indigo-700">{detailModal.data.no_apar}</p>
                  <p className="text-gray-500">Lokasi:</p><p className="font-bold">{detailModal.data.lokasi_apar}</p>
                  <p className="text-gray-500">Merek / Tipe:</p><p className="font-bold">{detailModal.data.merek} / {detailModal.data.tipe}</p>
                  <p className="text-gray-500">Berat:</p><p className="font-bold">{detailModal.data.berat} kg</p>
                </div>
              </div>

              <div className="mb-4">
                <p className="font-bold border-b border-gray-100 pb-2 mb-3 text-gray-800 flex items-center gap-1.5"><CheckSquare size={14}/> Hasil Checklist</p>
                <div className="grid grid-cols-2 gap-y-2.5">
                  <p className="text-gray-500">Tekanan Tabung:</p><p className="font-semibold">{detailModal.data.tekanan_tabung}</p>
                  <p className="text-gray-500">Tabung Fisik:</p><p className="font-semibold">{detailModal.data.tabung}</p>
                  <p className="text-gray-500">Pin Segel:</p><p className="font-semibold">{detailModal.data.pin_segel}</p>
                  <p className="text-gray-500">Selang:</p><p className="font-semibold">{detailModal.data.selang}</p>
                  <p className="text-gray-500">Nozel:</p><p className="font-semibold">{detailModal.data.nozel}</p>
                  <p className="text-gray-500">Petunjuk:</p><p className="font-semibold">{detailModal.data.petunjuk_apar}</p>
                  <p className="text-gray-500">Segitiga:</p><p className="font-semibold">{detailModal.data.segitiga_apar}</p>
                  <p className="text-gray-500">Penempatan:</p><p className="font-semibold">{detailModal.data.larangan_penempatan}</p>
                </div>
              </div>

              {detailModal.data.keterangan && (
                 <div className="mt-4 bg-yellow-50 border border-yellow-100 p-3 rounded-xl text-yellow-800">
                    <p className="font-bold mb-1">Catatan Tambahan:</p>
                    <p>{detailModal.data.keterangan}</p>
                 </div>
              )}

              {detailModal.data.foto_url && (
                <div className="mt-5 border-t border-gray-100 pt-4">
                  <p className="text-xs font-bold text-gray-500 uppercase mb-3 flex items-center gap-1.5"><Camera size={14}/> Lampiran Foto:</p>
                  <div className="flex gap-2 flex-wrap">
                    {detailModal.data.foto_url.split(',').map((url, idx) => (
                      <a key={idx} href={url} target="_blank" rel="noreferrer" className="block w-16 h-16 rounded-xl overflow-hidden border border-gray-200 hover:border-indigo-500 hover:shadow-md transition-all">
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
        className={`w-full mt-1 p-2.5 rounded-xl border outline-none text-xs transition-colors ${readOnly ? 'bg-gray-100 text-gray-500 border-gray-100 cursor-not-allowed' : 'bg-white border-gray-200 focus:ring-2 focus:ring-indigo-500'}`} />
    </div>
  );
}

function SelectOption({ label, name, value, onChange, options = ['Baik', 'Rusak'] }) {
  return (
    <div>
      <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1">{label}</label>
      <select name={name} value={value} onChange={onChange} className={`w-full mt-1 p-2.5 rounded-xl border outline-none text-xs font-bold cursor-pointer transition-colors ${
        value === 'Baik' || value === 'Ada & Jelas' || value === 'Aman / Sesuai' ? 'bg-green-50 text-green-700 border-green-200' : 
        value === 'Tidak Ada' || value === 'Terhalang' ? 'bg-yellow-50 text-yellow-700 border-yellow-200' : 'bg-red-50 text-red-700 border-red-200'
      }`}>
        {options.map(opt => <option key={opt} value={opt}>{opt}</option>)}
      </select>
    </div>
  );
}