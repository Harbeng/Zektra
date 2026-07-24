import { supabase } from '../config/supabaseClient';

export const uploadFile = async (file, pathFolder = 'umum') => {
  if (!file) return null;

  try {
    // Buat nama file unik agar tidak bentrok
    const fileExt = file.name.split('.').pop();
    const fileName = `${Date.now()}-${Math.random().toString(36).substring(2)}.${fileExt}`;
    const filePath = `${pathFolder}/${fileName}`;

    // Upload ke bucket 'zektra-assets'
    const { error: uploadError } = await supabase.storage
      .from('zektra-assets')
      .upload(filePath, file);

    if (uploadError) throw uploadError;

    // Dapatkan URL publiknya
    const { data } = supabase.storage.from('zektra-assets').getPublicUrl(filePath);
    return data.publicUrl;
  } catch (error) {
    console.error('Error upload:', error);
    throw error;
  }
};