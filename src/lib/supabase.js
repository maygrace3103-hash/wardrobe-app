// Единый клиент Supabase для приложения.
//
// Ключи берутся из .env.local (VITE_SUPABASE_URL и VITE_SUPABASE_ANON_KEY)
// и попадают в клиентский бандл — это публичный anon/publishable key.
// Доступ к данным ограничивают политики RLS из supabase/schema.sql.
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

if (!isSupabaseConfigured) {
  throw new Error(
    'Не заданы VITE_SUPABASE_URL и VITE_SUPABASE_ANON_KEY. Создайте .env.local по образцу .env.example и перезапустите Vite.',
  );
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    // Сессия Supabase Auth сохраняется в localStorage под своим ключом
    // (sb-<ref>-auth-token) и переживает F5. Пароли и профили приложение
    // в localStorage больше не пишет.
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});

export const ITEM_PHOTOS_BUCKET = 'item-photos';
