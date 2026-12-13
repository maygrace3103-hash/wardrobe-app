// Единый клиент Supabase для приложения.
//
// Ключи берутся из .env.local (VITE_SUPABASE_URL и VITE_SUPABASE_ANON_KEY)
// и попадают в клиентский бандл — это публичный anon/publishable key.
// Доступ к данным ограничивают политики RLS из supabase/schema.sql.
import { createClient } from '@supabase/supabase-js';

// Секреты GitHub Actions иногда приходят с \r\n или завершающим слэшем.
// URL не должен заканчиваться на «/», иначе Supabase SDK может собрать
// некорректный адрес вроде //auth/v1. Ключ не должен содержать пробелов.
const rawSupabaseUrl = import.meta.env.VITE_SUPABASE_URL ?? '';
const rawSupabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY ?? '';
const supabaseUrl = String(rawSupabaseUrl)
  .replace(/\s+/g, '')
  .replace(/\/+$/, '');
const supabaseAnonKey = String(rawSupabaseAnonKey).replace(/\s+/g, '');

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

if (!isSupabaseConfigured) {
  throw new Error(
    'Не заданы VITE_SUPABASE_URL и VITE_SUPABASE_ANON_KEY. Проверьте .env.local и GitHub Secrets; перезапустите Vite или workflow.',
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
