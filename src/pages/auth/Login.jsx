// Posisi File: src/pages/auth/Login.jsx
import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { supabase } from '../../config/supabaseClient';
import toast from 'react-hot-toast';
import { ShieldCheck, ArrowLeft, LogIn } from 'lucide-react';
// IMPORT FUNGSI LOG
import { logActivity } from '../../utils/logHelper';

export default function Login() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);

    const loginEmail = identifier.includes('@') ? identifier : `${identifier}@zektra.pln`;

    try {
      const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
        email: loginEmail,
        password: password,
      });

      if (authError) throw authError;

      if (authData.user) {
        const { data: profileData, error: profileError } = await supabase
          .from('profiles')
          .select('status, role') 
          .eq('id', authData.user.id)
          .single();

        if (profileError) throw profileError;

        if (profileData && profileData.status === 'Nonaktif') {
          await supabase.auth.signOut();
          toast.error('Akun Anda telah dinonaktifkan. Hubungi Supervisor.');
          setLoading(false);
          return;
        }

        // --- SENSOR LOG AKTIVITAS (LOGIN) ---
        await logActivity(
          authData.user.id, 
          'LOGIN', 
          'Autentikasi', 
          'Pengguna berhasil masuk ke sistem.'
        );

        toast.success('Berhasil masuk ke sistem!');
        
        if (profileData.role === 'Supervisor') {
          navigate('/supervisor/dashboard');
        } else if (profileData.role === 'Staf Operasional' || profileData.role === 'Staff Operasional') {
          navigate('/staff/dashboard');
        } else {
          navigate('/umum/dashboard');
        }
      }
    } catch (error) {
      toast.error('Login gagal. Periksa Email/NIP dan Password Anda.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col font-sans">
      
      {/* --- NAVBAR KHUSUS LOGIN --- */}
      <nav className="bg-white shadow-sm border-b border-gray-100 px-6 py-4 flex justify-between items-center sticky top-0 z-50">
        <div className="flex items-center gap-2">
          <ShieldCheck className="text-blue-600" size={32} />
          <span className="text-2xl font-black text-blue-700 tracking-tight">ZEKTRA</span>
        </div>
        <Link 
          to="/" 
          className="flex items-center gap-2 bg-gray-100 text-gray-700 px-5 py-2.5 rounded-xl font-bold hover:bg-gray-200 transition-all border border-gray-200"
        >
          <ArrowLeft size={18} /> Kembali ke Beranda
        </Link>
      </nav>

      {/* --- FORM LOGIN --- */}
      <div className="flex-1 flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-3xl bg-white p-8 shadow-xl border border-gray-100 -mt-10">
          <div className="mb-8 text-center flex flex-col items-center">
            <div className="w-16 h-16 bg-blue-50 text-blue-600 rounded-full flex items-center justify-center mb-4">
              <LogIn size={32} />
            </div>
            <h2 className="text-2xl font-black text-gray-800 tracking-tight">Selamat Datang</h2>
            <p className="text-gray-500 font-medium mt-1 text-sm">Silakan login untuk mengakses sistem</p>
          </div>
          
          <form onSubmit={handleLogin} className="space-y-5">
            <div>
              <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">Email / NIP</label>
              <input 
                type="text" required value={identifier} 
                onChange={(e) => setIdentifier(e.target.value)} 
                placeholder="Masukkan NIP atau Email"
                className="w-full rounded-xl border border-gray-200 p-3.5 focus:border-blue-500 focus:ring-2 focus:ring-blue-200 outline-none transition-all bg-gray-50 focus:bg-white text-sm" 
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">Password</label>
              <input 
                type="password" required value={password} 
                onChange={(e) => setPassword(e.target.value)} 
                placeholder="••••••••"
                className="w-full rounded-xl border border-gray-200 p-3.5 focus:border-blue-500 focus:ring-2 focus:ring-blue-200 outline-none transition-all bg-gray-50 focus:bg-white text-sm" 
              />
            </div>
            <button 
              type="submit" disabled={loading} 
              className="w-full rounded-xl bg-blue-600 py-3.5 text-white font-bold hover:bg-blue-700 disabled:bg-blue-400 transition-colors shadow-lg shadow-blue-200 mt-4 flex justify-center items-center gap-2"
            >
              {loading ? 'Memeriksa Kredensial...' : 'Masuk Sistem'}
            </button>
          </form>

          {/* TAUTAN PENDAFTARAN DIKEMBALIKAN */}
          <div className="mt-8 text-center border-t border-gray-100 pt-6">
            <p className="text-sm text-gray-500 font-medium">
              Belum punya akun? <Link to="/register" className="text-blue-600 hover:text-blue-800 hover:underline transition-colors font-bold ml-1">Daftar di sini</Link>
            </p>
          </div>

        </div>
      </div>
    </div>
  );
}