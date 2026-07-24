import { createContext, useContext, useState, useEffect } from 'react';
import { supabase } from '../config/supabaseClient';

const AuthContext = createContext({});

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [role, setRole] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Fungsi utama yang bertugas mengecek sesi dan mengambil profil
    const loadUserAndRole = async (session) => {
      // Jika tidak ada sesi (belum login), langsung matikan loading
      if (!session?.user) {
        setUser(null);
        setRole(null);
        setLoading(false);
        return;
      }

      try {
        // Ambil role dan status dari tabel profiles
        const { data, error } = await supabase
          .from('profiles')
          .select('role, status')
          .eq('id', session.user.id)
          .single();

        if (error) throw error;

        // CEK STATUS: Jika Nonaktif, paksa logout
        if (data?.status === 'Nonaktif') {
          await supabase.auth.signOut();
          setUser(null);
          setRole(null);
        } else {
          // Jika Aktif, simpan data user dan role-nya
          setUser(session.user);
          setRole(data?.role);
        }
      } catch (error) {
        console.error("Gagal mengambil profil:", error);
        // Jika gagal ambil data profil (misal koneksi putus), tetap izinkan masuk sebagai user biasa
        // agar tidak terjebak di layar loading selamanya
        setUser(session.user);
        setRole(null); 
      } finally {
        // Apapun yang terjadi (berhasil/gagal), loading WAJIB dimatikan
        setLoading(false);
      }
    };

    // 1. Cek sesi saat aplikasi pertama kali dibuka (refresh halaman)
    supabase.auth.getSession().then(({ data: { session } }) => {
      loadUserAndRole(session);
    });

    // 2. Dengarkan perubahan status (saat user klik tombol login atau logout)
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      loadUserAndRole(session);
    });

    // Bersihkan pendengar saat komponen ditutup
    return () => {
      subscription?.unsubscribe();
    };
  }, []);

  return (
    <AuthContext.Provider value={{ user, role, loading }}>
      {/* Jika loading masih true, tampilkan spinner. Jika false, tampilkan aplikasi */}
      {loading ? (
        <div className="flex h-screen w-screen items-center justify-center bg-gray-50">
          <div className="flex flex-col items-center gap-4">
            <div className="h-12 w-12 animate-spin rounded-full border-4 border-blue-200 border-t-blue-600"></div>
            <p className="text-sm font-medium text-gray-500 animate-pulse">Memuat Sistem ZEKTRA...</p>
          </div>
        </div>
      ) : (
        children
      )}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);