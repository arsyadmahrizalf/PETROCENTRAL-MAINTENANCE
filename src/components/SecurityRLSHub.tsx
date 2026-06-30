/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import { 
  ShieldAlert, Key, Database, Lock, Unlock, 
  Check, XCircle, Code, Terminal, UserCheck, 
  Server, Copy, CheckCircle2, ChevronRight, HelpCircle
} from 'lucide-react';
import { MockUser } from '../types';

interface SecurityRLSHubProps {
  currentUser: MockUser;
  onAddLog: (msg: string, type: 'success' | 'warn' | 'info') => void;
}

export default function SecurityRLSHub({ currentUser, onAddLog }: SecurityRLSHubProps) {
  const [selectedSimUser, setSelectedSimUser] = useState<'Technician' | 'Supervisor' | 'Admin'>('Technician');
  const [selectedTargetTable, setSelectedTargetTable] = useState<'equipment' | 'work_orders' | 'pms' | 'spare_parts'>('work_orders');
  const [selectedOperation, setSelectedOperation] = useState<'SELECT' | 'INSERT' | 'UPDATE' | 'DELETE'>('SELECT');
  const [copiedSection, setCopiedSection] = useState<string | null>(null);

  const handleCopySQL = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopiedSection(label);
    onAddLog(`Disalin ke papan klip: SQL ${label}`, 'success');
    setTimeout(() => setCopiedSection(null), 2500);
  };

  // Simulated RLS processing
  const rlsSimulationResult = useMemo(() => {
    // Key Logic mapping Row Level Security constraints
    let isAllowed = false;
    let policyName = '';
    let explanation = '';

    if (selectedSimUser === 'Admin') {
      isAllowed = true;
      policyName = 'admin_bypass_all_policies';
      explanation = 'Administrator role bypasses standard client isolation rules and possesses full superuser grants (ALL PRIVILEGES) over all schemas and tables.';
    } else {
      switch (selectedTargetTable) {
        case 'equipment':
          if (selectedOperation === 'SELECT') {
            isAllowed = true;
            policyName = 'equipment_public_read_policy';
            explanation = 'Setiap staff terotentikasi (Technician & Supervisor) diizinkan membaca daftar aset mesin untuk melihat status operasional.';
          } else {
            isAllowed = false;
            policyName = 'equipment_write_restricted_to_admin';
            explanation = 'Tindakan penambahan, perubahan, atau penghapusan aset mesin mutlak dilarang untuk non-Admin guna mencegah inkonsistensi data registri pabrik.';
          }
          break;

        case 'work_orders':
          if (selectedOperation === 'SELECT') {
            // Technicians can view assigned work orders. Supervisors can view all.
            isAllowed = true; 
            if (selectedSimUser === 'Technician') {
              policyName = 'wo_select_isolation_for_technician';
              explanation = 'Teknisi diizinkan membaca Work Order yang sengaja ditugaskan ke id-nya (assigned_technician_id === auth.uid()).';
            } else {
              policyName = 'wo_select_unrestricted_for_supervisor';
              explanation = 'Supervisor dapat melihat seluruh antrian Work Order lintas departemen untuk pengawasan operasional penuh.';
            }
          } else if (selectedOperation === 'UPDATE') {
            if (selectedSimUser === 'Technician') {
              isAllowed = true;
              policyName = 'wo_update_status_and_completion_for_tech';
              explanation = 'Teknisi diizinkan memperbarui kolom status (In Progress, Completed), catatan keluhan, dan melampirkan foto bukti pekerjaan pada WO miliknya.';
            } else if (selectedSimUser === 'Supervisor') {
              isAllowed = true;
              policyName = 'wo_update_assignment_and_closure_for_supervisor';
              explanation = 'Supervisor berhak menugaskan teknisi, mengubah tenggat waktu, atau menutup (Close/Lock) Work Order yang selesai diverifikasi.';
            }
          } else if (selectedOperation === 'INSERT') {
            isAllowed = true; // both can slide new WOs
            policyName = 'wo_insert_authenticated_users';
            explanation = 'Teknisi dan Supervisor berhak menyusun order keluhan baru baik dari jepretan lapangan maupun laporan operator.';
          } else if (selectedOperation === 'DELETE') {
            isAllowed = false; // Only admin can delete
            policyName = 'wo_delete_restricted_to_admin';
            explanation = 'Tindakan eliminasi/penghapusan baris Work Order dilindungi dari mutasi biasa. Hanya Administrator yang dapat memicu hard purge.';
          }
          break;

        case 'pms':
          if (selectedOperation === 'SELECT') {
            isAllowed = true;
            policyName = 'pm_select_authenticated_read';
            explanation = 'Seluruh teknisi lapangan dapat membaca kalender preventif (PMS) demi persiapan pemeliharaan periodik.';
          } else if (selectedOperation === 'UPDATE') {
            if (selectedSimUser === 'Technician') {
              isAllowed = true;
              policyName = 'pm_checklist_completion_for_technician';
              explanation = 'Teknisi diizinkan meng-update status selesai checklist, mencatat downtime, mengunggah foto, dan memicu kalkulasi sisa frekuensi PM harian.';
            } else {
              isAllowed = true;
              policyName = 'pm_schedule_adjustment_for_supervisor';
              explanation = 'Supervisor diizinkan mengatur frekuensi pengulangan PM, menugaskan PIC teknisi, dan merevisi kalender jatuh tempo.';
            }
          } else if (selectedOperation === 'INSERT') {
            if (selectedSimUser === 'Supervisor') {
              isAllowed = true;
              policyName = 'pm_insert_unrestricted_for_supervisor';
              explanation = 'Hanya Supervisor/Admin yang dapat mendaftarkan jadwal berkala mesin baru ke siklus preventif.';
            } else {
              isAllowed = false;
              policyName = 'pm_insert_restricted_to_supervisor';
              explanation = 'Teknisi biasa tidak diperkenankan menambah rute berkala preventif di luar instruksi kerja supervisor.';
            }
          } else if (selectedOperation === 'DELETE') {
            isAllowed = false;
            policyName = 'pm_delete_restricted';
            explanation = 'Penghapusan bagan rute preventif dilindungi ketat dari mutasi biasa. Hanya Administrator yang dapat menghapus rute PM.';
          }
          break;

        case 'spare_parts':
          if (selectedOperation === 'SELECT') {
            isAllowed = true;
            policyName = 'spare_part_select_public_authenticated';
            explanation = 'Daftar catalog suku cadang terbuka bagi seluruh level staff terotentikasi guna memeriksa kuantitas sisa di gudang logistik.';
          } else if (selectedOperation === 'UPDATE') {
            if (selectedSimUser === 'Supervisor') {
              isAllowed = true;
              policyName = 'spare_part_inventory_adjustment_for_supervisor';
              explanation = 'Supervisor diizinkan merevisi tumpukan minimum stock, menambah logistik baru, atau menyesuaikan kuantitas kartu stok gudang.';
            } else {
              isAllowed = false;
              policyName = 'spare_part_write_restricted_to_supervisor';
              explanation = 'Teknisi dilarang mengubah langsung master stock gudang di luar logistik otomatis transaksi pengeluaran sistem.';
            }
          } else {
            // INSERT or DELETE
            if (selectedSimUser === 'Supervisor') {
              isAllowed = true;
              policyName = 'spare_part_catalog_write_for_supervisor';
              explanation = 'Supervisor memiliki hak menginput kode suku cadang baru ke dalam master catalog gudang.';
            } else {
              isAllowed = false;
              policyName = 'spare_part_write_restricted_to_supervisor';
              explanation = 'Master database suku cadang steril dari masukan langsung level teknisi untuk menjaga audit trails.';
            }
          }
          break;
      }
    }

    return { isAllowed, policyName, explanation };
  }, [selectedSimUser, selectedTargetTable, selectedOperation]);

  const productionSQLText = `
-- ==========================================================
-- SUPABASE ROW LEVEL SECURITY (RLS) POLICIES
-- PT. PETROCENTRAL CMMS ENTERPRISE PRODUCTION RULES
-- ==========================================================

-- 1. AKTIFKAN RLS PADA SELURUH TABEL INTI CMMS
ALTER TABLE public.equipment ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.work_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.preventive_maintenance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.spare_parts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- 2. POLICIES UNTUK TABEL: EQUIPMENT (Aset Pabrik)
-- Read: Semua pengguna terotentikasi bisa membaca aset
CREATE POLICY "equipment_public_read_policy" 
  ON public.equipment
  FOR SELECT 
  TO authenticated 
  USING (true);

-- Write: Hanya Administrator dengan role 'Admin' yang dapat menambah/ubah/hapus
CREATE POLICY "equipment_write_unrestricted_for_admin" 
  ON public.equipment
  FOR ALL
  TO authenticated
  USING (auth.jwt() ->> 'role' = 'Admin')
  WITH CHECK (auth.jwt() ->> 'role' = 'Admin');


-- 3. POLICIES UNTUK TABEL: WORK ORDERS (Perintah Kerja)
-- Select: Teknisi hanya melihat WOs miliknya, Supervisor/Admin melihat semua
CREATE POLICY "wo_select_rule_isolation" 
  ON public.work_orders
  FOR SELECT 
  TO authenticated
  USING (
    auth.jwt() ->> 'role' IN ('Supervisor', 'Admin') 
    OR assigned_technician_id = auth.uid()
  );

-- Insert: Seluruh staff terotentikasi dapat membuat Work Order keluhan baru
CREATE POLICY "wo_insert_access" 
  ON public.work_orders
  FOR INSERT 
  TO authenticated
  WITH CHECK (true);

-- Update: Teknisi update WO miliknya, Supervisor update delegasi, Admin bebas
CREATE POLICY "wo_update_rule_isolation" 
  ON public.work_orders
  FOR UPDATE
  TO authenticated
  USING (
    auth.jwt() ->> 'role' IN ('Supervisor', 'Admin') 
    OR (auth.jwt() ->> 'role' = 'Technician' AND assigned_technician_id = auth.uid())
  )
  WITH CHECK (
    auth.jwt() ->> 'role' IN ('Supervisor', 'Admin')
    OR (auth.jwt() ->> 'role' = 'Technician' AND assigned_technician_id = auth.uid())
  );

-- Delete: Hanya Administrator yang boleh menghapus dokumen Work Order
CREATE POLICY "wo_delete_restricted_to_admin" 
  ON public.work_orders
  FOR DELETE
  TO authenticated
  USING (auth.jwt() ->> 'role' = 'Admin');


-- 4. POLICIES UNTUK TABEL: PREVENTIVE MAINTENANCE (Kalender PM)
-- Read: Semua staff terotentikasi dapat melihat kalender PM
CREATE POLICY "pm_select_rule_public" 
  ON public.preventive_maintenance
  FOR SELECT 
  TO authenticated 
  USING (true);

-- Write (Insert/Delete): Hanya Supervisor dan Admin yang berhak menyusun PM baru
CREATE POLICY "pm_write_restricted_to_super_and_admin" 
  ON public.preventive_maintenance
  FOR ALL
  TO authenticated
  USING (auth.jwt() ->> 'role' IN ('Supervisor', 'Admin'))
  WITH CHECK (auth.jwt() ->> 'role' IN ('Supervisor', 'Admin'));

-- Update (Complete checklist): Teknisi boleh update PM yang didelegasikan ke mereka
CREATE POLICY "pm_update_checklist_for_technician"
  ON public.preventive_maintenance
  FOR UPDATE
  TO authenticated
  USING (
    auth.jwt() ->> 'role' IN ('Supervisor', 'Admin')
    OR (auth.jwt() ->> 'role' = 'Technician' AND assigned_technician_id = auth.uid())
  );


-- 5. POLICIES UNTUK TABEL: SPARE PARTS (Persediaan Gudang)
-- Read: Semua staff membaca katalog suku cadang
CREATE POLICY "spare_part_read_unrestricted" 
  ON public.spare_parts
  FOR SELECT 
  TO authenticated 
  USING (true);

-- Write (All): Hanya Supervisor & Admin yang dapat memutasikan master stok gudang
CREATE POLICY "spare_part_master_mutation_restricted" 
  ON public.spare_parts
  FOR ALL
  TO authenticated
  USING (auth.jwt() ->> 'role' IN ('Supervisor', 'Admin'))
  WITH CHECK (auth.jwt() ->> 'role' IN ('Supervisor', 'Admin'));
`.trim();

  return (
    <div className="space-y-6" id="security-rls-hub-container">
      {/* Visual Header Banner */}
      <div className="p-6 bg-slate-900 rounded-2xl text-white relative overflow-hidden border border-slate-800 shadow-md">
        <div className="absolute top-0 right-0 p-8 opacity-10 pointer-events-none">
          <ShieldAlert className="w-48 h-48 text-indigo-400" />
        </div>
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 bg-indigo-500/20 text-indigo-300 font-mono text-[9px] font-bold rounded-full border border-indigo-500/30 uppercase tracking-widest">
                Supabase Engine Enabled
              </span>
              <span className="flex items-center gap-1 text-[10px] text-green-400 font-bold">
                <span className="w-1.5 h-1.5 bg-green-500 rounded-full animate-ping"></span>
                RLS ACTIVE (PRODUCTION)
              </span>
            </div>
            <h2 className="text-xl font-black tracking-tight flex items-center gap-2">
              <Key className="w-5 h-5 text-indigo-400" />
              Sistem Keamanan Row Level Security (RLS) Hub
            </h2>
            <p className="text-xs text-slate-300 max-w-2xl">
              PT. PETROCENTRAL menerapkan autentikasi terpusat dan isolasi baris SQL (RLS) di PostgreSQL 
              guna menjamin keamanan data pemeliharaan unit manufaktur, logistik suku cadang, dan audit operasional berkala.
            </p>
          </div>
          
          <div className="bg-slate-800/80 p-3 rounded-xl border border-slate-700/60 max-w-xs shrink-0 font-sans">
            <span className="text-[10px] text-slate-400 font-bold block uppercase tracking-wider mb-1">Identitas Anda Saat Ini:</span>
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-indigo-500 text-white font-black text-xs flex items-center justify-center">
                {currentUser.full_name?.charAt(0) || 'U'}
              </div>
              <div className="leading-none">
                <strong className="block text-xs font-bold text-white font-sans">{currentUser.full_name}</strong>
                <span className="text-[10px] text-indigo-300 font-bold uppercase tracking-wider mt-0.5 inline-block">
                  Role: {currentUser.role}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Grid Layout: Controls Matrix & Live Config Sandbox */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left Column: Authorized Actions Matrix (req 12 compliance) */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white border rounded-2xl p-5 shadow-2xs space-y-4">
            <div className="flex items-center gap-2 border-b pb-3">
              <UserCheck className="w-4.5 h-4.5 text-slate-650" />
              <div>
                <h3 className="text-xs font-black font-sans uppercase tracking-wider text-slate-900">Operasional Matriks Otorisasi</h3>
                <p className="text-[10.5px] text-slate-400">Pembatasan peran sesuai standar kepatuhan PT. PETROCENTRAL</p>
              </div>
            </div>

            {/* Matrix Cards for Technician, Supervisor, Admin */}
            <div className="space-y-3.5">
              
              {/* Technician */}
              <div className={`p-3 rounded-xl border transition-all ${currentUser.role === 'Technician' ? 'bg-indigo-50/50 border-indigo-200 shadow-3xs' : 'bg-slate-50 border-slate-205'}`}>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] font-bold text-slate-800 uppercase tracking-wide flex items-center gap-1.5 leading-none">
                    <span className="w-2 h-2 rounded-full bg-sky-500"></span>
                    Technician (Teknisi Lapangan)
                  </span>
                  {currentUser.role === 'Technician' && (
                    <span className="px-1.5 py-0.5 bg-indigo-200/50 text-indigo-700 text-[9px] font-black tracking-wider rounded-md uppercase">Peran Anda</span>
                  )}
                </div>
                <ul className="text-[11px] text-slate-600 space-y-1 pl-4 list-disc leading-relaxed">
                  <li>Membaca Work Order yang ditugaskan kepada dirinya.</li>
                  <li>Melaksanakan instruksi kerja preventif & mengeksekusi PM checklists harian.</li>
                  <li>Memperbarui status perbaikan lapangan & <strong>mengunggah foto bukti / evidence</strong>.</li>
                  <li>Membaca catalog master spare part & mengajukan alokasi material perbaikan.</li>
                </ul>
              </div>

              {/* Supervisor */}
              <div className={`p-3 rounded-xl border transition-all ${currentUser.role === 'Supervisor' ? 'bg-indigo-50/50 border-indigo-200 shadow-3xs' : 'bg-slate-50 border-slate-205'}`}>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] font-bold text-slate-800 uppercase tracking-wide flex items-center gap-1.5 leading-none">
                    <span className="w-2 h-2 rounded-full bg-violet-600"></span>
                    Supervisor (Pengawas Teknik)
                  </span>
                  {currentUser.role === 'Supervisor' && (
                    <span className="px-1.5 py-0.5 bg-indigo-200/50 text-indigo-700 text-[9px] font-black tracking-wider rounded-md uppercase">Peran Anda</span>
                  )}
                </div>
                <ul className="text-[11px] text-slate-600 space-y-1 pl-4 list-disc leading-relaxed">
                  <li><strong>Melakukan verifikasi & menyetujui (Approve) laporan pemeliharaan teknisi</strong>.</li>
                  <li>Mengatur (Manage) antrian kerja & delegasi penugasan Work Orders.</li>
                  <li>Menyusun & merencanakan kalender preventif (PM Schedules) baru berkala.</li>
                  <li>Menyelaraskan stock logistik, minimum stock, & memutar log kartu stok gudang.</li>
                </ul>
              </div>

              {/* Administrator */}
              <div className={`p-3 rounded-xl border transition-all ${currentUser.role === 'Admin' ? 'bg-indigo-50/50 border-indigo-200 shadow-3xs' : 'bg-slate-50 border-slate-205'}`}>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] font-bold text-slate-800 uppercase tracking-wide flex items-center gap-1.5 leading-none">
                    <span className="w-2 h-2 rounded-full bg-rose-600"></span>
                    Administrator (Sistem & SDM)
                  </span>
                  {currentUser.role === 'Admin' && (
                    <span className="px-1.5 py-0.5 bg-indigo-200/50 text-indigo-700 text-[9px] font-black tracking-wider rounded-md uppercase">Peran Anda</span>
                  )}
                </div>
                <ul className="text-[11px] text-slate-600 space-y-1 pl-4 list-disc leading-relaxed">
                  <li>Akses superuser mutlak ke seluruh modul tanpa batasan kebijakan filter baris.</li>
                  <li>Mengatur keanggotaan pengguna, pergeseran kata sandi, dan status staff (User Management).</li>
                  <li>Memelihara konfigurasi sitem umum manufaktur.</li>
                  <li>Satu-satunya peran yang berhak meluncurkan <strong>penghapusan (hard delete) catatan riwayat logs</strong>.</li>
                </ul>
              </div>

            </div>
          </div>
        </div>

        {/* Right Column: Live Interactive Supabase RLS Policy Sandbox Simulator */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-slate-50 border rounded-2xl p-5 shadow-2xs space-y-4">
            <div className="flex items-center justify-between border-b pb-3 leading-none">
              <div className="flex items-center gap-2">
                <Terminal className="w-4.5 h-4.5 text-indigo-600" />
                <div>
                  <h3 className="text-xs font-black font-sans uppercase tracking-wider text-slate-900">Pasir Simulasi RLS (Sandbox Simulator)</h3>
                  <p className="text-[10.5px] text-slate-400">Verifikasi kebijakan Supabase RLS secara interaktif di lingkungan lokal</p>
                </div>
              </div>
              <span className="px-2 py-0.5 bg-slate-200 rounded-md text-[10px] font-mono font-bold text-slate-600 uppercase border">
                Dry Run Mode
              </span>
            </div>

            {/* Simulated Select Dropdowns */}
            <div className="grid grid-cols-3 gap-2.5 bg-white p-3 rounded-xl border">
              <div>
                <label className="text-[9.5px] font-black text-slate-400 uppercase tracking-wider block mb-1">Simulasikan Peran:</label>
                <select
                  value={selectedSimUser}
                  onChange={(e) => setSelectedSimUser(e.target.value as any)}
                  className="w-full text-xs p-1.5 border rounded-md font-sans focus:outline-hidden focus:ring-1 focus:ring-indigo-500 bg-slate-50 cursor-pointer"
                >
                  <option value="Technician">Technician</option>
                  <option value="Supervisor">Supervisor</option>
                  <option value="Admin">Administrator</option>
                </select>
              </div>

              <div>
                <label className="text-[9.5px] font-black text-slate-400 uppercase tracking-wider block mb-1">Target Tabel SQL:</label>
                <select
                  value={selectedTargetTable}
                  onChange={(e) => setSelectedTargetTable(e.target.value as any)}
                  className="w-full text-xs p-1.5 border rounded-md font-sans focus:outline-hidden focus:ring-1 focus:ring-indigo-500 bg-slate-50 cursor-pointer"
                >
                  <option value="equipment">equipment (Aset)</option>
                  <option value="work_orders">work_orders (WOs)</option>
                  <option value="pms">preventive_maintenance</option>
                  <option value="spare_parts">spare_parts (Stok)</option>
                </select>
              </div>

              <div>
                <label className="text-[9.5px] font-black text-slate-400 uppercase tracking-wider block mb-1">Aksi Mutasi (SQL Query):</label>
                <select
                  value={selectedOperation}
                  onChange={(e) => setSelectedOperation(e.target.value as any)}
                  className="w-full text-xs p-1.5 border rounded-md font-sans focus:outline-hidden focus:ring-1 focus:ring-indigo-500 bg-slate-50 cursor-pointer"
                >
                  <option value="SELECT">SELECT (Baca Data)</option>
                  <option value="INSERT">INSERT (Tambah Data)</option>
                  <option value="UPDATE">UPDATE (Ubah Data)</option>
                  <option value="DELETE">DELETE (Hapus Data)</option>
                </select>
              </div>
            </div>

            {/* Generated Mock SQL Statement View */}
            <div className="bg-slate-900 rounded-xl p-3 border border-slate-800 font-mono text-[11px] text-indigo-200 relative overflow-hidden">
              <span className="absolute top-1.5 right-2 text-[9px] text-slate-500 uppercase tracking-wider block font-sans font-bold select-none">
                SIMULATED QUERY LOG
              </span>
              <p className="text-zinc-400">
                <span className="text-emerald-400">-- Authenticated User:</span> role='{selectedSimUser}'<span className="text-slate-500">;</span>
              </p>
              <p className="mt-1">
                {selectedOperation === 'SELECT' && <span>SELECT * FROM public.{selectedTargetTable};</span>}
                {selectedOperation === 'INSERT' && <span>INSERT INTO public.{selectedTargetTable} (id, updated_at) VALUES ('new_test_row', now());</span>}
                {selectedOperation === 'UPDATE' && <span>UPDATE public.{selectedTargetTable} SET status = 'Updated' WHERE id = 'target_record_id';</span>}
                {selectedOperation === 'DELETE' && <span>DELETE FROM public.{selectedTargetTable} WHERE id = 'target_record_id';</span>}
              </p>
            </div>

            {/* Simulation Status Drawer Output */}
            <div className={`p-4 rounded-xl border flex items-start gap-3 transition-colors ${rlsSimulationResult.isAllowed ? 'bg-emerald-50 text-emerald-900 border-emerald-250' : 'bg-rose-50 text-rose-900 border-rose-250'}`}>
              <div className="mt-0.5">
                {rlsSimulationResult.isAllowed ? (
                  <div className="p-1 bg-green-200/50 text-green-700 rounded-full">
                    <Unlock className="w-5 h-5" />
                  </div>
                ) : (
                  <div className="p-1 bg-red-200/50 text-red-700 rounded-full animate-bounce">
                    <Lock className="w-5 h-5 animate-pulse" />
                  </div>
                )}
              </div>
              <div className="space-y-1 flex-1 leading-none">
                <div className="flex items-center gap-2">
                  <strong className="text-sm font-black tracking-tight font-sans">
                    {rlsSimulationResult.isAllowed ? 'SECURE_ACCESS_GRANTED (200 OK)' : 'SECURE_MUTATION_DENIED (403 Forbidden)'}
                  </strong>
                </div>
                <p className="text-[10px] uppercase font-mono font-bold tracking-wider opacity-75 pt-1">
                  Triggered Rule: <span className="underline">{rlsSimulationResult.policyName}</span>
                </p>
                <p className="text-[11.5px] leading-relaxed pt-1.5 font-medium opacity-90 leading-relaxed font-sans">
                  {rlsSimulationResult.explanation}
                </p>
              </div>
            </div>

          </div>
        </div>

      </div>

      {/* SQL Script Accordion and Ready to Use Block */}
      <div className="bg-white border rounded-2xl p-5 shadow-2xs space-y-4">
        <div className="flex items-center justify-between border-b pb-3.5">
          <div className="flex items-center gap-2">
            <Database className="w-4.5 h-4.5 text-indigo-600" />
            <div>
              <h3 className="text-xs font-black font-sans uppercase tracking-wider text-slate-900">Skrip Migrasi Supabase RLS SQL (Production Ready)</h3>
              <p className="text-[10.5px] text-slate-400">Salin skrip SQL ini langsung ke editor kueri SQL dasbor Supabase Anda</p>
            </div>
          </div>
          <button
            onClick={() => handleCopySQL(productionSQLText, 'Skrip Migrasi RLS')}
            className="flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs px-3.5 py-1.5 rounded-lg transition-all cursor-pointer shadow-3xs"
          >
            {copiedSection === 'Skrip Migrasi RLS' ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 text-green-400 animate-pulse" />
                <span>Tersalin!</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Salin SQL Skrip</span>
              </>
            )}
          </button>
        </div>

        {/* Code Frame displaying SQL */}
        <div className="relative">
          <pre className="p-4 bg-slate-950 text-indigo-150 rounded-xl overflow-x-auto text-[10.5px] leading-relaxed max-h-72 font-mono scrollbar-thin">
            {productionSQLText}
          </pre>
          <div className="absolute bottom-2 right-2 bg-slate-900/80 backdrop-blur-xs px-2.5 py-1 border border-slate-800 rounded-md font-sans text-[9.5px] text-slate-400 pointer-events-none select-none">
            PostgreSQL Dialect
          </div>
        </div>
      </div>
    </div>
  );
}
