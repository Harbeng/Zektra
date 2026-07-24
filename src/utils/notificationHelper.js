import { supabase } from '../config/supabaseClient';

// 1. Kirim ke Satu Orang Spesifik
export const sendNotification = async (userId, judul, pesan, tipe = 'info', link = '') => {
  try {
    const { error } = await supabase.from('notifikasi').insert([{ user_id: userId, judul, pesan, tipe, link }]);
    if (error) throw error;
  } catch (error) {
    console.error('Gagal kirim notifikasi individu:', error.message);
  }
};

// 2. Kirim ke SEMUA SUPERVISOR
export const notifySupervisors = async (judul, pesan, tipe = 'warning', link = '') => {
  try {
    // Cari semua ID Supervisor
    const { data: supervisors, error: selectError } = await supabase.from('profiles').select('id').eq('role', 'Supervisor');
    
    if (selectError) throw selectError;

    if (supervisors && supervisors.length > 0) {
      const payloads = supervisors.map(sup => ({ user_id: sup.id, judul, pesan, tipe, link }));
      const { error: insertError } = await supabase.from('notifikasi').insert(payloads);
      if (insertError) throw insertError;
    } else {
      console.warn("Peringatan: Tidak ada satupun user dengan role 'Supervisor' ditemukan di database.");
    }
  } catch (error) {
    console.error('Gagal kirim notifikasi ke Supervisor:', error.message);
  }
};

// 3. BROADCAST: Kirim ke SEMUA ORANG
export const notifyAllUsers = async (judul, pesan, tipe = 'info', link = '') => {
  try {
    const { data: users, error: selectError } = await supabase.from('profiles').select('id');
    if (selectError) throw selectError;

    if (users && users.length > 0) {
      const payloads = users.map(u => ({ user_id: u.id, judul, pesan, tipe, link }));
      const { error: insertError } = await supabase.from('notifikasi').insert(payloads);
      if (insertError) throw insertError;
    }
  } catch (error) {
    console.error('Gagal broadcast notifikasi:', error.message);
  }
};