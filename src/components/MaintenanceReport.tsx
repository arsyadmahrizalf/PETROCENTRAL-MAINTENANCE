/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import { 
  FileSpreadsheet, 
  ChevronRight, 
  Calendar, 
  MapPin, 
  Cpu, 
  User, 
  Layers, 
  Bookmark, 
  ShieldCheck, 
  Clock, 
  ArrowRight,
  TrendingDown, 
  RefreshCw, 
  AlertTriangle, 
  CheckCircle, 
  Search, 
  Download, 
  Lock, 
  FileText, 
  BarChart, 
  History,
  Activity,
  HardDrive,
  Wrench,
  CheckCircle2,
  Inbox
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { MockEquipment, MockMaintenanceRecord, MockSparePartUsed, MockUser, MockOperatingHour } from '../types';
import { exportToExcel } from '../utils/excelExport';

// Import our new active module components
import AuditPdfGenerator from './AuditPdfGenerator';
import ManagementReportDashboard from './ManagementReportDashboard';
import ComplianceLedger from './ComplianceLedger';

interface MaintenanceReportProps {
  currentUser: MockUser;
  records: MockMaintenanceRecord[];
  equipment: MockEquipment[];
  users: MockUser[];
  spareParts: MockSparePartUsed[];
  operatingHours: MockOperatingHour[];
  onAddLog: (text: string, type: 'success' | 'warn' | 'info') => void;
}

type SubTabMode = 'excel' | 'pdf' | 'management' | 'compliance';

export default function MaintenanceReport({
  currentUser,
  records,
  equipment,
  users,
  spareParts,
  operatingHours,
  onAddLog
}: MaintenanceReportProps) {
  // Central tab management state
  const [activeSubTab, setActiveSubTab] = useState<SubTabMode>('excel');

  // Excel state parameters
  const [filterStartDate, setFilterStartDate] = useState('');
  const [filterEndDate, setFilterEndDate] = useState('');
  const [filterCode, setFilterCode] = useState('');
  const [filterName, setFilterName] = useState('');
  const [filterArea, setFilterArea] = useState('all');
  const [filterDept, setFilterDept] = useState('all');
  const [filterTech, setFilterTech] = useState('all');
  const [filterType, setFilterType] = useState('all');
  const [filterSch, setFilterSch] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');

  // Loader states
  const [isExporting, setIsExporting] = useState(false);
  const [exportSuccessMessage, setExportSuccessMessage] = useState<string | null>(null);
  const [exportErrorMessage, setExportErrorMessage] = useState<string | null>(null);

  // Clean filters helper
  const handleResetFilters = () => {
    setFilterStartDate('');
    setFilterEndDate('');
    setFilterCode('');
    setFilterName('');
    setFilterArea('all');
    setFilterDept('all');
    setFilterTech('all');
    setFilterType('all');
    setFilterSch('all');
    setFilterStatus('all');
    onAddLog('Saringan saringan filter dibersihkan secara total.', 'info');
  };

  // Helper formatting for currency
  const formatIDRCurrency = (val: number) => {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0
    }).format(val);
  };

  // Lookups
  const areaOptions = useMemo(() => {
    return Array.from(new Set(equipment.map(e => e.location))).filter(Boolean);
  }, [equipment]);

  const deptOptions = useMemo(() => {
    return Array.from(new Set(equipment.map(e => e.category))).filter(Boolean);
  }, [equipment]);

  // Record Enrichment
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
        technician_name: tech ? tech.full_name : 'External Tech'
      };
    });
  }, [records, equipment, users]);

  // Multi-parameter Filtering
  const filteredRecords = useMemo(() => {
    return enrichedRecords.filter(rec => {
      if (filterStartDate && rec.scheduled_date < filterStartDate) return false;
      if (filterEndDate && rec.scheduled_date > filterEndDate) return false;
      if (filterCode && !rec.equipment_code.toLowerCase().includes(filterCode.toLowerCase())) return false;
      if (filterName && !rec.equipment_name.toLowerCase().includes(filterName.toLowerCase())) return false;
      if (filterArea !== 'all' && rec.equipment_location !== filterArea) return false;
      if (filterDept !== 'all' && rec.equipment_category !== filterDept) return false;
      if (filterTech !== 'all' && rec.technician_id !== filterTech) return false;
      if (filterType !== 'all' && rec.maintenance_type !== filterType) return false;
      
      const isRecordSch = rec.maintenance_type === 'Preventive' || rec.maintenance_type === 'Predictive' ? 'Scheduled' : 'Unscheduled';
      if (filterSch !== 'all' && isRecordSch !== filterSch) return false;

      const statusCheck = rec.approval_status || 'Submitted';
      if (filterStatus !== 'all' && statusCheck !== filterStatus) return false;

      return true;
    });
  }, [enrichedRecords, filterStartDate, filterEndDate, filterCode, filterName, filterArea, filterDept, filterTech, filterType, filterSch, filterStatus]);

  // Excel KPIs Calculation
  const currentKPIs = useMemo(() => {
    const totalRecordsCount = filteredRecords.length;
    const breakdownRecords = filteredRecords.filter(r => r.maintenance_type === 'Breakdown');
    const totalBreakdown = breakdownRecords.length;
    const totalDowntime = filteredRecords.reduce((sum, r) => sum + (r.downtime_hours || 0), 0);
    const averageDowntime = totalRecordsCount > 0 ? totalDowntime / totalRecordsCount : 0;

    const breakdownDowntime = breakdownRecords.reduce((sum, r) => sum + (r.downtime_hours || 0), 0);
    const mttr = totalBreakdown > 0 ? breakdownDowntime / totalBreakdown : 0;

    const totalOperatingHours = equipment.reduce((sum, eq) => {
      const readings = operatingHours.filter(o => o.equipment_id === eq.id);
      if (readings.length === 0) return sum + 2000;
      const latestCumulative = Math.max(...readings.map(r => r.cumulative_hours));
      return sum + latestCumulative;
    }, 0);

    const mtbf = totalBreakdown > 0 
      ? (totalOperatingHours - breakdownDowntime) / totalBreakdown 
      : totalOperatingHours;

    const totalScheduledHoursAllMachines = equipment.length * 30 * 24;
    const availability = totalScheduledHoursAllMachines > 0
      ? Math.max(0, Math.min(100, ((totalScheduledHoursAllMachines - totalDowntime) / totalScheduledHoursAllMachines) * 100))
      : 100;

    const breakdownRatio = totalRecordsCount > 0 
      ? (totalBreakdown / totalRecordsCount) * 100 
      : 0;

    return {
      totalBreakdown,
      totalDowntime,
      averageDowntime,
      mttr,
      mtbf,
      breakdownRatio,
      availability
    };
  }, [filteredRecords, equipment, operatingHours]);

  const isRoleTechnician = currentUser.role === 'Technician';

  // Excel Trigger
  const handleExportClick = async () => {
    if (isRoleTechnician) {
      setExportErrorMessage('Unauthorized: Dokumen perbaikan hanya dapat diekspor oleh Supervisor, Manager atau Admin.');
      onAddLog('Ekspor Excel dibatalkan: Akses teknisi ditolak', 'warn');
      return;
    }

    setIsExporting(true);
    setExportSuccessMessage(null);
    setExportErrorMessage(null);

    const appliedLabelMap: Record<string, string> = {};
    if (filterStartDate) appliedLabelMap['Tgl Awal'] = filterStartDate;
    if (filterEndDate) appliedLabelMap['Tgl Akhir'] = filterEndDate;
    if (filterCode) appliedLabelMap['Kode Mesin'] = filterCode;
    if (filterName) appliedLabelMap['Nama Mesin'] = filterName;
    if (filterArea !== 'all') appliedLabelMap['Area'] = filterArea;
    if (filterDept !== 'all') appliedLabelMap['Departemen'] = filterDept;
    if (filterTech !== 'all') {
      const u = users.find(user => user.id === filterTech);
      appliedLabelMap['Teknisi'] = u ? u.full_name : filterTech;
    }
    if (filterType !== 'all') appliedLabelMap['Sifat Pemeliharaan'] = filterType;
    if (filterSch !== 'all') appliedLabelMap['Penjadwalan'] = filterSch;
    if (filterStatus !== 'all') appliedLabelMap['Approval Status'] = filterStatus;

    try {
      // Format KPIs wrapper
      const exportKPIs = {
        totalBreakdown: currentKPIs.totalBreakdown,
        totalDowntime: currentKPIs.totalDowntime,
        averageDowntime: currentKPIs.averageDowntime,
        mttr: currentKPIs.mttr,
        mtbf: currentKPIs.mtbf,
        breakdownRatio: currentKPIs.breakdownRatio,
        availability: currentKPIs.availability
      };

      // Call common excel export engine
      const downloadFilename = await exportToExcel({
        records: filteredRecords,
        equipment,
        users,
        spareParts,
        kpis: exportKPIs,
        operatorName: currentUser.full_name,
        filtersApplied: appliedLabelMap
      });

      setExportSuccessMessage(`File Excel "${downloadFilename}" berhasil dirakit dan diunduh ke direktori komputer Anda. Memuat ${filteredRecords.length} baris data resmi PT. PETROCENTRAL.`);
      onAddLog(`Sukses ekspor spreadsheet: ${downloadFilename}`, 'success');
    } catch (err: any) {
      setExportErrorMessage(err.message || 'Hambatan sistem yang tidak dikenal terjadi saat memproses format ExcelJS.');
      onAddLog('Gagal ekspor spreadsheet Excel', 'warn');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="space-y-6">

      {/* HORIZONTAL CENTRAL SUB-TAB SWITCHER */}
      <div className="flex border-b border-slate-200 overflow-x-auto scrollbar-none gap-1.5 pb-0.5">
        
        <button
          onClick={() => setActiveSubTab('excel')}
          className={`flex items-center gap-2 px-4.5 py-3 text-xs font-bold shrink-0 transition-all cursor-pointer border-b-2 -mb-px ${
            activeSubTab === 'excel'
              ? 'border-indigo-650 text-indigo-705 font-black'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <FileSpreadsheet className="w-4 h-4" />
          <span>Excel Spreadsheet</span>
        </button>

        <button
          onClick={() => setActiveSubTab('pdf')}
          className={`flex items-center gap-2 px-4.5 py-3 text-xs font-bold shrink-0 transition-all cursor-pointer border-b-2 -mb-px ${
            activeSubTab === 'pdf'
              ? 'border-rose-600 text-rose-650 font-black'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <FileText className="w-4 h-4 text-rose-500" />
          <span>Audit PDF (.pdf)</span>
        </button>

        <button
          onClick={() => setActiveSubTab('management')}
          className={`flex items-center gap-2 px-4.5 py-3 text-xs font-bold shrink-0 transition-all cursor-pointer border-b-2 -mb-px ${
            activeSubTab === 'management'
              ? 'border-indigo-600 text-indigo-950 font-black'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <BarChart className="w-4 h-4 text-indigo-500" />
          <span>Management Report</span>
        </button>

        <button
          onClick={() => setActiveSubTab('compliance')}
          className={`flex items-center gap-2 px-4.5 py-3 text-xs font-bold shrink-0 transition-all cursor-pointer border-b-2 -mb-px ${
            activeSubTab === 'compliance'
              ? 'border-amber-600 text-amber-700 font-black'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <ShieldCheck className="w-4 h-4 text-amber-500" />
          <span>Kepatuhan Audit Pabrik</span>
        </button>

      </div>

      {/* CORE RENDER DECISION TREE */}
      <div className="space-y-6">
        
        {/* PDF AUDIT GENERATOR ROUTE */}
        {activeSubTab === 'pdf' && (
          <AuditPdfGenerator 
            currentUser={currentUser}
            records={records}
            equipment={equipment}
            users={users}
            onAddLog={onAddLog}
          />
        )}

        {/* MANAGEMENT REPORT DASHBOARD ROUTE */}
        {activeSubTab === 'management' && (
          <ManagementReportDashboard 
            currentUser={currentUser}
            records={records}
            equipment={equipment}
            users={users}
            spareParts={spareParts}
            onAddLog={onAddLog}
          />
        )}

        {/* FACTORY COMPLIANCE LEDGER ROUTE */}
        {activeSubTab === 'compliance' && (
          <ComplianceLedger 
            currentUser={currentUser}
            onAddLog={onAddLog}
          />
        )}

        {/* EXCEL SPREADSHEET (ORIGINAL REPORT UI) */}
        {activeSubTab === 'excel' && (
          <div className="space-y-6 animate-fade-in">
            
            {/* HERO PANEL */}
            <div className="bg-gradient-to-r from-indigo-900 to-slate-900 p-6 rounded-2xl border text-white flex flex-col md:flex-row justify-between items-start md:items-center gap-6 border-slate-750">
              <div className="space-y-2 flex-1 font-sans">
                <div className="flex items-center gap-2">
                  <span className="bg-indigo-600 text-white text-[9.5px] font-black uppercase tracking-widest px-2 py-0.5 rounded border border-indigo-400">
                    Excel Export Portal
                  </span>
                  <span className="bg-slate-800 text-[10px] text-slate-300 font-mono px-2 py-0.5 rounded border border-slate-700">
                    Verified Ledger v2.1
                  </span>
                </div>
                <h1 className="text-xl font-bold tracking-tight">
                  Sistem Penyusun Laporan Spreadsheet Pemeliharaan (.xlsx)
                </h1>
                <p className="text-xs text-slate-300 max-w-3xl leading-relaxed">
                  Lakukan saringan rongsok data multi-kriteria untuk merakit file spreadsheet Excel secara instan. Hasil eksternalitas file mencakup jajaran lembar KPI Eksekutif, tren ketersediaan andal, grafik perbandingan, hingga rincian pemakaian suku cadang spare parts.
                </p>
              </div>

              <div className="shrink-0">
                {isRoleTechnician ? (
                  <div className="p-3 bg-slate-800/80 border border-slate-700 rounded-xl max-w-[210px] text-slate-400 text-[10px] leading-normal flex items-start gap-1.5">
                    <Lock className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                    <span>Mode Teknisi Terkunci. Ekspor file spreadsheet hanya diperuntukkan bagi jajaran Pengawas/Admin.</span>
                  </div>
                ) : (
                  <button
                    onClick={handleExportClick}
                    disabled={isExporting}
                    className="bg-emerald-600 hover:bg-emerald-500 hover:shadow-emerald-650/25 border border-emerald-500 text-white font-extrabold px-5 py-3 rounded-xl text-xs flex items-center gap-2 shadow-lg transition-all transform active:scale-95 disabled:opacity-50 disabled:pointer-events-none cursor-pointer uppercase tracking-wider"
                  >
                    {isExporting ? (
                      <>
                        <RefreshCw className="w-4.5 h-4.5 animate-spin" />
                        <span>Mengekspor data...</span>
                      </>
                    ) : (
                      <>
                        <FileSpreadsheet className="w-4.5 h-4.5 text-emerald-400" />
                        <span>Ekspor Laporan Ke Excel</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>

            {/* FEEDBACK STRIPS */}
            <AnimatePresence>
              {exportSuccessMessage && (
                <motion.div
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-850 rounded-xl text-xs flex items-start gap-2.5 shadow-3xs"
                >
                  <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <span className="font-bold text-emerald-900 block">Selesai Memproses Unduhan Report</span>
                    <p>{exportSuccessMessage}</p>
                  </div>
                  <button 
                    onClick={() => setExportSuccessMessage(null)} 
                    className="ml-auto text-emerald-500 hover:text-emerald-800 font-bold font-mono text-sm px-1 cursor-pointer"
                  >
                    ×
                  </button>
                </motion.div>
              )}

              {exportErrorMessage && (
                <motion.div
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="p-4 bg-rose-50 border border-rose-200 text-rose-850 rounded-xl text-xs flex items-start gap-2.5 shadow-3xs"
                >
                  <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <span className="font-bold text-rose-900 block">Ada Rintangan Saat Ekspor spreadsheet</span>
                    <p>{exportErrorMessage}</p>
                  </div>
                  <button 
                    onClick={() => setExportErrorMessage(null)} 
                    className="ml-auto text-rose-500 hover:text-rose-800 font-bold font-mono text-sm px-1 cursor-pointer"
                  >
                    ×
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            {/* 2. ADVANCED CRITERIA FILTERS BOX */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs space-y-4">
              
              <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b pb-3 border-slate-100 gap-3">
                <div className="flex items-center gap-2">
                  <Search className="w-4.5 h-4.5 text-slate-500" />
                  <div>
                    <h2 className="text-xs font-bold text-slate-800 uppercase tracking-widest font-mono">
                      Saringan Penyaringan Laporan Multiparameter
                    </h2>
                    <p className="text-[10px] text-slate-500">Sesuaikan saringan di bawah untuk menyaring data records yang akan diekspor.</p>
                  </div>
                </div>

                <button
                  onClick={handleResetFilters}
                  className="text-[10px] bg-slate-50 border hover:bg-slate-100 text-slate-700 font-extrabold px-3 py-1.8 rounded-lg shadow-3xs transition-all flex items-center justify-center gap-1.5 self-start sm:self-auto cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" /> Bersihkan Semua Filter
                </button>
              </div>

              {/* CONTROLS GRID */}
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
                
                <div className="space-y-1">
                  <label className="text-[10px] font-extrabold text-slate-500 uppercase flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-slate-400" /> Mulai Tanggal
                  </label>
                  <input
                    type="date"
                    value={filterStartDate}
                    onChange={(e) => setFilterStartDate(e.target.value)}
                    className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg py-1.8 px-2.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:bg-white cursor-pointer font-medium"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-extrabold text-slate-500 uppercase flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-slate-400" /> Selesai Tanggal
                  </label>
                  <input
                    type="date"
                    value={filterEndDate}
                    onChange={(e) => setFilterEndDate(e.target.value)}
                    className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg py-1.8 px-2.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:bg-white cursor-pointer font-medium"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-extrabold text-slate-500 uppercase flex items-center gap-1">
                    <Cpu className="w-3.5 h-3.5 text-slate-400" /> Kode Mesin
                  </label>
                  <input
                    type="text"
                    value={filterCode}
                    onChange={(e) => setFilterCode(e.target.value)}
                    placeholder="Contoh: CNC-M101"
                    className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg py-2 px-2.5 text-slate-800 focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-extrabold text-slate-500 uppercase flex items-center gap-1">
                    <Layers className="w-3.5 h-3.5 text-slate-400" /> Nama Mesin
                  </label>
                  <input
                    type="text"
                    value={filterName}
                    onChange={(e) => setFilterName(e.target.value)}
                    placeholder="Contoh: Spindle, Boiler"
                    className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg py-2 px-2.5 text-slate-800 focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-extrabold text-slate-500 uppercase flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" /> Sektor Area
                  </label>
                  <select
                    value={filterArea}
                    onChange={(e) => setFilterArea(e.target.value)}
                    className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg py-2 px-2 text-slate-800 cursor-pointer focus:outline-none"
                  >
                    <option value="all">📍 Semua Area</option>
                    {areaOptions.map((area, i) => (
                      <option key={i} value={area}>{area}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-extrabold text-slate-500 uppercase flex items-center gap-1">
                    <Bookmark className="w-3.5 h-3.5 text-slate-400" /> Dep Kategori
                  </label>
                  <select
                    value={filterDept}
                    onChange={(e) => setFilterDept(e.target.value)}
                    className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg py-2 px-2 text-slate-800 cursor-pointer focus:outline-none"
                  >
                    <option value="all">🏷️ Semua Dep Kategori</option>
                    {deptOptions.map((dept, i) => (
                      <option key={i} value={dept}>{dept}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-extrabold text-slate-500 uppercase flex items-center gap-1">
                    <User className="w-3.5 h-3.5 text-slate-400" /> Teknisi Lapangan
                  </label>
                  <select
                    value={filterTech}
                    onChange={(e) => setFilterTech(e.target.value)}
                    className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg py-2 px-2 text-slate-800 cursor-pointer focus:outline-none"
                  >
                    <option value="all">👤 Semua Anggota Tim</option>
                    {users.map((u) => (
                      <option key={u.id} value={u.id}>{u.full_name} ({u.role})</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-extrabold text-slate-500 uppercase flex items-center gap-1">
                    <Wrench className="w-3.5 h-3.5 text-slate-400" /> Sifat Pemeliharaan
                  </label>
                  <select
                    value={filterType}
                    onChange={(e) => setFilterType(e.target.value)}
                    className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg py-2 px-2 text-slate-800 cursor-pointer focus:outline-none"
                  >
                    <option value="all">🔧 Semua Sifat</option>
                    <option value="Preventive">Preventive (Pencegahan)</option>
                    <option value="Corrective">Corrective (Perbaikan Kecil)</option>
                    <option value="Breakdown">Breakdown (Darurat Produksi)</option>
                    <option value="Predictive">Predictive (Prediktif Alat)</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-extrabold text-slate-500 uppercase flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-slate-400" /> Agenda Waktu
                  </label>
                  <select
                    value={filterSch}
                    onChange={(e) => setFilterSch(e.target.value)}
                    className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg py-2 px-2 text-slate-800 cursor-pointer focus:outline-none"
                  >
                    <option value="all">🗓️ Semua Kategori</option>
                    <option value="Scheduled">Scheduled (Terjadwal Rapi)</option>
                    <option value="Unscheduled">Unscheduled (Kerusakan Spontan)</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-extrabold text-slate-500 uppercase flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-slate-400" /> Status Approval
                  </label>
                  <select
                    value={filterStatus}
                    onChange={(e) => setFilterStatus(e.target.value)}
                    className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg py-2 px-2 text-slate-800 cursor-pointer focus:outline-none"
                  >
                    <option value="all">🗳️ Semua Status</option>
                    <option value="Approved">Approved (Disetujui Supervisor)</option>
                    <option value="Submitted">Submitted (Menunggu Review)</option>
                    <option value="Rejected">Rejected (Butuh Perbaikan Kertas)</option>
                  </select>
                </div>

              </div>

              {/* FILTER COUNT TICKER BAR */}
              <div className="bg-slate-50 border border-slate-200 p-3 rounded-xl flex flex-col sm:flex-row justify-between items-center text-xs text-slate-700 font-mono gap-2 animate-fade-in">
                <span className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 bg-indigo-600 rounded-full animate-pulse shrink-0"></span>
                  <span>Menemukan <strong>{filteredRecords.length}</strong> dari total <strong>{records.length}</strong> lembar data records yang lolos saringan.</span>
                </span>
                <span className="bg-indigo-50 text-indigo-700 text-[10px] font-extrabold px-2.5 py-0.8 rounded font-sans uppercase tracking-wider">
                  Ready to Download
                </span>
              </div>

            </div>

            {/* DYNAMIC METRICS OVERVIEW */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 leading-normal">
              
              <div className="bg-white border rounded-2xl p-4 shadow-3xs flex items-center justify-between border-slate-200">
                <div className="space-y-1">
                  <span className="text-[10px] font-extrabold uppercase text-slate-400 tracking-wider">Filtered Breakdown</span>
                  <span className="text-xl font-bold font-mono text-red-650 block text-rose-600">{currentKPIs.totalBreakdown} Kejadian</span>
                </div>
                <div className="p-2.5 bg-red-50 text-red-650 rounded-xl">
                  <AlertTriangle className="w-5 h-5 text-rose-500" />
                </div>
              </div>

              <div className="bg-white border rounded-2xl p-4 shadow-3xs flex items-center justify-between border-slate-200">
                <div className="space-y-1">
                  <span className="text-[10px] font-extrabold uppercase text-slate-400 tracking-wider">Filtered Downtime</span>
                  <span className="text-xl font-bold font-mono text-amber-650 block text-amber-600">{currentKPIs.totalDowntime.toFixed(1)} Jam</span>
                </div>
                <div className="p-2.5 bg-amber-50 text-amber-650 rounded-xl">
                  <Clock className="w-5 h-5 text-amber-500" />
                </div>
              </div>

              <div className="bg-white border rounded-2xl p-4 shadow-3xs flex items-center justify-between border-slate-200">
                <div className="space-y-1">
                  <span className="text-[10px] font-extrabold uppercase text-slate-400 tracking-wider">Total MTTR</span>
                  <span className="text-xl font-bold font-mono text-orange-600 block text-orange-600">{currentKPIs.mttr.toFixed(1)} Jam</span>
                </div>
                <div className="p-2.5 bg-orange-50 text-orange-600 rounded-xl">
                  <TrendingDown className="w-5 h-5" />
                </div>
              </div>

              <div className="bg-white border rounded-2xl p-4 shadow-3xs flex items-center justify-between border-slate-200">
                <div className="space-y-1">
                  <span className="text-[10px] font-extrabold uppercase text-slate-400 tracking-wider">Availability %</span>
                  <span className="text-xl font-bold font-mono text-emerald-650 block text-emerald-600">{currentKPIs.availability.toFixed(2)}%</span>
                </div>
                <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-xl">
                  <Activity className="w-5 h-5" />
                </div>
              </div>

            </div>

            {/* PREVIEW DATA GRID */}
            <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-3xs space-y-3">
              <div className="flex items-center justify-between border-b pb-2.5 border-slate-100">
                <h3 className="text-xs font-black uppercase text-slate-800 tracking-widest font-mono">
                  Pratinjau Data Laporan Tersegel (Top 5 Rows Preview)
                </h3>
                <span className="text-[9.5px] font-bold text-slate-400">Pola tata letak struktur Excel ledger</span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-600 border-collapse">
                  <thead>
                    <tr className="bg-slate-50 text-[10px] font-extrabold text-slate-500 uppercase tracking-wider border-b">
                      <th className="py-2.5 px-3">WO ID</th>
                      <th className="py-2.5 px-3">Tgl Kerja</th>
                      <th className="py-2.5 px-3">Kode Alat</th>
                      <th className="py-2.5 px-3">Nama Mesin</th>
                      <th className="py-2.5 px-3">Teknisi</th>
                      <th className="py-2.5 px-3">Biaya</th>
                      <th className="py-2.5 px-3 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRecords.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-slate-400 italic">
                          Tidak ada baris data yang lolos dari kriteria pencarian saringan Anda.
                        </td>
                      </tr>
                    ) : (
                      filteredRecords.slice(0, 5).map((row) => (
                        <tr key={row.id} className="border-b hover:bg-slate-50/50">
                          <td className="py-2 px-3 font-mono text-indigo-700 font-bold">{row.id}</td>
                          <td className="py-2 px-3 font-mono text-slate-500">{row.scheduled_date}</td>
                          <td className="py-2 px-3 font-mono text-slate-850 font-bold">{row.equipment_code}</td>
                          <td className="py-2 px-3 font-medium truncate max-w-[150px]">{row.equipment_name}</td>
                          <td className="py-2 px-3 text-slate-500">{row.technician_name}</td>
                          <td className="py-2 px-3 font-mono text-slate-800 font-semibold">{formatIDRCurrency(row.cost)}</td>
                          <td className="py-2 px-3 text-center">
                            <span className={`px-2 py-0.5 rounded text-[9px] font-extrabold uppercase tracking-wide border ${
                              row.approval_status === 'Approved' 
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-100' 
                                : row.approval_status === 'Rejected' 
                                ? 'bg-rose-50 text-rose-700 border-rose-100' 
                                : 'bg-amber-50 text-amber-700 border-amber-100'
                            }`}>
                              {row.approval_status || 'Submitted'}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

          </div>
        )}

      </div>

      {/* 5. PASSIVE SUITE DIRECTORY (QUICK LAUNCHER CARDS) */}
      <div className="space-y-4 pt-4 border-t border-slate-100 font-sans">
        <div>
          <h2 className="text-xs font-black uppercase tracking-widest text-slate-400 flex items-center gap-1.5 font-mono">
            <HardDrive className="w-4 h-4 text-slate-400" />
            Navigasi Cepat Modul Keandalan (CMMS Suite Directory)
          </h2>
          <p className="text-[10px] text-slate-500 leading-normal">Pindah sub-layanan audit secara instan dengan mengeklik kotak modul andal di bawah:</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          
          {/* Card A: Excel */}
          <div 
            onClick={() => setActiveSubTab('excel')}
            className={`p-4 bg-white border rounded-2xl shadow-3xs cursor-pointer transition-all hover:-translate-y-0.5 group flex flex-col justify-between h-42 ${
              activeSubTab === 'excel' ? 'border-indigo-600 bg-indigo-50/5 ring-1 ring-indigo-505 shadow-md' : 'border-slate-200 hover:border-indigo-400'
            }`}
          >
            <div className="space-y-1.5">
              <div className="p-2 bg-emerald-50 border border-emerald-100 text-emerald-600 rounded-lg w-fit">
                <FileSpreadsheet className="w-4 h-4" />
              </div>
              <h4 className="text-xs font-bold text-slate-800 font-sans group-hover:text-indigo-950">
                Excel Spreadsheet (.xlsx)
              </h4>
              <p className="text-[10px] text-slate-500 leading-relaxed">
                Menyaring multi-parameter dan mengekstrak basis data logs pemeliharaan ke spreadsheet Excel.
              </p>
            </div>
            <div className="text-[9.5px] font-bold text-emerald-600 flex items-center gap-1 mt-2 font-mono leading-none">
              <span>🌟 ONLINE (ACTIVE)</span>
            </div>
          </div>

          {/* Card B: PDF */}
          <div 
            onClick={() => setActiveSubTab('pdf')}
            className={`p-4 bg-white border rounded-2xl shadow-3xs cursor-pointer transition-all hover:-translate-y-0.5 group flex flex-col justify-between h-42 ${
              activeSubTab === 'pdf' ? 'border-rose-600 bg-rose-50/5 ring-1 ring-rose-500 shadow-md' : 'border-slate-200 hover:border-rose-450'
            }`}
          >
            <div className="space-y-1.5">
              <div className="p-2 bg-rose-50 border border-rose-100 text-rose-600 rounded-lg w-fit">
                <FileText className="w-4 h-4" />
              </div>
              <h4 className="text-xs font-bold text-slate-800 font-sans group-hover:text-rose-950">
                Dokumen Audit PDF (.pdf)
              </h4>
              <p className="text-[10px] text-slate-500 leading-relaxed">
                Menyusun berkas PDF resmi terenkripsi lengkap tanda tangan persetujuan supervisor untuk inspeksi eksternal.
              </p>
            </div>
            <div className="text-[9.5px] font-bold text-emerald-600 flex items-center gap-1 mt-2 font-mono leading-none">
              <span>🌟 MODULE ACTIVE</span>
            </div>
          </div>

          {/* Card C: Management */}
          <div 
            onClick={() => setActiveSubTab('management')}
            className={`p-4 bg-white border rounded-2xl shadow-3xs cursor-pointer transition-all hover:-translate-y-0.5 group flex flex-col justify-between h-42 ${
              activeSubTab === 'management' ? 'border-indigo-650 bg-indigo-50/5 ring-1 ring-indigo-505 shadow-md' : 'border-slate-200 hover:border-indigo-400'
            }`}
          >
            <div className="space-y-1.5">
              <div className="p-2 bg-indigo-50 border border-indigo-100 text-indigo-600 rounded-lg w-fit">
                <BarChart className="w-4 h-4" />
              </div>
              <h4 className="text-xs font-bold text-slate-800 font-sans group-hover:text-indigo-950">
                Management Report
              </h4>
              <p className="text-[10px] text-slate-500 leading-relaxed">
                Kompilasi otomatis grafis tren biaya pemeliharaan berkala, log downtime kumulatif bulanan direksi.
              </p>
            </div>
            <div className="text-[9.5px] font-bold text-emerald-600 flex items-center gap-1 mt-2 font-mono leading-none">
              <span>🌟 MODULE ACTIVE</span>
            </div>
          </div>

          {/* Card E: Compliance */}
          <div 
            onClick={() => setActiveSubTab('compliance')}
            className={`p-4 bg-white border rounded-2xl shadow-3xs cursor-pointer transition-all hover:-translate-y-0.5 group flex flex-col justify-between h-42 ${
              activeSubTab === 'compliance' ? 'border-amber-600 bg-amber-50/5 ring-1 ring-amber-500 shadow-md' : 'border-slate-200 hover:border-amber-400'
            }`}
          >
            <div className="space-y-1.5">
              <div className="p-2 bg-amber-50 border border-amber-100 text-amber-600 rounded-lg w-fit">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <h4 className="text-xs font-bold text-slate-800 font-sans group-hover:text-indigo-950">
                Kepatuhan Audit Pabrik
              </h4>
              <p className="text-[10px] text-slate-500 leading-relaxed">
                Sertifikasi kesiapan mesin (compliance ledger), melacak kepatuhan sertifikasi boiler bejana tekan.
              </p>
            </div>
            <div className="text-[9.5px] font-bold text-emerald-600 flex items-center gap-1 mt-2 font-mono leading-none">
              <span>🌟 MODULE ACTIVE</span>
            </div>
          </div>

        </div>
      </div>

    </div>
  );
}
