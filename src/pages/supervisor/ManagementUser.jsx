import React, { useState, useEffect } from 'react';
import { supabase } from '../../config/supabaseClient';
import { useAuth } from '../../context/AuthContext'; // Ditambahkan
import toast from 'react-hot-toast';
import { Users, Search, Edit, Shield, User, X, AlertTriangle, Save, UserPlus, Plus, Briefcase, Power, PowerOff, CheckCircle2, XCircle, ChevronLeft, ChevronRight } from 'lucide-react';
// IMPORT FUNGSI LOG
import { logActivity } from '../../utils/logHelper';

const ALL_ROLES = ['User Umum', 'Staf Operasional', 'Supervisor'];

export default function ManagementUser() {
  const { user } = useAuth(); // Ditambahkan
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  
  // Tab State: 'Aktif' atau 'Nonaktif'
  const [activeTab, setActiveTab] = useState('Aktif');

  // State Modal Edit
  const [showEditModal, setShowEditModal] = useState(false);
  const [editData, setEditData] = useState({ id: '', nama: '', nip: '', currentRole: '', newRole: '' });
  const [isUpdating, setIsUpdating] = useState(false);

  // State Modal Tambah
  const [showAddModal, setShowAddModal] = useState(false);
  const [addData, setAddData] = useState({ nama: '', nip: '', password: '', role: 'User Umum' });
  const [isAdding, setIsAdding] = useState(false);

  // State Modal Status (Aktif/Nonaktif)
  const [statusModal, setStatusModal] = useState({ isOpen: false, id: null, currentStatus: '', nama: '' });

  // --- STATE UNTUK PAGINATION ---
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10); // Default tampil 10 data

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .order('updated_at', { ascending: false });

      if (error) throw error;
      
      const formattedData = data.map(u => ({
        ...u,
        status: u.status || 'Aktif'
      }));
      
      setUsers(formattedData);
    } catch (error) {
      toast.error('Gagal mengambil data pengguna');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchUsers(); }, []);

  // Reset ke halaman 1 jika tab, pencarian, atau limit berubah
  useEffect(() => {
    setCurrentPage(1);
  }, [activeTab, searchTerm, itemsPerPage]);

  // --- LOGIKA FILTER PENCARIAN DAN TAB ---
  const filteredUsers = users.filter(user => {
    const matchesSearch = user.nama?.toLowerCase().includes(searchTerm.toLowerCase()) || user.nip?.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesTab = user.status === activeTab;
    return matchesSearch && matchesTab;
  });

  // --- LOGIKA PAGINATION ---
  const totalPages = Math.ceil(filteredUsers.length / itemsPerPage);
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentItems = filteredUsers.slice(indexOfFirstItem, indexOfLastItem);

  const paginateNext = () => { if (currentPage < totalPages) setCurrentPage(currentPage + 1); };
  const paginatePrev = () => { if (currentPage > 1) setCurrentPage(currentPage - 1); };

  // --- HANDLER TAMBAH USER ---
  const handleAddUser = async (e) => {
    e.preventDefault();
    setIsAdding(true);
    
    const generatedEmail = `${addData.nip}@zektra.pln`;

    try {
      // 1. Daftar ke Supabase Auth DENGAN METADATA (Persis seperti Register.jsx)
      const { data: authData, error: authError } = await supabase.auth.signUp({
        email: generatedEmail,
        password: addData.password,
        options: {
          data: {
            nip: addData.nip,
            nama: addData.nama,
            role: addData.role,
          }
        }
      });
      
      if (authError) throw authError;

      // 2. Karena Trigger sudah membuatkan profilnya, kita hanya perlu UPDATE statusnya jadi 'Aktif'
      if (authData.user) {
        const { error: profileError } = await supabase.from('profiles').update({
            status: 'Aktif'
          }).eq('id', authData.user.id);
          
        if (profileError) throw profileError;
      }
      
      // --- SENSOR LOG AKTIVITAS (CREATE USER) ---
      await logActivity(
        user.id, 
        'CREATE', 
        'Management User', 
        `Mendaftarkan pengguna baru: ${addData.nama} dengan akses ${addData.role}`
      );

      toast.success('Pengguna baru berhasil ditambahkan!');
      setShowAddModal(false);
      setAddData({ nama: '', nip: '', password: '', role: 'User Umum' });
      fetchUsers();
    } catch (error) {
      toast.error('Gagal menambah pengguna: ' + error.message);
    } finally {
      setIsAdding(false);
    }
  };

  // --- HANDLER EDIT ROLE ---
  const openEditModal = (user) => {
    const current = user.role || 'User Umum';
    const availableRoles = ALL_ROLES.filter(r => r !== current);
    setEditData({
      id: user.id, nama: user.nama || 'Tanpa Nama', nip: user.nip || 'Belum diatur',
      currentRole: current, newRole: availableRoles[0]
    });
    setShowEditModal(true);
  };

  const handleUpdateUser = async (e) => {
    e.preventDefault();
    setIsUpdating(true);
    try {
      const { error } = await supabase.from('profiles')
        .update({ role: editData.newRole, updated_at: new Date().toISOString() })
        .eq('id', editData.id);
      if (error) throw error;

      // --- SENSOR LOG AKTIVITAS (UPDATE ROLE USER) ---
      await logActivity(
        user.id, 
        'UPDATE', 
        'Management User', 
        `Mengubah hak akses ${editData.nama} dari ${editData.currentRole} menjadi ${editData.newRole}`
      );

      toast.success('Role pengguna berhasil diperbarui!');
      setShowEditModal(false);
      fetchUsers();
    } catch (error) {
      toast.error('Gagal memperbarui pengguna');
    } finally {
      setIsUpdating(false);
    }
  };

  // --- HANDLER UBAH STATUS (AKTIF/NONAKTIF) ---
  const toggleStatus = async () => {
    const newStatus = statusModal.currentStatus === 'Aktif' ? 'Nonaktif' : 'Aktif';
    try {
      const { error } = await supabase.from('profiles')
        .update({ status: newStatus, updated_at: new Date().toISOString() })
        .eq('id', statusModal.id);
      
      if (error) throw error;

      // --- SENSOR LOG AKTIVITAS (UPDATE STATUS USER) ---
      await logActivity(
        user.id, 
        'UPDATE', 
        'Management User', 
        `Mengubah status akun ${statusModal.nama} menjadi ${newStatus}`
      );

      toast.success(`Akun ${statusModal.nama} berhasil di-${newStatus.toLowerCase()}kan!`);
      setStatusModal({ isOpen: false, id: null, currentStatus: '', nama: '' });
      fetchUsers();
    } catch (error) {
      toast.error('Gagal mengubah status akun.');
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-10 relative">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
            <Users className="text-blue-600" /> Management User
          </h1>
          <p className="text-sm text-gray-500">Kelola akses, jabatan, dan status Staff ZEKTRA</p>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-3">
          <div className="relative w-full sm:w-auto">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
            <input 
              type="text" placeholder="Cari Nama / NIP..." value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10 pr-4 py-2.5 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 outline-none w-full sm:w-64 text-sm"
            />
          </div>
          <button onClick={() => setShowAddModal(true)} className="w-full sm:w-auto flex items-center justify-center gap-2 px-5 py-2.5 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700 transition-colors whitespace-nowrap shadow-md">
            <UserPlus size={18} /> Tambah User
          </button>
        </div>
      </div>

      {/* NAVIGASI TAB (AKTIF / NONAKTIF) */}
      <div className="flex gap-4 border-b border-gray-200">
        <button 
          onClick={() => setActiveTab('Aktif')}
          className={`pb-3 px-2 text-sm font-bold transition-colors border-b-2 flex items-center gap-2 ${
            activeTab === 'Aktif' ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700'
          }`}
        >
          <CheckCircle2 size={18} /> Pengguna Aktif
        </button>
        <button 
          onClick={() => setActiveTab('Nonaktif')}
          className={`pb-3 px-2 text-sm font-bold transition-colors border-b-2 flex items-center gap-2 ${
            activeTab === 'Nonaktif' ? 'border-red-600 text-red-600' : 'border-transparent text-gray-500 hover:text-gray-700'
          }`}
        >
          <XCircle size={18} /> Akun Nonaktif
        </button>
      </div>

      {/* TABEL PENGGUNA */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden flex flex-col">
        <div className="overflow-x-auto pb-4">
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50 text-gray-500 uppercase text-[10px] font-bold tracking-wider">
              <tr>
                <th className="px-6 py-4 border-b border-gray-100">Profil Staff</th>
                <th className="px-6 py-4 border-b border-gray-100">Akun Sistem</th>
                <th className="px-6 py-4 border-b border-gray-100">Role / Akses</th>
                <th className="px-6 py-4 text-center border-b border-gray-100">Status</th>
                <th className="px-6 py-4 text-center w-28 border-b border-gray-100">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {loading ? (
                <tr><td colSpan="5" className="px-6 py-10 text-center animate-pulse text-blue-500 font-bold">Memuat data pengguna...</td></tr>
              ) : currentItems.length === 0 ? (
                <tr><td colSpan="5" className="px-6 py-16 text-center text-gray-400 font-medium">Tidak ada {activeTab.toLowerCase()} yang ditemukan.</td></tr>
              ) : (
                currentItems.map((user) => (
                  <tr key={user.id} className={`transition-colors ${user.status === 'Nonaktif' ? 'bg-gray-50 hover:bg-gray-100' : 'hover:bg-blue-50/30'}`}>
                    <td className="px-6 py-4 align-middle">
                      <div className="flex items-center gap-3">
                        <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                          user.role === 'Supervisor' ? 'bg-orange-100 text-orange-600 border border-orange-200' : 
                          user.role === 'Staf Operasional' ? 'bg-green-100 text-green-600 border border-green-200' : 'bg-blue-100 text-blue-600 border border-blue-200'
                        }`}>
                          {user.role === 'Supervisor' ? <Shield size={18} /> : user.role === 'Staf Operasional' ? <Briefcase size={18} /> : <User size={18} />}
                        </div>
                        <div>
                          <p className={`font-bold text-sm ${user.status === 'Nonaktif' ? 'text-gray-500' : 'text-gray-800'}`}>{user.nama || 'Tanpa Nama'}</p>
                          <p className="text-[10px] text-gray-400 uppercase tracking-widest font-medium mt-0.5">NIP: {user.nip || '-'}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-gray-500 text-xs align-middle font-medium">
                      {user.email || '-'}
                    </td>
                    <td className="px-6 py-4 align-middle">
                      <span className={`px-3 py-1.5 rounded-lg text-[10px] font-bold shadow-sm inline-flex border uppercase tracking-wider ${
                        user.status === 'Nonaktif' ? 'bg-gray-100 text-gray-500 border-gray-200' : 'bg-white text-gray-700 border-gray-200'
                      }`}>
                        {user.role}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-center align-middle">
                      <span className={`px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider border ${
                        user.status === 'Aktif' ? 'bg-green-50 text-green-600 border-green-200' : 'bg-red-50 text-red-600 border-red-200'
                      }`}>
                        {user.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-center align-middle">
                      <div className="flex justify-center gap-1.5">
                        {user.status === 'Aktif' && (
                          <button onClick={() => openEditModal(user)} className="p-2 text-blue-500 bg-blue-50 hover:bg-blue-600 hover:text-white rounded-xl transition-colors border border-blue-100" title="Ubah Role Akses">
                            <Edit size={16} />
                          </button>
                        )}
                        <button 
                          onClick={() => setStatusModal({ isOpen: true, id: user.id, currentStatus: user.status, nama: user.nama })} 
                          className={`p-2 rounded-xl transition-colors flex items-center justify-center border ${
                            user.status === 'Aktif' ? 'text-red-500 bg-red-50 hover:bg-red-600 hover:text-white border-red-100' : 'text-green-600 bg-green-50 hover:bg-green-600 hover:text-white border-green-100 w-full font-bold text-xs gap-1'
                          }`} 
                          title={user.status === 'Aktif' ? 'Nonaktifkan Akun' : 'Aktifkan Kembali Akun'}
                        >
                          {user.status === 'Aktif' ? <PowerOff size={16} /> : <><Power size={14} /> Pulihkan</>}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* --- FOOTER PAGINATION --- */}
        {!loading && filteredUsers.length > 0 && (
          <div className="border-t border-gray-100 p-4 bg-gray-50/50 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-xs text-gray-500 font-medium">
              Tampilkan: 
              <select 
                value={itemsPerPage} 
                onChange={(e) => setItemsPerPage(Number(e.target.value))}
                className="border border-gray-200 rounded-lg p-1.5 outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer bg-white"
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

      {/* MODAL STATUS (AKTIF/NONAKTIF) */}
      {statusModal.isOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white p-6 rounded-3xl shadow-2xl max-w-sm w-full mx-4 border border-gray-100">
            <div className="flex flex-col items-center text-center">
              <div className={`w-16 h-16 rounded-full flex items-center justify-center mb-4 ${statusModal.currentStatus === 'Aktif' ? 'bg-red-50 text-red-500' : 'bg-green-50 text-green-500'}`}>
                {statusModal.currentStatus === 'Aktif' ? <PowerOff size={32} /> : <Power size={32} />}
              </div>
              <h3 className="text-xl font-bold text-gray-800 mb-2">
                {statusModal.currentStatus === 'Aktif' ? 'Nonaktifkan Pengguna?' : 'Aktifkan Pengguna?'}
              </h3>
              <p className="text-sm text-gray-500 mb-8 leading-relaxed">
                {statusModal.currentStatus === 'Aktif' 
                  ? `Akun ${statusModal.nama} tidak akan bisa digunakan untuk login ke dalam sistem lagi.` 
                  : `Akun ${statusModal.nama} akan diaktifkan dan bisa digunakan untuk login kembali.`}
              </p>
              <div className="flex gap-3 w-full">
                <button onClick={() => setStatusModal({ isOpen: false, id: null, currentStatus: '', nama: '' })} className="flex-1 py-3 rounded-xl font-bold text-gray-600 bg-gray-100 hover:bg-gray-200 transition-colors">Batal</button>
                <button onClick={toggleStatus} className={`flex-1 py-3 rounded-xl font-bold text-white shadow-lg transition-colors ${statusModal.currentStatus === 'Aktif' ? 'bg-red-600 hover:bg-red-700 shadow-red-200' : 'bg-green-600 hover:bg-green-700 shadow-green-200'}`}>
                  Ya, {statusModal.currentStatus === 'Aktif' ? 'Nonaktifkan' : 'Aktifkan'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL TAMBAH USER */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white p-6 rounded-3xl shadow-2xl max-w-md w-full mx-4 max-h-[90vh] overflow-y-auto border border-gray-100">
            <div className="flex justify-between items-center mb-6 border-b border-gray-100 pb-4">
              <h3 className="text-xl font-bold text-gray-800 flex items-center gap-2"><UserPlus size={20} className="text-blue-600" /> Tambah User Baru</h3>
              <button onClick={() => setShowAddModal(false)} className="text-gray-400 hover:text-red-500 p-1.5 bg-gray-50 hover:bg-red-50 rounded-full transition-colors"><X size={20} /></button>
            </div>
            
            <form onSubmit={handleAddUser} className="space-y-4">
              <div>
                <label className="text-xs font-bold text-gray-500 uppercase tracking-wider ml-1">Nama Lengkap</label>
                <input required type="text" value={addData.nama} onChange={e => setAddData({...addData, nama: e.target.value})} placeholder="Contoh: Budi Santoso" className="w-full mt-1 p-3 border border-gray-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500 transition-all bg-gray-50 focus:bg-white" />
              </div>
              
              <div>
                <label className="text-xs font-bold text-gray-500 uppercase tracking-wider ml-1">NIP</label>
                <input required type="text" value={addData.nip} onChange={e => setAddData({...addData, nip: e.target.value})} placeholder="Nomor Induk Pegawai" className="w-full mt-1 p-3 border border-gray-200 rounded-xl text-sm uppercase outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500 transition-all bg-gray-50 focus:bg-white" />
                <p className="text-[10px] text-gray-400 font-medium mt-1.5 italic ml-1">*NIP akan otomatis digunakan sebagai ID Login</p>
              </div>
              
              <div>
                <label className="text-xs font-bold text-gray-500 uppercase tracking-wider ml-1">Password</label>
                <input required type="password" value={addData.password} minLength={6} onChange={e => setAddData({...addData, password: e.target.value})} placeholder="Minimal 6 karakter" className="w-full mt-1 p-3 border border-gray-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500 transition-all bg-gray-50 focus:bg-white" />
              </div>

              <div>
                <label className="text-xs font-bold text-gray-500 uppercase tracking-wider ml-1">Pilih Role / Akses</label>
                <select value={addData.role} onChange={e => setAddData({...addData, role: e.target.value})} className="w-full mt-1 p-3 border border-gray-200 rounded-xl text-sm bg-gray-50 focus:bg-white outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500 transition-all cursor-pointer">
                  {ALL_ROLES.map(role => <option key={role} value={role}>{role}</option>)}
                </select>
              </div>

              <div className="pt-6 flex gap-3">
                <button type="button" onClick={() => setShowAddModal(false)} className="flex-1 py-3.5 rounded-xl font-bold text-gray-600 bg-gray-100 hover:bg-gray-200 transition-colors">Batal</button>
                <button type="submit" disabled={isAdding} className="flex-1 py-3.5 rounded-xl font-bold text-white bg-blue-600 hover:bg-blue-700 shadow-lg shadow-blue-200 transition-all flex items-center justify-center gap-2">
                  {isAdding ? 'Memproses...' : <><Save size={18} /> Daftarkan</>}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL EDIT ROLE */}
      {showEditModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white p-6 rounded-3xl shadow-2xl max-w-sm w-full mx-4 border border-gray-100">
            <div className="flex justify-between items-center mb-6 border-b border-gray-100 pb-4">
              <h3 className="text-xl font-bold text-gray-800 flex items-center gap-2"><Shield size={20} className="text-blue-600" /> Ubah Role Akses</h3>
              <button onClick={() => setShowEditModal(false)} className="text-gray-400 hover:text-red-500 p-1.5 bg-gray-50 hover:bg-red-50 rounded-full transition-colors"><X size={20} /></button>
            </div>
            
            <div className="bg-blue-50/50 p-4 rounded-2xl mb-6 border border-blue-100 flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center shrink-0">
                <User size={18} />
              </div>
              <div>
                <p className="font-bold text-gray-800">{editData.nama}</p>
                <p className="text-[10px] text-gray-500 font-bold uppercase tracking-wider mt-0.5">NIP: {editData.nip}</p>
              </div>
            </div>

            <form onSubmit={handleUpdateUser} className="space-y-4">
              <div>
                <label className="text-xs font-bold text-gray-500 uppercase tracking-wider ml-1">Role Saat Ini</label>
                <div className="mt-1 p-3 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold text-gray-500 cursor-not-allowed">
                  {editData.currentRole}
                </div>
              </div>
              
              <div>
                <label className="text-xs font-bold text-blue-600 uppercase tracking-wider ml-1">Pilih Jabatan Baru</label>
                <select required value={editData.newRole} onChange={e => setEditData({...editData, newRole: e.target.value})} className="w-full mt-1 p-3 border border-blue-200 rounded-xl text-sm bg-blue-50 outline-none focus:ring-2 focus:ring-blue-200 focus:border-blue-500 cursor-pointer font-bold text-blue-800">
                  {ALL_ROLES.filter(r => r !== editData.currentRole).map(role => <option key={role} value={role}>{role}</option>)}
                </select>
              </div>

              <div className="pt-6 flex gap-3">
                <button type="button" onClick={() => setShowEditModal(false)} className="flex-1 py-3.5 rounded-xl font-bold text-gray-600 bg-gray-100 hover:bg-gray-200 transition-colors">Batal</button>
                <button type="submit" disabled={isUpdating} className="flex-1 py-3.5 rounded-xl font-bold text-white bg-blue-600 hover:bg-blue-700 shadow-lg shadow-blue-200 transition-all flex items-center justify-center gap-2">
                  {isUpdating ? 'Menyimpan...' : <><Save size={18} /> Update Role</>}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}