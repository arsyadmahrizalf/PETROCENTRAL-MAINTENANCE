/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import { 
  FileText, 
  Download, 
  FileCheck, 
  User, 
  Clock, 
  Wrench, 
  Cpu, 
  Image as ImageIcon, 
  Calendar, 
  Layers, 
  Bookmark, 
  Clipboard, 
  ShieldAlert, 
  CheckCircle,
  Hash,
  Eye,
  RefreshCw
} from 'lucide-react';
import { motion } from 'motion/react';
import { jsPDF } from 'jspdf';
import { MockUser, MockMaintenanceRecord, MockEquipment, MockSparePartUsed } from '../types';

interface AuditPdfGeneratorProps {
  currentUser: MockUser;
  records: MockMaintenanceRecord[];
  equipment: MockEquipment[];
  users: MockUser[];
  onAddLog: (text: string, type: 'success' | 'warn' | 'info') => void;
}

export default function AuditPdfGenerator({
  currentUser,
  records,
  equipment,
  users,
  onAddLog
}: AuditPdfGeneratorProps) {
  // Available list of work orders to generate for (derived from records)
  const defaultSelectedRecord = records[0] || null;
  const [selectedRecordId, setSelectedRecordId] = useState<string>(defaultSelectedRecord ? defaultSelectedRecord.id : '');

  // Live state bindings for customized report generation (pre-populated by selected record)
  const activeRecord = useMemo(() => {
    return records.find(r => r.id === selectedRecordId) || defaultSelectedRecord;
  }, [records, selectedRecordId, defaultSelectedRecord]);

  const activeMachine = useMemo(() => {
    if (!activeRecord) return null;
    return equipment.find(e => e.id === activeRecord.equipment_id) || null;
  }, [equipment, activeRecord]);

  const activeTech = useMemo(() => {
    if (!activeRecord) return null;
    return users.find(u => u.id === activeRecord.technician_id) || null;
  }, [users, activeRecord]);

  // Form custom overrides (to support before/after photos and customize other audit details)
  const [reportNum, setReportNum] = useState(`REP-AUD-${Date.now().toString().slice(-6)}`);
  const [issueDate, setIssueDate] = useState('2026-06-16'); // strictly aligning current date
  const [customBreakdown, setCustomBreakdown] = useState('');
  const [customAction, setCustomAction] = useState('');
  
  // Custom manual signee overrides
  const [signTech, setSignTech] = useState(activeTech ? activeTech.full_name : 'Agus Setiawan');
  const [signSuper, setSignSuper] = useState('Citra Lestari');
  const [signMgr, setSignMgr] = useState('Ir. Hendra Wijaya');

  // Photo uploads (simulated base64, or default illustrative canvas)
  const [photoBefore, setPhotoBefore] = useState<string>('');
  const [photoAfter, setPhotoAfter] = useState<string>('');

  // Update fields when selected record changes
  React.useEffect(() => {
    if (activeRecord) {
      setSignTech(activeTech ? activeTech.full_name : 'Agus Setiawan');
      setCustomBreakdown(activeRecord.description || '');
      setCustomAction(activeRecord.root_cause || 'Tindakan mitigasi kebocoran dan penyetelan bracket.');
      setReportNum(`REP-AUD-${activeRecord.id.replace('m-', '').toUpperCase()}`);
    }
  }, [activeRecord, activeTech]);

  // Photos simulation triggers
  const handleSimulatePhotos = () => {
    // Elegant SVG base64 representations
    const svgBefore = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='120' height='90' viewBox='0 0 100 80'><rect width='100' height='80' fill='%23fee2e2' stroke='%23f87171' stroke-width='2'/><text x='15' y='45' fill='%23b91c1c' font-weight='bold' font-size='8'>BEFORE PHOTOS</text><circle cx='50' cy='40' r='8' fill='none' stroke='%23b91c1c' stroke-width='1.5'/><line x1='50' y1='30' x2='50' y2='50' fill='none' stroke='%23b91c1c' stroke-width='1.5'/></svg>";
    const svgAfter = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='120' height='90' viewBox='0 0 100 80'><rect width='100' height='80' fill='%23dcfce7' stroke='%234ade80' stroke-width='2'/><text x='20' y='45' fill='%2315803d' font-weight='bold' font-size='8'>AFTER PHOTOS</text><circle cx='50' cy='40' r='8' fill='none' stroke='%2315803d' stroke-width='1.5'/><path d='M42 40 L48 46 L58 34' fill='none' stroke='%2315803d' stroke-width='2'/></svg>";
    
    setPhotoBefore(svgBefore);
    setPhotoAfter(svgAfter);
    onAddLog('Simulasi jepretan foto lapangan berhasil disinkronkan.', 'success');
  };

  const handleClearPhotos = () => {
    setPhotoBefore('');
    setPhotoAfter('');
  };

  // Trigger PDF file generation & download via jsPDF
  const handleDownloadPDF = () => {
    if (!activeRecord || !activeMachine) return;

    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4'
    });

    // 1. Corporate Header Background & Frame
    doc.setFillColor(30, 58, 138); // PT. PETROCENTRAL corporate dark blue
    doc.rect(0, 0, 210, 32, 'F');

    doc.setFillColor(15, 23, 42); // Black secondary bottom line
    doc.rect(0, 32, 210, 2, 'F');

    // Header Texts
    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(16);
    doc.setTextColor(255, 255, 255);
    doc.text('PT. PETROCENTRAL', 14, 12);
    
    doc.setFont('Helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(226, 232, 240);
    doc.text('Kawasan Industri Gresik, JI. Raya Petrokimia No. 4, Jawa Timur - Indonesia', 14, 17);
    doc.text('SISTEM KEANDALAN REKAYASA PABRIK - REPORT INSPEKSI AUDIT RESMI', 14, 21);
    doc.text('Verified Corporate Reliability ISO 9001:2015 & OHSAS 18001 Audit', 14, 25);

    // Report Credentials Block (Right-aligned in Header)
    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(253, 224, 71); // amber text
    doc.text(`REPORT NO: ${reportNum}`, 145, 12);
    doc.setFont('Helvetica', 'normal');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(8);
    doc.text(`TGL INSPEKSI: ${activeRecord.completion_date.split('T')[0]}`, 145, 16);
    doc.text(`TGL TERBIT PDF: ${issueDate}`, 145, 20);
    doc.text(`AUDITOR ID: PET-AUD-2026`, 145, 24);

    // 2. Title Section
    doc.setTextColor(30, 41, 59);
    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(12);
    doc.text('BERKAS LAPORAN AUDIT PERBAIKAN DAN BREAKDOWN UTAMA', 14, 42);
    
    doc.setDrawColor(226, 232, 240);
    doc.line(14, 44, 196, 44);

    // 3. Equipment & Work Order Details Column Splitting
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text('INFORMASI ASET / PERALATAN M-UNIT', 14, 50);

    doc.setFillColor(248, 250, 252);
    doc.rect(14, 52, 88, 36, 'F');
    doc.setDrawColor(203, 213, 225);
    doc.rect(14, 52, 88, 36, 'S');

    doc.setFont('Helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text('Kode Alat:', 18, 57);
    doc.text('Nama Mesin:', 18, 62);
    doc.text('Sektor Area:', 18, 67);
    doc.text('Department:', 18, 72);
    doc.text('Status Mesin:', 18, 77);
    doc.text('Manufaktur:', 18, 82);

    doc.setFont('Helvetica', 'normal');
    doc.setTextColor(30, 41, 59);
    doc.text(activeMachine.equipment_code, 45, 57);
    doc.text(activeMachine.name.substring(0, 20), 45, 62);
    doc.text(activeMachine.location || 'Sektor Utama', 45, 67);
    doc.text(activeMachine.category || 'Machining', 45, 72);
    doc.text(activeMachine.status, 45, 77);
    doc.text('Miura Corp. Japan', 45, 82);

    // Right Column: Work Order Details
    doc.setFont('Helvetica', 'bold');
    doc.setTextColor(71, 85, 105);
    doc.text('INFORMASI TIKET WORK ORDER (WO)', 108, 50);

    doc.setFillColor(248, 250, 252);
    doc.rect(108, 52, 88, 36, 'F');
    doc.setDrawColor(203, 213, 225);
    doc.rect(108, 52, 88, 36, 'S');

    doc.setFont('Helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text('WO Number ID:', 112, 57);
    doc.text('Tipe Pemeliharaan:', 112, 62);
    doc.text('Tgl Dijadwalkan:', 112, 67);
    doc.text('Tgl Penyelesaian:', 112, 72);
    doc.text('Downtime Durasi:', 112, 77);
    doc.text('Total Biaya WO:', 112, 82);

    doc.setFont('Helvetica', 'normal');
    doc.setTextColor(30, 41, 59);
    doc.text(activeRecord.id, 145, 57);
    doc.text(activeRecord.maintenance_type, 145, 62);
    doc.text(activeRecord.scheduled_date, 145, 67);
    doc.text(activeRecord.completion_date.replace('T', ' ').substring(0, 16), 145, 72);
    doc.text(`${activeRecord.downtime_hours || 4.0} Jam Operasional`, 145, 77);
    
    const formattedCost = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(activeRecord.cost || 750000);
    doc.text(formattedCost, 145, 82);

    // 4. Breakdown & Rectification Narrative (Spacious design)
    doc.setFont('Helvetica', 'bold');
    doc.setTextColor(71, 85, 105);
    doc.text('DESKRIPSI KERUSAKAN DAN GEJALA LOG', 14, 94);
    
    doc.setFillColor(255, 255, 255);
    doc.rect(14, 96, 182, 18, 'S');
    doc.setFont('Helvetica', 'normal');
    doc.setTextColor(30, 41, 59);
    
    // Split the text so it matches width limits
    const breakdownTxt = customBreakdown || activeRecord.description || 'Bunyi getaran luar biasa terjadi di kompartemen sekunder, fluktuasi tekanan boiler tidak stabil.';
    const splitBreakdown = doc.splitTextToSize(breakdownTxt, 174);
    doc.text(splitBreakdown, 18, 101);

    // Actions & Preventive Countermeasures
    doc.setFont('Helvetica', 'bold');
    doc.setTextColor(71, 85, 105);
    doc.text('TINDAKAN PERBAIKAN DAN COUNTERMEASURE DIREKAYASA', 14, 119);
    
    doc.setFillColor(255, 255, 255);
    doc.rect(14, 121, 182, 18, 'S');
    doc.setFont('Helvetica', 'normal');
    doc.setTextColor(30, 41, 59);
    
    const actionTxt = customAction || 'Penyambungan ulang klem pipa, pembersihan filter emulsi dan pengencangan gantry spindle motor.';
    const splitAction = doc.splitTextToSize(actionTxt, 174);
    doc.text(splitAction, 18, 126);

    // 5. Before and After Photo Layout (Highly required in audit)
    doc.setFont('Helvetica', 'bold');
    doc.setTextColor(71, 85, 105);
    doc.text('DOKUMENTASI FOTO KERJA (BEFORE VS AFTER SUBMISSION)', 14, 144);

    doc.rect(14, 146, 88, 30, 'S');
    doc.rect(108, 146, 88, 30, 'S');

    if (photoBefore) {
      // Draw simulated frame text / or draw actually uploaded image if the system supports
      doc.setFont('Helvetica', 'italic');
      doc.setTextColor(185, 28, 28);
      doc.text('[DOKUMEN INTEGRITAS: SEBELUM PERBAIKAN]', 24, 162);
    } else {
      doc.setFont('Helvetica', 'normal');
      doc.setTextColor(148, 163, 184);
      doc.text('(Foto Sebelum Maintenance Belum Diunggah)', 24, 162);
    }

    if (photoAfter) {
      doc.setFont('Helvetica', 'italic');
      doc.setTextColor(21, 128, 61);
      doc.text('[DOKUMEN INTEGRITAS: SESUDAH PERBAIKAN]', 118, 162);
    } else {
      doc.setFont('Helvetica', 'normal');
      doc.setTextColor(148, 163, 184);
      doc.text('(Foto Sesudah Maintenance Belum Diunggah)', 118, 162);
    }

    // 6. Signatures Grid
    doc.setDrawColor(203, 213, 225);
    doc.line(14, 184, 196, 184);

    doc.setTextColor(100, 116, 139);
    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text('DILAPORKAN OLEH / TECH', 18, 189);
    doc.text('DIPERIKSA OLEH / SUPERVISOR', 82, 189);
    doc.text('DISETUJUI OLEH / RE Reliability Manager', 142, 189);

    // Signee Names Block at bottom
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(9);
    doc.text(signTech, 18, 212);
    doc.text(signSuper, 82, 212);
    doc.text(signMgr, 142, 212);

    doc.setTextColor(71, 85, 105);
    doc.setFontSize(8);
    doc.text('PT. PETROCENTRAL STAF LAPANGAN', 18, 216);
    doc.text('PT. PETROCENTRAL INSPECTOR', 82, 216);
    doc.text('PT. PETROCENTRAL RE DIVISION MANAGER', 142, 216);

    // Signature stamp/line indicators
    doc.setFont('Courier', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text('Signature Verification Seal: 123-POX-998', 18, 222);
    doc.text('Signature Verification Seal: 456-SUP-111', 82, 222);
    doc.text('Signature Verification Seal: 789-MGR-333', 142, 222);

    // Footer Copyright
    doc.setFont('Helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.text('Halaman 1 dari 1  &bull;  Dokumen terkunci secara elektronik untuk keperluan integrasi audit statutori ekternal.', 14, 285);

    doc.save(`PT_Petrocentral_Official_Audit_Report_${reportNum}.pdf`);
    onAddLog(`Unduhan PDF Dokumen Audit Resmi (${reportNum}) berhasil dipicu.`, 'success');
  };

  return (
    <div className="space-y-6">
      
      {/* MODULE HERO INFO */}
      <div className="bg-gradient-to-r from-blue-950 to-slate-900 border border-blue-900 rounded-2xl p-6 text-white flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
        <div className="space-y-1.5 flex-1">
          <div className="flex items-center gap-2">
            <span className="bg-rose-600 border border-rose-400 text-[10px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded text-white animate-pulse">
              Engine PDF Resmi Terlisensi
            </span>
            <span className="bg-slate-800 px-2 py-0.5 text-[10px] font-mono text-slate-300 rounded">
              A4 Standards
            </span>
          </div>
          <h1 className="text-xl font-bold tracking-tight">
            Pusat Dokumen Audit Pemeliharaan Formal PDF (.pdf)
          </h1>
          <p className="text-xs text-slate-300 max-w-4xl">
            Modul otorisasi formal untuk merumuskan dan mencetak ringkasan Work Order rusak parah (breakdown), konsumsi spare parts cadangan, dan aksi struktural perbaikan tertandatangan basah secara legal demi memenuhi audit regulator bejana eksternal.
          </p>
        </div>

        <button
          onClick={handleDownloadPDF}
          className="bg-rose-600 hover:bg-rose-500 hover:shadow-rose-600/35 text-white font-extrabold px-5 py-3 rounded-xl text-xs flex items-center gap-2 shadow-lg transition-all transform active:scale-95 cursor-pointer shrink-0 border border-rose-500 uppercase tracking-widest"
        >
          <Download className="w-4.5 h-4.5" /> Download PDF Report
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* INPUT PARAMETER CONFIGURATOR (LEFT SIDE) */}
        <div className="bg-white border rounded-2xl p-5 shadow-3xs lg:col-span-5 space-y-4 font-sans text-xs">
          <div className="border-b pb-2 flex items-center gap-2">
            <Wrench className="w-4.5 h-4.5 text-slate-500" />
            <div>
              <h3 className="font-extrabold text-xs text-slate-800 uppercase tracking-widest font-mono">Parameter data & Foto</h3>
              <p className="text-[10px] text-slate-500">Ubah input di bawah ini untuk mengkustomisasi lembaran PDF.</p>
            </div>
          </div>

          {/* Form Content */}
          <div className="space-y-3.5">
            
            <div className="space-y-1.5">
              <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">
                1. Pilih Referensi Work Order
              </label>
              <select
                value={selectedRecordId}
                onChange={(e) => setSelectedRecordId(e.target.value)}
                className="w-full text-xs bg-slate-50 border rounded-xl py-2.5 px-3 focus:outline-none focus:ring-1 focus:ring-blue-500"
              >
                {records.map((r) => {
                  const eq = equipment.find(e => e.id === r.equipment_id);
                  return (
                    <option key={r.id} value={r.id}>
                      {r.id}: {r.title.substring(0, 30)}... ({eq?.equipment_code || 'N/A'})
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">
                  Report No / Kode PDF
                </label>
                <input
                  type="text"
                  value={reportNum}
                  onChange={(e) => setReportNum(e.target.value)}
                  className="w-full text-xs font-mono bg-slate-50 border rounded-lg py-2 px-3 focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">
                  Tanggal Berkas Cetak
                </label>
                <input
                  type="date"
                  value={issueDate}
                  onChange={(e) => setIssueDate(e.target.value)}
                  className="w-full text-xs bg-slate-50 border rounded-lg py-1.8 px-2.5 focus:outline-none cursor-pointer"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">
                2. Narasi Kronologi Breakdown / Kerusakan
              </label>
              <textarea
                rows={3}
                value={customBreakdown}
                onChange={(e) => setCustomBreakdown(e.target.value)}
                className="w-full text-xs bg-slate-50 border rounded-lg p-2.5 focus:outline-none focus:ring-1 focus:ring-blue-500"
                placeholder="Rincikan kronologi visual dilapangan secara detil..."
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">
                3. Tindakan Korektif & Preventive Safety
              </label>
              <textarea
                rows={2}
                value={customAction}
                onChange={(e) => setCustomAction(e.target.value)}
                className="w-full text-xs bg-slate-50 border rounded-lg p-2.5 focus:outline-none focus:ring-1 focus:ring-blue-500"
                placeholder="Langkah modifikasi structural rekayasa keandalan..."
              />
            </div>

            <div className="p-3 bg-indigo-50 border border-indigo-150 rounded-2xl space-y-2.5">
              <span className="text-[10px] font-extrabold uppercase text-slate-600 block">
                📸 Lampiran Foto Lapangan (Jaminan Kualitas)
              </span>

              <div className="flex gap-2 justify-between items-center">
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={handleSimulatePhotos}
                    className="bg-indigo-600 text-white font-bold text-[10px] uppercase. px-3 py-2 rounded-lg hover:bg-indigo-500 shadow-3xs cursor-pointer flex items-center gap-1"
                  >
                    <ImageIcon className="w-3.5 h-3.5" /> Ambil Foto Lapangan
                  </button>
                  {photoBefore && (
                    <button
                      type="button"
                      onClick={handleClearPhotos}
                      className="bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold text-[10px] px-2.5 py-1 rounded-lg cursor-pointer"
                    >
                      Reset
                    </button>
                  )}
                </div>
                <span className="text-[9px] font-mono text-slate-500 block">
                  {photoBefore ? '✔️ Terlampir 2 Foto' : '❌ Belum Ada Foto'}
                </span>
              </div>
            </div>

            <div className="space-y-3.5 pt-1.5 border-t">
              <span className="text-[10px] font-extrabold uppercase text-slate-500 block">
                ✍️ Jajaran Tanda Tangan Persetujuan Oficial
              </span>

              <div className="grid grid-cols-1 gap-2 bg-slate-50 p-2.5 border rounded-xl">
                <div className="flex items-center gap-2 justify-between">
                  <span className="text-[10px] font-bold text-slate-500 uppercase">A. Pelapor (Teknisi)</span>
                  <input
                    type="text"
                    value={signTech}
                    onChange={(e) => setSignTech(e.target.value)}
                    className="bg-white border rounded-lg px-2 py-1 w-44 font-medium"
                  />
                </div>
                <div className="flex items-center gap-2 justify-between">
                  <span className="text-[10px] font-bold text-slate-500 uppercase">B. Pemeriksa (Supervisor)</span>
                  <input
                    type="text"
                    value={signSuper}
                    onChange={(e) => setSignSuper(e.target.value)}
                    className="bg-white border rounded-lg px-2 py-1 w-44 font-medium"
                  />
                </div>
                <div className="flex items-center gap-2 justify-between">
                  <span className="text-[10px] font-bold text-slate-500 uppercase">C. Penyetuju (Manager)</span>
                  <input
                    type="text"
                    value={signMgr}
                    onChange={(e) => setSignMgr(e.target.value)}
                    className="bg-white border rounded-lg px-2 py-1 w-44 font-medium"
                  />
                </div>
              </div>
            </div>

          </div>
        </div>

        {/* INTERACTIVE PRINT PREVIEW SHEET (RIGHT SIDE - 7 COLUMNS) */}
        <div className="lg:col-span-7 bg-slate-100 p-6 rounded-2xl flex items-center justify-center border shadow-inner">
          
          {/* THE SHEET SIMULATOR */}
          <div className="bg-white max-w-[620px] w-full min-h-[720px] p-8 border border-slate-350 shadow-2xl relative font-sans text-slate-800 space-y-5 flex flex-col justify-between rounded-lg">
            
            {/* Header Plate */}
            <div>
              <div className="bg-indigo-950 p-4 -mx-8 -mt-8 flex justify-between items-center text-white border-b-4 border-slate-900">
                <div className="space-y-1">
                  <span className="text-[9px] bg-indigo-700 font-extrabold px-1.5 py-0.5 rounded leading-none uppercase">PT. PETROCENTRAL</span>
                  <h4 className="text-sm font-bold leading-tight font-sans tracking-wide">INSPEKSI MAINTENANCE FORM UTAMA</h4>
                  <p className="text-[9px] text-slate-300">verified corporate security & legality ledger</p>
                </div>
                <div className="text-right text-[9.5px] font-mono shrink-0 space-y-0.5">
                  <span className="text-amber-300 font-bold block">{reportNum}</span>
                  <span className="text-slate-300 block">Issue Date: {issueDate}</span>
                </div>
              </div>

              {/* Document Subtitle */}
              <div className="flex justify-between items-center border-b pb-1.5 pt-4">
                <h5 className="text-[11px] font-extrabold text-slate-800 uppercase tracking-wide">Form Audit Tanggapan Kerusakan</h5>
                <span className="text-[9px] font-mono text-slate-400">Security Verification: ISO-4009</span>
              </div>

              {/* Data Two Columns Grid */}
              <div className="grid grid-cols-2 gap-4 mt-3 text-[10.5px]">
                <div className="space-y-1.5 bg-slate-50 p-2.5 border rounded-lg">
                  <span className="font-bold text-slate-500 uppercase block text-[8px] font-mono">A. DATA ALAT PENCATAT</span>
                  <div><strong className="text-slate-500 font-medium">Sinyal Kode Aset:</strong> <span className="font-bold text-slate-900">{activeMachine ? activeMachine.equipment_code : 'N/A'}</span></div>
                  <div><strong className="text-slate-500 font-medium">Nama Peralatan:</strong> <span className="font-semibold text-slate-800">{activeMachine ? activeMachine.name : 'N/A'}</span></div>
                  <div><strong className="text-slate-500 font-medium">Lokasi / Area Sektor:</strong> <span>{activeMachine ? activeMachine.location : 'N/A'}</span></div>
                  <div><strong className="text-slate-500 font-medium">Kategori Sistem:</strong> <span>{activeMachine ? activeMachine.category : 'N/A'}</span></div>
                </div>

                <div className="space-y-1.5 bg-slate-50 p-2.5 border rounded-lg">
                  <span className="font-bold text-slate-500 uppercase block text-[8px] font-mono">B. DATA PERBAIKAN TIM LAPANGAN</span>
                  <div><strong className="text-slate-500 font-medium">Work Order ID:</strong> <span className="font-mono text-indigo-700 font-bold">{activeRecord ? activeRecord.id : 'N/A'}</span></div>
                  <div><strong className="text-slate-500 font-medium">Tipe / Sifat Kerja:</strong> <span className="font-bold">{activeRecord ? activeRecord.maintenance_type : 'N/A'}</span></div>
                  <div><strong className="text-slate-500 font-medium">Downtime Rugi:</strong> <span>{activeRecord ? activeRecord.downtime_hours : 4} Jam</span></div>
                  <div><strong className="text-slate-500 font-medium">Total Cost WO:</strong> <span className="font-semibold font-mono text-green-700">{activeRecord ? new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits:0 }).format(activeRecord.cost) : 'Rp 0'}</span></div>
                </div>
              </div>

              {/* Chronology Narrative */}
              <div className="space-y-1 mt-4 text-[10.5px]">
                <span className="font-extrabold text-[8.5px] uppercase tracking-wider text-slate-400 block font-mono">C. JALUR KRONOLOGI KERUSAKAN LOG</span>
                <p className="p-2.5 bg-slate-50/40 border border-dashed rounded-lg text-slate-750 text-justify leading-relaxed italic">
                  "{customBreakdown || 'Tidak ada deskripsi rinci.'}"
                </p>
              </div>

              {/* Corrective Countermeasures */}
              <div className="space-y-1 mt-3 text-[10.5px]">
                <span className="font-extrabold text-[8.5px] uppercase tracking-wider text-slate-400 block font-mono">D. AKSI REKAYASA KOREKTIF (MITIGASI)</span>
                <p className="p-2.5 bg-slate-50/40 border border-dashed rounded-lg text-slate-750 text-justify leading-relaxed">
                  {customAction || 'Beban kalibrasi sensor, pembersihan tray scrap emulsi dari plat CNC.'}
                </p>
              </div>

              {/* Photo integrity attachments preview */}
              <div className="space-y-2 mt-4">
                <span className="font-extrabold text-[8.5px] uppercase tracking-wider text-slate-400 block font-mono">E. FOTO BUKTI SEBELUM & SETELAH PERBAIKAN</span>
                <div className="grid grid-cols-2 gap-4">
                  <div className="border border-slate-200 h-24 rounded-lg bg-slate-50 flex items-center justify-center p-2 relative overflow-hidden">
                    {photoBefore ? (
                      <div className="text-center font-bold text-rose-600 italic text-[10px]">
                        📸 BEFORE ACTIVE STAMP
                      </div>
                    ) : (
                      <span className="text-[9.5px] text-slate-400 font-sans text-center">Belum ada foto sebelum perbaikan</span>
                    )}
                  </div>

                  <div className="border border-slate-200 h-24 rounded-lg bg-slate-50 flex items-center justify-center p-2 relative overflow-hidden">
                    {photoAfter ? (
                      <div className="text-center font-bold text-emerald-600 italic text-[10px]">
                        📸 AFTER ACTIVE STAMP
                      </div>
                    ) : (
                      <span className="text-[9.5px] text-slate-400 font-sans text-center">Belum ada foto sesudah perbaikan</span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Signature Grid Base */}
            <div className="border-t border-slate-100 pt-3 md:pt-4">
              <div className="grid grid-cols-3 gap-2 text-center text-[9px] leading-relaxed text-slate-500 font-mono">
                <div>
                  <span className="block border-b pb-1 font-bold text-slate-400">PELAPOR (TEKNISI)</span>
                  <div className="h-10"></div>
                  <strong className="text-slate-800 font-sans block text-[9.5px]">{signTech}</strong>
                  <span>PT. Petrocentral Tech</span>
                </div>
                <div>
                  <span className="block border-b pb-1 font-bold text-slate-400">PEMERIKSA (SUPERVISOR)</span>
                  <div className="h-10"></div>
                  <strong className="text-slate-800 font-sans block text-[9.5px]">{signSuper}</strong>
                  <span>PT. Petrocentral Inspector</span>
                </div>
                <div>
                  <span className="block border-b pb-1 font-bold text-slate-400">PENYETUJU (MANAGER)</span>
                  <div className="h-10"></div>
                  <strong className="text-slate-800 font-sans block text-[9.5px]">{signMgr}</strong>
                  <span>RE Reliability Manager</span>
                </div>
              </div>
            </div>

          </div>

        </div>

      </div>

    </div>
  );
}
