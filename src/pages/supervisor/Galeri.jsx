import { useState, useEffect } from 'react';
import { supabase } from '../../config/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import { uploadFile } from '../../utils/uploadHelper';
import toast from 'react-hot-toast';
import { Image as ImageIcon, Upload, Trash2, X, ZoomIn, Filter, AlertTriangle, Edit } from 'lucide-react'; 
// IMPORT FUNGSI LOG
import { logActivity } from '../../utils/logHelper';

const KATEGORI_PILIHAN = ['Semua', 'Kegiatan', 'Patroli', 'Pelatihan', 'Penghargaan', 'Umum'];

export default function Galeri() {
  const { user } = useAuth(); 
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState('Semua');
  
  // State Form Upload & Edit
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ judul: '', kategori: 'Kegiatan' });
  const [file, setFile] = useState(null);
  const [previewForm, setPreviewForm] = useState(null);
  const [editId, setEditId] = useState(null); // State untuk melacak item yang diedit
  const [existingUrl, setExistingUrl] = useState(null); // Menyimpan URL foto lama saat edit

  // State Modal (Lightbox & Delete)
  const [selectedImage, setSelectedImage] = useState(null); 
  const [deleteId, setDeleteId] = useState(null); 

  const fetchGaleri = async () => {
    const { data: res } = await supabase.from('galeri').select('*').order('uploaded_at', { ascending: false });
    if (res) setData(res);
  };

  useEffect(() => { fetchGaleri(); }, []);

  // --- HANDLER UPLOAD & UPDATE ---
  const handleFileChange = (e) => {
    const selected = e.target.files[0];
    if (selected) {
      setFile(selected);
      setPreviewForm(URL.createObjectURL(selected));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    // Validasi: Wajib ada file baru jika mode TAMBAH (bukan edit)
    if (!editId && !file) return toast.error("Silakan pilih foto terlebih dahulu!");
    
    setLoading(true);
    try {
      let fotoUrl = existingUrl; // Secara default gunakan foto lama

      // Jika ada file foto baru yang dipilih
      if (file) {
        fotoUrl = await uploadFile(file, 'galeri');
      }
      
      const payload = {
        judul: form.judul,
        kategori: form.kategori,
        foto_url: fotoUrl,
        uploader_id: user.id 
      };

      if (editId) {
        // MODE EDIT
        const { error } = await supabase.from('galeri').update(payload).eq('id', editId);
        if (error) throw error;

        // --- SENSOR LOG AKTIVITAS (UPDATE GALERI) ---
        await logActivity(user.id, 'UPDATE', 'Galeri', `Memperbarui foto galeri: "${form.judul}"`);

        toast.success('Data foto berhasil diperbarui!');
      } else {
        // MODE TAMBAH
        const { error } = await supabase.from('galeri').insert([payload]);
        if (error) throw error;

        // --- SENSOR LOG AKTIVITAS (CREATE GALERI) ---
        await logActivity(user.id, 'CREATE', 'Galeri', `Mengunggah foto baru ke galeri: "${form.judul}"`);

        toast.success('Foto berhasil ditambahkan ke Galeri!');
      }

      // Reset state form
      resetForm();
      fetchGaleri();
    } catch (err) {
      toast.error('Terjadi kesalahan: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleEditClick = (e, item) => {
    e.stopPropagation(); // Mencegah lightbox terbuka saat menekan tombol edit
    setShowForm(true);
    setEditId(item.id);
    setForm({ judul: item.judul, kategori: item.kategori });
    setPreviewForm(item.foto_url);
    setExistingUrl(item.foto_url);
    setFile(null); // Kosongkan file input agar siap menerima file baru jika mau ganti
    
    // Gulir layar ke bagian atas (form)
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const resetForm = () => {
    setForm({ judul: '', kategori: 'Kegiatan' });
    setFile(null);
    setPreviewForm(null);
    setExistingUrl(null);
    setEditId(null);
    setShowForm(false);
  };

  // --- HANDLER DELETE ---
  const executeDelete = async () => {
    if (!deleteId) return;

    const targetData = data.find(d => d.id === deleteId);

    const { error } = await supabase.from('galeri').delete().eq('id', deleteId);
    if (error) {
      toast.error('Gagal menghapus foto!');
    } else {

      // --- SENSOR LOG AKTIVITAS (DELETE GALERI) ---
      if (targetData) {
        await logActivity(user.id, 'DELETE', 'Galeri', `Menghapus foto dari galeri: "${targetData.judul}"`);
      }

      toast.success('Foto berhasil dihapus!');
      fetchGaleri();
    }
    setDeleteId(null);
  };

  // Filter Data
  const filteredData = filter === 'Semua' ? data : data.filter(item => item.kategori === filter);

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-10 relative">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
            <ImageIcon className="text-blue-600" /> Galeri K3L
          </h1>
          <p className="text-sm text-gray-500">Dokumentasi kegiatan, patroli, dan momen penting perusahaan</p>
        </div>
        
        <button 
          onClick={() => showForm ? resetForm() : setShowForm(true)}
          className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold transition-all shadow-md ${
            showForm ? 'bg-gray-100 text-gray-600' : 'bg-blue-600 text-white hover:bg-blue-700'
          }`}
        >
          {showForm ? <><X size={18}/> Tutup Form</> : <><Upload size={18}/> Upload Foto</>}
        </button>
      </div>

      {/* FORM UPLOAD & EDIT */}
      {showForm && (
        <div className={`p-6 rounded-3xl shadow-sm border animate-in fade-in slide-in-from-top-4 duration-300 ${editId ? 'bg-yellow-50 border-yellow-200' : 'bg-white border-gray-100'}`}>
          <div className="mb-4">
             <h2 className={`font-bold text-lg flex items-center gap-2 ${editId ? 'text-yellow-700' : 'text-gray-800'}`}>
               {editId ? <Edit size={20}/> : <Upload size={20}/>} 
               {editId ? 'Edit Data Galeri' : 'Upload Foto Baru'}
             </h2>
             {editId && <p className="text-xs text-yellow-600 mt-1">Biarkan foto kosong jika Anda tidak ingin mengubah gambar.</p>}
          </div>

          <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div>
                <label className="text-xs font-bold text-gray-500">Judul / Keterangan Foto</label>
                <input required value={form.judul} onChange={e=>setForm({...form, judul: e.target.value})} placeholder="Contoh: Apel Pagi K3L Bulan Maret" className={`w-full mt-1 p-3 border outline-none rounded-xl text-sm ${editId ? 'border-yellow-300 focus:border-yellow-500' : 'border-gray-200 focus:border-blue-500'}`} />
              </div>
              <div>
                <label className="text-xs font-bold text-gray-500">Kategori</label>
                <select value={form.kategori} onChange={e=>setForm({...form, kategori: e.target.value})} className={`w-full mt-1 p-3 border outline-none rounded-xl text-sm bg-white ${editId ? 'border-yellow-300 focus:border-yellow-500' : 'border-gray-200 focus:border-blue-500'}`}>
                  {KATEGORI_PILIHAN.filter(k => k !== 'Semua').map(kat => (
                    <option key={kat} value={kat}>{kat}</option>
                  ))}
                </select>
              </div>
              <button type="submit" disabled={loading} className={`w-full text-white py-3 rounded-xl font-bold transition-colors shadow-md mt-4 ${editId ? 'bg-yellow-500 hover:bg-yellow-600' : 'bg-blue-600 hover:bg-blue-700'}`}>
                {loading ? 'Memproses...' : (editId ? 'Update Data' : 'Simpan ke Galeri')}
              </button>
            </div>

            <div className={`h-48 md:h-full border-2 border-dashed rounded-2xl flex items-center justify-center relative overflow-hidden group transition-colors ${editId ? 'border-yellow-300 bg-yellow-100/30' : 'border-gray-300 bg-gray-50 hover:border-blue-400'}`}>
              {previewForm ? (
                <>
                  <img src={previewForm} className="w-full h-full object-cover" alt="Preview" />
                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    <label className="cursor-pointer bg-white text-gray-800 px-4 py-2 rounded-lg font-bold text-sm shadow-lg">
                      Ganti Foto <input type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
                    </label>
                  </div>
                </>
              ) : (
                <label className="cursor-pointer flex flex-col items-center justify-center w-full h-full">
                  <ImageIcon size={40} className="text-gray-300 mb-2" />
                  <span className="text-sm font-bold text-gray-400">Klik untuk memilih foto</span>
                  <input type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
                </label>
              )}
            </div>
          </form>
        </div>
      )}

      {/* FILTER KATEGORI */}
      <div className="flex flex-wrap gap-2 items-center">
        <Filter size={16} className="text-gray-400 mr-1" />
        {KATEGORI_PILIHAN.map(kat => (
          <button 
            key={kat} onClick={() => setFilter(kat)}
            className={`px-4 py-1.5 rounded-full text-xs font-bold transition-colors ${
              filter === kat ? 'bg-gray-800 text-white shadow-md' : 'bg-white text-gray-500 border border-gray-200 hover:bg-gray-50'
            }`}
          >
            {kat}
          </button>
        ))}
      </div>

      {/* GRID GALERI */}
      {filteredData.length === 0 ? (
        <div className="bg-white p-20 text-center rounded-3xl border border-dashed border-gray-200">
          <ImageIcon size={48} className="mx-auto text-gray-200 mb-4" />
          <p className="text-gray-400 font-medium">Belum ada foto di kategori ini.</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {filteredData.map(item => (
            <div key={item.id} className="group relative bg-gray-100 rounded-2xl overflow-hidden aspect-square shadow-sm cursor-pointer" onClick={() => setSelectedImage(item)}>
              <img src={item.foto_url} alt={item.judul} className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110" />
              
              {/* Overlay gradien saat di-hover */}
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex flex-col justify-end p-4">
                <span className="text-[10px] font-bold text-blue-300 uppercase tracking-wider mb-1">{item.kategori}</span>
                <h4 className="text-white font-bold text-sm line-clamp-2 leading-tight">{item.judul}</h4>
                
                {/* Tombol Aksi (Edit & Hapus) */}
                <div className="absolute top-3 right-3 flex gap-2">
                  <button 
                    onClick={(e) => handleEditClick(e, item)} 
                    className="p-2 bg-white/20 backdrop-blur-md text-white rounded-full hover:bg-blue-500 transition-colors"
                    title="Edit Data"
                  >
                    <Edit size={14} />
                  </button>
                  <button 
                    onClick={(e) => { e.stopPropagation(); setDeleteId(item.id); }} 
                    className="p-2 bg-white/20 backdrop-blur-md text-white rounded-full hover:bg-red-500 transition-colors"
                    title="Hapus Foto"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>

                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-white/80 transform scale-50 opacity-0 group-hover:scale-100 group-hover:opacity-100 transition-all duration-300">
                  <ZoomIn size={40} />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* LIGHTBOX MODAL (ZOOM GAMBAR) */}
      {selectedImage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 backdrop-blur-sm animate-in fade-in duration-200" onClick={() => setSelectedImage(null)}>
          <button className="absolute top-6 right-6 text-white/50 hover:text-white transition-colors bg-white/10 p-2 rounded-full">
            <X size={24} />
          </button>
          <img src={selectedImage.foto_url} className="max-w-[90vw] max-h-[85vh] object-contain rounded-xl shadow-2xl animate-in zoom-in-95" alt="Zoomed" />
          <div className="absolute bottom-6 left-1/2 -translate-x-1/2 text-center w-full px-4">
            <h3 className="text-white font-bold text-lg drop-shadow-md truncate">{selectedImage.judul}</h3>
            <span className="text-white/70 text-sm font-medium">{selectedImage.kategori} • {new Date(selectedImage.uploaded_at).toLocaleDateString('id-ID')}</span>
          </div>
        </div>
      )}

      {/* CUSTOM POPUP CONFIRMATION DELETE */}
      {deleteId && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white p-6 rounded-3xl shadow-2xl max-w-sm w-full mx-4 border border-gray-100">
            <div className="flex flex-col items-center text-center">
              <div className="w-16 h-16 bg-red-50 text-red-500 rounded-full flex items-center justify-center mb-4">
                <AlertTriangle size={32} />
              </div>
              <h3 className="text-xl font-bold text-gray-800 mb-2">Hapus Foto Ini?</h3>
              <p className="text-sm text-gray-500 mb-8 leading-relaxed">Tindakan ini tidak dapat dibatalkan. Foto akan dihapus secara permanen dari galeri.</p>
              <div className="flex gap-3 w-full">
                <button onClick={() => setDeleteId(null)} className="flex-1 py-3 rounded-xl font-bold text-gray-600 bg-gray-100 hover:bg-gray-200 transition-colors">Batal</button>
                <button onClick={executeDelete} className="flex-1 py-3 rounded-xl font-bold text-white bg-red-600 hover:bg-red-700 transition-colors shadow-lg shadow-red-200">Ya, Hapus</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}