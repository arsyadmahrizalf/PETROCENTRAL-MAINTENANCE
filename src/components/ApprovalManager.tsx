import React, { useState, useMemo } from 'react';
import { 
  CheckCircle, 
  XCircle, 
  Clock, 
  User, 
  Shield, 
  ChevronRight, 
  MessageSquare, 
  FileText, 
  Database, 
  Copy, 
  Check, 
  RefreshCw, 
  AlertTriangle,
  Info,
  Calendar,
  Layers,
  MapPin,
  Sparkles
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { MockMaintenanceRecord, MockUser, MockApprovalLog, MockEquipment, SparePart, StockMovement, MaintenanceSparePart } from '../types';
import { addAuditLog, addNotification } from '../utils/enterpriseHelpers';
import { dispatchSparePartStockAlertNotification } from '../utils/whatsappHelper';
import { SUPABASE_SQL_SCHEMA, SUPABASE_CODE_SNIPPETS } from '../lib/supabase';

interface ApprovalManagerProps {
  records: MockMaintenanceRecord[];
  setRecords: React.Dispatch<React.SetStateAction<MockMaintenanceRecord[]>>;
  users: MockUser[];
  approvalLogs: MockApprovalLog[];
  setApprovalLogs: React.Dispatch<React.SetStateAction<MockApprovalLog[]>>;
  equipment: MockEquipment[];
  onAddLog: (text: string, type: 'success' | 'warn' | 'info') => void;
  sparePartInventory?: SparePart[];
  setSparePartInventory?: React.Dispatch<React.SetStateAction<SparePart[]>>;
  maintenanceSpareParts?: MaintenanceSparePart[];
  stockMovements?: StockMovement[];
  setStockMovements?: React.Dispatch<React.SetStateAction<StockMovement[]>>;
  currentUser: MockUser;
}

export default function ApprovalManager({
  records,
  setRecords,
  users,
  approvalLogs,
  setApprovalLogs,
  equipment,
  onAddLog,
  sparePartInventory,
  setSparePartInventory,
  maintenanceSpareParts,
  stockMovements,
  setStockMovements,
  currentUser
}: ApprovalManagerProps) {
  // Component state
  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(null);
  const [reviewComment, setReviewComment] = useState('');
  const [isCopied, setIsCopied] = useState<{[key: string]: boolean}>({});
  
  // Supabase URL & Key Dynamic state for users trying real integration
  const [supabaseUrlInput, setSupabaseUrlInput] = useState('');
  const [supabaseKeyInput, setSupabaseKeyInput] = useState('');
  const [isSupabaseConnected, setIsSupabaseConnected] = useState(false);
  const [showSupabaseModal, setShowSupabaseModal] = useState(false);

  // Filter queue of submitted records
  const submittedQueue = useMemo(() => {
    return records.filter(r => r.approval_status === 'Submitted' || !r.approval_status);
  }, [records]);

  // Selected Record details
  const selectedRecord = useMemo(() => {
    if (!selectedRecordId) return null;
    return records.find(r => r.id === selectedRecordId) || null;
  }, [selectedRecordId, records]);

  // Find equipment details of selected record
  const selectedEquipment = useMemo(() => {
    if (!selectedRecord) return null;
    return equipment.find(e => e.id === selectedRecord.equipment_id) || null;
  }, [selectedRecord, equipment]);

  // Find technician details of selected record
  const selectedTechnician = useMemo(() => {
    if (!selectedRecord) return null;
    return users.find(u => u.id === selectedRecord.technician_id) || null;
  }, [selectedRecord, users]);

  // Handle action
  const handleApprovalAction = (action: 'Approve' | 'Reject') => {
    if (!selectedRecordId || !selectedRecord) return;
    
    // Check role authority
    if (currentUser.role !== 'Supervisor' && currentUser.role !== 'Admin') {
      onAddLog(`Gagal: Role Pekerjaan "${currentUser.role}" tidak memiliki otoritas untuk me-review draf pemeliharaan.`, 'warn');
      return;
    }

    // --- INVENTORY VALIDATION & STOCK DEDUCTION ENGINE ---
    if (action === 'Approve' && sparePartInventory && maintenanceSpareParts) {
      const associatedParts = maintenanceSpareParts.filter(
        (msp) => msp.maintenance_record_id === selectedRecordId
      );

      let isInsufficient = false;
      let insufficientPartDetail = '';

      for (const msp of associatedParts) {
        const item = sparePartInventory.find((sp) => sp.id === msp.spare_part_id);
        if (item) {
          if (item.current_stock < msp.quantity_used) {
            isInsufficient = true;
            insufficientPartDetail = `${item.name} (Stok: ${item.current_stock} ${item.unit_of_measure}, Kebutuhan: ${msp.quantity_used})`;
            break;
          }
        }
      }

      if (isInsufficient) {
        alert(`Insufficient spare part stock. Please adjust inventory before approval.\nDetail part: ${insufficientPartDetail}`);
        onAddLog(`Gagal Menyetujui: Stok tidak mencukupi untuk item [${insufficientPartDetail}]`, 'warn');
        return;
      }

      // Automatically reduce stock and log Stock Movement
      if (setSparePartInventory && stockMovements && setStockMovements) {
        if (selectedRecord.approval_status !== 'Approved') {
          // Process updates
          const updatedParts = sparePartInventory.map((sp) => {
            const msp = associatedParts.find((l) => l.spare_part_id === sp.id);
            if (msp) {
              const nextVal = Math.max(0, sp.current_stock - msp.quantity_used);
              const status: 'In Stock' | 'Low Stock' | 'Out of Stock' =
                nextVal === 0 ? 'Out of Stock' : nextVal <= sp.minimum_stock ? 'Low Stock' : 'In Stock';
              return {
                ...sp,
                current_stock: nextVal,
                status
              };
            }
            return sp;
          });

          setSparePartInventory(updatedParts);
          localStorage.setItem('cmms_spare_parts_inventory_v1', JSON.stringify(updatedParts));

          // Check for critical spare part stock alert (Trigger 5)
          if (sparePartInventory) {
            updatedParts.forEach(newSp => {
              const oldSp = sparePartInventory.find(sp => sp.id === newSp.id);
              if (oldSp && newSp.current_stock <= newSp.minimum_stock && oldSp.current_stock > oldSp.minimum_stock) {
                dispatchSparePartStockAlertNotification(
                  newSp.name,
                  newSp.code,
                  newSp.current_stock,
                  newSp.minimum_stock,
                  users
                );
              }
            });
          }

          // Log Stock Mutation Chronicles
          const newMovs: StockMovement[] = associatedParts.map((msp, idx) => {
            const item = sparePartInventory.find((sp) => sp.id === msp.spare_part_id);
            const balance = updatedParts.find((sp) => sp.id === msp.spare_part_id)?.current_stock || 0;
            const eqObj = equipment.find(e => e.id === selectedRecord.equipment_id);
            const eqName = eqObj ? eqObj.name : 'Unknown Equipment';
            const prevStock = item ? item.current_stock : balance + msp.quantity_used;
            return {
              id: `sm-auto-${Date.now()}-${idx}`,
              transaction_date: new Date().toISOString(),
              spare_part_id: msp.spare_part_id,
              spare_part_name: item ? item.name : 'Unknown Part',
              movement_type: 'Maintenance Usage',
              quantity_in: 0,
              quantity_out: msp.quantity_used,
              balance,
              maintenance_id: selectedRecordId,
              performed_by: selectedRecord.performed_by || currentUser.full_name,
              
              // Complete Usage History & Audit details
              reference_number: selectedRecordId,
              equipment_id: selectedRecord.equipment_id,
              equipment_name: eqName,
              work_order_number: undefined,
              unit_of_measure: item ? item.unit_of_measure : 'pcs',
              previous_stock: prevStock,
              remaining_stock: balance,
              requested_by: selectedRecord.performed_by || 'Technician',
              approved_by: currentUser.full_name,
              remarks: selectedRecord.title || `Maintenance approved by ${currentUser.full_name}`
            };
          });

          setStockMovements((prev) => {
            const next = [...newMovs, ...prev];
            localStorage.setItem('cmms_stock_movements_v1', JSON.stringify(next));
            return next;
          });

          onAddLog(`Pengurangan Inventaris: ${associatedParts.length} jenis suku cadang didebet secara sukses`, 'success');
        }
      }
    }
    // ---------------------------------------------

    const commentText = reviewComment.trim() || (action === 'Approve' ? 'Disetujui setelah peninjauan log teknis.' : 'Ditolak. Penjelasan / pelampiran kuitansi tambahan diperlukan.');

    // 1. Mutate record local state
    const targetStatus = action === 'Approve' ? 'Approved' : 'Rejected';
    setRecords(prev => prev.map(rec => {
      if (rec.id === selectedRecordId) {
        return {
          ...rec,
          approval_status: targetStatus,
          approval_comment: commentText
        };
      }
      return rec;
    }));

    // 2. Add entry to approval logs for audit
    const newLog: MockApprovalLog = {
      id: `ap-log-${Date.now()}`,
      maintenance_record_id: selectedRecordId,
      maintenance_title: selectedRecord.title,
      actor_id: currentUser.id,
      actor_name: currentUser.full_name,
      actor_role: currentUser.role as 'Supervisor' | 'Admin',
      action: action,
      comment: commentText,
      timestamp: new Date().toISOString()
    };

    setApprovalLogs(prev => [newLog, ...prev]);

    // Emit Audit Log and Notification center triggers
    addAuditLog(
      currentUser.full_name,
      'Approvals',
      selectedRecordId,
      `${action === 'Approve' ? 'Disetujui' : 'Ditepis/Ditolak'} dokumen laporan '${selectedRecord.title}'. Catatan: "${commentText}"`
    );

    addNotification(
      action === 'Approve' ? 'Maintenance Approved' : 'Maintenance Rejected',
      `Dokumen '${selectedRecord.title}' secara resmi di-${action === 'Approve' ? 'Setujui (Approved)' : 'Tolak (Rejected)'} oleh ${currentUser.full_name}.`,
      action === 'Approve' ? 'm_approved' : 'm_rejected',
      selectedRecordId
    );

    // UI Feedback log
    onAddLog(
      `Dokumen "${selectedRecord.title}" berhasil di-${action === 'Approve' ? 'Setujui' : 'Tolak'} oleh ${currentUser.full_name} (${currentUser.role})`, 
      action === 'Approve' ? 'success' : 'warn'
    );

    // If Supabase simulated connection is active
    if (isSupabaseConnected) {
      onAddLog(`[Supabase Live Sync Mode] Berhasil meng-update status_approval ke "${targetStatus}" & menyisipkan riwayat ke table "approval_logs"!`, 'success');
    }

    // Reset fields
    setSelectedRecordId(null);
    setReviewComment('');
  };

  // Copy helper
  const handleCopy = (text: string, identifier: string) => {
    navigator.clipboard.writeText(text);
    setIsCopied(prev => ({ ...prev, [identifier]: true }));
    setTimeout(() => {
      setIsCopied(prev => ({ ...prev, [identifier]: false }));
    }, 1500);
    onAddLog(`Berhasil menyalin blok kode ke papan klip!`, 'info');
  };

  const handleConnectSupabase = (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabaseUrlInput || !supabaseKeyInput) {
      onAddLog('Mohon lengkapi URL dan API Service Key Supabase!', 'warn');
      return;
    }
    setIsSupabaseConnected(true);
    onAddLog(`Berhasil mensimulasikan koneksi aktif ke Supabase project: ${supabaseUrlInput.substring(0, 25)}...`, 'success');
    setShowSupabaseModal(false);
  };

  const handleDisconnectSupabase = () => {
    setIsSupabaseConnected(false);
    onAddLog('Koneksi simulasi live Supabase dimatikan.', 'info');
  };

  // Formatting 
  const formatIDRCurrency = (amount: number) => {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0
    }).format(amount);
  };

  return (
    <div className="space-y-6 font-sans">
      
      {/* HEADER HERO AREA */}
      <div className="bg-slate-900 text-white rounded-2xl p-6 border border-slate-950 shadow-md relative overflow-hidden">
        <div className="absolute right-0 top-0 opacity-10 pointer-events-none transform translate-x-12 -translate-y-8">
          <Database className="w-80 h-80" />
        </div>
        
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="bg-amber-500 text-slate-950 text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full flex items-center gap-1">
                <Shield className="w-3 h-3" /> Panel Otorisasi
              </span>
              <span className="bg-slate-800 text-slate-350 text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full">
                Supabase Sandbox Ready
              </span>
            </div>
            <h1 className="text-xl md:text-2xl font-bold tracking-tight">Persetujuan & Verifikasi Pekerjaan (Approval Flow)</h1>
            <p className="text-xs text-slate-400 max-w-3xl leading-relaxed">
              Selamat datang di modul persetujuan log pemeliharaan mesin. Supervisor dan Admin mempunyai hak penuh untuk meninjau kuitansi kerja (Submitted), membubuhkan tanggapan tertulis, dan melakukan Approve/Reject. Anda juga dapat mensimulasikan integrasi database dengan **Supabase** secara visual di panel yang disediakan.
            </p>
          </div>

          {/* SIMULATION STATE INDICATOR */}
          <div className="bg-slate-800/80 border border-slate-700 rounded-xl p-3 text-xs flex flex-col gap-2 shrink-0 md:min-w-[200px]">
            <span className="font-extrabold text-slate-400 uppercase tracking-wider text-[9px] block">Status Integrasi DB</span>
            {isSupabaseConnected ? (
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-emerald-400 font-bold font-mono">
                  <span className="w-2.5 h-2.5 bg-emerald-500 rounded-full animate-ping shrink-0"></span>
                  <span>SUPABASE ONLINE</span>
                </div>
                <p className="text-[10px] text-slate-400 font-mono text-xs truncate max-w-[170px]">{supabaseUrlInput}</p>
                <button 
                  onClick={handleDisconnectSupabase} 
                  className="w-full mt-1 bg-red-900/50 hover:bg-red-900 text-red-100 hover:text-white px-2 py-1 rounded text-[10px] font-bold transition-all border border-red-700/60"
                >
                  Putuskan Koneksi
                </button>
              </div>
            ) : (
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-amber-500 font-extrabold font-mono">
                  <span className="w-2 h-2 bg-amber-500 rounded-full shrink-0"></span>
                  <span>MOCK CLIENT ACTIVE</span>
                </div>
                <p className="text-[9.5px] text-slate-450 leading-relaxed text-slate-400">Menyimpan data di status memori frontend.</p>
                <button 
                  onClick={() => setShowSupabaseModal(true)} 
                  className="w-full mt-1 bg-indigo-600 hover:bg-indigo-700 text-white px-2.5 py-1.5 rounded-lg text-[10px] font-bold shadow-2xs transition-all flex items-center justify-center gap-1.5"
                >
                  <Database className="w-3 h-3" /> Sambung Supabase
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* CORE SPLIT INTERFACE */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        
        {/* SUBMITTED QUEUE PANEL (8 COLS IF WORKSPACE ACTIVE, ELSE 12 COLS) */}
        <div className={`${selectedRecordId ? 'lg:col-span-7' : 'lg:col-span-12'} bg-white border border-slate-200 rounded-2xl shadow-3xs overflow-hidden transition-all duration-300`}>
          
          <div className="bg-slate-50 border-b px-5 py-4 flex items-center justify-between">
            <div className="space-y-0.5">
              <h3 className="text-xs font-black text-indigo-950 uppercase tracking-widest font-mono flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-amber-500 animate-spin shrink-0" style={{ animationDuration: '4s' }} /> Antrian Persetujuan (Submitted)
              </h3>
              <p className="text-[10px] text-slate-550">Laporan pemeliharaan terkirim oleh teknisi yang memerlukan verifikasi kelayakan anggaran</p>
            </div>
            
            <span className="bg-indigo-100 text-indigo-700 text-[10.5px] font-black px-3 py-1 rounded-full font-mono">
              {submittedQueue.length} Laporan Baru
            </span>
          </div>

          <div className="p-4 space-y-3">
            {submittedQueue.length === 0 ? (
              <div className="py-14 text-center space-y-2 select-none border border-dashed rounded-xl bg-slate-50/50">
                <CheckCircle className="w-8 h-8 text-emerald-400 mx-auto" />
                <p className="text-sm font-bold text-slate-700">Semua Laporan Selesai Ditinjau!</p>
                <p className="text-xs text-slate-450 max-w-md mx-auto leading-relaxed">
                  Tidak ada dokumen log yang berstatus draf <strong>"Submitted"</strong> saat ini. Sila buat laporan perbaikan baru dari menu <strong>"Work Order"</strong> untuk menambahkan draf ke antrian persetujuan.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b text-[10px] font-bold text-slate-400 uppercase tracking-wider bg-slate-50/80">
                      <th className="py-2.5 px-3">No ID</th>
                      <th className="py-2.5 px-3">Aset Mesin</th>
                      <th className="py-2.5 px-3">Judul Masalah</th>
                      <th className="py-2.5 px-3">Tanggal Input</th>
                      <th className="py-2.5 px-3 text-right">Biaya Diajukan</th>
                      <th className="py-2.5 px-2 text-center">Tinjau</th>
                    </tr>
                  </thead>
                  <tbody>
                    {submittedQueue.map((item) => {
                      const isSelected = item.id === selectedRecordId;
                      const eq = equipment.find(e => e.id === item.equipment_id);
                      
                      return (
                        <tr 
                          key={item.id}
                          onClick={() => {
                            setSelectedRecordId(item.id);
                          }}
                          className={`text-xs border-b border-slate-100 hover:bg-slate-50 cursor-pointer transition-all ${
                            isSelected ? 'bg-indigo-50/50 border-l-4 border-l-indigo-600 font-medium' : ''
                          }`}
                        >
                          {/* ID */}
                          <td className="py-3 px-3 font-mono font-bold text-indigo-600">
                            {item.id.substring(0, 10)}...
                          </td>

                          {/* MACHINE */}
                          <td className="py-3 px-3 text-[11px] font-semibold text-slate-700">
                            {eq ? eq.equipment_code : 'Custom'}
                          </td>

                          {/* TITLE */}
                          <td className="py-3 px-3">
                            <span className="block truncate font-bold text-slate-900 max-w-[150px] sm:max-w-[200px]">
                              {item.title}
                            </span>
                          </td>

                          {/* DATE */}
                          <td className="py-3 px-3 text-[10.5px] font-mono text-slate-500">
                            {item.scheduled_date}
                          </td>

                          {/* COST */}
                          <td className="py-3 px-3 text-right text-[11.5px] font-mono font-extrabold text-slate-700">
                            {formatIDRCurrency(item.cost)}
                          </td>

                          {/* ACTIONS */}
                          <td className="py-3 px-2 text-center">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedRecordId(item.id);
                              }}
                              className={`p-1.5 rounded-lg border transition-all ${
                                isSelected 
                                  ? 'bg-indigo-600 text-white border-indigo-650' 
                                  : 'bg-slate-50 hover:bg-indigo-50 hover:text-indigo-600 text-slate-500 border-slate-200'
                              }`}
                            >
                              <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* ACTIVE WORKSPACE / REVIEW BOX SIDEBAR (5 COLS) */}
        <AnimatePresence>
          {selectedRecordId && selectedRecord && (
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="lg:col-span-5 bg-white border-2 border-indigo-500/30 rounded-2xl shadow-lg overflow-hidden flex flex-col"
            >
              {/* ACCENT HEADER */}
              <div className="bg-indigo-950 p-4.5 text-white flex justify-between items-start gap-4">
                <div className="space-y-1">
                  <span className="text-[9px] bg-amber-500 text-slate-950 px-2 py-0.5 rounded font-mono font-black uppercase tracking-wider">
                    MENUNGGU AUDIT
                  </span>
                  <h4 className="font-bold text-sm text-slate-100 leading-tight mt-1 line-clamp-2">
                    {selectedRecord.title}
                  </h4>
                  <p className="text-[10px] text-slate-400 font-mono">ID: {selectedRecord.id}</p>
                </div>
                <button
                  onClick={() => setSelectedRecordId(null)}
                  className="bg-indigo-900 hover:bg-indigo-850 p-1 rounded-md text-slate-300 hover:text-white"
                >
                  <XCircle className="w-4 h-4" />
                </button>
              </div>

              {/* DETAILS CONTAINER */}
              <div className="p-4 bg-slate-50 border-b space-y-4 text-xs">
                
                {/* 3 PANEL METRIC GRID */}
                <div className="grid grid-cols-3 gap-2 text-center">
                  
                  <div className="bg-white p-2 border rounded-xl shadow-3xs space-y-0.5">
                    <span className="text-[9px] text-slate-400 uppercase font-black block">Biaya Usulan</span>
                    <span className="font-mono font-black text-rose-600 md:text-sm">
                      {formatIDRCurrency(selectedRecord.cost)}
                    </span>
                  </div>

                  <div className="bg-white p-2 border rounded-xl shadow-3xs space-y-0.5">
                    <span className="text-[9px] text-slate-400 uppercase font-black block">Downtime Rugi</span>
                    <span className="font-mono font-extrabold text-slate-800 flex items-center justify-center gap-0.5 md:text-sm">
                      <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" /> {selectedRecord.downtime_hours || 0} Jam
                    </span>
                  </div>

                  <div className="bg-white p-2 border rounded-xl shadow-3xs space-y-0.5">
                    <span className="text-[9px] text-slate-400 uppercase font-black block">Status Mesin</span>
                    <span className="font-semibold text-amber-700 text-[11px] block truncate">
                      {selectedEquipment ? `● ${selectedEquipment.status}` : 'Unknown'}
                    </span>
                  </div>

                </div>

                {/* DETAILS ROWS */}
                <div className="space-y-2 bg-white p-3 rounded-xl border">
                  
                  <div className="flex items-start justify-between font-medium pb-1.5 border-b text-[11px] text-slate-600">
                    <span className="text-slate-450 uppercase text-[9px] font-black">Aset Terkait</span>
                    <span className="text-slate-800 font-extrabold">
                      {selectedEquipment ? `${selectedEquipment.name} (${selectedEquipment.equipment_code})` : 'N/A'}
                    </span>
                  </div>

                  <div className="flex items-start justify-between font-medium pb-1.5 border-b text-[11px] text-slate-600">
                    <span className="text-slate-453 uppercase text-[9px] font-black">Teknisi Pengirim</span>
                    <span className="text-slate-800 font-extrabold">
                      {selectedTechnician ? selectedTechnician.full_name : 'External Contractor'}
                    </span>
                  </div>

                  {selectedRecord.root_cause && (
                    <div className="flex items-start justify-between font-medium text-[11px] text-slate-600">
                      <span className="text-slate-455 uppercase text-[9px] font-black">Akar Masalah</span>
                      <span className="text-rose-700 font-mono font-semibold">
                        {selectedRecord.root_cause}
                      </span>
                    </div>
                  )}

                </div>

                {/* LOGS DESCRIPTION */}
                <div className="space-y-1">
                  <span className="text-[9.5px] uppercase font-extrabold text-slate-450 block">Deskripsi Kerusakan & Rekomendasi Alur Tindakan:</span>
                  <div className="bg-white p-2.5 rounded-lg border max-h-24 overflow-y-auto leading-relaxed text-slate-600 text-[11px] italic">
                    "{selectedRecord.description}"
                  </div>
                </div>

              </div>

              {/* EVALUATION ACTION BOX */}
              <div className="p-4 space-y-4">
                
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[9.5px] font-extrabold uppercase text-slate-500 tracking-wider flex items-center gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5 text-indigo-650" />
                      Tanggapan / Catatan Evaluasi (Komentar):
                    </label>
                    <span className="text-[9.5px] font-bold text-slate-400">Wajib jika menolak dokumen</span>
                  </div>
                  <textarea
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                    placeholder="Contoh: Lampirkan bukti kuitansi baru / Disetujui dengan catatan material cadangan harus ready sebelum lusa."
                    rows={3}
                    className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl p-3 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:bg-white text-slate-800 placeholder-slate-400 font-sans"
                  />
                </div>

                {/* WORKSPACE BUTTONS */}
                <div className="flex gap-2.5">
                  
                  {/* REJECT BUTTON */}
                  <button
                    onClick={() => handleApprovalAction('Reject')}
                    disabled={currentUser.role === 'Technician'}
                    className={`flex-1 py-2.5 px-3 rounded-xl border text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                      currentUser.role === 'Technician'
                        ? 'bg-slate-100 hover:bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
                        : 'bg-rose-50 border-rose-200 hover:bg-rose-600 hover:text-white hover:border-rose-600 text-rose-700 shadow-3xs'
                    }`}
                  >
                    <XCircle className="w-4 h-4" /> Tolak Laporan (Reject)
                  </button>

                  {/* APPROVE BUTTON */}
                  <button
                    onClick={() => handleApprovalAction('Approve')}
                    disabled={currentUser.role === 'Technician'}
                    className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-bold transition-all border flex items-center justify-center gap-1.5 ${
                      currentUser.role === 'Technician'
                        ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                        : 'bg-emerald-600 hover:bg-emerald-700 border-emerald-600 text-white shadow-xs'
                    }`}
                  >
                    <CheckCircle className="w-4 h-4" /> Setujui (Approve)
                  </button>

                </div>

              </div>

            </motion.div>
          )}
        </AnimatePresence>

      </div>

      {/* DETAILED AUDIT / HISTORY TIMELINE (ONLY ACCESSIBLE TO ADMIN / SUPERVISOR) */}
      <div className="bg-slate-900 border border-slate-950 rounded-3xl p-6 text-white shadow-md space-y-6">
        
        <div className="flex flex-col md:flex-row md:items-center justify-between border-b border-slate-800 pb-4 gap-4">
          <div className="space-y-1">
            <h3 className="text-sm font-black uppercase tracking-widest text-slate-400 font-mono flex items-center gap-2">
              <Shield className="w-4 h-4 text-emerald-500" /> Riwayat Audit Seluruh Persetujuan (Admin Panel)
            </h3>
            <p className="text-xs text-slate-400 leading-relaxed max-w-3xl">
              Log riwayat audit komprehensif mengintegrasikan data persetujuan yang dikeluarkan oleh Supervisor atau Administrator secara global. Dirancang untuk kepatuhan regulasi audit pabrik.
            </p>
          </div>
          
          <div className="bg-slate-800 border border-slate-700 px-3 py-1.5 rounded-xl text-[10.5px] font-mono shrink-0">
            Total Log: <strong>{approvalLogs.length} Entri</strong>
          </div>
        </div>

        {/* CHECK IF ROLE HAS ACCESS TO THE AUDIT LEDGER */}
        {currentUser.role !== 'Admin' && currentUser.role !== 'Supervisor' ? (
          <div className="bg-slate-800/50 border border-slate-850 p-6 rounded-2xl text-center text-slate-400 my-4 space-y-2">
            <AlertTriangle className="w-6 h-6 text-amber-500 mx-auto" />
            <span className="font-extrabold uppercase text-[10px] tracking-wider block">Batasan Keamanan Kepegawaian</span>
            <p className="text-xs text-slate-400 max-w-lg mx-auto">
              Maaf, Anda tidak dapat mengakses papan audit. Seluruh riwayat persetujuan hanya dapat diinspeksi oleh pengguna dengan role <strong>Admin</strong> atau <strong>Supervisor</strong> sesuai ketentuan RLS.
            </p>
          </div>
        ) : (
          <div className="relative border-l border-slate-800 pl-6 space-y-4">
            {approvalLogs.length === 0 ? (
              <p className="text-xs text-slate-500 italic p-4 text-center">Belum ada aktivitas persetujuan yang tercatat.</p>
            ) : (
              approvalLogs.map((log) => {
                const isApproved = log.action === 'Approve';
                return (
                  <div key={log.id} className="relative group">
                    {/* Circle timeline bullet */}
                    <div className={`absolute -left-[31px] top-1 w-2.5 h-2.5 rounded-full ${
                      isApproved ? 'bg-emerald-500 ring-4 ring-emerald-500/20' : 'bg-rose-500 ring-4 ring-rose-500/20'
                    }`}></div>

                    {/* Timeline card */}
                    <div className="bg-slate-950/70 hover:bg-slate-950 border border-slate-800 hover:border-slate-700 rounded-xl p-4 transition-all duration-200">
                      
                      <div className="flex flex-col sm:flex-row justify-between items-start gap-2 border-b border-slate-850 pb-2 mb-2 text-xs">
                        
                        <div className="space-y-0.5">
                          <span className="text-[9.5px] font-bold text-slate-500 font-mono uppercase block">Log ID: {log.id}</span>
                          <span className="font-bold text-slate-200 block text-[12.5px]">{log.maintenance_title}</span>
                          <p className="text-[10px] text-slate-400">Asosiasi ID Dokumen: <span className="font-mono text-indigo-400">{log.maintenance_record_id}</span></p>
                        </div>

                        <span className={`px-2.5 py-0.5 rounded text-[9px] font-mono uppercase font-black text-center border font-bold self-start ${
                          isApproved ? 'bg-emerald-950 text-emerald-400 border-emerald-900/40' : 'bg-rose-950/60 text-rose-400 border-rose-900/30'
                        }`}>
                          {log.action}
                        </span>

                      </div>

                      {/* COMMENT CONTENT */}
                      <p className="text-xs text-slate-300 leading-relaxed italic bg-slate-900/40 p-2.5 rounded-lg border border-slate-850/60 font-mono mt-2">
                        "{log.comment}"
                      </p>

                      {/* ACTOR FOOTER */}
                      <div className="flex items-center justify-between text-[10px] text-slate-450 mt-3 border-t border-slate-900 pt-2 font-sans">
                        <span className="flex items-center gap-1.5 text-slate-400">
                          <User className="w-3.5 h-3.5 text-slate-500" />
                          Diaudit oleh: <strong>{log.actor_name}</strong> 
                          <span className="bg-slate-850 px-2 py-0.2 rounded text-slate-400 text-[9px] font-semibold">{log.actor_role}</span>
                        </span>
                        
                        <span className="font-mono text-slate-500 text-[9.5px] flex items-center gap-1">
                          <Calendar className="w-3 h-3" /> {new Date(log.timestamp).toLocaleString('id-ID')}
                        </span>
                      </div>

                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

      </div>

      {/* VISUAL SUPABASE BLUEPRINT SETUP DRAWER-PANEL */}
      <div className="bg-white border rounded-2xl p-5 shadow-3xs space-y-5">
        
        <div className="flex items-center justify-between border-b pb-3.5">
          <div className="flex items-center gap-2">
            <div className="bg-emerald-50 text-emerald-700 p-2 rounded-xl">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wide">Penyelarasan Skema Database Supabase</h3>
              <p className="text-[10px] text-slate-500">Salin skema SQL PostgreSQL dan instruksi integrasi di bawah ke konsol Supabase Anda</p>
            </div>
          </div>

          <span className="hidden sm:inline bg-indigo-50 text-indigo-700 text-[10px] font-extrabold px-2.5 py-0.5 rounded-full font-mono uppercase tracking-wider">
            Integrasi SQL PostgreSQL
          </span>
        </div>

        {/* TABULAR LAYOUT FOR SCHEMA & CODE VIEW */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          
          {/* SQL CODE BLOCK */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-700">
              <span className="font-extrabold flex items-center gap-1 text-slate-800">
                <FileText className="w-3.5 h-3.5 text-slate-500" />
                1. DDL SQL Schema untuk Supabase
              </span>
              <button
                onClick={() => handleCopy(SUPABASE_SQL_SCHEMA, 'sql')}
                className="hover:bg-slate-100 font-extrabold p-1.5 rounded-lg border text-[10px] flex items-center gap-1 text-slate-600 transition-all"
              >
                {isCopied['sql'] ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                {isCopied['sql'] ? 'Tersalin' : 'Salin SQL'}
              </button>
            </div>

            <div className="relative">
              <pre className="text-[10px] bg-slate-950 text-slate-2 font-mono p-4 rounded-xl overflow-x-auto text-emerald-400 max-h-72 leading-relaxed border border-slate-900">
                {SUPABASE_SQL_SCHEMA}
              </pre>
            </div>
          </div>

          {/* JS ACTIONS SCRIPT */}
          <div className="space-y-4">
            
            <span className="font-extrabold text-xs flex items-center gap-1 text-slate-800">
              <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
              2. Kode JavaScript SDK Supabase di React (Frontend)
            </span>

            {/* FETCH CODE BLOCKS */}
            <div className="space-y-3.5">
              
              {/* FETCH SUBMITTED SNIPPET */}
              <div className="space-y-1.5 bg-slate-50 p-3 rounded-xl border">
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-700 border-b pb-1 mb-1">
                  <span>Mengambil Data Berstatus "Submitted"</span>
                  <button
                    onClick={() => handleCopy(SUPABASE_CODE_SNIPPETS.fetchSubmitted, 'fetch')}
                    className="hover:text-indigo-600 text-[10.5px] transition-colors flex items-center gap-0.5 uppercase tracking-wide font-extrabold font-sans"
                  >
                    {isCopied['fetch'] ? 'Tersalin' : 'Salin'}
                  </button>
                </div>
                <pre className="text-[10.5px] font-mono text-slate-650 overflow-x-auto select-all max-h-24">
                  {SUPABASE_CODE_SNIPPETS.fetchSubmitted}
                </pre>
              </div>

              {/* ACTION APPROVE SNIPPET */}
              <div className="space-y-1.5 bg-slate-50 p-3 rounded-xl border">
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-700 border-b pb-1 mb-1">
                  <span>Mengeksekusi Approval & Mengisi Log</span>
                  <button
                    onClick={() => handleCopy(SUPABASE_CODE_SNIPPETS.approveRecord, 'approve')}
                    className="hover:text-indigo-600 text-[10.5px] transition-colors flex items-center gap-0.5 uppercase tracking-wide font-extrabold font-sans"
                  >
                    {isCopied['approve'] ? 'Tersalin' : 'Salin'}
                  </button>
                </div>
                <pre className="text-[10.5px] font-mono text-slate-650 overflow-x-auto select-all max-h-24">
                  {SUPABASE_CODE_SNIPPETS.approveRecord}
                </pre>
              </div>

            </div>

          </div>

        </div>

      </div>

      {/* DATABASE CONNECTION MODAL POPUP */}
      <AnimatePresence>
        {showSupabaseModal && (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white border rounded-2xl max-w-md w-full shadow-lg overflow-hidden flex flex-col"
            >
              
              {/* MODAL HEADER */}
              <div className="bg-slate-900 text-white p-4.5 flex items-center gap-2">
                <Database className="w-5 h-5 text-indigo-400" />
                <div>
                  <h4 className="font-bold text-sm">Simulasi Koneksi Supabase</h4>
                  <p className="text-[10px] text-slate-400">Aktifkan real-time sync simulasi di UI dashboard Anda</p>
                </div>
              </div>

              {/* MODAL BODY FORM */}
              <form onSubmit={handleConnectSupabase} className="p-5 space-y-4 text-xs">
                
                <p className="text-slate-550 leading-relaxed text-[11px]">
                  Masukkan URL proyek dan Kunci Anonim API Supabase Anda untuk menyimulasikan transmisi data langsung dari database Supabase Anda. Apabila dikosongkan, sistem tetap berjalan mulus dengan mode lokal ram.
                </p>

                {/* URL INPUT */}
                <div className="space-y-1">
                  <label className="text-[10px] font-extrabold uppercase text-slate-500">Supabase Project URL</label>
                  <input
                    type="url"
                    value={supabaseUrlInput}
                    onChange={(e) => setSupabaseUrlInput(e.target.value)}
                    required
                    placeholder="https://xyzabcdefg.supabase.co"
                    className="w-full text-xs bg-slate-50 border rounded-lg py-2 px-3 text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:bg-white font-mono"
                  />
                </div>

                {/* API KEY INPUT */}
                <div className="space-y-1">
                  <label className="text-[10px] font-extrabold uppercase text-slate-500">Supabase Service Key / Anon Key</label>
                  <input
                    type="password"
                    value={supabaseKeyInput}
                    onChange={(e) => setSupabaseKeyInput(e.target.value)}
                    required
                    placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.ey..."
                    className="w-full text-xs bg-slate-50 border rounded-lg py-2 px-3 text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:bg-white font-mono"
                  />
                </div>

                {/* MODAL FOOTER */}
                <div className="flex gap-2 border-t pt-4 mt-2 justify-end">
                  <button
                    type="button"
                    onClick={() => setShowSupabaseModal(false)}
                    className="px-3.5 py-2 rounded-lg border text-xs font-semibold bg-slate-50 text-slate-600 hover:bg-slate-100 transition-all"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="px-3.5 py-2 rounded-lg text-xs font-bold bg-indigo-600 text-white hover:bg-indigo-700 shadow-3xs transition-all flex items-center gap-1.5"
                  >
                    <CheckCircle className="w-4 h-4" /> Hubungkan
                  </button>
                </div>

              </form>

            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}
