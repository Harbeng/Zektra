import { useState, useEffect } from 'react';
import { supabase } from '../../config/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import { uploadFile } from '../../utils/uploadHelper';
import toast from 'react-hot-toast';
import { 
  Megaphone, Plus, Trash2, Calendar, 
  Image as ImageIcon, Send, X, Edit, RefreshCw, AlertTriangle, Search 
} from 'lucide-react';
import { logActivity } from '../../utils/logHelper';
// --- INJEKSI NOTIFIKASI ---
import { notifyAllUsers } from '../../utils/notificationHelper';

export default function BeritaSupervisor() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [beritaList, setBeritaList] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [searchTerm, setSearchTerm] = useState(''); // State untuk pencarian
  
  // State Edit & Delete
  const [editId, setEditId] = useState(null);
  const [existingFotoUrl, setExistingFotoUrl] = useState(null);
  const [deleteId, setDeleteId] = useState(null); // State untuk Pop-up Hapus

  const [formData, setFormData] = useState({
    judul: '',
    isi_berita: '',
  });
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);

  const fetchBerita = async () => {
    const { data, error } = await supabase
      .from('berita')
      .select('*')
      .order('waktu', { ascending: false });
    
    if (!error) setBeritaList(data);
  };

  useEffect(() => { fetchBerita(); }, []);

  const handleFileChange = (e) => {
    const selectedFile = e.target.files[0];
    setFile(selectedFile);
    if (selectedFile) {
      setPreview(URL.createObjectURL(selectedFile));
    }
  };

  const closeForm = () => {
    setShowForm(false);
    setEditId(null);
    setFormData({ judul: '', isi_berita: '' });
    setFile(null);
    setPreview(null);
    setExistingFotoUrl(null);
  };

  const handleEdit = (item) => {
    setEditId(item.id);
    setFormData({
      judul: item.judul,
      isi_berita: item.isi_berita
    });
    setPreview(item.foto_url);
    setExistingFotoUrl(item.foto_url);
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      let finalFotoUrl = existingFotoUrl;
      if (file) {
        finalFotoUrl = await uploadFile(file, 'berita');
      }

      const payload = {
        author_id: user.id,
        judul: formData.judul,
        isi_berita: formData.isi_berita,
        foto_url: finalFotoUrl
      };

      if (editId) {
        const { error } = await supabase.from('berita').update(payload).eq('id', editId);
        if (error) throw error;
        await logActivity(user.id, 'UPDATE', 'Berita/Pengumuman', `Memperbarui berita: "${formData.judul}"`);
        toast.success('Berita berhasil diperbarui!');
      } else {
        const { error } = await supabase.from('berita').insert([payload]);
        if (error) throw error;
        await logActivity(user.id, 'CREATE', 'Berita/Pengumuman', `Menerbitkan berita baru: "${formData.judul}"`);
        
        // --- EKSEKUSI NOTIFIKASI BROADCAST ---
        await notifyAllUsers(
          '📢 Pengumuman K3L Baru', 
          `Telah terbit informasi terbaru: "${formData.judul}". Silakan cek selengkapnya di portal Info Terkini.`, 
          'info'
        );

        toast.success('Berita berhasil diterbitkan!');
      }

      closeForm();
      fetchBerita();
    } catch (error) {
      toast.error('Gagal memproses berita: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  // --- HANDLER HAPUS DATA ---
  const executeDelete = async () => {
    if (!deleteId) return;
    const targetData = beritaList.find(b => b.id === deleteId);

    try {
      const { error } = await supabase.from('berita').delete().eq('id', deleteId);
      if (error) throw error;

      if (targetData) {
        await logActivity(user.id, 'DELETE', 'Berita/Pengumuman', `Menghapus berita: "${targetData.judul}"`);
      }

      toast.success('Berita berhasil dihapus');
      fetchBerita();
    } catch (error) {
      toast.error('Gagal menghapus berita.');
    } finally {
      setDeleteId(null);
    }
  };

  // --- FILTER PENCARIAN ---
  const filteredBerita = beritaList.filter(item => 
    item.judul?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    item.isi_berita?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-10">
      {/* HEADER & PENCARIAN */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-3xl border border-gray-100 shadow-sm">
        <div>
          <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
            <Megaphone className="text-blue-600" /> Pusat Informasi K3L
          </h1>
          <p className="text-sm text-gray-500">Kelola pengumuman untuk seluruh personil ZEKTRA</p>
        </div>
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
            <input 
              type="text" placeholder="Cari judul/isi berita..." 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 pr-4 py-2.5 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 outline-none w-full sm:w-64 text-sm transition-all"
            />
          </div>
          <button 
            onClick={() => showForm ? closeForm() : setShowForm(true)}
            className={`flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl font-bold transition-all shadow-lg text-sm whitespace-nowrap ${
              showForm ? 'bg-gray-100 text-gray-600' : 'bg-blue-600 text-white shadow-blue-100 hover:bg-blue-700'
            }`}
          >
            {showForm ? <><X size={18}/> Batal Buat</> : <><Plus size={18}/> Buat Berita</>}
          </button>
        </div>
      </div>

      {/* FORM CREATE/EDIT */}
      {showForm && (
        <div className={`p-8 rounded-2xl shadow-sm border animate-in fade-in slide-in-from-top-4 duration-300 ${editId ? 'bg-amber-50 border-amber-100' : 'bg-white border-gray-100'}`}>
          <div className="mb-6">
            <h2 className="text-lg font-bold text-gray-800 flex items-center gap-2">
              {editId ? <><Edit size={20} className="text-amber-600" /> Edit Berita</> : <><Plus size={20} className="text-blue-600" /> Tambah Berita Baru</>}
            </h2>
          </div>

          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-4">
                <div>
                  <label className="text-xs font-bold text-gray-400 uppercase tracking-wider ml-1">Judul Pengumuman</label>
                  <input 
                    type="text" required value={formData.judul}
                    onChange={(e) => setFormData({...formData, judul: e.target.value})}
                    className="w-full mt-1 p-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 outline-none bg-white"
                    placeholder="Contoh: Sosialisasi Penggunaan APAR Baru"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold text-gray-400 uppercase tracking-wider ml-1">Foto Sampul</label>
                  <div className="relative group h-[120px] border-2 border-dashed border-gray-200 rounded-2xl flex items-center justify-center overflow-hidden hover:border-blue-400 transition-colors bg-white">
                    {preview ? (
                      <>
                        <img src={preview} className="w-full h-full object-cover" />
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                            <label className="cursor-pointer bg-white text-gray-800 px-3 py-1.5 rounded-lg text-xs font-bold">Ganti Foto</label>
                            <input type="file" className="hidden" accept="image/*" onChange={handleFileChange} />
                        </div>
                      </>
                    ) : (
                      <label className="cursor-pointer flex flex-col items-center">
                        <ImageIcon className="text-gray-300 mb-1" size={24} />
                        <span className="text-[10px] text-gray-400">Upload Foto</span>
                        <input type="file" className="hidden" accept="image/*" onChange={handleFileChange} />
                      </label>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-gray-400 uppercase tracking-wider ml-1">Isi Berita</label>
                <textarea 
                  required value={formData.isi_berita}
                  onChange={(e) => setFormData({...formData, isi_berita: e.target.value})}
                  rows="7" className="w-full mt-1 p-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 outline-none bg-white"
                  placeholder="Tuliskan detail informasi..."
                />
              </div>
            </div>

            <button 
              type="submit" disabled={loading}
              className={`w-full py-4 rounded-xl font-bold transition-all flex items-center justify-center gap-2 shadow-lg ${
                editId ? 'bg-amber-600 hover:bg-amber-700 shadow-amber-100' : 'bg-blue-600 hover:bg-blue-700 shadow-blue-100'
              } text-white`}
            >
              {loading ? <RefreshCw className="animate-spin" /> : <Send size={20} />}
              {loading ? 'Memproses...' : (editId ? 'Perbarui Berita' : 'Terbitkan Berita')}
            </button>
          </form>
        </div>
      )}

      {/* GRID BERITA */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredBerita.length === 0 ? (
           <div className="col-span-full py-20 text-center text-gray-400 italic">
             {searchTerm ? 'Pencarian tidak menemukan berita.' : 'Belum ada berita.'}
           </div>
        ) : (
          filteredBerita.map((item) => (
            <div key={item.id} className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden flex flex-col group hover:shadow-xl transition-all duration-300 relative">
              <div className="relative h-48 overflow-hidden">
                <img 
                  src={item.foto_url || 'https://via.placeholder.com/400x200?text=ZEKTRA+NEWS'} 
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
                />
                <div className="absolute top-4 right-4 flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button 
                    onClick={() => handleEdit(item)}
                    className="p-2 bg-white/90 backdrop-blur-md text-amber-600 rounded-full hover:bg-amber-600 hover:text-white transition-all shadow-sm"
                  >
                    <Edit size={16} />
                  </button>
                  <button 
                    onClick={() => setDeleteId(item.id)} // Membuka Modal Custom
                    className="p-2 bg-white/90 backdrop-blur-md text-red-600 rounded-full hover:bg-red-600 hover:text-white transition-all shadow-sm"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
              
              <div className="p-6 flex-1 flex flex-col">
                <h3 className="font-bold text-gray-800 text-lg mb-2 line-clamp-2 leading-tight">{item.judul}</h3>
                <p className="text-gray-500 text-sm line-clamp-3 mb-6 flex-1 whitespace-pre-wrap">{item.isi_berita}</p>
                <div className="pt-4 border-t border-gray-50 flex items-center text-[11px] text-gray-400 font-medium">
                  <Calendar size={14} className="mr-1.5" />
                  {new Date(item.waktu).toLocaleDateString('id-ID', { dateStyle: 'long' })}
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* MODAL KONFIRMASI HAPUS CUSTOM */}
      {deleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl shadow-2xl max-w-sm w-full p-6 border border-gray-100 animate-in zoom-in-95 duration-200">
            <div className="flex flex-col items-center text-center">
              <div className="w-16 h-16 bg-red-50 text-red-500 rounded-full flex items-center justify-center mx-auto mb-4">
                <AlertTriangle size={32} />
              </div>
              <h3 className="text-xl font-bold text-gray-800 mb-2">Hapus Berita?</h3>
              <p className="text-sm text-gray-500 mb-6">Tindakan ini tidak dapat dibatalkan. Berita akan dihapus secara permanen dari sistem.</p>
              
              <div className="flex gap-3 w-full">
                <button 
                  onClick={() => setDeleteId(null)}
                  className="flex-1 py-3 rounded-xl font-bold text-gray-600 bg-gray-100 hover:bg-gray-200 transition-colors"
                >
                  Batal
                </button>
                <button 
                  onClick={executeDelete}
                  className="flex-1 py-3 rounded-xl font-bold text-white bg-red-600 hover:bg-red-700 shadow-lg shadow-red-100 transition-colors"
                >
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