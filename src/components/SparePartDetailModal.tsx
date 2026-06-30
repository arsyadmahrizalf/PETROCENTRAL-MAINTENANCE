/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import { 
  X, 
  Search, 
  Filter, 
  Calendar, 
  FileSpreadsheet, 
  History, 
  TrendingUp, 
  BarChart4, 
  User, 
  ArrowRight, 
  Package, 
  ShieldAlert,
  Download,
  CheckCircle,
  Clock,
  Briefcase
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { SparePart, StockMovement, MockUser, Equipment } from '../types';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  Legend, 
  ResponsiveContainer, 
  PieChart, 
  Pie, 
  Cell 
} from 'recharts';
import ExcelJS from 'exceljs';

interface SparePartDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  sparePart: SparePart;
  stockMovements: StockMovement[];
  currentUser: MockUser;
  equipmentList: Equipment[];
}

const COLORS = ['#4f46e5', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#3b82f6'];

export default function SparePartDetailModal({
  isOpen,
  onClose,
  sparePart,
  stockMovements,
  currentUser,
  equipmentList
}: SparePartDetailModalProps) {
  const [activeTab, setActiveTab] = useState<'history' | 'analytics' | 'timeline'>('history');

  // Search & Filters State
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStartDate, setFilterStartDate] = useState('');
  const [filterEndDate, setFilterEndDate] = useState('');
  const [filterType, setFilterType] = useState('all');
  const [filterEquipment, setFilterEquipment] = useState('all');
  const [filterTechnician, setFilterTechnician] = useState('all');
  const [filterApprovedBy, setFilterApprovedBy] = useState('all');
  const [showFilters, setShowFilters] = useState(false);

  const canExport = currentUser.role === 'Admin' || currentUser.role === 'Supervisor';

  // Format Currency
  const formatIDR = (val: number) => {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0
    }).format(val);
  };

  // Filter movements for this specific spare part
  const partMovements = useMemo(() => {
    return stockMovements.filter(m => m.spare_part_id === sparePart.id);
  }, [stockMovements, sparePart.id]);

  // Dynamic Metrics calculation based on standard local time June 2026
  const metrics = useMemo(() => {
    const totalTransactions = partMovements.length;
    
    // Usage implies quantity_out > 0 (excluding stock reduction as corrections unless designated usage)
    const usageMovements = partMovements.filter(m => m.quantity_out > 0);
    
    // Month usage (June 2026 based on mock system date, which is June 2026)
    const thisMonthUsage = usageMovements
      .filter(m => {
        const d = new Date(m.transaction_date);
        return d.getFullYear() === 2026 && d.getMonth() === 5; // June is month 5
      })
      .reduce((sum, m) => sum + m.quantity_out, 0);

    // Year usage (2026)
    const thisYearUsage = usageMovements
      .filter(m => {
        const d = new Date(m.transaction_date);
        return d.getFullYear() === 2026;
      })
      .reduce((sum, m) => sum + m.quantity_out, 0);

    // Last usage date
    const lastUsageMov = usageMovements.length > 0 
      ? usageMovements.reduce((latest, current) => {
          return new Date(current.transaction_date) > new Date(latest.transaction_date) ? current : latest;
        }, usageMovements[0])
      : null;

    const lastUsageDate = lastUsageMov 
      ? new Date(lastUsageMov.transaction_date).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })
      : 'No Usage Detected';

    return {
      currentStock: sparePart.current_stock,
      thisMonthUsage,
      thisYearUsage,
      totalTransactions,
      lastUsageDate
    };
  }, [partMovements, sparePart.current_stock]);

  // Derived dropdown filter options
  const filterOptions = useMemo(() => {
    const types = Array.from(new Set(partMovements.map(m => m.movement_type)));
    const equipments = Array.from(new Set(partMovements.map(m => m.equipment_name).filter(Boolean)));
    const technicians = Array.from(new Set(partMovements.map(m => m.performed_by).filter(Boolean)));
    const approvers = Array.from(new Set(partMovements.map(m => m.approved_by).filter(Boolean)));

    return { types, equipments, technicians, approvers };
  }, [partMovements]);

  // Apply filters on the movements
  const filteredMovements = useMemo(() => {
    return partMovements.filter(m => {
      // Search Box Match (ID, reference, name, remarks, performed_by, approval details)
      const query = searchQuery.toLowerCase();
      const matchesSearch = 
        (m.remarks || '').toLowerCase().includes(query) ||
        (m.reference_number || '').toLowerCase().includes(query) ||
        (m.maintenance_id || '').toLowerCase().includes(query) ||
        (m.performed_by || '').toLowerCase().includes(query) ||
        (m.equipment_name || '').toLowerCase().includes(query) ||
        (m.approved_by || '').toLowerCase().includes(query);

      // Date Range Match
      let matchesDate = true;
      if (filterStartDate) {
        matchesDate = matchesDate && new Date(m.transaction_date) >= new Date(filterStartDate);
      }
      if (filterEndDate) {
        // add 23:59:59 to capture full end date
        const endLimit = new Date(filterEndDate);
        endLimit.setHours(23, 59, 59, 999);
        matchesDate = matchesDate && new Date(m.transaction_date) <= endLimit;
      }

      const matchesType = filterType !== 'all' ? m.movement_type === filterType : true;
      const matchesEquip = filterEquipment !== 'all' ? m.equipment_name === filterEquipment : true;
      const matchesTech = filterTechnician !== 'all' ? m.performed_by === filterTechnician : true;
      const matchesApproved = filterApprovedBy !== 'all' ? m.approved_by === filterApprovedBy : true;

      return matchesSearch && matchesDate && matchesType && matchesEquip && matchesTech && matchesApproved;
    });
  }, [partMovements, searchQuery, filterStartDate, filterEndDate, filterType, filterEquipment, filterTechnician, filterApprovedBy]);

  // --- CHART DATA GENERATION ---
  const chartData = useMemo(() => {
    // 1. Monthly Consumption Trend (Quantity consumed by Month of 2026)
    const monthlyUsage: { [key: string]: number } = {
      'Jan': 0, 'Feb': 0, 'Mar': 0, 'Apr': 0, 'May': 0, 'Jun': 0,
      'Jul': 0, 'Aug': 0, 'Sep': 0, 'Oct': 0, 'Nov': 0, 'Dec': 0
    };
    partMovements.forEach(m => {
      if (m.quantity_out > 0) {
        const d = new Date(m.transaction_date);
        if (d.getFullYear() === 2026) {
          const monthLabel = d.toLocaleString('en-US', { month: 'short' });
          if (monthlyUsage[monthLabel] !== undefined) {
            monthlyUsage[monthLabel] += m.quantity_out;
          }
        }
      }
    });
    const monthlyTrend = Object.keys(monthlyUsage).map(month => ({
      name: month,
      Consumed: monthlyUsage[month]
    })).slice(0, 6); // Just show first 6 months (Jan-Jun) for dense display

    // 2. Consumption by Equipment name
    const equipUsage: { [key: string]: number } = {};
    partMovements.forEach(m => {
      if (m.quantity_out > 0 && m.equipment_name) {
        equipUsage[m.equipment_name] = (equipUsage[m.equipment_name] || 0) + m.quantity_out;
      }
    });
    const byEquipment = Object.keys(equipUsage).map(eq => ({
      name: eq,
      value: equipUsage[eq]
    })).sort((a, b) => b.value - a.value).slice(0, 5); // top 5

    // 3. Consumption by Department
    const deptUsage: { [key: string]: number } = {};
    partMovements.forEach(m => {
      if (m.quantity_out > 0) {
        // resolve departments from associated equipment lookup
        let dept = 'Operational / Adjustments';
        if (m.equipment_id) {
          const matchedEquip = equipmentList.find(e => e.id === m.equipment_id);
          if (matchedEquip && matchedEquip.department) {
            dept = matchedEquip.department;
          }
        } else if (m.equipment_name) {
          // fallback search of equipment by name
          const matchedEquip = equipmentList.find(e => e.name === m.equipment_name);
          if (matchedEquip && matchedEquip.department) {
            dept = matchedEquip.department;
          }
        }
        deptUsage[dept] = (deptUsage[dept] || 0) + m.quantity_out;
      }
    });
    const byDepartment = Object.keys(deptUsage).map(dept => ({
      name: dept,
      value: deptUsage[dept]
    }));

    // 4. Top Technicians using this spare part
    const techUsage: { [key: string]: number } = {};
    partMovements.forEach(m => {
      if (m.quantity_out > 0 && m.performed_by) {
        techUsage[m.performed_by] = (techUsage[m.performed_by] || 0) + m.quantity_out;
      }
    });
    const topTechnicians = Object.keys(techUsage).map(tech => ({
      name: tech,
      Consumed: techUsage[tech]
    })).sort((a, b) => b.Consumed - a.Consumed).slice(0, 5);

    return { monthlyTrend, byEquipment, byDepartment, topTechnicians };
  }, [partMovements, equipmentList]);

  // ExcelJS Spreadsheet Exporter
  const handleExportToExcel = async () => {
    if (!canExport) {
      alert('Anda tidak memiliki izin ekspor data history!');
      return;
    }

    try {
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('Usage History');

      // Add branding header rows
      worksheet.addRow([]);
      const companyTitle = worksheet.addRow(['PT. PETROCENTRAL - SPARE PART TRANSACTION AUDIT LOG']);
      companyTitle.getCell(1).font = { name: 'Arial', size: 14, bold: true, color: { argb: 'FFFFFFF' } };
      
      const partDetailRow = worksheet.addRow([`Material Suku Cadang: ${sparePart.code} - ${sparePart.name}   |   Current Stock: ${sparePart.current_stock} ${sparePart.unit_of_measure}`]);
      partDetailRow.getCell(1).font = { name: 'Arial', size: 10, italic: true };
      
      worksheet.addRow([`Ekspor Tanggal: ${new Date().toLocaleString('id-ID')}   |   Diunduh Oleh: ${currentUser.full_name} (${currentUser.role})`]);
      worksheet.addRow([]); // Blank spacer

      // Column configurations
      worksheet.columns = [
        { header: 'No.', key: 'index', width: 6 },
        { header: 'Transaction Date & Time', key: 'dateTime', width: 22 },
        { header: 'Transaction Type', key: 'type', width: 22 },
        { header: 'Reference ID', key: 'refNum', width: 18 },
        { header: 'Equipment Name', key: 'equip', width: 25 },
        { header: 'Work Order Number', key: 'woNum', width: 18 },
        { header: 'Maintenance ID', key: 'maintId', width: 18 },
        { header: 'Quantity Used', key: 'qtyOut', width: 14 },
        { header: 'Unit of Measure', key: 'uom', width: 14 },
        { header: 'Previous Stock', key: 'prevStock', width: 14 },
        { header: 'Remaining Stock', key: 'remStock', width: 14 },
        { header: 'Requested By', key: 'reqBy', width: 18 },
        { header: 'Approved By', key: 'appBy', width: 18 },
        { header: 'Remarks / Notes', key: 'remarks', width: 35 }
      ];

      // Format header row
      const headerRow = worksheet.getRow(6);
      headerRow.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
      headerRow.eachCell((cell) => {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FF4F46E5' } // Indigo color for stylish headers
        };
        cell.border = {
          top: { style: 'thin' },
          bottom: { style: 'medium' },
          left: { style: 'thin' },
          right: { style: 'thin' }
        };
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
      });
      headerRow.height = 25;

      // Add Data entries
      filteredMovements.forEach((m, idx) => {
        const prevStock = m.previous_stock !== undefined ? m.previous_stock : m.balance + m.quantity_out - m.quantity_in;
        const row = worksheet.addRow({
          index: idx + 1,
          dateTime: new Date(m.transaction_date).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }),
          type: m.movement_type,
          refNum: m.reference_number || '-',
          equip: m.equipment_name || '-',
          woNum: m.work_order_number || m.maintenance_id || '-',
          maintId: m.maintenance_id || '-',
          qtyOut: m.quantity_out > 0 ? m.quantity_out : '-',
          uom: m.unit_of_measure || sparePart.unit_of_measure,
          prevStock: prevStock,
          remStock: m.balance,
          reqBy: m.requested_by || m.performed_by || '-',
          appBy: m.approved_by || m.performed_by || '-',
          remarks: m.remarks || '-'
        });

        // thin borders for all cells
        row.eachCell((cell) => {
          cell.border = {
            top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
          };
          cell.alignment = { vertical: 'middle' };
        });

        row.getCell('index').alignment = { horizontal: 'center' };
        row.getCell('qtyOut').alignment = { horizontal: 'center' };
        row.getCell('uom').alignment = { horizontal: 'center' };
        row.getCell('prevStock').alignment = { horizontal: 'center' };
        row.getCell('remStock').alignment = { horizontal: 'center' };
        row.getCell('woNum').alignment = { horizontal: 'center' };
        row.getCell('maintId').alignment = { horizontal: 'center' };
        
        row.height = 20;
      });

      // Write layout buffer download
      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = window.URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;

      // PT_PETROCENTRAL_SparePart_History_[SparePartCode]__YYYYMMDD.xlsx
      const today = new Date();
      const yyyy = today.getFullYear();
      const mm = String(today.getMonth() + 1).padStart(2, '0');
      const dd = String(today.getDate()).padStart(2, '0');
      const formattedDate = `${yyyy}${mm}${dd}`;
      const codeCleaned = sparePart.code.replace(/[^a-zA-Z0-9]/g, '');

      anchor.download = `PT_PETROCENTRAL_SparePart_History_${codeCleaned}_${formattedDate}.xlsx`;
      anchor.click();
      window.URL.revokeObjectURL(url);
    } catch (e) {
      console.error(e);
      alert('Gagal mengekspor berkas Excel. Laporkan kesalahan ke bagian administrasi.');
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4 z-50 overflow-y-auto selection:bg-indigo-500 selection:text-white">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="bg-white border rounded-3xl max-w-6xl w-full shadow-2xl overflow-hidden flex flex-col my-4 max-h-[95vh]"
        id="spare-part-detail-drawer"
      >
        
        {/* MODAL HEADER */}
        <div className="bg-slate-900 text-white p-5 flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-indigo-600/25 rounded-xl border border-indigo-500/20 text-indigo-400">
              <Package className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono bg-indigo-950 text-indigo-400 border border-indigo-900 font-extrabold text-[10px] px-2 py-0.5 rounded-md">
                  {sparePart.code}
                </span>
                <span className="text-[10px] font-bold text-slate-400 tracking-wider uppercase font-mono">
                  KATALOG MATERIAL CMMS
                </span>
              </div>
              <h3 className="font-black text-base text-slate-100 tracking-tight mt-0.5">{sparePart.name}</h3>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 hover:bg-slate-850 border border-slate-800 rounded-xl text-slate-400 hover:text-white transition-all cursor-pointer active:scale-95"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </div>

        {/* METRICS DASHBOARD STRIP */}
        <div className="bg-slate-50 border-b p-4 grid grid-cols-2 md:grid-cols-5 gap-3.5 text-xs font-sans">
          
          <div className="bg-white border rounded-2xl p-3 flex flex-col justify-between shadow-3xs">
            <span className="text-[9px] uppercase font-bold text-slate-400 tracking-wide">Fisik Sedia (Stock)</span>
            <span className="text-lg font-black text-slate-800 tracking-tight mt-1">
              {metrics.currentStock} <span className="text-2xs font-normal text-slate-400">{sparePart.unit_of_measure}</span>
            </span>
          </div>

          <div className="bg-white border rounded-2xl p-3 flex flex-col justify-between shadow-3xs">
            <span className="text-[9px] uppercase font-bold text-slate-400 tracking-wide">Pemakaian Bulan Ini</span>
            <span className="text-lg font-black text-indigo-600 tracking-tight mt-1">
              -{metrics.thisMonthUsage} <span className="text-2xs font-normal text-slate-400">{sparePart.unit_of_measure}</span>
            </span>
          </div>

          <div className="bg-white border rounded-2xl p-3 flex flex-col justify-between shadow-3xs">
            <span className="text-[9px] uppercase font-bold text-slate-400 tracking-wide">Pemakaian Tahun Ini</span>
            <span className="text-lg font-black text-rose-600 tracking-tight mt-1">
              -{metrics.thisYearUsage} <span className="text-2xs font-normal text-slate-400">{sparePart.unit_of_measure}</span>
            </span>
          </div>

          <div className="bg-white border rounded-2xl p-3 flex flex-col justify-between shadow-3xs">
            <span className="text-[9px] uppercase font-bold text-slate-400 tracking-wide">Volume Transaksi</span>
            <span className="text-lg font-black text-slate-700 tracking-tight mt-1">
              {metrics.totalTransactions} Msg
            </span>
          </div>

          <div className="bg-white border rounded-2xl p-3 flex flex-col justify-between shadow-3xs col-span-2 md:col-span-1">
            <span className="text-[9px] uppercase font-bold text-slate-400 tracking-wide">Pemakaian Terakhir</span>
            <span className="text-2xs font-bold text-slate-600 tracking-tight mt-2.5 truncate" title={metrics.lastUsageDate}>
              {metrics.lastUsageDate}
            </span>
          </div>

        </div>

        {/* TABS SELECTOR & ACTION BUTTONS */}
        <div className="border-b px-5 py-3 flex flex-col sm:flex-row items-center justify-between gap-4 bg-white">
          <div className="flex gap-2 p-1 bg-slate-100 rounded-xl text-xs font-bold font-sans">
            <button
              onClick={() => setActiveTab('history')}
              className={`px-4 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'history' 
                  ? 'bg-slate-900 text-white shadow-xs' 
                  : 'text-slate-600 hover:bg-slate-200'
              }`}
            >
              <History className="w-4 h-4" />
              <span>Usage History Log</span>
            </button>
            <button
              onClick={() => setActiveTab('timeline')}
              className={`px-4 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'timeline' 
                  ? 'bg-slate-900 text-white shadow-xs' 
                  : 'text-slate-600 hover:bg-slate-200'
              }`}
            >
              <Clock className="w-4 h-4" />
              <span>Usage Timeline</span>
            </button>
            <button
              onClick={() => setActiveTab('analytics')}
              className={`px-4 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'analytics' 
                  ? 'bg-slate-900 text-white shadow-xs' 
                  : 'text-slate-600 hover:bg-slate-200'
              }`}
            >
              <TrendingUp className="w-4 h-4" />
              <span>Consumption Analytics</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowFilters(!showFilters)}
              className={`flex items-center justify-center gap-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-1.5 px-3 border border-slate-205 rounded-xl text-xs active:scale-95 transition-all cursor-pointer font-sans ${
                showFilters ? 'bg-indigo-50 border-indigo-200 text-indigo-700' : ''
              }`}
            >
              <Filter className="w-3.5 h-3.5" />
              <span>Filter Log</span>
            </button>

            {canExport && (
              <button
                onClick={handleExportToExcel}
                className="flex items-center justify-center gap-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-1.5 px-3.5 rounded-xl text-xs shadow-3xs active:scale-95 transition-all cursor-pointer font-sans"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Excel</span>
              </button>
            )}
          </div>
        </div>

        {/* DETAILS DRAWER BODY - FLOW SCROLL */}
        <div className="flex-1 overflow-y-auto bg-slate-50/50 p-5 p-y-4">
          
          {/* SEARCH & FILTERS POPDOWN PANEL */}
          <AnimatePresence>
            {(showFilters || searchQuery) && (
              <motion.div 
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="bg-white border rounded-2xl p-4 mb-4 grid grid-cols-1 md:grid-cols-4 gap-3.5 text-2xs font-sans shadow-sm overflow-hidden"
              >
                {/* Search Bar */}
                <div className="col-span-1 md:col-span-4 flex items-center gap-2 border-b pb-3">
                  <Search className="w-4 h-4 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search query notes, references, technician names, or equipment models..."
                    className="w-full bg-transparent focus:outline-none text-xs text-slate-800"
                  />
                  {searchQuery && (
                    <button onClick={() => setSearchQuery('')} className="p-0.5 hover:bg-slate-100 rounded">
                      <X className="w-3.5 h-3.5 text-slate-400" />
                    </button>
                  )}
                </div>

                {/* Date range picker */}
                <div className="space-y-1">
                  <label className="text-[9px] uppercase font-bold text-slate-400">Dari Tanggal (Start Date)</label>
                  <input
                    type="date"
                    value={filterStartDate}
                    onChange={(e) => setFilterStartDate(e.target.value)}
                    className="w-full text-2xs px-2.5 py-1.5 bg-slate-50 border rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[9px] uppercase font-bold text-slate-400">Sampai Tanggal (End Date)</label>
                  <input
                    type="date"
                    value={filterEndDate}
                    onChange={(e) => setFilterEndDate(e.target.value)}
                    className="w-full text-2xs px-2.5 py-1.5 bg-slate-50 border rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>

                {/* Dropdown controls */}
                <div className="space-y-1">
                  <label className="text-[9px] uppercase font-bold text-slate-400">Transaction Type</label>
                  <select
                    value={filterType}
                    onChange={(e) => setFilterType(e.target.value)}
                    className="w-full text-2xs px-2.5 py-1.5 bg-slate-50 border rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 text-slate-700"
                  >
                    <option value="all">Semua Tipe</option>
                    {filterOptions.types.map((t, i) => (
                      <option key={i} value={t}>{t}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[9px] uppercase font-bold text-slate-400">Peralatan (Equipment)</label>
                  <select
                    value={filterEquipment}
                    onChange={(e) => setFilterEquipment(e.target.value)}
                    className="w-full text-2xs px-2.5 py-1.5 bg-slate-50 border rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 text-slate-700"
                  >
                    <option value="all">Semua Mesin</option>
                    {filterOptions.equipments.map((eq, i) => (
                      <option key={i} value={eq}>{eq}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[9px] uppercase font-bold text-slate-400">Technician (Requested By)</label>
                  <select
                    value={filterTechnician}
                    onChange={(e) => setFilterTechnician(e.target.value)}
                    className="w-full text-2xs px-2.5 py-1.5 bg-slate-50 border rounded-lg focus:outline-none"
                  >
                    <option value="all">Semua Teknisi</option>
                    {filterOptions.technicians.map((t, i) => (
                      <option key={i} value={t}>{t}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[9px] uppercase font-bold text-slate-400">Approved By</label>
                  <select
                    value={filterApprovedBy}
                    onChange={(e) => setFilterApprovedBy(e.target.value)}
                    className="w-full text-2xs px-2.5 py-1.5 bg-slate-50 border rounded-lg focus:outline-none"
                  >
                    <option value="all">Semua Approver</option>
                    {filterOptions.approvers.map((app, i) => (
                      <option key={i} value={app}>{app}</option>
                    ))}
                  </select>
                </div>

                {/* Reset Filters Shortcut */}
                <div className="col-span-1 md:col-span-4 flex justify-end gap-2 pt-2 border-t text-[10px]">
                  <button 
                    onClick={() => {
                      setSearchQuery('');
                      setFilterStartDate('');
                      setFilterEndDate('');
                      setFilterType('all');
                      setFilterEquipment('all');
                      setFilterTechnician('all');
                      setFilterApprovedBy('all');
                    }}
                    className="px-3 py-1 bg-slate-100 hover:bg-slate-200 border rounded-lg text-slate-600 font-bold active:scale-95 transition-all text-2xs cursor-pointer"
                  >
                    Clear Filter
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* TAB CONTENT - USAGE HISTORY LOG */}
          {activeTab === 'history' && (
            <div className="bg-white border rounded-2xl overflow-hidden shadow-3xs flex flex-col">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[10.5px] font-sans">
                  <thead>
                    <tr className="bg-slate-50 border-b text-[9px] font-bold text-slate-400 uppercase tracking-wider">
                      <th className="py-2.5 px-3">Date & Time</th>
                      <th className="py-2.5 px-3">Transaction Type</th>
                      <th className="py-2.5 px-3">Ref ID</th>
                      <th className="py-2.5 px-3">Equipment Destination</th>
                      <th className="py-2.5 px-3">Work Order / Mo</th>
                      <th className="py-2.5 px-3 text-center">Qty Consumed</th>
                      <th className="py-2.5 px-3 text-center">Stock Flow</th>
                      <th className="py-2.5 px-3">Auth Stakeholders</th>
                      <th className="py-2.5 px-3">Remarks / Description</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredMovements.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="py-12 text-center text-slate-400 italic">
                          <ShieldAlert className="w-6 h-6 mx-auto text-amber-500 mb-1.5 shrink-0" />
                          <p className="font-bold">Tidak didapati jejak transaksi pemakaian.</p>
                          <p className="text-[9.5px]">Sejarah mutasi bersih saring atau part belum memiliki catatan keluar-masuk.</p>
                        </td>
                      </tr>
                    ) : (
                      filteredMovements.map((m) => {
                        // Badge color styles
                        let badgeStyle = 'bg-slate-100 text-slate-700 border-slate-200';
                        if (m.movement_type === 'Maintenance Usage') badgeStyle = 'bg-blue-50 text-blue-700 border-blue-200';
                        else if (m.movement_type === 'Work Order Usage') badgeStyle = 'bg-pink-50 text-pink-700 border-pink-200';
                        else if (m.movement_type === 'Manual Stock Adjustment') badgeStyle = 'bg-amber-50 text-amber-700 border-amber-200';
                        else if (m.movement_type === 'Initial Stock Entry' || m.movement_type === 'Initial Stock') badgeStyle = 'bg-emerald-50 text-emerald-700 border-emerald-200';
                        else if (m.movement_type === 'Stock Correction') badgeStyle = 'bg-red-50 text-red-700 border-red-200';
                        else if (m.movement_type === 'Stock Return') badgeStyle = 'bg-purple-50 text-purple-700 border-purple-200';
                        else if (m.movement_type === 'Stock Addition') badgeStyle = 'bg-teal-50 text-teal-700 border-teal-200';
                        else if (m.movement_type === 'Inventory Audit Adjustment') badgeStyle = 'bg-orange-50 text-orange-700 border-orange-200';

                        const prevStock = m.previous_stock !== undefined ? m.previous_stock : m.balance + m.quantity_out - m.quantity_in;

                        return (
                          <tr key={m.id} className="border-b border-slate-100 hover:bg-slate-50/50 transition-colors">
                            {/* Time */}
                            <td className="py-3 px-3 font-mono text-slate-500 whitespace-nowrap">
                              {new Date(m.transaction_date).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}
                            </td>

                            {/* Type */}
                            <td className="py-3 px-3">
                              <span className={`inline-block px-2 py-0.5 rounded-md text-[9px] font-black uppercase border leading-none tracking-wide ${badgeStyle}`}>
                                {m.movement_type}
                              </span>
                            </td>

                            {/* Ref */}
                            <td className="py-3 px-3 font-mono font-bold text-slate-700">
                              {m.reference_number || m.id.substring(0, 8).toUpperCase()}
                            </td>

                            {/* Equipment */}
                            <td className="py-3 px-3">
                              {m.equipment_name ? (
                                <div className="font-semibold text-slate-800">
                                  {m.equipment_name}
                                </div>
                              ) : (
                                <span className="text-slate-400 italic">No Equipment Bound</span>
                              )}
                            </td>

                            {/* Work order / maint */}
                            <td className="py-3 px-3 font-mono font-bold whitespace-nowrap">
                              {m.work_order_number || m.maintenance_id ? (
                                <span className="text-indigo-600 font-bold bg-indigo-50 border border-indigo-150 px-1.5 py-0.5 rounded">
                                  {m.work_order_number || m.maintenance_id}
                                </span>
                              ) : (
                                <span className="text-slate-400 font-normal italic">-</span>
                              )}
                            </td>

                            {/* Qty Out */}
                            <td className="py-3 px-3 text-center">
                              {m.quantity_out > 0 ? (
                                <span className="text-rose-600 font-extrabold font-mono bg-rose-50 px-1.5 py-0.5 rounded border border-rose-100 text-xs">
                                  -{m.quantity_out}
                                </span>
                              ) : m.quantity_in > 0 ? (
                                <span className="text-emerald-600 font-extrabold font-mono bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-100 text-xs">
                                  +{m.quantity_in}
                                </span>
                              ) : (
                                <span className="text-slate-400 font-mono">0</span>
                              )}
                              <span className="text-[9.5px] font-medium text-slate-400 ml-1 block">{m.unit_of_measure || sparePart.unit_of_measure}</span>
                            </td>

                            {/* Prev -> Remaining */}
                            <td className="py-3 px-3 text-center whitespace-nowrap">
                              <span className="font-mono text-slate-500 font-semibold">{prevStock}</span>
                              <ArrowRight className="w-3 h-3 inline-block mx-1 text-slate-400" />
                              <span className="font-mono bg-slate-900 text-amber-400 font-black px-1.5 py-0.5 rounded-md text-2xs leading-none">
                                {m.balance}
                              </span>
                            </td>

                            {/* Requested & Approved */}
                            <td className="py-3 px-3 whitespace-nowrap">
                              <div className="text-slate-700">Req: <strong>{m.requested_by || m.performed_by}</strong></div>
                              <div className="text-[9.5px] text-slate-450 mt-0.5">App: <strong className="text-slate-600">{m.approved_by || m.performed_by}</strong></div>
                            </td>

                            {/* Remarks */}
                            <td className="py-3 px-3 font-medium text-slate-600 leading-snug">
                              {m.remarks || '-'}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Immutable Security Notice Footer */}
              <div className="bg-slate-50 border-t px-4 py-2.5 flex items-center gap-2 text-[9px] text-slate-500 font-medium">
                <ShieldAlert className="w-4 h-4 text-slate-400 minimize-shrink" />
                <span className="font-mono uppercase tracking-wider text-slate-450">⚠️ CMMS IMMUTABILITY GUARANTEE:</span>
                <span>Sejarah transaksi material ini dilindungi oleh modul ledger enkripsi audit (RLS). Tidak ada user, Supervisor, maupun Administrator yang dapat merevisi atau menghapus log pergerakan. Suku cadang mutlak traceable.</span>
              </div>
            </div>
          )}

          {/* TAB CONTENT - USAGE TIMELINE */}
          {activeTab === 'timeline' && (
            <div className="bg-white border rounded-2xl p-6 shadow-3xs text-xs font-sans">
              <h4 className="font-extrabold uppercase text-slate-800 tracking-wider mb-5 flex items-center gap-1.5">
                <Clock className="w-4.5 h-4.5 text-indigo-600 shrink-0" />
                Daftar Kronologi Pemakaian Suku Cadang (Supply Chain Movement Timeline)
              </h4>

              {filteredMovements.filter(m => m.quantity_out > 0).length === 0 ? (
                <div className="py-12 text-center text-slate-400 italic">
                  <Package className="w-7 h-7 mx-auto text-slate-300 mb-2" />
                  Belum ada transaksi pemakaian (debit out) dari material ini untuk memvisualisasikan garis waktu.
                </div>
              ) : (
                <div className="relative pl-6 border-l border-slate-200 space-y-6 max-w-4xl">
                  {filteredMovements.filter(m => m.quantity_out > 0).map((m, idx) => {
                    const prevStock = m.previous_stock !== undefined ? m.previous_stock : m.balance + m.quantity_out;
                    const dateFormatted = new Date(m.transaction_date).toLocaleString('id-ID', { dateStyle: 'long', timeStyle: 'short' });
                    
                    return (
                      <div key={m.id} className="relative group">
                        
                        {/* Bullet tracker */}
                        <div className="absolute -left-9.5 top-1 w-6 h-6 rounded-full bg-indigo-50 border-2 border-indigo-600 flex items-center justify-center text-indigo-600 group-hover:bg-indigo-600 group-hover:text-white transition-all text-[9px] font-mono leading-none font-bold">
                          {idx + 1}
                        </div>

                        {/* Timeline Node Body */}
                        <div className="bg-slate-50/50 hover:bg-slate-50 border border-slate-200/60 rounded-2xl p-4.5 space-y-3.5 transition-all shadow-3xs">
                          {/* Date and type */}
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-dashed pb-2.5">
                            <span className="font-mono text-slate-500 font-bold flex items-center gap-1">
                              <Calendar className="w-3.5 h-3.5" /> {dateFormatted}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[8.5px] font-black uppercase font-mono tracking-wider border border-indigo-200">
                              {m.movement_type}
                            </span>
                          </div>

                          {/* Horizontal Timeline Steps wrapper */}
                          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 products-container text-xs">
                            
                            {/* Step 1: Work Order completed */}
                            <div className="space-y-1 bg-white p-2.5 rounded-xl border">
                              <span className="text-[8.5px] font-black uppercase tracking-wider text-slate-400 block font-mono">1. Trigger Events</span>
                              <p className="font-bold text-slate-800 flex items-center gap-1">
                                <Briefcase className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                                {m.work_order_number || m.maintenance_id ? `WO ${m.work_order_number || m.maintenance_id}` : 'Manual Entry'}
                              </p>
                              <span className="text-[10px] text-slate-450 block truncate" title={m.remarks}>
                                {m.remarks || 'Standard Operation'}
                              </span>
                            </div>

                            {/* Step 2: Destination machine */}
                            <div className="space-y-1 bg-white p-2.5 rounded-xl border">
                              <span className="text-[8.5px] font-black uppercase tracking-wider text-slate-400 block font-mono">2. Assembly Target</span>
                              <p className="font-bold text-slate-800 truncate" title={m.equipment_name || 'Stock Room Floor'}>
                                {m.equipment_name || 'Stock Room Floor'}
                              </p>
                              <span className="text-[9.5px] text-slate-450 font-medium block">
                                Destination Host Asset
                              </span>
                            </div>

                            {/* Step 3: Part Consumed */}
                            <div className="space-y-1 bg-white p-2.5 rounded-xl border">
                              <span className="text-[8.5px] font-black uppercase tracking-wider text-slate-400 block font-mono">3. Parts Dispatched</span>
                              <p className="font-bold text-rose-600 flex items-center gap-1 text-xs">
                                <Package className="w-3.5 h-3.5 shrink-0" />
                                -{m.quantity_out} {m.unit_of_measure || sparePart.unit_of_measure}
                              </p>
                              <span className="text-[9.5px] text-slate-450 block truncate" title={sparePart.name}>
                                {sparePart.name}
                              </span>
                            </div>

                            {/* Step 4: Auditor validation & stock reduction */}
                            <div className="space-y-1 bg-slate-900 p-2.5 rounded-xl border border-slate-950 text-slate-100">
                              <span className="text-[8.5px] font-black uppercase tracking-wider text-slate-500 block font-mono">4. Stock Updated</span>
                              <div className="flex items-center gap-1.5 font-bold font-mono text-[11px] text-slate-200">
                                <span>{prevStock}</span>
                                <ArrowRight className="w-3 h-3 text-slate-500" />
                                <span className="text-yellow-400 font-extrabold font-mono">{m.balance}</span>
                              </div>
                              <span className="text-[9.5px] text-slate-400 block truncate">
                                By: {m.approved_by || m.performed_by}
                              </span>
                            </div>

                          </div>
                        </div>

                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB CONTENT - CONSUMPTION ANALYTICS */}
          {activeTab === 'analytics' && (
            <div className="space-y-5">
              
              {/* Grid 2 Charts */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                
                {/* 1. Monthly Consumption Trend */}
                <div className="bg-white border rounded-2xl p-4 shadow-3xs flex flex-col justify-between font-sans">
                  <div className="mb-4">
                    <h5 className="font-extrabold uppercase text-[10.5px] text-slate-500 tracking-wider">
                      Monthly Consumption Trend (2026)
                    </h5>
                    <p className="text-[10px] text-slate-400 mt-1 leading-none">Jumlah ketersediaan material yang dikonsumsi per bulan.</p>
                  </div>
                  <div className="h-60 w-full text-2xs">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={chartData.monthlyTrend}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                        <XAxis dataKey="name" stroke="#94a3b8" fontSize={9.5} />
                        <YAxis stroke="#94a3b8" fontSize={9.5} precision={0} />
                        <Tooltip />
                        <Legend wrapperStyle={{ fontSize: '9.5px' }} />
                        <Bar dataKey="Consumed" fill="#4f46e5" radius={[4, 4, 0, 0]} name={`Total ${sparePart.unit_of_measure} Consumed`} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* 2. Consumption by Equipment */}
                <div className="bg-white border rounded-2xl p-4 shadow-3xs flex flex-col justify-between font-sans">
                  <div className="mb-4">
                    <h5 className="font-extrabold uppercase text-[10.5px] text-slate-500 tracking-wider">
                      Equipment Consumption Density
                    </h5>
                    <p className="text-[10px] text-slate-400 mt-1 leading-none">Distribusi konsumsi suku cadang berdasarkan alat produksi pabrik.</p>
                  </div>
                  <div className="h-60 w-full text-2xs flex items-center justify-center">
                    {chartData.byEquipment.length === 0 ? (
                      <span className="text-slate-400 italic">No Bound Equipment Usage Records</span>
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={chartData.byEquipment}
                            cx="50%"
                            cy="50%"
                            innerRadius={45}
                            outerRadius={80}
                            paddingAngle={4}
                            dataKey="value"
                            nameKey="name"
                            label={({ name, percent }) => `${name.substring(0, 10)}... (${(percent * 100).toFixed(0)}%)`}
                          >
                            {chartData.byEquipment.map((entry, index) => (
                              <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                            ))}
                          </Pie>
                          <Tooltip />
                        </PieChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                </div>

                {/* 3. Consumption by Department */}
                <div className="bg-white border rounded-2xl p-4 shadow-3xs flex flex-col justify-between font-sans">
                  <div className="mb-4">
                    <h5 className="font-extrabold uppercase text-[10.5px] text-slate-500 tracking-wider">
                      Consumption Share by Department
                    </h5>
                    <p className="text-[10px] text-slate-400 mt-1 leading-none">Intensitas debit material berdasarkan area divisi atau departemen.</p>
                  </div>
                  <div className="h-60 w-full text-2xs flex items-center justify-center">
                    {chartData.byDepartment.length === 0 ? (
                      <span className="text-slate-400 italic">No department data to present</span>
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={chartData.byDepartment}
                            cx="50%"
                            cy="50%"
                            outerRadius={85}
                            paddingAngle={3}
                            dataKey="value"
                            nameKey="name"
                            label={({ name, value }) => `${name}: ${value} ${sparePart.unit_of_measure}`}
                          >
                            {chartData.byDepartment.map((entry, index) => (
                              <Cell key={`cell-${index}`} fill={COLORS[(index + 2) % COLORS.length]} />
                            ))}
                          </Pie>
                          <Tooltip />
                        </PieChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                </div>

                {/* 4. Top Technicians using this spare part */}
                <div className="bg-white border rounded-2xl p-4 shadow-3xs flex flex-col justify-between font-sans">
                  <div className="mb-4">
                    <h5 className="font-extrabold uppercase text-[10.5px] text-slate-500 tracking-wider">
                      Top Core Technicians Using This Material
                    </h5>
                    <p className="text-[10px] text-slate-400 mt-1 leading-none">Teknisi garis depan yang paling sering mengonsumsi part ini.</p>
                  </div>
                  <div className="h-60 w-full text-2xs">
                    {chartData.topTechnicians.length === 0 ? (
                      <div className="h-full flex items-center justify-center text-slate-400 italic">Belum ada historical konsumsi oleh teknisi</div>
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={chartData.topTechnicians} layout="vertical">
                          <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
                          <XAxis type="number" stroke="#94a3b8" fontSize={9.5} />
                          <YAxis dataKey="name" type="category" stroke="#94a3b8" fontSize={9.5} width={80} />
                          <Tooltip />
                          <Bar dataKey="Consumed" fill="#06b6d4" radius={[0, 4, 4, 0]} name={`Total Consumed (${sparePart.unit_of_measure})`} />
                        </BarChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                </div>

              </div>

            </div>
          )}

        </div>

        {/* DETAILS MODAL FOOTER */}
        <div className="bg-slate-900 border-t border-slate-800 p-4 flex items-center justify-between text-white text-2xs font-sans">
          <div className="flex items-center gap-1.5 opacity-75 font-mono">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0"></span>
            <span>SYSTEM AUDIT ON-LINE</span>
          </div>
          <button
            onClick={onClose}
            className="bg-slate-800 hover:bg-slate-700 font-bold px-4 py-1.5 rounded-xl border border-slate-750 transition-all cursor-pointer active:scale-95 text-xs text-slate-200"
          >
            Tutup Windows
          </button>
        </div>

      </motion.div>
    </div>
  );
}
