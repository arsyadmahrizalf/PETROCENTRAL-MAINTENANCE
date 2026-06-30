/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect } from 'react';
import { 
  ShieldCheck, 
  Plus, 
  Trash2, 
  Edit, 
  Search, 
  AlertTriangle, 
  CheckCircle, 
  Clock, 
  FileSpreadsheet, 
  FileText, 
  Calendar, 
  Building, 
  Hash, 
  Download, 
  X,
  Filter 
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { MockUser } from '../types';
import ExcelJS from 'exceljs';
import { jsPDF } from 'jspdf';

interface ComplianceItem {
  id: string;
  assetName: string;
  certificateNumber: string;
  issuingAuthority: string;
  issueDate: string;
  expiryDate: string;
  category: 'Pressure Vessel' | 'Safety Valve' | 'Boiler' | 'Lifting Equipment' | 'Calibration' | 'Fire Protection' | 'Environmental Permit' | 'Other';
  notes?: string;
}

interface ComplianceLedgerProps {
  currentUser: MockUser;
  onAddLog: (text: string, type: 'success' | 'warn' | 'info') => void;
}

const DEFAULT_COMPLIANCE_ITEMS: ComplianceItem[] = [
  {
    id: 'comp-1',
    assetName: 'Ketel Uap Boiler Utama (Miura LX-200)',
    certificateNumber: 'DEPNAKER-BLR-2024-9104',
    issuingAuthority: 'Disdakertrans Jawa Timur',
    issueDate: '2024-07-20',
    expiryDate: '2026-07-20', // Expiring soon (around 34 days away based on June 2026 current time)
    category: 'Boiler',
    notes: 'Pemeriksaan ketebalan dinding pipa air dan uji hidrostatis berkala'
  },
  {
    id: 'comp-2',
    assetName: 'Katup Pengaman Tekanan Spindle A',
    certificateNumber: 'VALVE-SLFTY-2025-0811',
    issuingAuthority: 'Balai Keselamatan Kerja RI',
    issueDate: '2025-08-11',
    expiryDate: '2026-08-11', // Within 90 days
    category: 'Safety Valve',
    notes: 'Kalibrasi tekanan popping presisi tinggi pada 10.5 bar'
  },
  {
    id: 'comp-3',
    assetName: 'Bejana Tekan LPG Phase II',
    certificateNumber: 'VESSEL-DEP-2023-1102',
    issuingAuthority: 'Kemenaker Republik Indonesia',
    issueDate: '2023-11-02',
    expiryDate: '2025-11-02', // Already Expired!
    category: 'Pressure Vessel',
    notes: 'Butuh re-testing ultrasonik non-destructive testing (NDT)'
  },
  {
    id: 'comp-4',
    assetName: 'Overhead Gantry Crane Assembly (5 Ton)',
    certificateNumber: 'CRN-LIFT-2025-0115',
    issuingAuthority: 'Disnakertrans Gresik',
    issueDate: '2025-01-15',
    expiryDate: '2027-01-15', // Valid
    category: 'Lifting Equipment',
    notes: 'Uji kekuatan beban dinamis dan mekanis tali kawat (wire rope)'
  },
  {
    id: 'comp-5',
    assetName: 'Sensor Temperatur Furnace PT-100',
    certificateNumber: 'CAL-INST-2024-1210',
    issuingAuthority: 'Balai Metrologi Gresik',
    issueDate: '2024-12-10',
    expiryDate: '2026-12-10', // Valid
    category: 'Calibration',
    notes: 'Kalibrasi standar suhu tinggi dengan ketidakpastian ±0.1°C'
  },
  {
    id: 'comp-6',
    assetName: 'Instalasi Sistem Fire Hydrant Gedung A',
    certificateNumber: 'FIRE-HYD-2025-0301',
    issuingAuthority: 'Dinas Pemadam Kebakaran Gresik',
    issueDate: '2025-03-01',
    expiryDate: '2026-03-01', // Expired
    category: 'Fire Protection',
    notes: 'Pengecekan tekanan hisap pompa jockey dan pompa elektrik utama'
  },
  {
    id: 'comp-7',
    assetName: 'Izin Pembuangan Air Limbah Produksi (IPAL)',
    certificateNumber: 'ENV-PERMIT-2024-0925',
    issuingAuthority: 'Kementerian Lingkungan Hidup & Kehutanan',
    issueDate: '2024-09-25',
    expiryDate: '2029-09-25', // Valid
    category: 'Environmental Permit',
    notes: 'Uji BOD, COD, dan konsentrasi padatan tersuspensi bulanan'
  }
];

export default function ComplianceLedger({ currentUser, onAddLog }: ComplianceLedgerProps) {
  const [items, setItems] = useState<ComplianceItem[]>(() => {
    const saved = localStorage.getItem('cmms_compliance_ledger');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) { console.error(e); }
    }
    return DEFAULT_COMPLIANCE_ITEMS;
  });

  // Save changes to localStorage
  useEffect(() => {
    localStorage.setItem('cmms_compliance_ledger', JSON.stringify(items));
  }, [items]);

  // Search & Filter state
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  
  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ComplianceItem | null>(null);

  // Form states
  const [formAssetName, setFormAssetName] = useState('');
  const [formCertNum, setFormCertNum] = useState('');
  const [formAuthority, setFormAuthority] = useState('');
  const [formIssueDate, setFormIssueDate] = useState('');
  const [formExpiryDate, setFormExpiryDate] = useState('');
  const [formCategory, setFormCategory] = useState<ComplianceItem['category']>('Pressure Vessel');
  const [formNotes, setFormNotes] = useState('');

  // Calculate stats
  const dateReference = useMemo(() => new Date('2026-06-16T15:39:47-07:00'), []); // strictly aligning current date

  const getComplianceStatusAndDays = (expiryStr: string) => {
    const expiry = new Date(expiryStr);
    const diffTime = expiry.getTime() - dateReference.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays <= 0) {
      return { status: 'Expired' as const, daysRemaining: diffDays, color: 'text-rose-600 bg-rose-50 border-rose-200' };
    } else if (diffDays <= 30) {
      return { status: 'Expiring Soon' as const, daysRemaining: diffDays, isCritical: true, color: 'text-amber-600 bg-amber-50 border-amber-200' };
    } else if (diffDays <= 90) {
      return { status: 'Expiring Soon' as const, daysRemaining: diffDays, isCritical: false, color: 'text-yellow-600 bg-yellow-50 border-yellow-250' };
    } else {
      return { status: 'Valid' as const, daysRemaining: diffDays, color: 'text-emerald-600 bg-emerald-50 border-emerald-200' };
    }
  };

  const enrichedItems = useMemo(() => {
    return items.map(item => {
      const { status, daysRemaining, color } = getComplianceStatusAndDays(item.expiryDate);
      return {
        ...item,
        status,
        daysRemaining,
        statusColor: color
      };
    });
  }, [items, dateReference]);

  const filteredItems = useMemo(() => {
    return enrichedItems.filter(item => {
      const matchesSearch = item.assetName.toLowerCase().includes(searchTerm.toLowerCase()) || 
                            item.certificateNumber.toLowerCase().includes(searchTerm.toLowerCase()) || 
                            item.issuingAuthority.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesCategory = categoryFilter === 'all' || item.category === categoryFilter;
      const matchesStatus = statusFilter === 'all' || item.status === statusFilter;
      return matchesSearch && matchesCategory && matchesStatus;
    });
  }, [enrichedItems, searchTerm, categoryFilter, statusFilter]);

  // Aggregate stats
  const stats = useMemo(() => {
    let valid = 0;
    let expiringSoon = 0;
    let expired = 0;
    
    enrichedItems.forEach(item => {
      if (item.status === 'Valid') valid++;
      else if (item.status === 'Expiring Soon') expiringSoon++;
      else if (item.status === 'Expired') expired++;
    });

    return { total: enrichedItems.length, valid, expiringSoon, expired };
  }, [enrichedItems]);

  const handleOpenAddModal = () => {
    setEditingItem(null);
    setFormAssetName('');
    setFormCertNum('');
    setFormAuthority('');
    setFormIssueDate('');
    setFormExpiryDate('');
    setFormCategory('Pressure Vessel');
    setFormNotes('');
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (item: ComplianceItem) => {
    setEditingItem(item);
    setFormAssetName(item.assetName);
    setFormCertNum(item.certificateNumber);
    setFormAuthority(item.issuingAuthority);
    setFormIssueDate(item.issueDate);
    setFormExpiryDate(item.expiryDate);
    setFormCategory(item.category);
    setFormNotes(item.notes || '');
    setIsModalOpen(true);
  };

  const handleSaveItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formAssetName || !formCertNum || !formExpiryDate) {
      alert('Nama Aset, Nomor Sertifikat, dan Tanggal Kadaluarsa wajib diisi.');
      return;
    }

    if (editingItem) {
      // Edit
      setItems(prev => prev.map(item => item.id === editingItem.id ? {
        ...item,
        assetName: formAssetName,
        certificateNumber: formCertNum,
        issuingAuthority: formAuthority,
        issueDate: formIssueDate,
        expiryDate: formExpiryDate,
        category: formCategory,
        notes: formNotes
      } : item));
      onAddLog(`Sertifikat kepatuhan diubah: ${formCertNum}`, 'success');
    } else {
      // Add
      const newItem: ComplianceItem = {
        id: `comp-custom-${Date.now()}`,
        assetName: formAssetName,
        certificateNumber: formCertNum,
        issuingAuthority: formAuthority,
        issueDate: formIssueDate,
        expiryDate: formExpiryDate,
        category: formCategory,
        notes: formNotes
      };
      setItems(prev => [newItem, ...prev]);
      onAddLog(`Sertifikat kepatuhan ditambahkan: ${formCertNum}`, 'success');
    }
    setIsModalOpen(false);
  };

  const handleDeleteItem = (id: string, certNum: string) => {
    if (window.confirm(`Apakah Anda yakin ingin menghapus sertifikat kepatuhan "${certNum}"?`)) {
      setItems(prev => prev.filter(item => item.id !== id));
      onAddLog(`Sertifikat kepatuhan dihapus: ${certNum}`, 'warn');
    }
  };

  // Export to Excel
  const handleExportExcel = async () => {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = currentUser.full_name;
    const sheet = workbook.addWorksheet('Kepatuhan Audit Pabrik');
    sheet.views = [{ showGridLines: true }];

    // Headers
    sheet.getCell('A1').value = 'PT. PETROCENTRAL';
    sheet.getCell('A1').font = { name: 'Inter', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
    sheet.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '1E3A8A' } };
    sheet.mergeCells('A1:G1');

    sheet.getCell('A2').value = 'REGISTER KEPATUHAN AUDIT PABRIK (COMPLIANCE LEDGER)';
    sheet.getCell('A2').font = { name: 'Inter', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
    sheet.getCell('A2').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '0F172A' } };
    sheet.mergeCells('A2:G2');

    sheet.getCell('A4').value = 'Waktu Ekspor:';
    sheet.getCell('B4').value = '2026-06-16 15:39 (Timezone GMT-7)';
    sheet.getCell('A5').value = 'Diekspor Oleh:';
    sheet.getCell('B5').value = currentUser.full_name;

    sheet.getRow(7).values = ['Kategori', 'Nama Alat / Sertifikat', 'Nomor Sertifikat', 'Lembaga Penerbit', 'Tanggal Terbit', 'Tanggal Expired', 'Status Kepatuhan'];
    sheet.getRow(7).font = { bold: true };
    sheet.getRow(7).eachCell((cell) => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'F1F5F9' } };
    });

    enrichedItems.forEach((row, i) => {
      const rowNum = i + 8;
      sheet.getRow(rowNum).values = [
        row.category,
        row.assetName,
        row.certificateNumber,
        row.issuingAuthority,
        row.issueDate,
        row.expiryDate,
        row.status
      ];

      // Highlight statuses
      const statusCell = sheet.getCell(`G${rowNum}`);
      if (row.status === 'Expired') {
        statusCell.font = { color: { argb: 'B91C1C' }, bold: true };
      } else if (row.status === 'Expiring Soon') {
        statusCell.font = { color: { argb: 'D97706' }, bold: true };
      } else {
        statusCell.font = { color: { argb: '047857' }, bold: true };
      }
    });

    sheet.columns.forEach(col => { col.width = 25; });

    // Download
    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `PT_Petrocentral_Factory_Compliance_Ledger_${new Date().toISOString().slice(0, 10)}.xlsx`;
    a.click();
    onAddLog('Ekspor Excel Kepatuhan Audit Pabrik berhasil diunduh.', 'success');
  };

  // Export to PDF
  const handleExportPDF = () => {
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    
    // Title
    doc.setFillColor(30, 58, 138); // PT. Petrocentral custom blue
    doc.rect(0, 0, 297, 24, 'F');
    
    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(255, 255, 255);
    doc.text('PT. PETROCENTRAL - COMPLIANCE & LEGAL LEDGER', 14, 10);
    
    doc.setFontSize(9);
    doc.setFont('Helvetica', 'normal');
    doc.text('Gedung Utama PT. Petrocentral Gresik - Keandalan Operasional Pabrik', 14, 15);
    doc.text(`Dicetak Oleh: ${currentUser.full_name}   |   Waktu: 2026-06-16 15:39`, 14, 20);

    // Columns
    doc.setFillColor(241, 245, 249);
    doc.rect(14, 30, 269, 8, 'F');
    
    doc.setFont('Helvetica', 'bold');
    doc.setTextColor(30, 41, 59);
    doc.setFontSize(8.5);
    doc.text('Kategori', 16, 35);
    doc.text('Nama Alat / Deskripsi Izin', 46, 35);
    doc.text('Nomor Sertifikat', 110, 35);
    doc.text('Lembaga Penerbit', 160, 35);
    doc.text('Tgl Terbit', 210, 35);
    doc.text('Tgl Kadaluarsa', 232, 43 / 1.15); // Adjust height layout
    doc.text('Status', 260, 35);

    let startY = 43;
    enrichedItems.forEach((row, i) => {
      if (i % 2 === 0) {
        doc.setFillColor(248, 250, 252);
        doc.rect(14, startY - 4, 269, 8, 'F');
      }

      doc.setFont('Helvetica', 'normal');
      doc.setTextColor(71, 85, 105);
      doc.text(row.category, 16, startY);
      
      doc.setTextColor(30, 41, 59);
      doc.text(row.assetName.substring(0, 42), 46, startY);
      
      doc.setFont('Courier', 'normal');
      doc.text(row.certificateNumber, 110, startY);
      
      doc.setFont('Helvetica', 'normal');
      doc.text(row.issuingAuthority.substring(0, 30), 160, startY);
      
      doc.setFont('Courier', 'normal');
      doc.text(row.issueDate, 210, startY);
      doc.text(row.expiryDate, 232, startY);
      
      doc.setFont('Helvetica', 'bold');
      if (row.status === 'Expired') {
        doc.setTextColor(185, 28, 28);
      } else if (row.status === 'Expiring Soon') {
        doc.setTextColor(217, 119, 6);
      } else {
        doc.setTextColor(4, 120, 87);
      }
      doc.text(row.status, 260, startY);

      startY += 8;
    });

    // Signatures
    startY += 10;
    if (startY < 180) {
      doc.setDrawColor(203, 213, 225);
      doc.line(14, startY, 283, startY);
      
      doc.setFont('Helvetica', 'normal');
      doc.setTextColor(100, 116, 139);
      doc.setFontSize(8);
      doc.text('Disiapkan Oleh / Technician', 25, startY + 5);
      doc.text('Diperiksa Oleh / Supervisor', 115, startY + 5);
      doc.text('Disetujui Oleh / Plant Manager', 215, startY + 5);
      
      doc.setFont('Helvetica', 'bold');
      doc.setTextColor(30, 41, 59);
      doc.text(currentUser.full_name, 25, startY + 22);
      doc.text('Citra Lestari', 115, startY + 22);
      doc.text('Ir. Hendra Wijaya', 215, startY + 22);
    }

    doc.save(`PT_Petrocentral_Compliance_Audit_Ledger_${new Date().toISOString().slice(0, 10)}.pdf`);
    onAddLog('Unduhan PDF Kepatuhan Audit Pabrik berhasil diderivasi.', 'success');
  };

  const isRoleAuditor = currentUser.role === 'Admin' || currentUser.role === 'Supervisor'; // simulation boundary

  return (
    <div className="space-y-6">
      
      {/* HEADER HERO */}
      <div className="bg-gradient-to-r from-slate-900 to-indigo-950 p-6 rounded-2xl border border-slate-750 text-white flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
        <div className="space-y-1.5 flex-1">
          <div className="flex items-center gap-2">
            <span className="bg-indigo-600 border border-indigo-400 text-[10px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded text-white">
              Sertifikasi Statutori & Izin
            </span>
            <span className="bg-slate-850 px-2 py-0.5 text-[10px] font-mono text-slate-300 rounded">
              Reliability Ledger v1.0
            </span>
          </div>
          <h1 className="text-xl font-bold tracking-tight">
            Kepatuhan & Legalitas Audit Pabrik PT. PETROCENTRAL
          </h1>
          <p className="text-xs text-slate-300 max-w-3xl">
            Sistem pengawasan berkala masa tenggang andal untuk sertifikat bejana tekan gas, boil katup pengukur keselamatan, peranti uji kalibrasi, izin lingkungan IPAL, serta alat angkat angkut. Memberikan alert preventif otomatis 90 hari dan 30 hari sebelum kedaluwarsa.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5 shrink-0">
          <button
            onClick={handleExportExcel}
            className="bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold px-3.5 py-2 rounded-xl text-xs flex items-center gap-1.5 transition-all shadow-md active:scale-[0.98] cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" /> Export Excel
          </button>
          <button
            onClick={handleExportPDF}
            className="bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold px-3.5 py-2 rounded-xl text-xs flex items-center gap-1.5 transition-all shadow-md active:scale-[0.98] cursor-pointer"
          >
            <Download className="w-4 h-4" /> Download PDF Report
          </button>
          {isRoleAuditor && (
            <button
              onClick={handleOpenAddModal}
              className="bg-indigo-600 hover:bg-indigo-500 hover:shadow-indigo-600/25 border border-indigo-500 text-white font-black px-4 py-2 rounded-xl text-xs flex items-center gap-2 shadow-lg transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Sertifikat Baru
            </button>
          )}
        </div>
      </div>

      {/* KPI METRICS SHELF */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        
        <div className="bg-white border rounded-2xl p-4 flex items-center justify-between shadow-3xs border-slate-200">
          <div className="space-y-0.5">
            <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider font-mono">Total Sertifikasi</span>
            <span className="text-xl font-bold font-mono text-slate-800 block">{stats.total} Berkas</span>
          </div>
          <div className="p-2.5 bg-slate-50 text-slate-600 rounded-xl">
            <ShieldCheck className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border text-emerald-800 rounded-2xl p-4 flex items-center justify-between shadow-3xs border-slate-250">
          <div className="space-y-0.5">
            <span className="text-[10px] font-black uppercase text-emerald-500 tracking-wider font-mono">Status Aktif (Valid)</span>
            <span className="text-xl font-bold font-mono text-emerald-600 block">{stats.valid} Berkas</span>
          </div>
          <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-xl">
            <CheckCircle className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border text-amber-800 rounded-2xl p-4 flex items-center justify-between shadow-3xs border-slate-200">
          <div className="space-y-0.5">
            <span className="text-[10px] font-black uppercase text-amber-500 tracking-wider font-mono">Hampir Kadaluarsa</span>
            <span className="text-xl font-bold font-mono text-amber-600 block">{stats.expiringSoon} Berkas</span>
          </div>
          <div className="p-2.5 bg-amber-50 text-amber-600 rounded-xl">
            <Clock className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border text-rose-850 rounded-2xl p-4 flex items-center justify-between shadow-3xs border-slate-200">
          <div className="space-y-0.5">
            <span className="text-[10px] font-black uppercase text-rose-400 tracking-wider font-mono">Kadaluarsa (Expired)</span>
            <span className="text-xl font-bold font-mono text-rose-600 block">{stats.expired} Berkas</span>
          </div>
          <div className="p-2.5 bg-rose-50 text-rose-600 rounded-xl">
            <AlertTriangle className="w-5 h-5" />
          </div>
        </div>

      </div>

      {/* FILTER CONTROLS */}
      <div className="bg-white border rounded-2xl p-4 shadow-3xs space-y-3 flex flex-col md:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search className="absolute left-3 top-3.5 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Cari nama aset, nomor sertifikasi, kementerian penerbit..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full text-xs bg-slate-50 border rounded-xl py-3 pl-9 pr-4 focus:outline-none focus:ring-1 focus:ring-indigo-500 focus:bg-white"
          />
        </div>

        <div className="flex gap-2.5 w-full md:w-auto">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-600 shrink-0">
            <Filter className="w-3.5 h-3.5" /> Filter:
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="text-xs bg-slate-50 border rounded-xl px-3 py-2.5 cursor-pointer focus:outline-none"
          >
            <option value="all">Semua Kategori</option>
            <option value="Pressure Vessel">Bejana Tekan</option>
            <option value="Safety Valve">Safety Valve</option>
            <option value="Boiler">Boiler</option>
            <option value="Lifting Equipment">Alat Angkat/Crane</option>
            <option value="Calibration">Uji Kalibrasi</option>
            <option value="Fire Protection">Pemadam Api</option>
            <option value="Environmental Permit">Izin Lingkungan IPAL</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="text-xs bg-slate-50 border rounded-xl px-3 py-2.5 cursor-pointer focus:outline-none"
          >
            <option value="all">Semua Status</option>
            <option value="Valid">✔️ Valid</option>
            <option value="Expiring Soon">⚠️ Hampir Kadaluarsa</option>
            <option value="Expired">❌ Kadaluarsa (Expired)</option>
          </select>
        </div>
      </div>

      {/* ACTIVE WARNINGS ZONE */}
      {enrichedItems.some(i => i.status === 'Expired' || i.daysRemaining <= 90) && (
        <div className="bg-amber-50 border border-amber-250 p-4 rounded-2xl flex items-start gap-3 text-xs leading-relaxed text-amber-900">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5 animate-bounce" />
          <div className="space-y-1">
            <span className="font-extrabold uppercase tracking-wide text-amber-950 block">Pemberitahuan Sistem Keandalan Kepatuhan</span>
            <p>Terdeteksi beberapa sertifikasi statutori wajib yang telah <strong>Kedaluwarsa</strong> atau berada di bawah ambang batas kesiapan <strong>90 hari</strong> audit eksternal. Silakan buat Work Order perawatan preventif atau komunikasikan berkas ke Dinas Metrologi dan Disnaker terkait secepatnya.</p>
          </div>
        </div>
      )}

      {/* COMPLIANCE DATABASE TABLE */}
      <div className="bg-white border rounded-2xl overflow-hidden shadow-3xs leading-relaxed">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 text-[10px] font-black uppercase tracking-wider text-slate-500 border-b border-slate-200">
                <th className="py-3 px-4">Kategori Alat</th>
                <th className="py-3 px-4">Deskripsi Alat / Aset</th>
                <th className="py-3 px-4 text-center">Nomor Sertifikat</th>
                <th className="py-3 px-4">Lembaga Pemegang</th>
                <th className="py-3 px-4">Tgl Terbit</th>
                <th className="py-3 px-4">Tgl Kadaluarsa</th>
                <th className="py-3 px-3 text-center">Tenggat Waktu</th>
                <th className="py-3 px-4 text-center">Status</th>
                {isRoleAuditor && <th className="py-3 px-4 text-right">Opsi</th>}
              </tr>
            </thead>
            <tbody>
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-400 italic">
                    Tidak ditemukan catatan kepatuhan statutori yang sesuai saringan filter Anda.
                  </td>
                </tr>
              ) : (
                filteredItems.map((item) => (
                  <tr key={item.id} className="border-b border-slate-100 hover:bg-slate-50/50">
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded text-[9.5px] font-extrabold uppercase tracking-wide bg-slate-100 border border-slate-200 text-slate-700">
                        {item.category}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-bold text-slate-800 block text-[12.5px]">{item.assetName}</span>
                      {item.notes && <p className="text-[10px] text-slate-500">{item.notes}</p>}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <code className="text-violet-750 font-mono font-semibold bg-violet-50 px-1.5 py-0.5 border border-violet-100 rounded text-[10.5px]">
                        {item.certificateNumber}
                      </code>
                    </td>
                    <td className="py-3 px-4 text-slate-600 font-medium">
                      {item.issuingAuthority}
                    </td>
                    <td className="py-3 px-4 text-slate-550 font-mono">
                      {item.issueDate}
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-slate-800">
                      {item.expiryDate}
                    </td>
                    <td className="py-3 px-3 text-center">
                      {item.daysRemaining <= 0 ? (
                        <span className="font-bold text-rose-600 font-mono">EXPIRED</span>
                      ) : (
                        <span className="font-bold font-mono text-slate-750">{item.daysRemaining} Hari Lagi</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-widest border ${item.statusColor}`}>
                        {item.status}
                      </span>
                    </td>
                    {isRoleAuditor && (
                      <td className="py-3 px-4 text-right">
                        <div className="flex justify-end gap-1.5">
                          <button
                            onClick={() => handleOpenEditModal(item)}
                            className="p-1.5 bg-slate-100 text-slate-600 hover:bg-indigo-50 hover:text-indigo-600 rounded-lg transition-colors cursor-pointer"
                            title="Ubah Rincian"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDeleteItem(item.id, item.certificateNumber)}
                            className="p-1.5 bg-slate-100 text-slate-600 hover:bg-rose-50 hover:text-rose-600 rounded-lg transition-colors cursor-pointer"
                            title="Hapus Sertifikat"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* INPUT / EDIT DIALOG FORM */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4 backdrop-blur-xs">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white border rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden font-sans text-slate-800"
            >
              <div className="p-4.5 bg-indigo-950 text-white flex justify-between items-center">
                <div>
                  <span className="text-[10px] uppercase font-black tracking-widest text-indigo-400">Database Ledger</span>
                  <h3 className="font-bold text-sm tracking-tight">
                    {editingItem ? '✏️ Ubah Sertifikat Kepatuhan' : '➕ Registrasi Sertifikat Statutori Baru'}
                  </h3>
                </div>
                <button
                  onClick={() => setIsModalOpen(false)}
                  className="p-1.5 rounded-lg bg-indigo-900 border border-indigo-850 hover:bg-indigo-800 text-slate-300 transition-all cursor-pointer font-mono font-bold"
                >
                  ×
                </button>
              </div>

              <form onSubmit={handleSaveItem} className="p-5 space-y-4 text-xs leading-relaxed">
                
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wide block">
                    Nama Aset / Alat Deskripsi
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Contoh: Tangki Bejana Tekan Gas Argon"
                    value={formAssetName}
                    onChange={(e) => setFormAssetName(e.target.value)}
                    className="w-full text-xs font-medium bg-slate-50 border rounded-lg py-2 px-3 text-slate-800 focus:outline-none focus:ring-1 focus:ring-indigo-500 focus:bg-white"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wide block">
                      Nomor Sertifikat Kepatuhan
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Contoh: KAN-VESSEL-889-X"
                      value={formCertNum}
                      onChange={(e) => setFormCertNum(e.target.value)}
                      className="w-full text-xs font-mono bg-slate-50 border rounded-lg py-1.8 px-3 text-slate-800 focus:outline-none focus:ring-1 focus:ring-indigo-500 focus:bg-white"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wide block">
                      Kategori Regulasi
                    </label>
                    <select
                      value={formCategory}
                      onChange={(e) => setFormCategory(e.target.value as any)}
                      className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg py-2 px-2.5 text-slate-800 focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
                    >
                      <option value="Pressure Vessel">Bejana Tekan</option>
                      <option value="Safety Valve">Safety Valve</option>
                      <option value="Boiler">Boiler</option>
                      <option value="Lifting Equipment">Alat Angkat/Crane</option>
                      <option value="Calibration">Uji Kalibrasi</option>
                      <option value="Fire Protection">Pemadam Api</option>
                      <option value="Environmental Permit">Izin Lingkungan IPAL</option>
                      <option value="Other">Lain-lain</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wide block">
                      Tanggal Terbit
                    </label>
                    <input
                      type="date"
                      value={formIssueDate}
                      onChange={(e) => setFormIssueDate(e.target.value)}
                      className="w-full text-xs bg-slate-50 border rounded-lg py-1.8 px-2.5 text-slate-800 cursor-pointer text-center"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wide block">
                      Tanggal Kadaluarsa (Expiry)
                    </label>
                    <input
                      type="date"
                      required
                      value={formExpiryDate}
                      onChange={(e) => setFormExpiryDate(e.target.value)}
                      className="w-full text-xs bg-slate-50 border border-rose-250 rounded-lg py-1.8 px-2.5 text-slate-800 cursor-pointer text-center font-bold"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wide block">
                    Instansi / Lembaga Penerbit Sertifikasi
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Contoh: Balai Metrologi Keselamatan Kerja"
                    value={formAuthority}
                    onChange={(e) => setFormAuthority(e.target.value)}
                    className="w-full text-xs bg-slate-50 border rounded-lg py-2 px-3 text-slate-800 focus:outline-none focus:ring-1 focus:ring-indigo-500 focus:bg-white"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wide block">
                    Catatan Tambahan IPAL / Crane / Boiler
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Masukkan rincian tata berkas prapengujian berkala..."
                    value={formNotes}
                    onChange={(e) => setFormNotes(e.target.value)}
                    className="w-full text-xs bg-slate-50 border rounded-lg py-2 px-3 text-slate-800 focus:outline-none focus:ring-1 focus:ring-indigo-500 focus:bg-white"
                  />
                </div>

                <div className="p-3 bg-slate-50 border rounded-xl flex items-center gap-2 text-[10.5px] text-slate-500">
                  <Clock className="w-4.5 h-4.5 text-slate-400 shrink-0" />
                  <span>Suhu referensi status andal otomatis ditentukan lewat tanggal kadaluarsa yang dimasukkan.</span>
                </div>

                <div className="p-4 bg-slate-50 border-t flex justify-end gap-2.5 -mx-5 -mb-5 mt-2 rounded-b-2xl">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="bg-white border text-slate-700 font-bold px-4 py-2 rounded-xl border-slate-200 hover:bg-slate-50 transition-all cursor-pointer"
                  >
                    Batalkan
                  </button>
                  <button
                    type="submit"
                    className="bg-indigo-600 hover:bg-indigo-500 text-white font-black px-5 py-2 rounded-xl shadow-md transition-all cursor-pointer"
                  >
                    Simpan Sertifikat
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
