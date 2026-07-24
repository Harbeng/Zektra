import { supabase } from '../config/supabaseClient';

export const logActivity = async (userId, action, module, keterangan) => {
  try {
    if (!userId) return; // Cegah error jika user belum login
    
    await supabase.from('activity_logs').insert([{
      user_id: userId,
      action: action,
      module: module,
      keterangan: keterangan
    }]);
  } catch (error) {
    console.error('Gagal mencatat log:', error);
  }
};