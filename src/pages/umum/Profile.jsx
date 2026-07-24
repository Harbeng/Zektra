import { useState, useEffect } from 'react';
import { supabase } from '../../config/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import { uploadFile } from '../../utils/uploadHelper';
import { useNavigate, useLocation } from 'react-router-dom';
import toast from 'react-hot-toast';
import { 
  User, Mail, IdCard, MapPin, Building, 
  Calendar, ShieldCheck, Camera, Cake, Edit3, Save, X, KeyRound 
} from 'lucide-react';
import { logActivity } from '../../utils/logHelper';

export default function Profile() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [loading, setLoading] = useState(false);
  const [profile, setProfile] = useState(null);
  const [isEditing, setIsEditing] = useState(false);

  const rolePath = location.pathname.split('/')[1]; 

  const [formData, setFormData] = useState({
    nama: '', nip: '', email: '', unit: '',
    lokasi: '', tanggal_bergabung: '',
    tanggal_lahir: '', status: '',
  });
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);

  const fetchProfile = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .single();

    if (!error && data) {
      setProfile(data);
      setFormData({
        nama: data.nama || '',
        nip: data.nip || '',
        email: data.email || '',
        unit: data.unit || '',
        lokasi: data.lokasi || '',
        tanggal_bergabung: data.tanggal_bergabung || '',
        tanggal_lahir: data.tanggal_lahir || '',
        status: data.status || '',
      });
      setPreviewUrl(data.foto_url);
    }
    setLoading(false);
  };

  useEffect(() => { fetchProfile(); }, [user.id]);

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleFileChange = (e) => {
    const selectedFile = e.target.files[0];
    setFile(selectedFile);
    if (selectedFile) {
      setPreviewUrl(URL.createObjectURL(selectedFile));
    }
  };

  const handleUpdate = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      let fotoUrl = profile.foto_url;
      if (file) {
        fotoUrl = await uploadFile(file, 'profiles');
      }

      // --- PERBAIKAN PENTING: MENGUBAH STRING KOSONG JADI NULL ---
      const updateData = {
        nama: formData.nama,
        email: formData.email,
        unit: formData.unit,
        lokasi: formData.lokasi,
        status: formData.status,
        foto_url: fotoUrl,
        tanggal_bergabung: formData.tanggal_bergabung && formData.tanggal_bergabung !== "" ? formData.tanggal_bergabung : null,
        tanggal_lahir: formData.tanggal_lahir && formData.tanggal_lahir !== "" ? formData.tanggal_lahir : null,
      };

      const { error } = await supabase
        .from('profiles')
        .update(updateData)
        .eq('id', user.id);

      if (error) throw error;

      await logActivity(
        user.id, 
        'UPDATE', 
        'Profil Pengguna', 
        'Melakukan pembaruan informasi profil pribadi.'
      );

      toast.success('Profil berhasil diperbarui!');
      setIsEditing(false);
      fetchProfile();
    } catch (error) {
      toast.error('Gagal: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  if (loading && !profile) return <div className="p-10 text-center text-blue-600 animate-pulse font-bold">Menyiapkan Profil...</div>;

  return (
    <div className="max-w-5xl mx-auto pb-10">
      <div className="relative h-40 bg-gradient-to-r from-blue-700 to-blue-500 rounded-t-2xl shadow-lg">
        <div className="absolute -bottom-16 left-8 flex items-end gap-6">
          <div className="relative group">
            {/* Foto Profil dengan Fallback UI Avatars */}
            <img 
              src={previewUrl || `https://ui-avatars.com/api/?name=${encodeURIComponent(formData.nama || 'User')}&background=0D8ABC&color=fff&size=150`} 
              alt="Profile" 
              className="w-32 h-32 rounded-2xl object-cover border-4 border-white shadow-xl bg-white"
            />
            {isEditing && (
              <label className="absolute inset-0 flex items-center justify-center bg-black/40 rounded-2xl cursor-pointer opacity-0 group-hover:opacity-100 transition-opacity">
                <Camera className="text-white" size={24} />
                <input type="file" className="hidden" onChange={handleFileChange} accept="image/*" />
              </label>
            )}
          </div>
          <div className="mb-2">
            <h1 className="text-2xl font-bold text-gray-800">{profile?.nama || 'User ZEKTRA'}</h1>
            <p className="text-blue-600 font-semibold flex items-center gap-2">
              <ShieldCheck size={16} /> {profile?.role}
            </p>
          </div>
        </div>
        
        <div className="absolute bottom-4 right-8 flex gap-3">
          {!isEditing && (
            <button 
              onClick={() => navigate(`/${rolePath}/change-password`)}
              className="flex items-center gap-2 px-4 py-2 rounded-lg font-medium bg-blue-800/30 text-white border border-white/30 hover:bg-blue-800/50 transition-all backdrop-blur-sm shadow-md"
            >
              <KeyRound size={18} />
              <span className="hidden sm:inline">Ubah Password</span>
            </button>
          )}

          <button 
            onClick={() => setIsEditing(!isEditing)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg font-medium transition-all shadow-md ${
              isEditing ? 'bg-red-50 text-red-600 hover:bg-red-100 border border-red-200' : 'bg-white text-blue-700 hover:bg-blue-50'
            }`}
          >
            {isEditing ? <><X size={18}/> Batal</> : <><Edit3 size={18}/> Edit Profil</>}
          </button>
        </div>
      </div>

      <div className="mt-20 grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <div className="bg-white p-8 rounded-2xl shadow-sm border border-gray-100">
            <h3 className="text-lg font-bold text-gray-800 mb-6 flex items-center gap-2">
              <User className="text-blue-500" size={20} /> Informasi Pribadi
            </h3>
            
            {isEditing ? (
              <form onSubmit={handleUpdate} className="space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <InputBox label="Nama Lengkap" name="nama" value={formData.nama} onChange={handleChange} icon={<User size={16}/>} />
                  <InputBox label="NIP" name="nip" value={formData.nip} disabled icon={<IdCard size={16}/>} />
                  <InputBox label="Email" name="email" type="email" value={formData.email} onChange={handleChange} icon={<Mail size={16}/>} />
                  <InputBox label="Tanggal Lahir" name="tanggal_lahir" type="date" value={formData.tanggal_lahir} onChange={handleChange} icon={<Cake size={16}/>} />
                  <InputBox label="Unit Kerja" name="unit" value={formData.unit} onChange={handleChange} icon={<Building size={16}/>} />
                  <InputBox label="Lokasi" name="lokasi" value={formData.lokasi} onChange={handleChange} icon={<MapPin size={16}/>} />
                  <InputBox label="Tgl Bergabung" name="tanggal_bergabung" type="date" value={formData.tanggal_bergabung} onChange={handleChange} icon={<Calendar size={16}/>} />
                  <InputBox label="Status Akun" name="status" value={formData.status} onChange={handleChange} icon={<ShieldCheck size={16}/>} />
                </div>
                <button type="submit" disabled={loading} className="w-full mt-4 bg-blue-600 text-white py-3 rounded-xl font-bold hover:bg-blue-700 shadow-lg shadow-blue-200 transition-all flex items-center justify-center gap-2">
                  <Save size={20} /> {loading ? 'Menyimpan...' : 'Simpan Perubahan'}
                </button>
              </form>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <InfoItem label="NIP" value={profile?.nip} icon={<IdCard />} color="text-purple-500" />
                <InfoItem label="Email" value={profile?.email} icon={<Mail />} color="text-red-500" />
                <InfoItem label="Tanggal Lahir" value={profile?.tanggal_lahir ? new Date(profile.tanggal_lahir).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }) : '-'} icon={<Cake />} color="text-pink-500" />
                <InfoItem label="Unit" value={profile?.unit} icon={<Building />} color="text-blue-500" />
                <InfoItem label="Lokasi" value={profile?.lokasi} icon={<MapPin />} color="text-green-500" />
                <InfoItem label="Bergabung" value={profile?.tanggal_bergabung ? new Date(profile.tanggal_bergabung).toLocaleDateString('id-ID', { year: 'numeric', month: 'long' }) : '-'} icon={<Calendar />} color="text-orange-500" />
              </div>
            )}
          </div>
        </div>

        <div className="space-y-6">
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 text-center">
             <div className={`mx-auto w-16 h-16 rounded-full flex items-center justify-center mb-4 ${profile?.status === 'Aktif' ? 'bg-green-100 text-green-600' : 'bg-yellow-100 text-yellow-600'}`}>
                <ShieldCheck size={32} />
             </div>
             <p className="text-sm text-gray-400 font-medium uppercase tracking-wider">Status Kepegawaian</p>
             <h4 className="text-xl font-bold text-gray-800">{profile?.status || 'Aktif'}</h4>
          </div>
        </div>
      </div>
    </div>
  );
}

function InfoItem({ label, value, icon, color }) {
  return (
    <div className="flex items-center gap-4">
      <div className={`p-3 rounded-xl bg-gray-50 ${color}`}>{icon}</div>
      <div>
        <p className="text-xs font-semibold text-gray-400 uppercase tracking-tight">{label}</p>
        <p className="text-gray-700 font-bold">{value || 'Belum diatur'}</p>
      </div>
    </div>
  );
}

function InputBox({ label, name, type = "text", value, onChange, icon, disabled = false }) {
  return (
    <div className="space-y-1">
      <label className="text-xs font-bold text-gray-500 uppercase ml-1">{label}</label>
      <div className="relative">
        <div className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">{icon}</div>
        <input 
          type={type} name={name} value={value} onChange={onChange} disabled={disabled}
          className={`w-full pl-10 pr-4 py-2.5 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all text-sm ${disabled ? 'bg-gray-50 text-gray-400 cursor-not-allowed' : 'bg-white text-gray-700'}`}
        />
      </div>
    </div>
  );
}