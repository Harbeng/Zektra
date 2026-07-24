import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function ProtectedRoute({ children, allowedRoles }) {
  const { user, role, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <span className="text-xl text-blue-600">Memuat data...</span>
      </div>
    );
  }

  // Jika belum login, lempar ke halaman login
  if (!user) {
    return <Navigate to="/login" replace />;
  }

  // Jika role tidak sesuai dengan yang diizinkan di halaman tersebut, blokir
  if (allowedRoles && !allowedRoles.includes(role)) {
    return (
      <div className="flex h-screen flex-col items-center justify-center bg-gray-100">
        <h1 className="text-4xl font-bold text-red-600">Akses Ditolak</h1>
        <p className="mt-2 text-gray-600">Anda tidak memiliki izin untuk melihat halaman ini.</p>
        <button 
          onClick={() => window.history.back()} 
          className="mt-4 rounded bg-blue-600 px-4 py-2 text-white hover:bg-blue-700"
        >
          Kembali
        </button>
      </div>
    );
  }

  return children;
}