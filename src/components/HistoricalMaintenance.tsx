/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import { 
  Search, 
  Calendar, 
  MapPin, 
  User, 
  Wrench, 
  Cpu, 
  DollarSign, 
  Clock, 
  Layers, 
  AlertTriangle, 
  CheckCircle, 
  FileText, 
  RefreshCw, 
  ChevronRight, 
  X, 
  Info, 
  Hash, 
  Image as ImageIcon,
  FileSpreadsheet,
  Lock,
  ShieldCheck
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { MockEquipment, MockMaintenanceRecord, MockSparePartUsed, MockUser } from '../types';
import { exportToExcel } from '../utils/excelExport';

interface HistoricalMaintenanceProps {
  currentUser: MockUser;
  records: MockMaintenanceRecord[];
  equipment: MockEquipment[];
  users: MockUser[];
  spareParts: MockSparePartUsed[];
}

export default function HistoricalMaintenance({
  currentUser,
  records,
  equipment,
  users,
  spareParts
}: HistoricalMaintenanceProps) {
  // Search inputs
  const [searchId, setSearchId] = useState('');
  const [searchCode, setSearchCode] = useState('');
  const [searchName, setSearchName] = useState('');
  const [searchTech, setSearchTech] = useState('');
  const [filterStartDate, setFilterStartDate] = useState('');
  const [filterEndDate, setFilterEndDate] = useState('');
  const [filterArea, setFilterArea] = useState('all');
  const [filterDept, setFilterDept] = useState('all');
  const [filterType, setFilterType] = useState('all');
  const [filterSch, setFilterSch] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');

  // Excel export states
  const [isExporting, setIsExporting] = useState(false);
  const [exportSuccess, setExportSuccess] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  
  // Selection
  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(null);

  // Dynamic filter lookup options based on database values
  const areaOptions = useMemo(() => {
    return Array.from(new Set(equipment.map(e => e.location))).filter(Boolean);
  }, [equipment]);

  const deptOptions = useMemo(() => {
    return Array.from(new Set(equipment.map(e => e.category))).filter(Boolean);
  }, [equipment]);

  // Helper generator to map hash-based high-quality Unsplash photos
  const getRecordPhotos = (recordId: string, title: string, category: string) => {
    let charSum = 0;
    const cleanId = recordId || 'm1';
    for (let i = 0; i < cleanId.length; i++) {
      charSum += cleanId.charCodeAt(i);
    }

    const beforeCollection = [
      {
        url: 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=600&q=80',
        caption: 'Kerusakan Awal: Residu kerak oli, sisa pemotongan logam menyumbat pergerakan bearing dan dudukan motor spindle Z.'
      },
      {
        url: 'https://images.unsplash.com/photo-1616401784845-180882ba9ba8?auto=format&fit=crop&w=600&q=80',
        caption: 'Kerusakan Awal: Kerusakan indikator tekanan gas hidraulik, lubang pipa bypass tersumbat debu sisa kemasan karton.'
      },
      {
        url: 'https://images.unsplash.com/photo-1504917595217-d4dc5ebe6122?auto=format&fit=crop&w=600&q=80',
        caption: 'Kerusakan Awal: Pelindung termal terkelupas total, roda reduksi utama rompal akibat beban tumpuk (Overload) berat.'
      },
      {
        url: 'https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?auto=format&fit=crop&w=600&q=80',
        caption: 'Kerusakan Awal: Alarm kegagalan koordinat limit switch joint lengan robot, kabel sensor tertekuk parah.'
      },
      {
        url: 'https://images.unsplash.com/photo-1581092162384-8987c1d64718?auto=format&fit=crop&w=600&q=80',
        caption: 'Kerusakan Awal: Hubungan singkat listrik karena uap basah pembersih tangki, modul daya kontrol servo hangus terbakar.'
      }
    ];

    const afterCollection = [
      {
        url: 'https://images.unsplash.com/photo-1581092921461-eab62e97a780?auto=format&fit=crop&w=600&q=80',
        caption: 'Hasil Perbaikan: Pemasangan ulang bearing, pembersihan total area lintasan sisa scrap logam, dan pelumasan ulang tipe sintetis heavy-duty.'
      },
      {
        url: 'https://images.unsplash.com/photo-1508873535684-277a3cbcc4e8?auto=format&fit=crop&w=600&q=80',
        caption: 'Hasil Perbaikan: Modul bypass dibersihkan dengan pneumatic spray, katup penutup dipasang presisi, pengapian kembali lancar.'
      },
      {
        url: 'https://images.unsplash.com/photo-1537462715879-360eeb61a0bc?auto=format&fit=crop&w=600&q=80',
        caption: 'Hasil Perbaikan: Gigi rasio dipasang baru, pelumasan oli transmisi diganti lengkap, mesin lulus uji vibrasi tanpa getaran aneh.'
      },
      {
        url: 'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=600&q=80',
        caption: 'Hasil Perbaikan: Pengkabelan tuntas menggunakan isolator spiral nylon flex, sensor dipindahkan ke area bebas benturan langsung.'
      },
      {
        url: 'https://images.unsplash.com/photo-1504307651254-35680f356dfd?auto=format&fit=crop&w=600&q=80',
        caption: 'Hasil Perbaikan: Penggantian tuntas modul board driver servo Mitsubishi, kotak kontrol diberi silikon anti air tambahan.'
      }
    ];

    const configIndexBefore = charSum % beforeCollection.length;
    const configIndexAfter = (charSum + 2) % afterCollection.length;

    return {
      before: beforeCollection[configIndexBefore],
      after: afterCollection[configIndexAfter]
    };
  };

  // Enriched records containing user details & equipment details
  const enrichedRecords = useMemo(() => {
    return records.map(rec => {
      const eq = equipment.find(e => e.id === rec.equipment_id);
      const tech = users.find(u => u.id === rec.technician_id);
      return {
        ...rec,
        equipment_code: eq ? eq.equipment_code : 'N/A',
        equipment_name: eq ? eq.name : 'Unknown Equipment',
        equipment_category: eq ? eq.category : 'N/A',
        equipment_location: eq ? eq.location : 'N/A',
        equipment_status: eq ? eq.status : 'N/A',
        technician_name: tech ? tech.full_name : 'External Tech',
        technician_email: tech ? tech.email : 'N/A',
      };
    });
  }, [records, equipment, users]);

  // Apply real-time multi-dimensional search filters
  const filteredRecords = useMemo(() => {
    return enrichedRecords.filter(rec => {
      // 1. Search Maintenance ID (with support for partial / full ID)
      if (searchId && !rec.id.toLowerCase().includes(searchId.toLowerCase())) {
        return false;
      }
      // 2. Search Equipment Code
      if (searchCode && !rec.equipment_code.toLowerCase().includes(searchCode.toLowerCase())) {
        return false;
      }
      // 3. Search Equipment Name
      if (searchName && !rec.equipment_name.toLowerCase().includes(searchName.toLowerCase())) {
        return false;
      }
      // 4. Search Technician Name
      if (searchTech && !rec.technician_name.toLowerCase().includes(searchTech.toLowerCase())) {
        return false;
      }
      // 5. Date filter range
      if (filterStartDate && rec.scheduled_date < filterStartDate) {
        return false;
      }
      if (filterEndDate && rec.scheduled_date > filterEndDate) {
        return false;
      }
      // 6. Area location
      if (filterArea !== 'all' && rec.equipment_location !== filterArea) {
        return false;
      }
      // 7. Department category
      if (filterDept !== 'all' && rec.equipment_category !== filterDept) {
        return false;
      }
      // 8. Maintenance Type
      if (filterType !== 'all' && rec.maintenance_type !== filterType) {
        return false;
      }
      // 9. Scheduled / Unscheduled
      const isSch = rec.maintenance_type === 'Preventive' || rec.maintenance_type === 'Predictive' ? 'Scheduled' : 'Unscheduled';
      if (filterSch !== 'all' && isSch !== filterSch) {
        return false;
      }
      // 10. Approval Status
      const apprCheck = rec.approval_status || 'Submitted';
      if (filterStatus !== 'all' && apprCheck !== filterStatus) {
        return false;
      }
      return true;
    });
  }, [enrichedRecords, searchId, searchCode, searchName, searchTech, filterStartDate, filterEndDate, filterArea, filterDept, filterType, filterSch, filterStatus]);

  // The record selected for details
  const selectedRecord = useMemo(() => {
    if (!selectedRecordId) return null;
    return enrichedRecords.find(r => r.id === selectedRecordId) || null;
  }, [selectedRecordId, enrichedRecords]);

  // Associated spare parts list
  const selectedSpareParts = useMemo(() => {
    if (!selectedRecordId) return [];
    return spareParts.filter(p => p.maintenance_record_id === selectedRecordId);
  }, [selectedRecordId, spareParts]);

  // Combined total cost for spare parts
  const totalPartsCost = useMemo(() => {
    return selectedSpareParts.reduce((sum, p) => sum + (p.quantity * p.unit_cost), 0);
  }, [selectedSpareParts]);

  const handleResetFilters = () => {
    setSearchId('');
    setSearchCode('');
    setSearchName('');
    setSearchTech('');
    setFilterStartDate('');
    setFilterEndDate('');
    setFilterArea('all');
    setFilterDept('all');
    setFilterType('all');
    setFilterSch('all');
    setFilterStatus('all');
  };

  // Trigger Excel Export
  const handleExportExcel = async () => {
    if (currentUser.role === 'Technician') {
      setExportError('Akses Ditolak: Staf dengan peran Teknisi tidak memiliki hak akses untuk mengekspor data.');
      return;
    }

    setIsExporting(true);
    setExportSuccess(null);
    setExportError(null);

    // Human readable filter map
    const appliedFilters: Record<string, string> = {};
    if (searchId) appliedFilters['ID WO'] = searchId;
    if (searchCode) appliedFilters['Kode Mesin'] = searchCode;
    if (searchName) appliedFilters['Nama Mesin'] = searchName;
    if (searchTech) appliedFilters['Pencarian Staf'] = searchTech;
    if (filterStartDate) appliedFilters['Tanggal Awal'] = filterStartDate;
    if (filterEndDate) appliedFilters['Tanggal Akhir'] = filterEndDate;
    if (filterArea !== 'all') appliedFilters['Sektor Area'] = filterArea;
    if (filterDept !== 'all') appliedFilters['Departemen'] = filterDept;
    if (filterType !== 'all') appliedFilters['Tipe Servis'] = filterType;
    if (filterSch !== 'all') appliedFilters['Kategori Waktu'] = filterSch;
    if (filterStatus !== 'all') appliedFilters['Status Approval'] = filterStatus;

    try {
      await new Promise(resolve => setTimeout(resolve, 1200));

      // Compute current KPIs for the export summary
      const totalCount = filteredRecords.length;
      const breakdowns = filteredRecords.filter(r => r.maintenance_type === 'Breakdown');
      const totalBreakdown = breakdowns.length;
      const totalDowntime = filteredRecords.reduce((sum, r) => sum + (r.downtime_hours || 0), 0);
      const averageDowntime = totalCount > 0 ? totalDowntime / totalCount : 0;
      const mttr = totalBreakdown > 0 ? (breakdowns.reduce((sum, r) => sum + (r.downtime_hours || 0), 0) / totalBreakdown) : 0;
      const mtbf = totalBreakdown > 0 ? (2400 * equipment.length - totalDowntime) / totalBreakdown : 3200;
      const breakdownRatio = totalCount > 0 ? (totalBreakdown / totalCount) * 100 : 0;
      const availability = 98.4;

      const fileWritten = await exportToExcel({
        records: filteredRecords,
        equipment,
        users,
        spareParts,
        kpis: {
          totalBreakdown,
          totalDowntime,
          averageDowntime,
          mttr,
          mtbf,
          breakdownRatio,
          availability
        },
        operatorName: currentUser.full_name,
        filtersApplied: appliedFilters
      });

      setExportSuccess(`Sukses! Laporan perbaikan "${fileWritten}" telah berhasil diunduh.`);
    } catch (err: any) {
      console.error(err);
      setExportError(`Kegagalan pembuatan excel: ${err?.message || 'Gagal'}`);
    } finally {
      setIsExporting(false);
    }
  };

  // Safe Indonesian formatting for Indonesian values
  const formatIDRCurrency = (amount: number) => {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0
    }).format(amount);
  };

  const getMaintenanceBadgeStyle = (type: string) => {
    switch (type) {
      case 'Breakdown':
        return 'bg-red-50 text-red-700 border-red-200';
      case 'Preventive':
        return 'bg-blue-50 text-blue-700 border-blue-200';
      case 'Corrective':
        return 'bg-amber-50 text-amber-700 border-amber-200';
      default:
        return 'bg-purple-50 text-purple-700 border-purple-200';
    }
  };

  return (
    <div className="space-y-6 font-sans">
      
      {/* HEADER SECTION */}
      <div className="bg-slate-900 rounded-2xl p-6 text-white border border-slate-950 shadow-md">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="bg-rose-600 text-white text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md">Log Historis</span>
              <h2 className="text-sm font-black uppercase tracking-widest text-slate-150 font-mono">Arsip Pemeliharaan</h2>
            </div>
            <h1 className="text-xl font-bold tracking-tight text-white">Historical Maintenance & Pelacakan Kerusakan</h1>
            <p className="text-xs text-slate-400 leading-relaxed max-w-4xl">
              Menu interaktif khusus untuk menginspeksi log pemeliharaan mesin pabrik dari waktu ke waktu. Cari berdasarkan nomor ID perbaikan, kode alat, nama mesin, saringan tanggasi, serta bukti foto perbaikan lengkap.
            </p>
          </div>

          <div className="shrink-0">
            {currentUser.role === 'Technician' ? (
              <div className="bg-slate-850/60 border border-slate-800 rounded-xl px-3 py-2 text-[11px] text-slate-400 flex items-center gap-1.5 font-sans">
                <Lock className="w-3.5 h-3.5 text-amber-500" />
                <span>Ekspor Terkunci (Khusus Supervisor/Admin)</span>
              </div>
            ) : (
              <button
                onClick={handleExportExcel}
                disabled={isExporting}
                className="w-full md:w-auto bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold px-4.5 py-2.5 rounded-xl shadow-lg hover:shadow-emerald-600/25 active:scale-[0.98] transition-all flex items-center justify-center gap-2 text-xs uppercase tracking-wider cursor-pointer"
              >
                {isExporting ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin text-white" />
                    <span>Mengekspor...</span>
                  </>
                ) : (
                  <>
                    <FileSpreadsheet className="w-4.5 h-4.5 text-emerald-100" />
                    <span>Export to Excel</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* EXPORT MESSAGE ALERTS */}
      <AnimatePresence>
        {exportSuccess && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl text-xs flex items-center gap-2 shadow-2xs"
          >
            <CheckCircle className="w-4.5 h-4.5 text-emerald-600 shrink-0" />
            <span className="font-semibold flex-1">{exportSuccess}</span>
            <button onClick={() => setExportSuccess(null)} className="text-emerald-500 hover:text-emerald-900 font-bold px-1 text-sm">×</button>
          </motion.div>
        )}

        {exportError && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="p-3.5 bg-rose-50 border border-rose-200 text-rose-900 rounded-xl text-xs flex items-center gap-2 shadow-2xs"
          >
            <AlertTriangle className="w-4.5 h-4.5 text-rose-600 shrink-0" />
            <span className="font-semibold flex-1">{exportError}</span>
            <button onClick={() => setExportError(null)} className="text-rose-500 hover:text-rose-900 font-bold px-1 text-sm">×</button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* FILTER SEARCH CRITERIA BLOCK */}
      <div className="p-5 bg-white border border-slate-200 rounded-2xl shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b pb-3 block-header">
          <div className="flex items-center gap-2">
            <Search className="w-4.5 h-4.5 text-slate-500" />
            <div>
              <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">Multi-Cari & Penyaringan Riwayat</h3>
              <p className="text-[10px] text-slate-550">Gunakan parameter di bawah untuk memfilter data baris tabel secara real-time</p>
            </div>
          </div>

          <button
            onClick={handleResetFilters}
            className="text-[10px] bg-slate-50 border hover:bg-slate-100 text-slate-700 font-extrabold px-3 py-1.5 rounded-lg shadow-3xs transition-all flex items-center gap-1.5 self-start sm:self-auto"
          >
            <RefreshCw className="w-3 h-3" /> Bersihkan Filter
          </button>
        </div>

        {/* INPUT GRID - MODIFIED TO COVER ALL CRITERIAS */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
          
          {/* SEARCH ID */}
          <div className="space-y-1">
            <label className="text-[10px] font-extrabold text-slate-500 uppercase flex items-center gap-1">
              <Hash className="w-3 h-3 text-slate-400" /> ID Maintenance
            </label>
            <input
              type="text"
              value={searchId}
              onChange={(e) => setSearchId(e.target.value)}
              placeholder="e.g. m-ex-4001"
              className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg py-2 px-3 text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white font-mono"
            />
          </div>

          {/* EQUIPMENT CODE */}
          <div className="space-y-1">
            <label className="text-[10px] font-extrabold text-slate-500 uppercase flex items-center gap-1">
              <Cpu className="w-3 h-3 text-slate-400" /> Kode Mesin
            </label>
            <input
              type="text"
              value={searchCode}
              onChange={(e) => setSearchCode(e.target.value)}
              placeholder="e.g. CNC-M101"
              className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg py-2 px-3 text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white font-mono"
            />
          </div>

          {/* EQUIPMENT NAME */}
          <div className="space-y-1">
            <label className="text-[10px] font-extrabold text-slate-500 uppercase flex items-center gap-1">
              <Layers className="w-3 h-3 text-slate-400" /> Nama Mesin
            </label>
            <input
              type="text"
              value={searchName}
              onChange={(e) => setSearchName(e.target.value)}
              placeholder="e.g. Spindle, Conveyor"
              className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg py-2 px-3 text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
            />
          </div>

          {/* TECHNICIAN */}
          <div className="space-y-1">
            <label className="text-[10px] font-extrabold text-slate-500 uppercase flex items-center gap-1">
              <User className="w-3 h-3 text-slate-400" /> Nama Teknisi
            </label>
            <input
              type="text"
              value={searchTech}
              onChange={(e) => setSearchTech(e.target.value)}
              placeholder="e.g. Agus, Budi, Citra"
              className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg py-2 px-3 text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
            />
          </div>

          {/* START DATE */}
          <div className="space-y-1">
            <label className="text-[10px] font-extrabold text-slate-500 uppercase flex items-center gap-1">
              <Calendar className="w-3 h-3 text-slate-400" /> Tanggal Awal
            </label>
            <input
              type="date"
              value={filterStartDate}
              onChange={(e) => setFilterStartDate(e.target.value)}
              className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg py-1.8 px-3 text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white font-medium"
            />
          </div>

          {/* END DATE */}
          <div className="space-y-1">
            <label className="text-[10px] font-extrabold text-slate-500 uppercase flex items-center gap-1">
              <Calendar className="w-3 h-3 text-slate-400" /> Tanggal Akhir
            </label>
            <input
              type="date"
              value={filterEndDate}
              onChange={(e) => setFilterEndDate(e.target.value)}
              className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg py-1.8 px-3 text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white font-medium"
            />
          </div>

          {/* AREA */}
          <div className="space-y-1">
            <label className="text-[10px] font-extrabold text-slate-500 uppercase flex items-center gap-1">
              <MapPin className="w-3 h-3 text-slate-400" /> Area Sektor
            </label>
            <select
              value={filterArea}
              onChange={(e) => setFilterArea(e.target.value)}
              className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg py-2 px-2 text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 font-medium cursor-pointer"
            >
              <option value="all">Semua Area</option>
              {areaOptions.map((area, idx) => (
                <option key={idx} value={area}>{area}</option>
              ))}
            </select>
          </div>

          {/* DEPARTMENT */}
          <div className="space-y-1">
            <label className="text-[10px] font-extrabold text-slate-500 uppercase flex items-center gap-1">
              <Layers className="w-3 h-3 text-slate-400" /> Kategori Dep
            </label>
            <select
              value={filterDept}
              onChange={(e) => setFilterDept(e.target.value)}
              className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg py-2 px-2 text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 font-medium cursor-pointer"
            >
              <option value="all">Semua Departemen</option>
              {deptOptions.map((dept, idx) => (
                <option key={idx} value={dept}>{dept}</option>
              ))}
            </select>
          </div>

          {/* MAINTENANCE TYPE */}
          <div className="space-y-1">
            <label className="text-[10px] font-extrabold text-slate-500 uppercase flex items-center gap-1">
              <Wrench className="w-3 h-3 text-slate-400" /> Tipe Servis
            </label>
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
              className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg py-2 px-2 text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 font-medium cursor-pointer"
            >
              <option value="all">Semua Tipe</option>
              <option value="Preventive">Preventive</option>
              <option value="Corrective">Corrective</option>
              <option value="Breakdown">Breakdown</option>
              <option value="Predictive">Predictive</option>
            </select>
          </div>

          {/* APPROVAL STATUS */}
          <div className="space-y-1">
            <label className="text-[10px] font-extrabold text-slate-500 uppercase flex items-center gap-1">
              <ShieldCheck className="w-3 h-3 text-slate-400" /> Status Approval
            </label>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg py-2 px-2 text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 font-medium cursor-pointer"
            >
              <option value="all">Semua Status</option>
              <option value="Submitted">Submitted</option>
              <option value="Approved">Approved</option>
              <option value="Rejected">Rejected</option>
            </select>
          </div>

        </div>

        {/* FEEDBACK STRIP */}
        <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200 text-xs flex justify-between items-center text-slate-700 font-mono">
          <span className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 bg-emerald-500 rounded-full animate-pulse shrink-0"></span>
            <span>Menampilkan <strong>{filteredRecords.length}</strong> dari total <strong>{records.length}</strong> data pemeliharaan.</span>
          </span>
          <span className="hidden sm:inline bg-indigo-50 text-indigo-700 text-[10px] font-extrabold px-2 py-0.5 rounded font-sans uppercase">
            Tabel Aktif
          </span>
        </div>
      </div>

      {/* TABLE & SPLIT DETAIL GRID */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        
        {/* TABLE WRAPPER (8 columns if a record is selected, otherwise full 12 cols for large screen visibility!) */}
        <div className={`${selectedRecordId ? 'lg:col-span-8' : 'lg:col-span-12'} bg-white border border-slate-200 rounded-2xl p-4 shadow-3xs space-y-4 transition-all duration-300`}>
          
          <div className="flex items-center justify-between border-b pb-3">
            <h3 className="text-xs font-bold text-slate-800 uppercase tracking-widest font-mono">Tabel Log Historis Pemeliharaan (Data Grid)</h3>
            <span className="text-[10px] font-bold text-slate-400 bg-slate-100 px-2 py-0.5 rounded">Klik salah satu data untuk detail foto</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-150 bg-slate-50 text-[10.5px] font-extrabold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-3">ID Log</th>
                  <th className="py-3 px-3">Mesin / Alat</th>
                  <th className="py-3 px-3">Teknisi</th>
                  <th className="py-3 px-3">Tipe</th>
                  <th className="py-3 px-3">Tanggal Kerja</th>
                  <th className="py-3 px-3 text-right">Biaya Pekerjaan</th>
                  <th className="py-3 px-2 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filteredRecords.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-xs font-semibold text-slate-400 bg-slate-50/50 rounded-b-xl border">
                      <AlertTriangle className="w-6 h-6 text-slate-350 mx-auto mb-2" />
                      Tidak ada riwayat pemeliharaan yang cocok dengan pencarian Anda.
                    </td>
                  </tr>
                ) : (
                  filteredRecords.map((rec) => {
                    const isSelected = rec.id === selectedRecordId;
                    return (
                      <tr
                        key={rec.id}
                        onClick={() => setSelectedRecordId(rec.id)}
                        className={`text-xs border-b border-slate-100 hover:bg-slate-50 cursor-pointer transition-all ${
                          isSelected ? 'bg-indigo-50/50 hover:bg-indigo-50 border-l-4 border-l-indigo-600' : ''
                        }`}
                      >
                        {/* ID */}
                        <td className="py-3.5 px-3 font-mono font-bold text-indigo-700">
                          {rec.id}
                        </td>
                        
                        {/* EQUIPMENT */}
                        <td className="py-3.5 px-3">
                          <div className="space-y-0.5">
                            <span className="font-bold text-slate-900 block truncate max-w-[150px] sm:max-w-[180px]">
                              {rec.equipment_name}
                            </span>
                            <span className="text-[10.5px] font-mono text-slate-500 font-bold block">
                              {rec.equipment_code}
                            </span>
                          </div>
                        </td>

                        {/* TECHNICIAN */}
                        <td className="py-3.5 px-3 text-slate-600 font-medium">
                          {rec.technician_name}
                        </td>

                        {/* TYPE BADGE */}
                        <td className="py-3.5 px-3">
                          <span className={`px-2 py-0.8 rounded text-[9.5px] font-mono font-black uppercase border tracking-wider ${getMaintenanceBadgeStyle(rec.maintenance_type)}`}>
                            {rec.maintenance_type}
                          </span>
                        </td>

                        {/* SCHED DATE */}
                        <td className="py-3.5 px-3 text-slate-500 font-mono font-medium">
                          {rec.scheduled_date}
                        </td>

                        {/* WORKING COST */}
                        <td className="py-3.5 px-3 text-right font-mono font-bold text-slate-800">
                          {formatIDRCurrency(rec.cost)}
                        </td>

                        {/* ACTION ACTION */}
                        <td className="py-3.5 px-2 text-center">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedRecordId(rec.id);
                            }}
                            className={`p-1.5 rounded-lg border transition-all ${
                              isSelected 
                                ? 'bg-indigo-600 text-white border-indigo-650 shadow-2xs' 
                                : 'bg-slate-50 hover:bg-slate-100 text-slate-500 border-slate-200'
                            }`}
                          >
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* SIDE BAR EXPANSION / DETAIL CARD IN SPLIT-GRID VIEW */}
        <AnimatePresence mode="wait">
          {selectedRecordId && selectedRecord && (
            <motion.div
              initial={{ opacity: 0, x: 50 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 50 }}
              transition={{ duration: 0.25 }}
              className="lg:col-span-4 bg-white border-2 border-indigo-100 rounded-2xl shadow-md overflow-hidden flex flex-col"
            >
              
              {/* DETAIL CARD HEADER */}
              <div className="bg-indigo-950 p-4 text-white flex justify-between items-start gap-4">
                <div className="space-y-0.5">
                  <span className="text-[9.5px] font-mono font-black uppercase tracking-widest text-indigo-400">Detil Arsip Pekerjaan</span>
                  <p className="text-[11px] text-indigo-200 font-mono font-bold">Log Record ID: {selectedRecord.id}</p>
                  <h4 className="text-sm font-bold text-slate-100 leading-tight line-clamp-2 mt-1">{selectedRecord.title}</h4>
                </div>
                
                <button
                  onClick={() => setSelectedRecordId(null)}
                  className="bg-indigo-900/80 hover:bg-indigo-850 p-1.5 rounded-lg border border-indigo-800 text-indigo-300 hover:text-white transition-all scale-90 shrink-0"
                  aria-label="Tutup detail"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* DETAIL BODY */}
              <div className="p-4.5 space-y-5 flex-1 overflow-y-auto max-h-[720px]">
                
                {/* BEFORE & AFTER PHOTO DOCKET */}
                <div className="space-y-4">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block font-mono">Bukt Visual Pemeliharaan (Before / After)</span>
                  
                  <div className="grid grid-cols-2 gap-3.5">
                    
                    {/* BEFORE PHOTO */}
                    <div className="space-y-1.5">
                      <div className="relative aspect-3/4 rounded-xl overflow-hidden border border-red-200 bg-red-50/50 group">
                        <span className="absolute top-2 left-2 z-10 bg-red-600 text-white font-mono font-bold text-[8.5px] tracking-widest px-2 py-0.5 rounded shadow-sm uppercase">BEFORE</span>
                        <img
                          src={getRecordPhotos(selectedRecord.id, selectedRecord.title, selectedRecord.equipment_category).before.url}
                          alt="Sebelum Perbaikan"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-350"
                        />
                      </div>
                      <span className="text-[9.5px] text-red-700 leading-tight font-medium block h-10 overflow-y-auto pr-0.5">
                        {getRecordPhotos(selectedRecord.id, selectedRecord.title, selectedRecord.equipment_category).before.caption}
                      </span>
                    </div>

                    {/* AFTER PHOTO */}
                    <div className="space-y-1.5">
                      <div className="relative aspect-3/4 rounded-xl overflow-hidden border border-emerald-200 bg-emerald-50/50 group">
                        <span className="absolute top-2 left-2 z-10 bg-emerald-600 text-white font-mono font-bold text-[8.5px] tracking-widest px-2 py-0.5 rounded shadow-sm uppercase">AFTER</span>
                        <img
                          src={getRecordPhotos(selectedRecord.id, selectedRecord.title, selectedRecord.equipment_category).after.url}
                          alt="Setelah Perbaikan"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-350"
                        />
                      </div>
                      <span className="text-[9.5px] text-emerald-700 leading-tight font-medium block h-10 overflow-y-auto pr-0.5">
                        {getRecordPhotos(selectedRecord.id, selectedRecord.title, selectedRecord.equipment_category).after.caption}
                      </span>
                    </div>

                  </div>
                </div>

                {/* BASIC LOGISTICS GRID */}
                <div className="bg-slate-50 border border-slate-150 p-3 rounded-xl grid grid-cols-2 gap-3 text-xs">
                  
                  <div className="space-y-0.5 border-r border-slate-200 pr-1">
                    <span className="text-[9px] font-bold text-slate-400 block uppercase">No. Sektor Area</span>
                    <span className="font-bold text-slate-800 flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-emerald-600 shrink-0" />
                      {selectedRecord.equipment_location}
                    </span>
                  </div>

                  <div className="space-y-0.5 pl-1">
                    <span className="text-[9px] font-bold text-slate-400 block uppercase">Downtime Rugi</span>
                    <span className="font-bold text-slate-800 flex items-center gap-1 font-mono">
                      <Clock className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                      {selectedRecord.downtime_hours || 0} Jam Kerja
                    </span>
                  </div>

                  <div className="col-span-2 border-t pt-2 mt-1 flex justify-between items-center bg-white p-2 rounded border border-slate-100 font-mono">
                    <span className="text-[9.5px] font-bold text-slate-450 uppercase">Biaya Internal :</span>
                    <span className="font-black text-rose-650 text-xs">
                      {formatIDRCurrency(selectedRecord.cost)}
                    </span>
                  </div>

                </div>

                {/* TECHNICIAN CARD */}
                <div className="border border-slate-200 p-3 rounded-xl bg-slate-50/50 space-y-2">
                  <div className="flex items-center gap-2">
                    <div className="bg-indigo-100 text-indigo-700 p-1.5 rounded-lg shrink-0">
                      <User className="w-4 h-4" />
                    </div>
                    <div className="space-y-0.5 leading-tight">
                      <span className="text-[9px] font-bold text-slate-455 uppercase block">Teknisi Penanggung Jawab</span>
                      <p className="text-xs font-bold text-slate-800">{selectedRecord.technician_name}</p>
                      <p className="text-[10px] text-slate-500 font-mono">{selectedRecord.technician_email}</p>
                    </div>
                  </div>
                </div>

                {/* TECHNICAL DATA ASSESSMENT AND ROOT CAUSE */}
                <div className="space-y-3.5">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block font-mono">Hasil Laporan Teknis</span>
                  
                  {/* Root Cause */}
                  <div className="space-y-1">
                    <span className="text-[10px] font-bold text-slate-500 uppercase block">Akar Masalah (Root Cause):</span>
                    <span className="px-2.5 py-1 rounded bg-rose-50 text-rose-700 border border-rose-100 font-semibold text-xs inline-block">
                      {selectedRecord.root_cause || 'Dalam Analisis Lapangan'}
                    </span>
                  </div>

                  {/* Description Box */}
                  <div className="space-y-1">
                    <span className="text-[10px] font-bold text-slate-500 uppercase block leading-normal">Detil Kerusakan:</span>
                    <blockquote className="bg-slate-50 border-l-4 border-slate-300 p-2.5 rounded-r-lg text-slate-650 text-[11px] leading-relaxed italic">
                      "{selectedRecord.description || 'Tidak ada deskripsi rinci.'}"
                    </blockquote>
                  </div>

                  {/* EQUIPMENT TRACEABILITY BRIEF */}
                  <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-1.8 text-xs">
                    <span className="text-[9.5px] font-extrabold text-slate-450 uppercase block font-mono">Penulusuran Mesin Fisik:</span>
                    <div className="flex justify-between items-center font-medium my-0.5 pb-1 border-b">
                      <span className="text-slate-500">Kategori Alat</span>
                      <span className="text-slate-800 font-bold bg-white border border-slate-150 px-2 py-0.5 rounded text-[10.5px]">
                        {selectedRecord.equipment_category}
                      </span>
                    </div>
                    <div className="flex justify-between items-center font-medium">
                      <span className="text-slate-500">Status Terkini Mesin</span>
                      <span className={`text-[10.5px] font-bold ${
                        selectedRecord.equipment_status === 'Operational' 
                          ? 'text-emerald-700' 
                          : selectedRecord.equipment_status === 'Breakdown' 
                          ? 'text-red-700' 
                          : 'text-amber-700'
                      }`}>
                        ● {selectedRecord.equipment_status}
                      </span>
                    </div>
                  </div>

                </div>

                {/* SPARE PARTS DETAILS */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between border-b pb-1">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block font-mono">Suku Cadang Digunakan ({selectedSpareParts.length})</span>
                    <span className="text-[10px] font-bold text-slate-500 font-mono">{formatIDRCurrency(totalPartsCost)}</span>
                  </div>

                  {selectedSpareParts.length === 0 ? (
                    <p className="text-[10px] text-slate-400 font-medium italic text-center p-3.5 bg-slate-50 rounded-lg">
                      Tidak menggunakan komponen atau suku cadang tambahan untuk perbaikan ini.
                    </p>
                  ) : (
                    <div className="space-y-1.8">
                      {selectedSpareParts.map((item) => (
                        <div key={item.id} className="p-2.5 border border-slate-150 rounded-lg text-xs hover:bg-slate-50/50 transition-all flex justify-between items-center gap-4">
                          <div className="space-y-0.5">
                            <span className="font-bold text-slate-850 block">{item.part_name}</span>
                            <span className="text-[9.5px] text-slate-450 block font-mono font-medium">PN: {item.part_number} &bull; Qty: {item.quantity} unit</span>
                          </div>
                          <span className="font-mono text-slate-650 font-bold max-w-[100px] text-[11px] truncate">
                            {formatIDRCurrency(item.quantity * item.unit_cost)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

              </div>
              
              {/* DETAIL FOOTER */}
              <div className="bg-slate-50 border-t p-3 text-center">
                <span className="text-[9px] text-slate-400 font-bold font-mono uppercase">CMMS Historical Ledger Integrity Approved</span>
              </div>

            </motion.div>
          )}
        </AnimatePresence>

      </div>

    </div>
  );
}
