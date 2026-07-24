import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { supabase } from '../../config/supabaseClient';
import toast from 'react-hot-toast';

export default function Register() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    nama: '',
    nip: '',
    password: '',
    role: 'User Umum' // Default role
  });

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setLoading(true);

    // Trik mengubah NIP menjadi format email untuk Supabase
    const dummyEmail = `${formData.nip}@zektra.pln`;

    const { error } = await supabase.auth.signUp({
      email: dummyEmail,
      password: formData.password,
      options: {
        data: {
          nip: formData.nip,
          nama: formData.nama,
          role: formData.role,
        }
      }
    });

    if (error) {
      toast.error('Gagal mendaftar: ' + error.message);
    } else {
      toast.success('Registrasi berhasil! Silakan login.');
      navigate('/login');
    }
    setLoading(false);
  };

  return (
    <div className="flex h-screen items-center justify-center bg-gray-100">
      <div className="w-full max-w-md rounded-lg bg-white p-8 shadow-md">
        <div className="mb-6 text-center">
          <h1 className="text-3xl font-bold text-blue-700">ZEKTRA</h1>
          <p className="text-gray-500">Sistem K3L-PLN</p>
        </div>
        
        <form onSubmit={handleRegister} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700">Nama Lengkap</label>
            <input type="text" name="nama" required onChange={handleChange} className="mt-1 w-full rounded-md border border-gray-300 p-2 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">NIP</label>
            <input type="text" name="nip" required onChange={handleChange} className="mt-1 w-full rounded-md border border-gray-300 p-2 focus:border-blue-500 focus:outline-none" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">Password</label>
            <input type="password" name="password" required onChange={handleChange} className="mt-1 w-full rounded-md border border-gray-300 p-2 focus:border-blue-500 focus:outline-none" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">Pilih Role</label>
            <select name="role" onChange={handleChange} className="mt-1 w-full rounded-md border border-gray-300 p-2 focus:border-blue-500 focus:outline-none">
              <option value="User Umum">User Umum</option>
              <option value="Staff Operasional">Staff Operasional</option>
              <option value="Supervisor">Supervisor</option>
            </select>
          </div>
          <button type="submit" disabled={loading} className="w-full rounded-md bg-blue-600 py-2 text-white hover:bg-blue-700 disabled:bg-gray-400">
            {loading ? 'Memproses...' : 'Daftar Sekarang'}
          </button>
        </form>
        <p className="mt-4 text-center text-sm text-gray-600">
          Sudah punya akun? <Link to="/login" className="text-blue-600 hover:underline">Login di sini</Link>
        </p>
      </div>
    </div>
  );
}