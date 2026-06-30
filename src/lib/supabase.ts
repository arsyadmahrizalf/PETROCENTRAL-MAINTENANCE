import { createClient } from '@supabase/supabase-js';
import { MockMaintenanceRecord, MockApprovalLog } from '../types';

// These can be supplied via process.env or configured dynamically in the UI
const supabaseUrl = (import.meta as any).env?.VITE_SUPABASE_URL || '';
const supabaseAnonKey = (import.meta as any).env?.VITE_SUPABASE_ANON_KEY || '';

// Dynamically created client helper
export const initSupabaseClient = (url?: string, key?: string) => {
  const finalUrl = url || supabaseUrl;
  const finalKey = key || supabaseAnonKey;
  if (!finalUrl || !finalKey) return null;
  try {
    return createClient(finalUrl, finalKey);
  } catch (error) {
    console.error('Failed to initialize Supabase client:', error);
    return null;
  }
};

// Check if credentials exist at startup
export const isSupabaseConfigured = !!(supabaseUrl && supabaseAnonKey);

export const defaultSupabase = isSupabaseConfigured ? initSupabaseClient() : null;

/**
 * SQL Schema for Supabase Setup
 */
export const SUPABASE_SQL_SCHEMA = `-- 1. Tambahkan kolom status_approval ke tabel maintenance_records yang sudah ada
ALTER TABLE public.maintenance_records 
ADD COLUMN IF NOT EXISTS approval_status VARCHAR(20) DEFAULT 'Submitted' CHECK (approval_status IN ('Submitted', 'Approved', 'Rejected')),
ADD COLUMN IF NOT EXISTS approval_comment TEXT;

-- 2. Buat tabel approval_logs untuk mencatat seluruh riwayat persetujuan
CREATE TABLE IF NOT EXISTS public.approval_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    maintenance_record_id UUID REFERENCES public.maintenance_records(id) ON DELETE CASCADE,
    maintenance_title VARCHAR(255) NOT NULL,
    actor_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
    actor_name VARCHAR(100) NOT NULL,
    actor_role VARCHAR(20) NOT NULL CHECK (actor_role IN ('Supervisor', 'Admin')),
    action VARCHAR(20) NOT NULL CHECK (action IN ('Approve', 'Reject')),
    comment TEXT NOT NULL,
    timestamp TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Buat tabel system_settings untuk menyimpan konfigurasi aplikasi global secara aman
CREATE TABLE IF NOT EXISTS public.system_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    setting_key VARCHAR(100) UNIQUE NOT NULL,
    setting_value TEXT NOT NULL,
    updated_by VARCHAR(100),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Buat tabel notification_logs untuk mencatat riwayat pengiriman WhatsApp
CREATE TABLE IF NOT EXISTS public.notification_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    timestamp TIMESTAMPTZ DEFAULT NOW(),
    trigger VARCHAR(100) NOT NULL,
    recipients TEXT NOT NULL,
    message TEXT NOT NULL,
    status VARCHAR(50) NOT NULL,
    details TEXT
);

-- 5. Aktifkan Row-Level Security (RLS) di seluruh tabel
ALTER TABLE public.approval_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_logs ENABLE ROW LEVEL SECURITY;

-- 6. Kebijakan RLS (Row Level Security Policies)
-- Izinkan semua pengguna terotentikasi membaca riwayat approval
CREATE POLICY "Allow authenticated users to read logs" 
ON public.approval_logs FOR SELECT 
TO authenticated 
USING (true);

-- Hanya izinkan Supervisor atau Admin memasukkan logs baru
CREATE POLICY "Allow Supervisors and Admins to insert approval logs" 
ON public.approval_logs FOR INSERT 
TO authenticated 
WITH CHECK (
  auth.jwt() ->> 'role' IN ('Supervisor', 'Admin')
);

-- Izinkan semua pengguna terotentikasi membaca pengaturan sistem
CREATE POLICY "Allow authenticated users to read settings"
ON public.system_settings FOR SELECT
TO authenticated
USING (true);

-- Hanya izinkan Admin melakukan insert/update/delete di system_settings
CREATE POLICY "Allow Admin to modify system settings"
ON public.system_settings FOR ALL
TO authenticated
USING (auth.jwt() ->> 'role' = 'Admin')
WITH CHECK (auth.jwt() ->> 'role' = 'Admin');

-- Izinkan semua pengguna terotentikasi membaca riwayat logs WhatsApp
CREATE POLICY "Allow authenticated users to read notification logs"
ON public.notification_logs FOR SELECT
TO authenticated
USING (true);

-- Izinkan semua pengguna terotentikasi memasukkan logs WhatsApp baru
CREATE POLICY "Allow authenticated users to insert notification logs"
ON public.notification_logs FOR INSERT
TO authenticated
WITH CHECK (true);
`;

/**
 * Code Snippets for Supabase JavaScript Client SDK
 */
export const SUPABASE_CODE_SNIPPETS = {
  fetchSubmitted: `// Mengambil program pemeliharaan yang membutuhkan approval
const { data, error } = await supabase
  .from('maintenance_records')
  .select('*')
  .eq('approval_status', 'Submitted');`,

  approveRecord: `// Meng-approve dokumen dan menyimpan komentar di transaksi
const { data, error } = await supabase
  .from('maintenance_records')
  .update({ 
    approval_status: 'Approved',
    approval_comment: 'Kalibrasi spindle presisi, disetujui untuk pembiayaan.'
  })
  .eq('id', recordId);

// Menambahkan entri riwayat persetujuan ke log tabel
const { error: logError } = await supabase
  .from('approval_logs')
  .insert({
    maintenance_record_id: recordId,
    maintenance_title: 'Kalibrasi Spindle',
    actor_name: 'Citra Lestari',
    actor_role: 'Supervisor',
    action: 'Approve',
    comment: 'Kalibrasi spindle presisi, disetujui untuk pembiayaan.'
  });`,

  fetchHistory: `// Mengambil seluruh riwayat approval
const { data, error } = await supabase
  .from('approval_logs')
  .select('*')
  .order('timestamp', { ascending: false });`
};
