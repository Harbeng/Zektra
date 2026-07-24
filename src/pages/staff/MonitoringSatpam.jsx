import { useState, useEffect } from 'react';
import { supabase } from '../../config/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import { uploadFile } from '../../utils/uploadHelper';
import toast from 'react-hot-toast';
import { Badge, Clock, FileText, Camera, Send, History, ChevronLeft, ChevronRight } from 'lucide-react';
import { logActivity } from '../../utils/logHelper';
// --- INJEKSI NOTIFIKASI ---
import { notifySupervisors } from '../../utils/notificationHelper';

export default function MonitoringSatpam() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [monitoringList, setMonitoringList] = useState([]);
  
  const [formData, setFormData] = useState({
    waktu: '',
    keterangan: '',
  });
  
  const [files, setFiles] = useState([]);

  // --- STATE UNTUK PAGINATION ---
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(5); // Default tampil 5 data per halaman agar list card tidak terlalu panjang ke bawah

  const fetchMonitoring = async () => {
    const { data, error } = await supabase
      .from('monitoring_satpam')
      .select('*')
      .eq('user_id', user.id) // Filter hanya untuk user yang sedang login
      .order('waktu', { ascending: false }); 
    if (!error) setMonitoringList(data || []);
  };

  useEffect(() => { fetchMonitoring(); }, [user]);

  // Reset pagination ke halaman 1 jika limit diubah
  useEffect(() => {
    setCurrentPage(1);
  }, [itemsPerPage]);

  // --- LOGIKA PAGINATION ---
  const totalPages = Math.ceil(monitoringList.length / itemsPerPage);
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentItems = monitoringList.slice(indexOfFirstItem, indexOfLastItem);

  const paginateNext = () => { if (currentPage < totalPages) setCurrentPage(currentPage + 1); };
  const paginatePrev = () => { if (currentPage > 1) setCurrentPage(currentPage - 1); };


  const handleChange = (e) => setFormData({ ...formData, [e.target.name]: e.target.value });
  const handleFileChange = (e) => setFiles(Array.from(e.target.files));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.keterangan) return toast.error("Keterangan laporan wajib diisi!");
    setLoading(true);

    try {
      let fotoUrlString = null;
      if (files.length > 0) {
        const uploadPromises = files.map((file) => uploadFile(file, 'satpam'));
        const fotoUrls = await Promise.all(uploadPromises);
        fotoUrlString = fotoUrls.join(',');
      }

      const { error } = await supabase.from('monitoring_satpam').insert([{
        user_id: user.id,
        waktu: formData.waktu ? new Date(formData.waktu).toISOString() : new Date().toISOString(),
        keterangan: formData.keterangan,
        foto_url: fotoUrlString,
      }]);

      if (error) throw error;

      await logActivity(
        user.id, 
        'CREATE', 
        'Buku Jurnal Keamanan', 
        'Menambahkan laporan jurnal/patroli keamanan terbaru.'
      );

      // --- EKSEKUSI NOTIFIKASI KE SUPERVISOR (SUDAH DI-AWAIT) ---
      await notifySupervisors(
        '🛡️ Jurnal Patroli Keamanan', 
        `Satpam ${user.user_metadata?.nama || 'Petugas'} telah mengirimkan laporan jurnal/patroli keamanan terbaru.`, 
        'info'
      );

      toast.success('Laporan patroli/penjagaan berhasil dikirim!');
      
      setFormData({ waktu: '', keterangan: '' });
      setFiles([]);
      document.getElementById('file-upload-satpam').value = "";
      fetchMonitoring();
    } catch (error) {
      toast.error('Gagal menyimpan data: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-in fade-in duration-300 pb-10">
      <div className="lg:col-span-1">
        <form onSubmit={handleSubmit} className="bg-white p-6 rounded-3xl shadow-sm border border-indigo-100 border-t-4 border-t-indigo-600 sticky top-24">
          <h2 className="text-base font-bold text-gray-800 mb-5 flex items-center gap-2 border-b pb-3">
            <Badge className="text-indigo-600" size={18} /> Form Laporan Keamanan
          </h2>
          
          <div className="space-y-4">
            <div>
              <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1">Waktu Kejadian / Patroli</label>
              <div className="relative mt-1">
                <Clock className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                <input 
                  type="datetime-local" name="waktu" required 
                  value={formData.waktu} onChange={handleChange} 
                  className="w-full pl-9 pr-3 py-3 rounded-xl border border-gray-200 outline-none text-sm bg-gray-50 focus:bg-white focus:ring-2 focus:ring-indigo-500 transition-colors" 
                />
              </div>
            </div>

            <div>
              <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1">Uraian Laporan / Kejadian</label>
              <textarea 
                name="keterangan" required 
                value={formData.keterangan} onChange={handleChange} 
                rows="4" placeholder="Tuliskan detail situasi, kondisi, atau temuan saat berjaga..." 
                className="w-full mt-1 p-3 rounded-xl border border-gray-200 outline-none text-sm bg-gray-50 focus:bg-white focus:ring-2 focus:ring-indigo-500 transition-colors resize-none"
              />
            </div>

            <div>
              <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1">Dokumentasi Lapangan</label>
              <div className="relative mt-1">
                 <Camera className="absolute left-3 top-3 text-gray-400" size={16} />
                 <input 
                   id="file-upload-satpam" type="file" accept="image/*" multiple 
                   onChange={handleFileChange} 
                   className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-xl text-xs bg-gray-50 file:mr-4 file:py-1 file:px-4 file:rounded-lg file:border-0 file:font-bold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100 cursor-pointer" 
                 />
              </div>
              {files.length > 0 && <p className="text-[10px] text-indigo-600 font-bold mt-1.5 ml-1">{files.length} foto siap diunggah</p>}
            </div>

            <button type="submit" disabled={loading} className="w-full mt-6 bg-indigo-600 text-white py-3.5 rounded-xl font-bold hover:bg-indigo-700 disabled:bg-gray-400 transition-all shadow-lg shadow-indigo-200 flex justify-center items-center gap-2">
              <Send size={18}/> {loading ? 'Mengirim Laporan...' : 'Kirim Laporan Jaga'}
            </button>
          </div>
        </form>
      </div>

      <div className="lg:col-span-2 space-y-4 flex flex-col h-full">
        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex-1 flex flex-col min-h-[500px]">
          <div className="flex items-center gap-2 border-b border-gray-100 pb-3 mb-5">
            <History className="text-gray-400" size={18} />
            <h2 className="font-bold text-gray-800">Buku Jurnal / Riwayat Laporan Anda</h2>
          </div>
          
          <div className="space-y-4 flex-1">
            {monitoringList.length === 0 ? (
              <div className="bg-gray-50 p-10 text-center rounded-2xl border border-dashed border-gray-200 text-gray-400 font-medium text-sm">
                Belum ada riwayat laporan keamanan.
              </div>
            ) : (
              currentItems.map((item) => (
                <div key={item.id} className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm hover:shadow-md hover:border-indigo-100 transition-all flex flex-col gap-4">
                  
                  <div className="flex justify-between items-start border-b border-gray-50 pb-3">
                    <div className="flex items-center gap-2">
                      <div className="p-2 bg-indigo-50 text-indigo-600 rounded-lg">
                        <Badge size={16} />
                      </div>
                      <div>
                        <p className="text-xs font-bold text-gray-800">Laporan Jaga</p>
                        <p className="text-[10px] text-gray-500">{new Date(item.waktu).toLocaleString('id-ID', { dateStyle: 'full', timeStyle: 'short' })}</p>
                      </div>
                    </div>
                  </div>

                  <div className="text-sm text-gray-700 leading-relaxed whitespace-pre-line">
                    {item.keterangan}
                  </div>

                  {item.foto_url && (
                    <div className="flex flex-wrap gap-2 pt-2">
                      {item.foto_url.split(',').map((url, index) => (
                        <a key={index} href={url} target="_blank" rel="noreferrer" className="w-16 h-16 rounded-xl overflow-hidden border border-gray-200 hover:border-indigo-500 hover:shadow-md transition-all">
                          <img src={url} alt="Dokumentasi" className="w-full h-full object-cover" />
                        </a>
                      ))}
                    </div>
                  )}

                </div>
              ))
            )}
          </div>

          {/* --- FOOTER PAGINATION --- */}
          {monitoringList.length > 0 && (
            <div className="border-t border-gray-100 pt-4 mt-6 flex flex-col sm:flex-row items-center justify-between gap-4">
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
                data
              </div>

              <div className="flex items-center gap-4 text-xs">
                <span className="font-medium text-gray-500">
                  Halaman <span className="font-bold text-gray-800">{currentPage}</span> / <span className="font-bold text-gray-800">{totalPages}</span>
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
      </div>
    </div>
  );
}