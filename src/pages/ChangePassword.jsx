import { useState } from 'react';
import { supabase } from '../config/supabaseClient';
import { useAuth } from '../context/AuthContext'; // Ditambahkan
import toast from 'react-hot-toast';
import { Lock, Eye, EyeOff, ShieldCheck, AlertCircle, Loader2 } from 'lucide-react';
// IMPORT FUNGSI LOG
import { logActivity } from '../utils/logHelper';

export default function ChangePassword() {
  const { user } = useAuth(); // Ditambahkan
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [formData, setFormData] = useState({
    newPassword: '',
    confirmPassword: '',
  });

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleUpdatePassword = async (e) => {
    e.preventDefault();

    if (formData.newPassword.length < 6) {
      return toast.error("Password minimal harus 6 karakter");
    }

    if (formData.newPassword !== formData.confirmPassword) {
      return toast.error("Konfirmasi password tidak cocok");
    }

    setLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({
        password: formData.newPassword
      });

      if (error) throw error;

      // --- SENSOR LOG AKTIVITAS (CHANGE PASSWORD) ---
      await logActivity(
        user.id, 
        'UPDATE', 
        'Keamanan Akun', 
        'Berhasil memperbarui kata sandi akun.'
      );

      toast.success('Password berhasil diperbarui!');
      setFormData({ newPassword: '', confirmPassword: '' });
    } catch (error) {
      toast.error('Gagal memperbarui password: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto mt-10 animate-in fade-in zoom-in-95 duration-300">
      <div className="bg-white rounded-2xl shadow-xl border border-gray-100 overflow-hidden">
        <div className="bg-gradient-to-r from-blue-700 to-blue-600 p-6 text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-white/20 rounded-full mb-3">
            <Lock className="text-white" size={32} />
          </div>
          <h2 className="text-xl font-bold text-white">Keamanan Akun</h2>
          <p className="text-blue-100 text-sm">Perbarui kata sandi Anda secara berkala</p>
        </div>

        <div className="p-8">
          <form onSubmit={handleUpdatePassword} className="space-y-5">
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-2 uppercase tracking-wider text-[10px]">Password Baru</label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  name="newPassword"
                  value={formData.newPassword}
                  onChange={handleChange}
                  required
                  placeholder="Minimal 6 karakter"
                  className="w-full pl-4 pr-12 py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 outline-none transition-all text-sm bg-gray-50 focus:bg-white"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-blue-600 transition-colors"
                >
                  {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-sm font-bold text-gray-700 mb-2 uppercase tracking-wider text-[10px]">Konfirmasi Password Baru</label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  name="confirmPassword"
                  value={formData.confirmPassword}
                  onChange={handleChange}
                  required
                  placeholder="Ulangi password baru"
                  className="w-full pl-4 pr-12 py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 outline-none transition-all text-sm bg-gray-50 focus:bg-white"
                />
              </div>
            </div>

            <div className="bg-blue-50 p-4 rounded-xl flex items-start gap-3 border border-blue-100">
              <AlertCircle className="text-blue-600 shrink-0" size={18} />
              <p className="text-[11px] text-blue-700 leading-relaxed font-medium">
                Setelah password berhasil diubah, pastikan Anda mengingatnya untuk login berikutnya. Anda tidak akan otomatis logout dari sesi ini.
              </p>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-blue-600 text-white py-3.5 rounded-xl font-bold hover:bg-blue-700 shadow-lg shadow-blue-200 transition-all flex items-center justify-center gap-2 disabled:bg-blue-400"
            >
              {loading ? <Loader2 className="animate-spin" size={20}/> : <ShieldCheck size={20} />}
              {loading ? 'Memproses...' : 'Perbarui Password'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}