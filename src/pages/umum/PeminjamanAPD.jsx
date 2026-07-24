import { useState, useEffect, useRef } from 'react';
import { supabase } from '../../config/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import toast from 'react-hot-toast';
import { Package, Send, History, Clock, CheckCircle2, Shield, Plus, Trash2, ShoppingCart, X, Info, ChevronLeft, ChevronRight, Download, ChevronDown, FileSpreadsheet, Printer } from 'lucide-react';
import { logActivity } from '../../utils/logHelper';
// --- INJEKSI NOTIFIKASI ---
import { notifySupervisors } from '../../utils/notificationHelper';

export default function PeminjamanAPD() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  
  // Data State
  const [peminjamanList, setPeminjamanList] = useState([]);
  const [tersediaApd, setTersediaApd] = useState([]); 
  const [selectedApdDetail, setSelectedApdDetail] = useState(null); 
  
  // State Keranjang
  const [cart, setCart] = useState([]);
  const [tujuanPeminjaman, setTujuanPeminjaman] = useState('');
  const [formData, setFormData] = useState({ apd_id: '', jumlah_pinjam: 1 });

  // State Modal Pengembalian
  const [returnModal, setReturnModal] = useState({ isOpen: false, data: null });
  const [returnForm, setReturnForm] = useState({ baik: 0, rusak: 0, hilang: 0 });

  // --- STATE UNTUK MODAL FORM PEMINJAMAN BARU ---
  const [showAddModal, setShowAddModal] = useState(false);

  // State & Ref untuk Dropdown Export
  const [showExportMenu, setShowExportMenu] = useState(false);
  const exportMenuRef = useRef(null);

  // --- STATE UNTUK PAGINATION ---
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10); // Default tampil 10 data agar tabel penuh

  const fetchData = async () => {
    try {
      const { data: historyData, error: historyError } = await supabase
        .from('peminjaman_apd')
        .select('*, list_apd (nama_apd, jenis_apd)')
        .eq('user_id', user.id)
        .order('tanggal_pinjam', { ascending: false });

      if (historyError) throw historyError;
      setPeminjamanList(historyData || []);

      const { data: apdData, error: apdError } = await supabase.from('list_apd').select('*');
      if (apdError) throw apdError;

      const { data: activeLoans, error: loanError } = await supabase
        .from('peminjaman_apd')
        .select('apd_id, jumlah_pinjam')
        .in('status', ['Dipinjam', 'Menunggu Validasi']); 
      if (loanError) throw loanError;

      const calculatedApd = apdData.map(apd => {
        const totalDipinjam = activeLoans
          .filter(loan => loan.apd_id === apd.id)
          .reduce((sum, loan) => sum + loan.jumlah_pinjam, 0);
        
        const qtyTotal = apd.jumlah || 0;
        const qtyRusak = apd.jumlah_rusak || 0;
        const qtyHilang = apd.jumlah_hilang || 0;
        const qtyTersedia = qtyTotal - qtyRusak - qtyHilang - totalDipinjam;

        return { ...apd, qtyTersedia };
      });

      setTersediaApd(calculatedApd.filter(apd => apd.qtyTersedia > 0));
    } catch (error) {
      toast.error('Gagal mengambil data: ' + error.message);
    }
  };

  useEffect(() => { 
    fetchData(); 

    // Deteksi klik di luar dropdown untuk menutup menu export
    const handleClickOutside = (event) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(event.target)) {
        setShowExportMenu(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [user]);

  // Reset pagination ke halaman 1 jika limit diubah
  useEffect(() => {
    setCurrentPage(1);
  }, [itemsPerPage]);

  // --- LOGIKA PAGINATION ---
  const totalPages = Math.ceil(peminjamanList.length / itemsPerPage);
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentItems = peminjamanList.slice(indexOfFirstItem, indexOfLastItem);

  const paginateNext = () => { if (currentPage < totalPages) setCurrentPage(currentPage + 1); };
  const paginatePrev = () => { if (currentPage > 1) setCurrentPage(currentPage - 1); };


  const handleSelectApd = (e) => {
    const apdId = e.target.value;
    const detail = tersediaApd.find(item => item.id === apdId);
    setSelectedApdDetail(detail);
    setFormData({ ...formData, apd_id: apdId, jumlah_pinjam: 1 });
  };

  const handleAddToCart = () => {
    if (!formData.apd_id) return toast.error('Pilih APD terlebih dahulu!');
    const isExist = cart.find(item => item.apd_id === formData.apd_id);
    if (isExist) return toast.error('Barang ini sudah ada di daftar pinjaman!');
    if (formData.jumlah_pinjam > selectedApdDetail?.qtyTersedia) return toast.error('Jumlah pinjam melebihi stok!');

    setCart([...cart, {
      apd_id: selectedApdDetail.id,
      nama_apd: selectedApdDetail.nama_apd,
      jenis_apd: selectedApdDetail.jenis_apd,
      jumlah_pinjam: Number(formData.jumlah_pinjam),
    }]);

    setFormData({ apd_id: '', jumlah_pinjam: 1 });
    setSelectedApdDetail(null);
  };

  const handleRemoveFromCart = (apdIdToRemove) => {
    setCart(cart.filter(item => item.apd_id !== apdIdToRemove));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (cart.length === 0) return toast.error('Daftar pinjaman masih kosong!');
    if (!tujuanPeminjaman.trim()) return toast.error('Tujuan Pekerjaan wajib diisi!');

    setLoading(true);
    try {
      const payload = cart.map(item => ({
        user_id: user.id,
        apd_id: item.apd_id,
        jumlah_pinjam: item.jumlah_pinjam,
        keterangan: tujuanPeminjaman,
        status: 'Dipinjam'
      }));

      const { error } = await supabase.from('peminjaman_apd').insert(payload);
      if (error) throw error;

      const namaApdList = cart.map(item => item.nama_apd).join(', ');
      await logActivity(user.id, 'CREATE', 'Peminjaman APD', `Meminjam ${cart.length} jenis APD (${namaApdList}).`);

      // --- EKSEKUSI NOTIFIKASI PEMINJAMAN ---
      await notifySupervisors(
        '🛡️ Peminjaman APD Baru', 
        `${user.user_metadata?.nama || 'Pekerja'} telah meminjam ${cart.length} jenis APD (${namaApdList}) untuk keperluan operasional.`, 
        'info'
      );

      toast.success(`Berhasil mencatat pinjaman!`);
      setCart([]);
      setTujuanPeminjaman('');
      setShowAddModal(false); // Tutup modal setelah sukses
      fetchData(); 
    } catch (error) {
      toast.error('Gagal: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  // --- LOGIKA PENGEMBALIAN OLEH USER ---
  const openReturnModal = (item) => {
    setReturnModal({ isOpen: true, data: item });
    setReturnForm({ baik: item.jumlah_pinjam, rusak: 0, hilang: 0 }); // Asumsi baik semua
  };

  const handleUserReturnProcess = async () => {
    const item = returnModal.data;
    const totalInput = Number(returnForm.baik) + Number(returnForm.rusak) + Number(returnForm.hilang);

    if (totalInput !== item.jumlah_pinjam) {
      return toast.error(`Total kondisi (${totalInput}) harus sama dengan jumlah dipinjam (${item.jumlah_pinjam})!`);
    }

    try {
      const rincianJSON = JSON.stringify({
        baik: Number(returnForm.baik),
        rusak: Number(returnForm.rusak),
        hilang: Number(returnForm.hilang)
      });

      const { error } = await supabase.from('peminjaman_apd').update({
        status: 'Menunggu Validasi', 
        tanggal_kembali: new Date().toISOString(),
        kondisi_kembali: rincianJSON
      }).eq('id', item.id);

      if (error) throw error;

      await logActivity(user.id, 'UPDATE', 'Peminjaman APD', `Melaporkan pengembalian APD (${item.list_apd?.nama_apd}) menunggu divalidasi.`);

      // --- EKSEKUSI NOTIFIKASI PENGAJUAN KEMBALIKAN APD ---
      await notifySupervisors(
        '🔄 Validasi Pengembalian APD', 
        `${user.user_metadata?.nama || 'Pekerja'} mengajukan pengembalian APD (${item.list_apd?.nama_apd}). Silakan lakukan validasi fisik barang tersebut.`, 
        'warning'
      );

      toast.success('Pengembalian diajukan! Menunggu validasi Supervisor.');
      setReturnModal({ isOpen: false, data: null });
      fetchData();
    } catch (error) {
      toast.error('Gagal mengajukan kembali: ' + error.message);
    }
  };

  const exportToExcel = () => {
    if (peminjamanList.length === 0) return toast.error("Tidak ada data untuk diekspor");

    const headers = [
      "Waktu Peminjaman", "Waktu Pengembalian", "Nama APD", "Jenis/Varian", 
      "Jumlah Pinjam", "Tujuan Peminjaman", "Status", "Rincian Pengembalian"
    ];

    const rows = peminjamanList.map(item => [
      `"${new Date(item.tanggal_pinjam).toLocaleString('id-ID')}"`,
      `"${item.tanggal_kembali ? new Date(item.tanggal_kembali).toLocaleString('id-ID') : '-'}"`,
      `"${item.list_apd?.nama_apd}"`,
      `"${item.list_apd?.jenis_apd || '-'}"`,
      item.jumlah_pinjam,
      `"${(item.keterangan || '').replace(/"/g, '""')}"`,
      `"${item.status}"`,
      `"${(item.kondisi_kembali || '-').replace(/"/g, '""')}"`
    ]);

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map(e => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.href = encodedUri;
    link.download = `Riwayat_Peminjaman_APD_Saya_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    toast.success("File Excel berhasil diunduh!");
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6 animate-in fade-in duration-300 pb-10 print:m-0 print:p-0 print:w-full print:max-w-full">
      
      {/* PENGATURAN KERTAS UNTUK PDF */}
      <style type="text/css" media="print">
        {`
          @page { size: landscape; margin: 15mm; }
          body { -webkit-print-color-adjust: exact; print-color-adjust: exact; background-color: white !important; }
        `}
      </style>

      {/* HEADER CETAK (Hanya Muncul di PDF) */}
      <div className="hidden print:block text-center border-b-[3px] border-black pb-5 mb-8">
        <h1 className="text-2xl font-black uppercase tracking-widest text-black">Riwayat Peminjaman APD {user?.user_metadata?.nama || ''}</h1>
        <p className="text-sm mt-2 text-black">Periode Cetak: {new Date().toLocaleString('id-ID', {day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit'}).replace(/\./g, '.')}</p>
      </div>

      {/* HEADER WEB (Sembunyi saat print) */}
      <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm flex items-center gap-4 print:hidden">
        <div className="p-3 bg-blue-50 text-blue-600 rounded-xl shrink-0"><Shield size={28} /></div>
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Sirkulasi Peminjaman APD</h1>
          <p className="text-sm text-gray-500 mt-1">Pinjam dan kembalikan alat pelindung diri Anda di sini.</p>
        </div>
      </div>

      {/* TABEL DATA KESELURUHAN (1 KOLOM PENUH) */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden flex flex-col print:border-none print:shadow-none print:rounded-none print:overflow-visible print:block">
        
        {/* HEADER TABEL + ACTION BAR */}
        <div className="p-6 border-b border-gray-100 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-gray-50/50 print:hidden">
          <h2 className="text-lg font-bold text-gray-800 flex items-center gap-2">
            <History className="text-gray-400" size={20}/> Riwayat Sirkulasi APD Anda
          </h2>

          <div className="flex flex-col sm:flex-row gap-3">
            {/* Tombol Buat Peminjaman */}
            <button 
              type="button" 
              onClick={() => setShowAddModal(true)}
              className="flex items-center justify-center gap-2 px-5 py-2.5 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700 transition-all shadow-md shadow-blue-200 text-xs whitespace-nowrap"
            >
              <Plus size={16} /> Buat Peminjaman
            </button>

            {/* Tombol Export Dropdown */}
            <div className="relative" ref={exportMenuRef}>
              <button 
                type="button" 
                onClick={() => setShowExportMenu(!showExportMenu)}
                className="flex items-center justify-center gap-2 px-5 py-2.5 bg-indigo-600 text-white rounded-xl font-bold hover:bg-indigo-700 transition-all shadow-md shadow-indigo-200 text-xs whitespace-nowrap h-full w-full"
              >
                <Download size={16} /> Export Data <ChevronDown size={14} className={`transition-transform duration-200 ${showExportMenu ? 'rotate-180' : ''}`}/>
              </button>

              {/* Menu Dropdown */}
              {showExportMenu && (
                <div className="absolute right-0 mt-2 w-44 bg-white rounded-2xl shadow-xl border border-gray-100 overflow-hidden z-20 animate-in fade-in slide-in-from-top-2">
                  <button 
                    type="button" 
                    onClick={() => { exportToExcel(); setShowExportMenu(false); }}
                    className="w-full text-left px-4 py-3 text-xs font-bold text-gray-700 hover:bg-green-50 hover:text-green-700 flex items-center gap-2 border-b border-gray-50 transition-colors"
                  >
                    <FileSpreadsheet size={16} className="text-green-600"/> Excel (.csv)
                  </button>
                  <button 
                    type="button" 
                    onClick={() => { window.print(); setShowExportMenu(false); }}
                    className="w-full text-left px-4 py-3 text-xs font-bold text-gray-700 hover:bg-blue-50 hover:text-blue-700 flex items-center gap-2 transition-colors"
                  >
                    <Printer size={16} className="text-blue-600"/> Cetak PDF
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto pb-4 print:overflow-visible">
          <table className="w-full text-left text-sm print:text-[11px]">
            <thead className="bg-white text-[10px] uppercase font-bold text-gray-400 tracking-wider border-b border-gray-100 print:bg-white print:text-black print:border-black print:border-b-[1.5px]">
              <tr>
                <th className="px-6 py-5 print:px-2 print:py-4">APD & Varian</th>
                <th className="px-6 py-5 print:px-2 print:py-4">Jumlah & Tujuan</th>
                <th className="px-6 py-5 print:px-2 print:py-4">Status</th>
                <th className="px-6 py-5 print:px-2 print:py-4">Waktu (Pinjam - Kembali)</th>
                <th className="px-6 py-5 text-center print:hidden">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50 print:divide-gray-300">
              {peminjamanList.length === 0 ? (
                <tr><td colSpan="5" className="px-6 py-16 text-center font-medium text-gray-400">Anda belum pernah meminjam APD.</td></tr>
              ) : (
                currentItems.map((item) => (
                  <tr key={item.id} className="bg-white hover:bg-blue-50/20 transition-colors print:break-inside-avoid print:border-b print:border-gray-200">
                    
                    <td className="px-6 py-5 align-top print:px-2 print:py-5">
                      <div className="flex items-center gap-3">
                        <div className={`p-2.5 rounded-xl shrink-0 border print:hidden ${getStatusStyle(item.status).bg} ${getStatusStyle(item.status).border}`}>
                          {getStatusStyle(item.status).icon}
                        </div>
                        <div>
                          <p className="font-bold text-gray-800 print:text-black">{item.list_apd?.nama_apd}</p>
                          <p className="text-[10px] text-gray-500 uppercase font-bold mt-0.5 print:text-gray-600">{item.list_apd?.jenis_apd || '-'}</p>
                        </div>
                      </div>
                    </td>

                    <td className="px-6 py-5 align-top print:px-2 print:py-5">
                      <p className="font-black text-blue-600 print:text-black">{item.jumlah_pinjam} <span className="text-xs font-bold text-gray-400 print:text-gray-600">Pcs</span></p>
                      <p className="text-xs text-gray-600 mt-1 line-clamp-2 print:text-black print:line-clamp-none">{item.keterangan}</p>
                    </td>

                    <td className="px-6 py-5 align-top print:px-2 print:py-5">
                      <span className={`inline-flex px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider border whitespace-nowrap print:bg-transparent print:border-black print:text-black ${getStatusStyle(item.status).text}`}>
                        {item.status}
                      </span>
                    </td>

                    <td className="px-6 py-5 align-top whitespace-nowrap print:px-2 print:py-5">
                      <div className="text-xs text-gray-600 space-y-1 print:text-black">
                        <p><span className="font-bold text-gray-400 print:text-gray-600">Pinjam:</span> {new Date(item.tanggal_pinjam).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })}</p>
                        <p>
                          <span className="font-bold text-gray-400 print:text-gray-600">Kembali:</span> {item.tanggal_kembali ? new Date(item.tanggal_kembali).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }) : '-'}
                        </p>
                      </div>
                    </td>

                    <td className="px-6 py-5 align-top text-center print:hidden">
                      {item.status === 'Dipinjam' ? (
                        <button 
                          onClick={() => openReturnModal(item)}
                          className="bg-white border border-gray-200 hover:border-blue-400 hover:text-blue-600 hover:bg-blue-50 text-gray-600 px-4 py-2 rounded-xl text-[11px] font-bold transition-all shadow-sm whitespace-nowrap"
                        >
                          Kembalikan APD
                        </button>
                      ) : (
                        <span className="text-[10px] font-bold text-gray-300">-</span>
                      )}
                    </td>

                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* --- FOOTER PAGINATION --- */}
        {peminjamanList.length > 0 && (
          <div className="border-t border-gray-100 p-4 bg-gray-50/50 flex flex-col sm:flex-row items-center justify-between gap-4 mt-auto print:hidden">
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
                {/* Tambahkan baris di bawah ini */}
                <option value={1000}>Semua</option>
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

      {/* --- MODAL FORM PEMINJAMAN (KERANJANG) --- */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm animate-in fade-in duration-200 print:hidden p-4">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl border border-gray-100 flex flex-col max-h-[90vh]">
            
            {/* Modal Header */}
            <div className="p-5 border-b border-gray-100 flex justify-between items-center bg-blue-50/50 rounded-t-3xl">
              <h3 className="font-bold text-blue-800 flex items-center gap-2">
                <Plus size={18} className="text-blue-600"/> 
                Buat Peminjaman APD Baru
              </h3>
              <button onClick={() => {setShowAddModal(false); setCart([]); setTujuanPeminjaman('');}} className="p-1.5 bg-white text-gray-500 hover:bg-red-100 hover:text-red-500 rounded-full transition-colors border border-gray-200">
                <X size={18} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-6">
              
              {/* Kolom Kiri: Input APD */}
              <div className="space-y-4">
                <div className="bg-gray-50 p-4 rounded-2xl border border-gray-100">
                  <h4 className="text-xs font-bold text-gray-700 mb-3 flex items-center gap-1.5"><Package size={14} className="text-blue-500"/> Pilih Barang</h4>
                  
                  <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1">Katalog APD</label>
                  <select 
                    value={formData.apd_id} onChange={handleSelectApd}
                    className="w-full mt-1 mb-3 p-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 outline-none text-sm bg-white transition-colors cursor-pointer"
                  >
                    <option value="" disabled>-- Klik untuk memilih APD --</option>
                    {tersediaApd.map(apd => (
                      <option key={apd.id} value={apd.id}>
                        {apd.nama_apd} {apd.jenis_apd ? `- ${apd.jenis_apd}` : ''} (Sisa: {apd.qtyTersedia})
                      </option>
                    ))}
                  </select>

                  <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1">Jumlah</label>
                  <div className="flex items-center gap-2 mt-1">
                    <input 
                      type="number" min="1" max={selectedApdDetail?.qtyTersedia || 1} 
                      value={formData.jumlah_pinjam} onChange={(e) => setFormData({...formData, jumlah_pinjam: e.target.value})}
                      disabled={!formData.apd_id}
                      className="w-full p-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 outline-none text-sm bg-white transition-colors disabled:opacity-50"
                    />
                    <button 
                      type="button" onClick={handleAddToCart} disabled={!formData.apd_id}
                      className="flex items-center justify-center gap-1 bg-blue-600 text-white px-4 py-3 rounded-xl font-bold hover:bg-blue-700 transition-colors disabled:opacity-50 shadow-md"
                    >
                      <Plus size={16}/> Tambah
                    </button>
                  </div>
                </div>
              </div>

              {/* Kolom Kanan: Keranjang & Finalisasi */}
              <form onSubmit={handleSubmit} className="flex flex-col h-full">
                <h4 className="text-xs font-bold text-gray-700 mb-2 flex items-center justify-between border-b border-gray-100 pb-2">
                  <span className="flex items-center gap-1.5"><ShoppingCart size={14} className="text-indigo-500"/> Keranjang Peminjaman</span>
                  <span className="bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded text-[10px]">{cart.length} Item</span>
                </h4>

                {cart.length === 0 ? (
                  <div className="flex-1 border-2 border-dashed border-gray-100 rounded-xl flex items-center justify-center text-xs text-gray-400 font-medium bg-gray-50 min-h-[100px] mb-4">
                    Belum ada item ditambahkan
                  </div>
                ) : (
                  <div className="flex-1 space-y-2 max-h-[150px] overflow-y-auto pr-1 mb-4">
                    {cart.map(item => (
                      <div key={item.apd_id} className="flex justify-between items-center bg-white border border-gray-200 p-2.5 rounded-xl shadow-sm">
                        <div>
                          <p className="text-xs font-bold text-gray-800">{item.nama_apd}</p>
                          <p className="text-[10px] text-gray-500 font-medium">Varian: {item.jenis_apd || '-'} | <span className="text-blue-600 font-bold">{item.jumlah_pinjam} Pcs</span></p>
                        </div>
                        <button 
                          type="button" onClick={() => handleRemoveFromCart(item.apd_id)}
                          className="p-1.5 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors" title="Hapus"
                        >
                          <Trash2 size={14}/>
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="mt-auto pt-4 border-t border-gray-100 space-y-3">
                  <div>
                    <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1">Tujuan Pekerjaan</label>
                    <textarea 
                      required value={tujuanPeminjaman} onChange={(e) => setTujuanPeminjaman(e.target.value)}
                      placeholder="Misal: Perbaikan gardu..."
                      className="w-full mt-1 p-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 outline-none text-sm bg-gray-50 focus:bg-white transition-colors resize-none"
                      rows="2"
                    />
                  </div>

                  <button 
                    type="submit" disabled={loading || cart.length === 0}
                    className="w-full bg-indigo-600 text-white py-3.5 rounded-xl font-bold hover:bg-indigo-700 transition-all flex items-center justify-center gap-2 shadow-lg shadow-indigo-200 disabled:bg-gray-300 disabled:shadow-none"
                  >
                    <Send size={18} /> {loading ? 'Memproses...' : 'Kirim Form Peminjaman'}
                  </button>
                </div>
              </form>

            </div>
          </div>
        </div>
      )}

      {/* --- MODAL INPUT KONDISI (KEMBALIKAN APD) --- */}
      {returnModal.isOpen && returnModal.data && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 print:hidden">
          <div className="bg-white p-6 rounded-3xl shadow-2xl max-w-sm w-full border border-gray-100 animate-in zoom-in-95">
             <div className="flex justify-between items-center mb-5">
                <div>
                  <h3 className="font-bold text-gray-800">Form Pengembalian</h3>
                  <p className="text-[10px] text-gray-400 font-bold uppercase">Total Dipinjam: {returnModal.data.jumlah_pinjam} Pcs</p>
                </div>
                <button onClick={() => setReturnModal({ isOpen: false, data: null })} className="text-gray-400 hover:bg-red-50 p-1 rounded-full"><X size={20}/></button>
             </div>

             <div className="space-y-4 mb-6">
                <InputNumber label="Kondisi Baik" value={returnForm.baik} onChange={(val) => setReturnForm({...returnForm, baik: val})} color="green" />
                <InputNumber label="Kondisi Rusak / Robek" value={returnForm.rusak} onChange={(val) => setReturnForm({...returnForm, rusak: val})} color="orange" />
                <InputNumber label="Jumlah Hilang" value={returnForm.hilang} onChange={(val) => setReturnForm({...returnForm, hilang: val})} color="red" />
             </div>

             <div className="bg-blue-50 p-3 rounded-xl border border-blue-100 mb-6 flex items-start gap-2">
                <Info size={14} className="text-blue-500 shrink-0 mt-0.5" />
                <p className="text-[10px] text-blue-700 leading-relaxed font-medium">
                  Pastikan kondisi fisik diisi dengan jujur. Supervisor akan mengecek fisik aslinya sebelum validasi diterima.
                </p>
             </div>

             <button 
               onClick={handleUserReturnProcess}
               className="w-full bg-blue-600 text-white py-4 rounded-2xl font-bold hover:bg-blue-700 transition-all shadow-lg shadow-blue-200"
             >
               Kirim Laporan Kembalikan
             </button>
          </div>
        </div>
      )}
    </div>
  );
}

// Sub-komponen Input Angka
function InputNumber({ label, value, onChange, color }) {
  const colors = {
    green: "focus:ring-green-500 border-green-100 bg-green-50/30 text-green-700",
    orange: "focus:ring-orange-500 border-orange-100 bg-orange-50/30 text-orange-700",
    red: "focus:ring-red-500 border-red-100 bg-red-50/30 text-red-700"
  };

  return (
    <div>
      <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider ml-1">{label}</label>
      <input 
        type="number" min="0" value={value} onChange={(e) => onChange(e.target.value)}
        className={`w-full mt-1 p-3 rounded-xl border outline-none font-bold text-sm transition-all focus:ring-2 ${colors[color]}`}
      />
    </div>
  );
}

function getStatusStyle(status) {
  switch (status) {
    case 'Dipinjam': 
      return { bg: 'bg-yellow-50', border: 'border-yellow-200', text: 'bg-yellow-50 text-yellow-700 border-yellow-200', icon: <Clock className="text-yellow-600" size={18} /> };
    case 'Menunggu Validasi': 
      return { bg: 'bg-indigo-50', border: 'border-indigo-200', text: 'bg-indigo-50 text-indigo-700 border-indigo-200', icon: <Shield className="text-indigo-600" size={18} /> };
    case 'Dikembalikan': 
      return { bg: 'bg-green-50', border: 'border-green-200', text: 'bg-green-50 text-green-700 border-green-200', icon: <CheckCircle2 className="text-green-600" size={18} /> };
    default: 
      return { bg: 'bg-gray-50', border: 'border-gray-200', text: 'bg-gray-50 text-gray-700 border-gray-200', icon: <Package className="text-gray-500" size={18} /> };
  }
}