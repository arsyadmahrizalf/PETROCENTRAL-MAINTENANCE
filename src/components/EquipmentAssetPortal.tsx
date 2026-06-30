/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { 
  X, 
  Cpu, 
  QrCode, 
  Printer, 
  FileText, 
  Upload, 
  History, 
  Wrench, 
  CheckSquare, 
  Plus, 
  Trash2, 
  FolderOpen, 
  FileCheck,
  AlertTriangle,
  Download,
  Flame,
  UserCheck,
  Zap,
  Info,
  Eye,
  ZoomIn,
  ZoomOut,
  RotateCw,
  FileCode
} from 'lucide-react';
import { Equipment, MockMaintenanceRecord, WorkOrder, PreventiveMaintenance, MockUser } from '../types';
import QRCode from 'qrcode';

interface DocumentFile {
  id: string;
  name: string;
  type: 'Manual' | 'SOP' | 'Technical Drawing' | 'Datasheet' | 'Inspection Form';
  uploadedAt: string;
  uploadedBy: string;
  size: string;
  fileDataUrl?: string; // base64 string
  mimeType?: string;    // mimetype
}

interface EquipmentAssetPortalProps {
  equipment: Equipment;
  onClose: () => void;
  records: MockMaintenanceRecord[];
  setRecords: React.Dispatch<React.SetStateAction<MockMaintenanceRecord[]>>;
  workOrders: WorkOrder[];
  setWorkOrders: React.Dispatch<React.SetStateAction<WorkOrder[]>>;
  pms: PreventiveMaintenance[];
  setPms: React.Dispatch<React.SetStateAction<PreventiveMaintenance[]>>;
  currentUser: MockUser;
  onAddLog: (text: string, type: 'success' | 'warn' | 'info') => void;
}

export default function EquipmentAssetPortal({
  equipment,
  onClose,
  records,
  setRecords,
  workOrders,
  setWorkOrders,
  pms,
  setPms,
  currentUser,
  onAddLog
}: EquipmentAssetPortalProps) {
  // Tabs: 'profile' | 'qr' | 'docs' | 'history' | 'operations'
  const [activeSubTab, setActiveSubTab] = useState<'profile' | 'qr' | 'docs' | 'history' | 'operations'>('profile');
  const [qrError, setQrError] = useState<string | null>(null);

  // Documents State (persisted per equipment id)
  const [documents, setDocuments] = useState<DocumentFile[]>([]);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [uploadedFileBase64, setUploadedFileBase64] = useState<string | null>(null);
  const [uploadedMimeType, setUploadedMimeType] = useState<string>('');
  const [documentType, setDocumentType] = useState<DocumentFile['type']>('Manual');
  const [dragActive, setDragActive] = useState<boolean>(false);
  const [previewFile, setPreviewFile] = useState<DocumentFile | null>(null);
  const [scale, setScale] = useState<number>(1);
  const [rotation, setRotation] = useState<number>(0);

  useEffect(() => {
    setScale(1);
    setRotation(0);
  }, [previewFile]);

  // Operations Forms State
  const [isWOCreating, setIsWOCreating] = useState<boolean>(false);
  const [woProblem, setWoProblem] = useState<string>('');
  const [woPriority, setWoPriority] = useState<WorkOrder['priority']>('Medium');

  // Process selected or dropped file to base64
  const processFile = (file: File) => {
    setUploadedFile(file);
    const inferredType = file.type || (file.name.endsWith('.pdf') ? 'application/pdf' : file.name.endsWith('.png') ? 'image/png' : file.name.endsWith('.jpg') || file.name.endsWith('.jpeg') ? 'image/jpeg' : '');
    setUploadedMimeType(inferredType);

    const reader = new FileReader();
    reader.onload = (event) => {
      if (event.target?.result) {
        setUploadedFileBase64(event.target.result as string);
      }
    };
    reader.readAsDataURL(file);
  };

  // Load and Save persisted documents
  useEffect(() => {
    const key = `cmms_docs_eq_${equipment.id}`;
    const saved = localStorage.getItem(key);
    if (saved) {
      try {
        setDocuments(JSON.parse(saved));
      } catch (e) {
        console.error('Failed to parse documents', e);
      }
    } else {
      // Default documents seed for real feel
      const defaultDocs: DocumentFile[] = [
        {
          id: `doc-seed-1-${equipment.id}`,
          name: `Panduan_Operasional_${equipment.equipment_code}.pdf`,
          type: 'Manual',
          uploadedAt: '2026-01-14T08:00:00Z',
          uploadedBy: 'System',
          size: '4.2 MB',
          fileDataUrl: 'mock-pdf-1',
          mimeType: 'application/pdf'
        },
        {
          id: `doc-seed-2-${equipment.id}`,
          name: `SOP_Pemeliharaan_Rutin_${equipment.equipment_code}.pdf`,
          type: 'SOP',
          uploadedAt: '2026-02-10T10:30:00Z',
          uploadedBy: 'System',
          size: '1.8 MB',
          fileDataUrl: 'mock-pdf-2',
          mimeType: 'application/pdf'
        },
        {
          id: `doc-seed-3-${equipment.id}`,
          name: `Gambar_Teknikal_Instrumen_Aset_${equipment.equipment_code}.png`,
          type: 'Technical Drawing',
          uploadedAt: '2026-03-01T14:15:00Z',
          uploadedBy: 'System',
          size: '2.5 MB',
          fileDataUrl: 'mock-img-1',
          mimeType: 'image/png'
        }
      ];
      setDocuments(defaultDocs);
      localStorage.setItem(key, JSON.stringify(defaultDocs));
    }
  }, [equipment.id, equipment.equipment_code]);

  const saveDocuments = (updatedDocs: DocumentFile[]) => {
    setDocuments(updatedDocs);
    const key = `cmms_docs_eq_${equipment.id}`;
    try {
      localStorage.setItem(key, JSON.stringify(updatedDocs));
    } catch (e) {
      console.warn("Storage limits exceeded. Storing with fallback.");
      // Drop binary elements of older documents to fit within 5MB domain-wide limit
      const fallbackList = updatedDocs.map((doc, idx) => {
        if (doc.fileDataUrl && doc.fileDataUrl.length > 200000 && idx > 0) {
          return { ...doc, fileDataUrl: undefined };
        }
        return doc;
      });
      try {
        localStorage.setItem(key, JSON.stringify(fallbackList));
      } catch (e2) {
        // Strip all binary data in strict fallback mode
        const metadataOnly = updatedDocs.map(doc => ({ ...doc, fileDataUrl: undefined }));
        localStorage.setItem(key, JSON.stringify(metadataOnly));
      }
      onAddLog("Storage browser terbatas. File diunggah di sesi ini, sebagian file biner historis dinonaktifkan di memori lokal.", "warn");
    }
  };

  // QR Code Generation Canvas ref
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Draw real QR Code using high contrast styling
  useEffect(() => {
    if (activeSubTab === 'qr' && canvasRef.current) {
      const qrUrl = window.location.origin + "/equipment/" + equipment.id;
      QRCode.toCanvas(
        canvasRef.current,
        qrUrl,
        {
          width: 200,
          margin: 1,
          color: {
            dark: '#000000',
            light: '#FFFFFF'
          }
        },
        (error) => {
          if (error) {
            console.error('Error generating QR', error);
            setQrError('Unable to generate QR Code.');
          } else {
            setQrError(null);
          }
        }
      );
    }
  }, [activeSubTab, equipment.id, equipment.equipment_code]);

  // Print function
  const handlePrintLabel = () => {
    // Generate simple print popup or printable container
    const printableWindow = window.open('', '_blank');
    if (printableWindow) {
      const qrImageSrc = qrError ? '' : canvasRef.current?.toDataURL('image/png') || '';
      printableWindow.document.write(`
        <html>
          <head>
            <title>Cetak QR Label - ${equipment.equipment_code}</title>
            <style>
              body { font-family: monospace; text-align: center; padding: 40px; color: #000; }
              .label-card { border: 4px solid #000; padding: 20px; display: inline-block; width: 340px; height: 480px; box-sizing: border-box; }
              .header { font-weight: bold; font-size: 20px; border-bottom: 2px solid #000; padding-bottom: 10px; margin-bottom: 15px; }
              .details { text-align: left; font-size: 11px; line-height: 1.5; margin-bottom: 15px; }
              .qr-container { display: flex; align-items: center; justify-content: center; width: 200px; height: 200px; margin: 15px auto; border: 1px solid #ccc; background: #fff; }
              .qr-error { font-weight: bold; color: red; font-size: 12px; text-align: center; padding: 10px; }
              .tip { font-size: 8px; font-style: italic; margin-top: 15px; color: #555; }
            </style>
          </head>
          <body>
            <div class="label-card">
              <div class="header">PT. PETROCENTRAL</div>
              <div style="font-size: 14px; font-weight: bold; margin-bottom: 8px;">QR LABEL : ${equipment.equipment_code}</div>
              <div class="qr-container">
                ${qrError 
                  ? `<div class="qr-error">Unable to generate QR Code.</div>`
                  : `<img src="${qrImageSrc}" style="width: 200px; height: 200px; display: block;" />`
                }
              </div>
              <div class="details">
                <strong>Nama / Equipment Name:</strong> ${equipment.name}<br/>
                <strong>Kode / Equipment Code:</strong> ${equipment.equipment_code}<br/>
                <strong>Area / Lokasi:</strong> ${equipment.area}<br/>
                <strong>Model:</strong> ${equipment.model}<br/>
                <strong>Dept:</strong> ${equipment.department}<br/>
              </div>
              <div style="border-top: 1px dashed #000; padding-top: 8px; font-size: 9px; font-weight: bold;">
                KOLOM INSPEKSI INSTAN &amp; WO MOBILE
              </div>
              <div class="tip">Pindai kode QR untuk membuka rekam medis mesin, unggah log, manual SOP, atau ajukan Work Order darurat.</div>
            </div>
            <script>
              window.onload = function() { window.print(); window.close(); }
            </script>
          </body>
        </html>
      `);
      printableWindow.document.close();
      onAddLog(`Mencetak label QR untuk unit: ${equipment.equipment_code}`, 'info');
    }
  };

  // Upload actions for Document Center
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(true);
  };

  const handleDragLeave = () => {
    setDragActive(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      processFile(e.target.files[0]);
    }
  };

  const handleUploadDocument = (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadedFile) return;

    const sizeInMB = (uploadedFile.size / (1024 * 1024)).toFixed(1);
    const newDoc: DocumentFile = {
      id: `doc-${Date.now()}`,
      name: uploadedFile.name,
      type: documentType,
      uploadedAt: new Date().toISOString(),
      uploadedBy: currentUser.full_name,
      size: `${sizeInMB} MB`,
      fileDataUrl: uploadedFileBase64 || undefined,
      mimeType: uploadedMimeType || undefined
    };

    const updated = [newDoc, ...documents];
    saveDocuments(updated);
    onAddLog(`Dokumen Diunggah: "${uploadedFile.name}" kategori ${documentType} untuk unit ${equipment.equipment_code}`, 'success');
    
    // Reset form states
    setUploadedFile(null);
    setUploadedFileBase64(null);
    setUploadedMimeType('');
  };

  const handleDeleteDoc = (id: string, name: string) => {
    if (window.confirm(`Hapus dokumen "${name}" dari unit?`)) {
      const updated = documents.filter(d => d.id !== id);
      saveDocuments(updated);
      onAddLog(`Dokumen Terhapus: "${name}" dari unit ${equipment.equipment_code}`, 'warn');
    }
  };

  // Maintenance History specific to this equipment
  const matchingRecords = records.filter(r => r.equipment_id === equipment.id);

  // Scheduled PM specific to this equipment
  const matchingPMs = pms.filter(p => p.equipment_id === equipment.id);

  // Handle Complete PM checklist
  const handleToggleChecklistItem = (pmId: string, itemId: string) => {
    const updated = pms.map(p => {
      if (p.id === pmId) {
        return {
          ...p,
          checklist: p.checklist.map(item => item.id === itemId ? { ...item, done: !item.done } : item)
        };
      }
      return p;
    });
    setPms(updated);
    localStorage.setItem('cmms_pms_scheduler_v1', JSON.stringify(updated));
  };

  const handleCompletePM = (pmId: string, activityName: string) => {
    const targetPM = pms.find(p => p.id === pmId);
    if (!targetPM) return;

    const allChecked = targetPM.checklist.every(item => item.done);
    if (!allChecked) {
      if (!window.confirm('Ada item checklist yang belum tercentang. Tetap nyatakan PM Selesai?')) {
        return;
      }
    }

    // Update status to 'Completed' and record last completion date
    const todayStr = new Date().toISOString().slice(0, 10);
    const updated = pms.map(p => {
      if (p.id === pmId) {
        return {
          ...p,
          status: 'Completed' as const,
          last_pm_date: todayStr,
          checklist: p.checklist.map(item => ({ ...item, done: true })) // force complete checklist
        };
      }
      return p;
    });
    setPms(updated);
    localStorage.setItem('cmms_pms_scheduler_v1', JSON.stringify(updated));

    // Also add to maintenance logs automatically!
    const newRecord: MockMaintenanceRecord = {
      id: `rec-pm-${Date.now()}`,
      equipment_id: equipment.id,
      technician_id: currentUser.id,
      maintenance_type: 'Preventive',
      title: `Preventive Maintenance PM - ${activityName}`,
      description: `Pemeriksaan terjadwal telah diselesaikan. Seluruh check-item berhasil diverifikasi.`,
      scheduled_date: targetPM.next_due_date,
      completion_date: todayStr,
      cost: targetPM.estimated_duration_hours * 180000, // estimated labor rate
      created_at: new Date().toISOString(),
      downtime_hours: 1
    };

    setRecords(prev => {
      const next = [newRecord, ...prev];
      localStorage.setItem('cmms_maintenance_v3', JSON.stringify(next));
      return next;
    });

    onAddLog(`Pemeliharaan Sukses: Kegiatan PM "${activityName}" untuk alat ${equipment.equipment_code} diselesaikan oleh ${currentUser.full_name}`, 'success');
  };

  // Submit emergency action Work Order
  const handleCreateWorkOrder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!woProblem.trim()) return;

    const newWO: WorkOrder = {
      id: `wo-${Date.now()}`,
      wo_number: `WO-${Math.floor(1000 + Math.random() * 9000)}`,
      request_date: new Date().toISOString().slice(0, 10),
      equipment_id: equipment.id,
      equipment_name: equipment.name,
      requester_name: currentUser.full_name,
      problem_description: woProblem,
      priority: woPriority,
      status: 'Open'
    };

    setWorkOrders(prev => {
      const next = [newWO, ...prev];
      localStorage.setItem('cmms_work_orders_v1', JSON.stringify(next));
      return next;
    });

    onAddLog(`Pengajuan WO Sukses: Laporan gangguan "${woProblem}" prioritas ${woPriority} terdaftar untuk unit ${equipment.equipment_code}`, 'success');
    setWoProblem('');
    setIsWOCreating(false);
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2 z-50 overflow-y-auto">
      <div className="bg-white border rounded-3xl max-w-[95vw] lg:max-w-4xl w-full shadow-2xl overflow-hidden flex flex-col my-4 max-h-[90vh]">
        
        {/* HEADER BLOCK */}
        <div className="bg-slate-900 text-white p-5 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-indigo-600 rounded-xl">
              <Cpu className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-indigo-400 font-mono uppercase tracking-widest">{equipment.equipment_code}</span>
                <span className={`px-1.5 py-0.2 rounded text-[9px] font-bold border ${
                  equipment.status === 'Running' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' :
                  equipment.status === 'Standby' ? 'bg-amber-500/10 text-amber-400 border-amber-500/20' :
                  'bg-red-500/10 text-red-400 border-red-500/20'
                }`}>
                  ● {equipment.status}
                </span>
              </div>
              <h3 className="font-extrabold text-sm md:text-base text-slate-100">{equipment.name}</h3>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 hover:bg-slate-850 rounded-xl text-slate-400 hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* SUB-TAB NAVIGATOR */}
        <div className="bg-slate-50 border-b px-4 flex gap-2 overflow-x-auto shrink-0 scrollbar-none text-xs font-bold">
          <button
            onClick={() => setActiveSubTab('profile')}
            className={`px-4 py-3 border-b-2 transition-all flex items-center gap-1.5 ${
              activeSubTab === 'profile' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Cpu className="w-4 h-4" />
            <span>Spesifikasi Teknik</span>
          </button>

          <button
            onClick={() => setActiveSubTab('qr')}
            className={`px-4 py-3 border-b-2 transition-all flex items-center gap-1.5 ${
              activeSubTab === 'qr' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <QrCode className="w-4 h-4" />
            <span>QR Code Label</span>
          </button>

          <button
            onClick={() => setActiveSubTab('docs')}
            className={`px-4 py-3 border-b-2 transition-all flex items-center gap-1.5 ${
              activeSubTab === 'docs' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <FolderOpen className="w-4 h-4" />
            <span>Document Center ({documents.length})</span>
          </button>

          <button
            onClick={() => setActiveSubTab('history')}
            className={`px-4 py-3 border-b-2 transition-all flex items-center gap-1.5 ${
              activeSubTab === 'history' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <History className="w-4 h-4" />
            <span>Histori Perawatan ({matchingRecords.length})</span>
          </button>

          <button
            onClick={() => setActiveSubTab('operations')}
            className={`px-4 py-3 border-b-2 transition-all flex items-center gap-1.5 ${
              activeSubTab === 'operations' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Wrench className="w-4 h-4" />
            <span>Operations Hub ({matchingPMs.length + workOrders.filter(w=>w.equipment_id === equipment.id && w.status !== 'Closed').length} Aktif)</span>
          </button>
        </div>

        {/* MODAL MAIN CONTENT SCROLL AREA */}
        <div className="flex-1 overflow-y-auto p-6 md:p-8 min-h-[350px]">
          
          {/* TAB 1: SPECIFICATION PROFILE */}
          {activeSubTab === 'profile' && (
            <div className="space-y-6 text-xs">
              <div className="bg-slate-50 p-5 border rounded-2xl grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-4">
                  <h4 className="font-extrabold text-indigo-900 border-b pb-1">Identitas Mesin</h4>
                  <div className="space-y-2">
                    <div className="flex justify-between border-b pb-1.5">
                      <span className="text-slate-500 font-medium">Equipment Code</span>
                      <span className="font-mono font-bold text-slate-950">{equipment.equipment_code}</span>
                    </div>
                    <div className="flex justify-between border-b pb-1.5">
                      <span className="text-slate-500 font-medium">Nama Peralatan</span>
                      <span className="font-bold text-slate-950 text-right">{equipment.name}</span>
                    </div>
                    <div className="flex justify-between border-b pb-1.5">
                      <span className="text-slate-500 font-medium">Jenis Mesin (Type)</span>
                      <span className="font-bold text-slate-950">{equipment.machine_type}</span>
                    </div>
                    <div className="flex justify-between border-b pb-1.5">
                      <span className="text-slate-500 font-medium">Sektor Area</span>
                      <span className="font-semibold text-slate-950">{equipment.area}</span>
                    </div>
                  </div>
                </div>

                <div className="space-y-4">
                  <h4 className="font-extrabold text-indigo-900 border-b pb-1">Manufaktur & Pembelian</h4>
                  <div className="space-y-2">
                    <div className="flex justify-between border-b pb-1.5">
                      <span className="text-slate-500 font-medium">Pabrikan (Manufacturer)</span>
                      <span className="font-bold text-slate-950">{equipment.manufacturer}</span>
                    </div>
                    <div className="flex justify-between border-b pb-1.5">
                      <span className="text-slate-500 font-medium">Tipe Model No</span>
                      <span className="font-mono font-bold text-slate-950">{equipment.model}</span>
                    </div>
                    <div className="flex justify-between border-b pb-1.5">
                      <span className="text-slate-500 font-medium">Tanggal Instalasi</span>
                      <span className="font-mono font-bold text-slate-950">{equipment.installation_date}</span>
                    </div>
                    <div className="flex justify-between border-b pb-1.5">
                      <span className="text-slate-500 font-medium">Departemen Pengelola</span>
                      <span className="font-semibold text-indigo-700">{equipment.department}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* High-vibe informational note */}
              <div className="bg-indigo-50 border border-indigo-200 p-4.5 rounded-2xl flex items-start gap-3">
                <Info className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-extrabold text-indigo-950">Aset Industri Keandalan Sangat Baik</p>
                  <p className="text-slate-650 leading-relaxed text-[11px]">
                    Spesifikasi instrumen ini memenuhi sertifikasi standar kelayakan instalasi pabrik PT. PETROCENTRAL. Seluruh detail SOP, riwayat penggantian suku cadang mekanikal, motor, dinamo, piston, dan inspection logs dapat diakses melalui portal instan ini untuk mempercepat waktu respons penyelesaian downtime lapangan.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: QR CODE CARD GENERATOR & LABELS */}
          {activeSubTab === 'qr' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 text-xs">
              
              {/* Left Column: Real QR Rendering Canvas */}
              <div className="bg-slate-55 border border-slate-200 rounded-3xl p-6 flex flex-col items-center justify-center text-center space-y-4">
                <span className="text-[10px] uppercase font-extrabold tracking-wider text-slate-400">Preview QR Label Stiker</span>
                
                {/* Visual Label Frame */}
                <div className="bg-white border-4 border-slate-900 p-5 rounded-2xl shadow-lg w-full max-w-[280px] text-slate-900 flex flex-col items-center">
                  <div className="font-mono font-bold text-sm tracking-widest border-b-2 border-slate-900 w-full text-center pb-1.5">PT. PETROCENTRAL</div>
                  <div className="font-mono font-extrabold text-xs text-indigo-600 mt-2">{equipment.equipment_code}</div>
                  
                  {/* Canvas QR Anchor */}
                  <div className="my-4 bg-white p-2 border rounded-xl w-[216px] h-[216px] flex items-center justify-center">
                    {qrError ? (
                      <div className="text-red-500 font-bold text-center text-xs p-2">
                        {qrError}
                      </div>
                    ) : (
                      <canvas ref={canvasRef} width={200} height={200} className="w-[200px] h-[200px]" />
                    )}
                  </div>

                  <div className="text-[9px] text-left font-mono space-y-0.5 w-full bg-slate-50 p-2 rounded-lg border text-slate-700">
                    <div><strong>Alat:</strong> {equipment.name}</div>
                    <div><strong>Sektor:</strong> {equipment.area}</div>
                  </div>
                </div>

                <p className="text-[10px] text-slate-450 max-w-[300px]">
                  Pindai instan atau unduh sticker laminasi tahan air untuk ditempel pada bodi komponen mesin kilang utama.
                </p>
              </div>

              {/* Right Column: Interaction Hub */}
              <div className="space-y-5 flex flex-col justify-center">
                <div className="space-y-2">
                  <h4 className="font-black text-slate-900 text-sm flex items-center gap-1.5">
                    <Printer className="w-4 h-4 text-indigo-600" />
                    Manajemen Cetak Barcode / QR Label
                  </h4>
                  <p className="text-slate-500 leading-normal">
                    Label QR terintegrasi secara dinamis dengan portal CMMS. Operator lapangan dapat memindai barcode menggunakan kamera ponsel instan untuk mengunggah checklist PM, menilik historis kerusakan, atau mengunggah laporan emergency kerusakan.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-3 pt-3">
                  <button
                    onClick={handlePrintLabel}
                    className="flex-1 flex items-center justify-center gap-2 bg-slate-900 hover:bg-black text-white font-bold py-3 px-4 rounded-xl shadow-md transition-all active:scale-95 cursor-pointer text-xs"
                  >
                    <Printer className="w-4 h-4" />
                    <span>Cetak QR Label</span>
                  </button>
                  <button
                    onClick={() => {
                      if (qrError) {
                        alert('Unable to generate QR Code.');
                        return;
                      }
                      const image = canvasRef.current?.toDataURL('image/png');
                      if (image) {
                        const link = document.createElement('a');
                        link.download = `QR_LABEL_${equipment.equipment_code}.png`;
                        link.href = image;
                        link.click();
                        onAddLog(`Mengunduh berkas stiker QR: QR_LABEL_${equipment.equipment_code}.png`, 'info');
                      }
                    }}
                    className="flex-1 flex items-center justify-center gap-2 border bg-white hover:bg-slate-50 text-slate-700 font-bold py-3 px-4 rounded-xl shadow-xs transition-all active:scale-95 cursor-pointer text-xs"
                  >
                    <Download className="w-4 h-4" />
                    <span>Unduh Gambar PNG</span>
                  </button>
                </div>
              </div>

            </div>
          )}

          {/* TAB 3: DOCUMENT CENTER */}
          {activeSubTab === 'docs' && (
            <div className="space-y-6 text-xs">
              
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                
                {/* File Upload Column */}
                <div className="md:col-span-1 bg-slate-50 border p-5 rounded-2xl flex flex-col space-y-4">
                  <h4 className="font-black text-slate-900 text-xs">Unggah Dokumen Baru</h4>
                  
                  <form onSubmit={handleUploadDocument} className="space-y-3.5">
                    <div className="space-y-1">
                      <label className="text-[10px] font-extrabold uppercase text-slate-500">Kategori Dokumen</label>
                      <select
                        value={documentType}
                        onChange={(e) => setDocumentType(e.target.value as any)}
                        className="w-full text-xs px-3 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 text-slate-800"
                      >
                        <option value="Manual">Manual</option>
                        <option value="SOP">SOP</option>
                        <option value="Technical Drawing">Technical Drawing</option>
                        <option value="Datasheet">Datasheet</option>
                        <option value="Inspection Form">Inspection Form</option>
                      </select>
                    </div>

                    {/* Drag and Drop Zone */}
                    <div
                      onDragOver={handleDragOver}
                      onDragLeave={handleDragLeave}
                      onDrop={handleDrop}
                      onClick={() => document.getElementById('portal-file-input')?.click()}
                      className={`border-2 border-dashed rounded-xl p-4 text-center cursor-pointer transition-all ${
                        dragActive ? 'border-indigo-500 bg-indigo-50' : 'border-slate-250 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <input
                        id="portal-file-input"
                        type="file"
                        onChange={handleFileChange}
                        className="hidden"
                        accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg"
                      />
                      <Upload className="w-5 h-5 mx-auto text-slate-400 mb-1.5" />
                      {uploadedFile ? (
                        <div className="space-y-1">
                          <p className="font-bold text-slate-800 truncate text-[11px]">{uploadedFile.name}</p>
                          <p className="text-[9px] text-slate-500">{(uploadedFile.size / (1024 * 1024)).toFixed(2)} MB</p>
                        </div>
                      ) : (
                        <p className="text-[10px] text-slate-500 leading-normal">
                          Seret & letakkan berkas atau <span className="text-indigo-600 font-extrabold underline">pilih berkas</span>
                        </p>
                      )}
                    </div>

                    <button
                      type="submit"
                      disabled={!uploadedFile}
                      className={`w-full py-2 px-4 rounded-xl font-bold flex items-center justify-center gap-1.5 transition-colors text-xs ${
                        uploadedFile 
                          ? 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-md cursor-pointer' 
                          : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                      }`}
                    >
                      <FileCheck className="w-4 h-4" />
                      <span>Simpan Dokumen</span>
                    </button>
                  </form>
                </div>

                {/* File List Column */}
                <div className="md:col-span-2 space-y-3">
                  <h4 className="font-extrabold text-slate-900 text-xs flex items-center gap-1.5">
                    <FileText className="w-4 h-4 text-slate-500" />
                    Katalog SOP & Panduan Terlampir
                  </h4>

                  {documents.length === 0 ? (
                    <div className="border border-dashed rounded-2xl p-10 text-center text-slate-400">
                      <FolderOpen className="w-8 h-8 mx-auto text-slate-350 mb-2" />
                      <p className="font-bold">Dokumen kosong</p>
                      <p className="text-[10px]">Silakan unggah manual operasional, SOP dsb.</p>
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-[350px] overflow-y-auto pr-1">
                      {documents.map((doc) => {
                        const isImage = doc.mimeType?.startsWith('image/') || doc.name.toLowerCase().match(/\.(png|jpg|jpeg|gif|webp)$/);
                        const isPdf = doc.mimeType === 'application/pdf' || doc.name.toLowerCase().endsWith('.pdf') || doc.fileDataUrl?.startsWith('mock-pdf');

                        return (
                          <div key={doc.id} className="bg-slate-50 border border-slate-200 hover:border-indigo-200 rounded-xl p-3 flex items-center justify-between shadow-3xs transition-all hover:bg-slate-50/80">
                            <div className="flex items-center gap-2.5 min-w-0 pr-2">
                              {/* Visual Indicator of file type */}
                              <div className="w-10 h-10 rounded-lg shrink-0 overflow-hidden bg-slate-100 flex items-center justify-center border border-slate-200">
                                {isImage && doc.fileDataUrl && !doc.fileDataUrl.startsWith('mock') ? (
                                  <img 
                                    src={doc.fileDataUrl} 
                                    alt={doc.name} 
                                    className="w-full h-full object-cover"
                                    referrerPolicy="no-referrer"
                                  />
                                ) : isImage ? (
                                  <div className="w-full h-full bg-indigo-55 flex flex-col items-center justify-center relative">
                                    <FileCode className="w-5 h-5 text-indigo-600" />
                                    <span className="text-[7px] font-bold text-indigo-500 font-mono scale-90">IMAGE</span>
                                  </div>
                                ) : isPdf ? (
                                  <div className="w-full h-full bg-rose-55 flex flex-col items-center justify-center relative">
                                    <FileText className="w-5 h-5 text-rose-650" />
                                    <span className="text-[7px] font-extrabold text-rose-500 font-mono scale-90">PDF</span>
                                  </div>
                                ) : (
                                  <FileText className="w-5 h-5 text-slate-550" />
                                )}
                              </div>

                              <div className="min-w-0">
                                <p 
                                  className="font-extrabold text-slate-900 truncate text-[11px] hover:text-indigo-650 transition-colors cursor-pointer" 
                                  onClick={() => setPreviewFile(doc)}
                                >
                                  {doc.name}
                                </p>
                                <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[9px] text-slate-500 font-mono">
                                  <span className={`px-1.5 py-0.2 rounded font-bold uppercase ${
                                    doc.type === 'Manual' ? 'bg-indigo-55 text-indigo-700' :
                                    doc.type === 'SOP' ? 'bg-emerald-55 text-emerald-700' :
                                    doc.type === 'Technical Drawing' ? 'bg-purple-55 text-purple-700' :
                                    doc.type === 'Datasheet' ? 'bg-amber-55 text-amber-700' :
                                    'bg-slate-100 text-slate-700'
                                  }`}>{doc.type}</span>
                                  <span>&bull;</span>
                                  <span>{doc.size}</span>
                                  <span>&bull;</span>
                                  <span className="truncate max-w-[80px]">{doc.uploadedBy}</span>
                                </div>
                              </div>
                            </div>
                            
                            <div className="flex items-center gap-1.5 shrink-0">
                              {/* Open interactive Previewer / Lightbox */}
                              <button
                                onClick={() => setPreviewFile(doc)}
                                className="p-1.5 bg-white border hover:bg-slate-50 hover:text-slate-900 text-slate-750 rounded-lg shadow-3xs transition-all active:scale-95 cursor-pointer flex items-center gap-1 font-bold text-[9.5px]"
                                title="Buka Pratinjau Terpadu (Live Preview)"
                              >
                                <Eye className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                                <span className="hidden sm:inline">Pratinjau</span>
                              </button>

                              {/* Download button */}
                              <button
                                onClick={() => {
                                  onAddLog(`Mengunduh berkas operasional: ${doc.name}`, 'success');
                                  
                                  if (doc.fileDataUrl && !doc.fileDataUrl.startsWith('mock')) {
                                    // Actually download uploaded b64 file
                                    const link = document.createElement('a');
                                    link.href = doc.fileDataUrl;
                                    link.download = doc.name;
                                    link.click();
                                  } else {
                                    alert(`Simulasi Pengunduhan Berhasil!\nBerkas: ${doc.name}\nSilakan periksa folder unduhan lokal.`);
                                  }
                                }}
                                className="p-1.5 bg-white border hover:bg-indigo-50 hover:text-indigo-650 text-slate-700 rounded-lg shadow-3xs transition-colors cursor-pointer"
                                title="Unduh Berkas"
                              >
                                <Download className="w-3.5 h-3.5 text-slate-500" />
                              </button>

                              {/* Delete button (technicians restricted optionally but supported) */}
                              <button
                                onClick={() => handleDeleteDoc(doc.id, doc.name)}
                                className="p-1.5 bg-white border hover:bg-rose-50 text-rose-600 rounded-lg shadow-3xs transition-colors cursor-pointer"
                                title="Hapus Berkas"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

              </div>

            </div>
          )}

          {/* TAB 4: MAINTENANCE LOG HISTORY */}
          {activeSubTab === 'history' && (
            <div className="space-y-4 text-xs">
              <h4 className="font-extrabold text-slate-900 text-xs flex items-center gap-1.5">
                <History className="w-4 h-4 text-slate-400" />
                Daftar Rekam Medis (Log Histori Pemeliharaan)
              </h4>

              {matchingRecords.length === 0 ? (
                <div className="border border-dashed rounded-2xl p-10 text-center text-slate-400 bg-slate-50">
                  <AlertTriangle className="w-8 h-8 mx-auto text-amber-500 mb-2 animate-bounce" />
                  <p className="font-bold">Belum ada riwayat perbaikan</p>
                  <p className="text-[10px]">Seluruh perbaikan terjadwal atau darurat akan tercatat di panel historis ini.</p>
                </div>
              ) : (
                <div className="border rounded-2xl overflow-hidden bg-white">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left font-sans text-xs">
                      <thead>
                        <tr className="bg-slate-50 text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b">
                          <th className="py-2.5 px-4 font-mono font-bold">Completion Date</th>
                          <th className="py-2.5 px-4">Maintenance Type</th>
                          <th className="py-2.5 px-4">Main Title</th>
                          <th className="py-2.5 px-4 font-mono">Downtime (Hrs)</th>
                          <th className="py-2.5 px-4 text-right">Cost (IDR)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {matchingRecords.map((rec) => {
                          const typeColors = 
                            rec.maintenance_type === 'Preventive' ? 'bg-emerald-55 text-emerald-700' :
                            rec.maintenance_type === 'Breakdown' ? 'bg-red-55 text-red-700 font-extrabold' :
                            'bg-indigo-55 text-indigo-700';

                          return (
                            <tr key={rec.id} className="hover:bg-slate-50 transition-colors">
                              <td className="py-3 px-4 font-mono text-slate-500">{rec.completion_date}</td>
                              <td className="py-3 px-4">
                                <span className={`px-2 py-0.5 rounded text-[10px] uppercase font-bold leading-none ${typeColors}`}>
                                  {rec.maintenance_type}
                                </span>
                              </td>
                              <td className="py-3 px-4">
                                <p className="font-bold text-slate-900">{rec.title}</p>
                                <p className="text-[10px] text-slate-450 truncate max-w-[260px]">{rec.description}</p>
                              </td>
                              <td className="py-3 px-4 font-mono text-slate-700 text-center">{rec.downtime_hours || 0} Jam</td>
                              <td className="py-3 px-4 font-mono font-bold text-slate-950 text-right">Rp {(rec.cost || 0).toLocaleString()}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 5: OPERATIONS HUB (CREATE WO & WORK CHEKCLISTS) */}
          {activeSubTab === 'operations' && (
            <div className="space-y-6 text-xs">
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                
                {/* Submit Manual Emergency Work Order */}
                <div className="bg-slate-50 border p-5 rounded-2xl flex flex-col space-y-4">
                  <div className="flex items-center justify-between pb-1 inline-border border-b border-slate-200">
                    <h4 className="font-black text-slate-900 text-xs flex items-center gap-1.5 leading-normal">
                      <Plus className="w-4 h-4 text-indigo-600" />
                      Ajukan Work Order Darurat (WO)
                    </h4>
                    <span className="bg-red-50 text-red-700 font-extrabold text-[10px] font-mono px-2 py-0.2 rounded border border-red-200">FIELD REQUEST</span>
                  </div>

                  <form onSubmit={handleCreateWorkOrder} className="space-y-3.5">
                    <div className="space-y-1">
                      <label className="text-[10px] font-extrabold uppercase text-slate-500">Masalah / Sinyal Gangguan <span className="text-red-500">*</span></label>
                      <textarea
                        required
                        value={woProblem}
                        onChange={(e) => setWoProblem(e.target.value)}
                        placeholder="e.g. Suara bising keras pada rotor spindle spindle utama, temperatur bearing di atas batas kelayakan..."
                        rows={3}
                        className="w-full text-xs px-3 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 text-slate-800"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-extrabold uppercase text-slate-500">Tingkat Prioritas (Severity)</label>
                      <div className="grid grid-cols-4 gap-2">
                        {(['Low', 'Medium', 'High', 'Critical'] as const).map((prio) => {
                          const pColors = 
                            prio === 'Low' ? 'border-slate-200 text-slate-600 bg-white hover:bg-slate-50' :
                            prio === 'Medium' ? 'border-amber-250 text-amber-700 bg-white hover:bg-amber-50' :
                            prio === 'High' ? 'border-orange-250 text-orange-700 bg-white hover:bg-orange-50' :
                            'border-red-250 text-red-700 bg-white hover:bg-red-50';

                          const pActive = woPriority === prio 
                            ? (prio === 'Low' ? 'bg-slate-100 border-slate-700 ring-1' :
                               prio === 'Medium' ? 'bg-amber-100 border-amber-600 ring-1' :
                               prio === 'High' ? 'bg-orange-100 border-orange-600 ring-1' :
                               'bg-red-150 border-red-600 ring-1 font-black animate-pulse') 
                            : pColors;

                          return (
                            <button
                              key={prio}
                              type="button"
                              onClick={() => setWoPriority(prio)}
                              className={`py-1.5 text-[10px] font-bold rounded-lg border text-center transition-all ${pActive}`}
                            >
                              {prio}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={!woProblem.trim()}
                      className={`w-full py-2 px-4 rounded-xl font-bold flex items-center justify-center gap-1.5 transition-colors text-xs ${
                        woProblem.trim() 
                          ? 'bg-red-600 hover:bg-red-700 text-white shadow-md cursor-pointer' 
                          : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                      }`}
                    >
                      <Flame className="w-4 h-4" />
                      <span>Ajukan WO Segera</span>
                    </button>
                  </form>
                </div>

                {/* Checklist PM task */}
                <div className="space-y-4">
                  <h4 className="font-extrabold text-slate-900 text-xs flex items-center gap-1.5">
                    <CheckSquare className="w-4 h-4 text-emerald-600" />
                    Inspeksi Preventif Rutin (PM Task Lists)
                  </h4>

                  {matchingPMs.length === 0 ? (
                    <div className="border border-dashed rounded-2xl p-8 text-center text-slate-450 bg-slate-50">
                      <Zap className="w-6 h-6 mx-auto text-amber-500 mb-1.5" />
                      <p className="font-bold">Tidak ada jadwal PM aktif</p>
                      <p className="text-[10px]">Mesin ini belum memiliki antrean jadwal maintenance rutin.</p>
                    </div>
                  ) : (
                    <div className="space-y-4 max-h-[300px] overflow-y-auto pr-1">
                      {matchingPMs.map((pm) => (
                        <div key={pm.id} className="bg-emerald-50/40 border border-emerald-150 rounded-2xl p-4 space-y-3 shadow-3xs">
                          <div className="flex items-center justify-between border-b border-emerald-100 pb-1.5">
                            <div>
                              <p className="font-extrabold text-emerald-950 text-[11px] leading-tight">{pm.activity_name}</p>
                              <div className="flex gap-2 text-[9px] text-emerald-700 font-mono font-semibold mt-0.5">
                                <span>Frequensi: {pm.frequency}</span>
                                <span>&bull;</span>
                                <span>Estimasi: {pm.estimated_duration_hours} Jam</span>
                              </div>
                            </div>
                            <span className={`px-2 py-0.2 rounded text-[9.5px] font-mono font-extrabold ${
                              pm.status === 'Completed' ? 'bg-emerald-100 text-emerald-700 border' :
                              pm.status === 'Overdue' ? 'bg-red-100 text-red-700 border border-red-200 animate-pulse' :
                              'bg-amber-100 text-amber-700 border border-amber-200'
                            }`}>
                              {pm.status}
                            </span>
                          </div>

                          {/* Checklist items list */}
                          <div className="space-y-1.5">
                            <span className="text-[9px] text-slate-500 font-black uppercase tracking-wider block">Verifikasi Lapangan</span>
                            {pm.checklist.map((item) => (
                              <label key={item.id} className="flex items-start gap-2 p-1.5 hover:bg-white rounded-lg transition-colors cursor-pointer select-none">
                                <input
                                  type="checkbox"
                                  checked={item.done}
                                  disabled={pm.status === 'Completed'}
                                  onChange={() => handleToggleChecklistItem(pm.id, item.id)}
                                  className="w-3.5 h-3.5 text-indigo-600 bg-slate-50 rounded border-slate-200 focus:ring-indigo-500 mt-0.5 cursor-pointer"
                                />
                                <span className={`text-[10.5px] lead-normal ${item.done ? 'text-slate-400 line-through' : 'text-slate-850 font-medium'}`}>
                                  {item.task}
                                </span>
                              </label>
                            ))}
                          </div>

                          {pm.status !== 'Completed' && (
                            <button
                              onClick={() => handleCompletePM(pm.id, pm.activity_name)}
                              className="w-full mt-2 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-xs transition-colors flex items-center justify-center gap-1 cursor-pointer text-[10.5px]"
                            >
                              <UserCheck className="w-3.5 h-3.5" />
                              <span>Selesaikan Inspeksi PM</span>
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                </div>

              </div>

            </div>
          )}

        </div>

      </div>

      {/* INTERACTIVE DOCUMENT PREVIEW REGION (MODAL LIGHTBOX) */}
      {previewFile && (
        <div className="fixed inset-0 bg-slate-950/85 backdrop-blur-md z-50 flex items-center justify-center p-4 md:p-6 animate-fade-in text-xs">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-4xl h-[85vh] flex flex-col overflow-hidden shadow-2xl">
            
            {/* Preview Header */}
            <div className="bg-slate-850 px-6 py-4 flex items-center justify-between border-b border-slate-800">
              <div className="min-w-0 flex items-center gap-3">
                <div className="p-2 bg-indigo-500/10 border border-indigo-500/20 rounded-lg shrink-0 text-indigo-400">
                  <FileText className="w-4 h-4" />
                </div>
                <div className="min-w-0 text-left">
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold text-white text-sm truncate">{previewFile.name}</span>
                    <span className="bg-indigo-900 text-indigo-300 text-[9px] font-bold px-1.5 py-0.1 border border-indigo-500/20 rounded uppercase shrink-0">
                      {previewFile.type}
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-400 mt-0.5">
                    Diunggah oleh <span className="text-slate-200 font-bold">{previewFile.uploadedBy}</span> &bull; {new Date(previewFile.uploadedAt).toLocaleString('id-ID')} &bull; Ukuran: {previewFile.size}
                  </p>
                </div>
              </div>
              
              <button
                onClick={() => setPreviewFile(null)}
                className="p-1.5 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-white transition-all active:scale-95 cursor-pointer border border-transparent hover:border-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Viewport Controls Toolbar */}
            <div className="bg-slate-900 px-6 py-2.5 flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 text-[11px]">
              <div className="flex items-center gap-1.5">
                <span className="text-slate-400 font-bold uppercase text-[9px] tracking-wider">Perbesaran:</span>
                <span className="font-mono bg-slate-800 text-slate-200 px-2 py-0.5 rounded border border-slate-700 font-bold">
                  {Math.round(scale * 100)}%
                </span>
              </div>

              <div className="flex items-center gap-1">
                <button
                  onClick={() => setScale(s => Math.max(s - 0.2, 0.4))}
                  className="p-1.5 bg-slate-850 border border-slate-750 hover:bg-slate-800 text-slate-300 rounded-lg shadow-3xs hover:text-white transition-colors cursor-pointer flex items-center gap-1 font-bold"
                  title="Zoom Out"
                >
                  <ZoomOut className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span>Perkecil</span>
                </button>

                <button
                  onClick={() => setScale(s => Math.min(s + 0.2, 3.0))}
                  className="p-1.5 bg-slate-850 border border-slate-750 hover:bg-slate-800 text-slate-300 rounded-lg shadow-3xs hover:text-white transition-colors cursor-pointer flex items-center gap-1 font-bold"
                  title="Zoom In"
                >
                  <ZoomIn className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span>Perbesar</span>
                </button>

                <button
                  onClick={() => { setScale(1); setRotation(0); }}
                  className="p-1.5 bg-slate-850 border border-slate-750 hover:bg-slate-800 text-slate-400 rounded-lg shadow-3xs hover:text-white transition-colors cursor-pointer font-bold text-[10px]"
                >
                  Reset
                </button>

                <span className="h-4 w-[1px] bg-slate-750 mx-1"></span>

                <button
                  onClick={() => setRotation(r => (r + 90) % 360)}
                  className="p-1.5 bg-slate-850 border border-slate-750 hover:bg-slate-800 text-slate-300 rounded-lg shadow-3xs hover:text-white transition-all cursor-pointer flex items-center gap-1 font-bold"
                  title="Rotate 90deg"
                >
                  <RotateCw className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span>Putar</span>
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                {previewFile.fileDataUrl && !previewFile.fileDataUrl.startsWith('mock') && (
                  <button
                    onClick={() => {
                      if (previewFile.fileDataUrl) {
                        const w = window.open();
                        if (w) {
                          w.document.write(`<iframe src="${previewFile.fileDataUrl}" style="border:0; top:0px; left:0px; bottom:0px; right:0px; width:100%; height:100%;" allowfullscreen></iframe>`);
                        }
                      }
                    }}
                    className="p-1.5 bg-indigo-650/10 border border-indigo-500/20 hover:bg-indigo-650/20 text-indigo-400 rounded-lg shadow-3xs transition-colors cursor-pointer font-bold text-[10.5px] py-1.5 px-3"
                  >
                    Buka di Tab Baru
                  </button>
                )}

                <button
                  onClick={() => {
                    onAddLog(`Mengunduh berkas operasional: ${previewFile.name}`, 'success');
                    if (previewFile.fileDataUrl && !previewFile.fileDataUrl.startsWith('mock')) {
                      const link = document.createElement('a');
                      link.href = previewFile.fileDataUrl;
                      link.download = previewFile.name;
                      link.click();
                    } else {
                      alert(`Simulasi Pengunduhan Berhasil!\nBerkas: ${previewFile.name}\nSilakan periksa folder unduhan lokal.`);
                    }
                  }}
                  className="p-1.5 bg-emerald-600/15 border border-emerald-500/20 hover:bg-emerald-600/25 text-emerald-400 rounded-lg shadow-3xs transition-colors cursor-pointer flex items-center gap-1 font-bold text-[10.5px] py-1.5 px-3"
                >
                  <Download className="w-3.5 h-3.5 text-slate-550 mr-0.5" />
                  <span>Unduh Dokumen</span>
                </button>
              </div>
            </div>

            {/* Document Contents Viewport */}
            <div className="flex-1 bg-slate-950/80 overflow-auto flex items-center justify-center p-6 relative">
              {/* PDF/Image Interactive Viewer Container */}
              <div 
                className="transition-transform duration-100 ease-out flex items-center justify-center min-w-full"
                style={{ transform: `scale(${scale}) rotate(${rotation}deg)` }}
              >
                
                {/* CASE 1: Actual uploaded image */}
                {previewFile.fileDataUrl && !previewFile.fileDataUrl.startsWith('mock') && previewFile.mimeType?.startsWith('image/') && (
                  <img 
                    src={previewFile.fileDataUrl} 
                    alt={previewFile.name} 
                    className="max-w-full max-h-[60vh] object-contain rounded-xl shadow-2xl border border-slate-800"
                    referrerPolicy="no-referrer"
                  />
                )}

                {/* CASE 2: Actual uploaded PDF */}
                {previewFile.fileDataUrl && !previewFile.fileDataUrl.startsWith('mock') && (previewFile.mimeType === 'application/pdf' || previewFile.name.toLowerCase().endsWith('.pdf')) && (
                  <div className="w-full h-[65vh] bg-white rounded-xl shadow-2xl border border-slate-800 overflow-hidden">
                    <iframe 
                      src={previewFile.fileDataUrl} 
                      className="w-full h-full border-none"
                      title={previewFile.name}
                    />
                  </div>
                )}

                {/* CASE 2b: Raw Non-image Non-PDF files upload fallback */}
                {previewFile.fileDataUrl && !previewFile.fileDataUrl.startsWith('mock') && !previewFile.mimeType?.startsWith('image/') && !previewFile.name.toLowerCase().endsWith('.pdf') && (
                  <div className="bg-slate-900 border border-slate-800 p-8 rounded-2xl max-w-sm text-center space-y-4">
                    <div className="w-16 h-16 bg-indigo-500/10 rounded-full flex items-center justify-center text-indigo-400 mx-auto">
                      <FileText className="w-8 h-8" />
                    </div>
                    <div>
                      <h5 className="font-extrabold text-sm text-white">{previewFile.name}</h5>
                      <p className="text-[11px] text-slate-400 mt-1">
                        File biner format {previewFile.mimeType || 'unknown'} berhasil diunggah dengan aman di internal CMMS PT. Petrocentral.
                      </p>
                    </div>
                    <div className="text-[11px] text-indigo-400 font-mono bg-slate-950 p-2.5 rounded-lg border border-slate-800 mx-auto inline-block">
                      {previewFile.size} &bull; Sesi Aktif Aman
                    </div>
                  </div>
                )}

                {/* CASE 3: MOCK PDF 1 (PANDUAN OPERASIONAL) */}
                {previewFile.fileDataUrl === 'mock-pdf-1' && (
                  <div className="bg-white p-8 font-sans text-slate-800 w-[595px] min-h-[800px] border-[8px] border-double border-slate-300 shadow-xl rounded-sm flex flex-col justify-between text-left select-text z-10 leading-relaxed text-[11px]">
                    <div>
                      <div className="flex justify-between items-center border-b-2 border-indigo-900 pb-3">
                        <div>
                          <div className="font-extrabold text-[13px] text-indigo-950 tracking-wider leading-none">PT. PETROCENTRAL</div>
                          <div className="text-[8px] text-slate-400 font-mono mt-1">INTEGRITAS - KEANDALAN - KESELAMATAN</div>
                        </div>
                        <div>
                          <span className="bg-indigo-100 text-indigo-850 text-[9px] font-black px-2 py-0.5 rounded font-mono border border-indigo-250">DOKUMEN KONTROL MUTU</span>
                        </div>
                      </div>

                      <div className="my-5">
                        <span className="text-[8.5px] font-mono text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded font-bold">ID REK-CAD: CMMS-OP-901-{equipment.equipment_code}</span>
                        <h1 className="text-base font-black text-slate-900 tracking-tight mt-1.5 uppercase leading-none">PANDUAN OPERASIONAL & STARTUP KELAYAKAN</h1>
                        <h2 className="text-[11px] font-bold text-indigo-750 mt-1 uppercase">Sektor Area: {equipment.area} | Unit: {equipment.name}</h2>
                      </div>

                      <div className="grid grid-cols-2 gap-3.5 my-4 bg-slate-50 p-3 rounded-lg border border-slate-200 text-[10.5px]">
                        <div>
                          <p className="text-[7.5px] uppercase font-mono text-slate-400 font-extrabold leading-none">Model Peralatan</p>
                          <p className="font-extrabold text-slate-850 mt-1">{equipment.model}</p>
                        </div>
                        <div>
                          <p className="text-[7.5px] uppercase font-mono text-slate-400 font-extrabold leading-none">Spesifikasi Kelas</p>
                          <p className="font-extrabold text-slate-850 mt-1">{equipment.machine_type}</p>
                        </div>
                        <div>
                          <p className="text-[7.5px] uppercase font-mono text-slate-400 font-extrabold leading-none">Standard Temp Operasional</p>
                          <p className="font-extrabold text-emerald-600 mt-1">35&deg;C - 78&deg;C (Stabil)</p>
                        </div>
                        <div>
                          <p className="text-[7.5px] uppercase font-mono text-slate-400 font-extrabold leading-none">Maksimum Pressure Rating</p>
                          <p className="font-extrabold text-amber-600 mt-1">12.5 Bar @ 1500 RPM</p>
                        </div>
                      </div>

                      <div className="space-y-4 text-slate-700">
                        <div>
                          <h4 className="font-extrabold text-indigo-950 text-[11px] border-b pb-1 mb-1.5 uppercase">1. Prosedur Pra-Startup (Pre-Start Checklist)</h4>
                          <ul className="list-disc pl-4 space-y-1">
                            <li>Periksa level pelumas pada reservoir oli utama. Pastikan gelas ukur berada pada level minimum 60% seleras garis tanda ukur normal.</li>
                            <li>Konfirmasi seluruh katup inlet dan outlet pembuangan pemanas dalam posisi tertutup sempurna.</li>
                            <li>Uji voltase motor penggerak listrik sebelum melepas switch lockout. Pastikan voltase stabil di rentang 380V - 415V AC tanpa fluktuasi tajam.</li>
                          </ul>
                        </div>

                        <div>
                          <h4 className="font-extrabold text-indigo-950 text-[11px] border-b pb-1 mb-1.5 uppercase">2. Prosedur Pengoperasian Utama (Active Operator Checklist)</h4>
                          <ul className="list-disc pl-4 space-y-1">
                            <li>Tekan tombol START pada panel kendali utama. Pantau lonjakan arus ampere (ampere awal maksimum 45A selama inisiasi putaran awal).</li>
                            <li>Biarkan motor idle selama 3-5 menit demi menjamin pelumas menyebar secara efisien ke bantalan bearing utama.</li>
                            <li>Gunakan termometer inframerah untuk mengukur suhu casing bodi luar mesin dalam siklus setiap 1 jam operasional mesin.</li>
                          </ul>
                        </div>
                      </div>
                    </div>

                    <div className="border-t border-slate-200 pt-3 mt-6 flex justify-between items-center text-[8px] text-slate-400 font-mono">
                      <div>PT. PETROCENTRAL &copy; 2026 - DEPARTEMEN MAINTENANCE TEKNIKAL</div>
                      <div>REVISI: 03.11 &bull; HALAMN 1 DARI 1</div>
                    </div>
                  </div>
                )}

                {/* CASE 4: MOCK PDF 2 (SOP PEMELIHARAAN) */}
                {previewFile.fileDataUrl === 'mock-pdf-2' && (
                  <div className="bg-white p-8 font-sans text-slate-800 w-[595px] min-h-[800px] border-[8px] border-double border-slate-300 shadow-xl rounded-sm flex flex-col justify-between text-left select-text z-10 leading-relaxed text-[11px]">
                    <div>
                      <div className="flex justify-between items-center border-b-2 border-slate-905 pb-3">
                        <div>
                          <div className="font-extrabold text-[13px] text-indigo-950 tracking-wider leading-none">PT. PETROCENTRAL</div>
                          <div className="text-[8px] text-slate-400 font-mono mt-1">STANDAR OPERASIONAL PROSEDUR (SOP)</div>
                        </div>
                        <div>
                          <span className="bg-red-50 text-red-800 text-[9px] font-black px-2 py-0.5 rounded font-mono border border-red-250 uppercase">KESELAMATAN K3</span>
                        </div>
                      </div>

                      <div className="my-5">
                        <span className="text-[8.5px] font-mono text-white bg-red-600 px-1.5 py-0.5 rounded font-bold leading-none">NO REK-K3: SOP-SAFE-LOTO-{equipment.equipment_code}</span>
                        <h1 className="text-base font-black text-slate-900 tracking-tight mt-1.5 uppercase leading-none">SOP KESELAMATAN PEMELIHARAAN (LOCKOUT / TAGOUT)</h1>
                        <h2 className="text-[11px] font-bold text-red-750 mt-1 uppercase">Sektor: {equipment.area} | Kode Unit: {equipment.equipment_code}</h2>
                      </div>

                      <div className="mb-4 bg-red-50 p-3 rounded-lg border border-red-150 text-[10px]">
                        <p className="font-black text-red-800 uppercase text-[8.5px] tracking-wider mb-1.5">MANDATORI ALAT PELINDUNG DIRI (APD) LAPANGAN</p>
                        <div className="grid grid-cols-3 gap-2 text-[9px] font-bold text-slate-850 text-center">
                          <div className="bg-white p-1.5 rounded border border-red-200">🪖 Safety Helmet (Kuning)</div>
                          <div className="bg-white p-1.5 rounded border border-red-200">🥽 Goggles Pelindung Mata</div>
                          <div className="bg-white p-1.5 rounded border border-red-200">🥾 Sepatu Sol Baja (K3 S3)</div>
                        </div>
                      </div>

                      <div className="space-y-4 text-slate-700">
                        <div>
                          <h4 className="font-extrabold text-red-900 text-[11px] border-b pb-1 mb-1.5 uppercase border-red-200">1. Alur Isolasi Energi Listrik (LOTO Prosedur)</h4>
                          <p className="mb-1 text-slate-500 font-semibold italic text-[9.5px]">Sebelum membuka casing mesin, mekanik wajib memutus energi listrik:</p>
                          <ul className="list-disc pl-4 space-y-1">
                            <li><strong>Isolasi MCB Utama:</strong> Putus breaker panel listrik 3-phase di gardu kendali, geser tuas switch ke posisi OFF secara sempurna.</li>
                            <li><strong>Pemasangan Padlock &amp; Tag:</strong> Pasang gembok pengaman ganda dan gantung kertas instruksi tag merah menyala bertuliskan <span className="text-red-600 font-bold">"DILARANG DIOPERASIONALKAN - SEDANG DIREPARASI"</span>.</li>
                            <li><strong>Tryout:</strong> Lakukan pengujian manual startup dari panel lokal untuk menjamin unit kehilangan daya simpan sisa secara mandiri.</li>
                          </ul>
                        </div>

                        <div>
                          <h4 className="font-extrabold text-indigo-950 text-[11px] border-b pb-1 mb-1.5 uppercase border-slate-205">2. Prosedur Bongkar-Pasang Gland Packing Gasket</h4>
                          <ul className="list-disc pl-4 space-y-1">
                            <li>Pastikan sisa fluida di dalam casing pompa/kompresor sudah di-drainase penuh tanpa meninggalkan paparan zat kimia korosif.</li>
                            <li>Gunakan torque wrench yang terkalibrasi untuk mengencangkan baut flange secara silang-menyilang guna menghindari keretakan permukaan gland plate.</li>
                          </ul>
                        </div>
                      </div>
                    </div>

                    <div className="border-t border-slate-200 pt-3 mt-6 flex justify-between items-center text-[8px] text-slate-405 font-mono">
                      <div>PT. PETROCENTRAL &copy; 2026 - BIRO KESELAMATAN &amp; KESEHATAN KERJA K3</div>
                      <div>KLASIFIKASI: DOKUMEN INTERNAL MANDATORI &bull; HALAMN 1 DARI 1</div>
                    </div>
                  </div>
                )}

                {/* CASE 5: MOCK IMAGE TECHNICAL DRAWING */}
                {previewFile.fileDataUrl === 'mock-img-1' && (
                  <div className="bg-[#111e2e] p-6 text-indigo-200 w-[590px] min-h-[420px] rounded-2xl shadow-2xl relative border-4 border-slate-700 font-mono text-[9px] flex flex-col justify-between text-left select-none overflow-hidden z-10">
                    {/* Grid background overlay */}
                    <div className="absolute inset-0 bg-[linear-gradient(rgba(99,102,241,0.04)_1px,transparent_1px),linear-gradient(90deg,rgba(99,102,241,0.04)_1px,transparent_1px)] bg-[size:20px_20px] pointer-events-none rounded-2xl"></div>

                    <div className="flex justify-between border-b border-indigo-500/20 pb-2 relative z-10">
                      <div>
                        <span className="font-black text-indigo-400 text-[10px]">CHART NO: PETRO-DRAW-A2-{equipment.equipment_code}</span>
                        <p className="text-slate-400 text-[7px] uppercase font-bold">PT. Petrocentral Engineering Div.</p>
                      </div>
                      <div className="text-right">
                        <span className="bg-indigo-500/10 border border-indigo-500/30 text-indigo-400 text-[8px] font-black px-1.5 py-0.2 rounded font-mono">SCALE 1:15</span>
                      </div>
                    </div>

                    <div className="flex-1 my-4 flex items-center justify-center relative z-10 py-4">
                      <svg className="w-[380px] h-[210px] text-indigo-400" viewBox="0 0 380 220" fill="none" stroke="currentColor" strokeWidth="1.5">
                        <circle cx="190" cy="110" r="55" strokeDasharray="4 2" strokeWidth="0.8" className="opacity-40" />
                        <circle cx="190" cy="110" r="28" strokeWidth="1" />
                        <circle cx="190" cy="110" r="5" fill="currentColor" />
                        
                        <rect x="110" y="70" width="160" height="80" rx="10" strokeWidth="1.8" />
                        
                        <line x1="50" y1="110" x2="330" y2="110" strokeDasharray="10 5" strokeWidth="0.8" className="opacity-60" />
                        <line x1="80" y1="102" x2="300" y2="102" strokeWidth="1" />
                        <line x1="80" y1="118" x2="300" y2="118" strokeWidth="1" />
                        
                        <polygon points="150,70 170,70 160,50" strokeWidth="1.2" />
                        <line x1="160" y1="50" x2="160" y2="25" />
                        <circle cx="160" cy="25" r="8" strokeWidth="1" />
                        
                        <line x1="90" y1="150" x2="290" y2="150" strokeWidth="2.5" />
                        <line x1="120" y1="150" x2="110" y2="175" />
                        <line x1="260" y1="150" x2="270" y2="175" />
                        <line x1="80" y1="175" x2="300" y2="175" strokeWidth="3" />
                        
                        <g className="text-indigo-400/60 text-[7px]" strokeWidth="0.8">
                          <line x1="110" y1="195" x2="270" y2="195" />
                          <path d="M110,195 L115,192 M110,195 L115,198" />
                          <path d="M270,195 L265,192 M270,195 L265,198" />
                          <text x="180" y="192" fill="currentColor" textAnchor="middle" className="text-[7.5px] font-bold">1600 mm (Casing Length)</text>
                          
                          <line x1="110" y1="155" x2="110" y2="200" />
                          <line x1="270" y1="155" x2="270" y2="200" />
                        </g>
                        
                        <g className="text-[8px] font-sans text-indigo-300">
                          <line x1="190" y1="110" x2="230" y2="70" strokeWidth="0.9" />
                          <circle cx="190" cy="110" r="2" fill="currentColor" />
                          <text x="235" y="68" fill="currentColor" className="font-mono text-[7px] font-bold">MAIN INDUCTION ROTOR SHAFT</text>
                          
                          <line x1="160" y1="25" x2="210" y2="25" strokeWidth="0.9" />
                          <text x="215" y="27" fill="currentColor" className="font-mono text-[7px] font-bold">DISCHARGE NOZZLE FLANGE VALVE</text>
                          
                          <line x1="120" y1="150" x2="80" y2="140" strokeWidth="0.9" />
                          <circle cx="120" cy="150" r="2" fill="currentColor" />
                          <text x="5" y="137" fill="currentColor" className="font-mono text-[7.2px] font-bold">VIBRATION SPRING FLOOR BEARING</text>
                        </g>
                      </svg>
                    </div>

                    <div className="bg-[#0b131f] border border-indigo-500/10 p-3 rounded-xl flex items-center justify-between z-10 relative">
                      <div className="space-y-1">
                        <div className="text-[7px] text-slate-400 font-bold uppercase tracking-wider">Aset CMMS Unit</div>
                        <div className="font-extrabold text-white text-[10px] leading-none">{equipment.name}</div>
                        <div className="text-[8px] text-indigo-400 font-mono font-bold leading-none mt-1">NO REF: {equipment.equipment_code}</div>
                      </div>
                      
                      <div className="text-right border-l pl-3 border-indigo-500/15 py-1 font-mono text-[7px] text-indigo-300/80 space-y-0.5">
                        <div><strong>REVISION:</strong> 04.C (APPROVED)</div>
                        <div><strong>DRAWN BY:</strong> TEKNIKAL ENG</div>
                        <div><strong>RELEASE DATE:</strong> 14/06/2026</div>
                      </div>
                    </div>
                  </div>
                )}

              </div>
            </div>

            {/* Viewport Footer */}
            <div className="bg-slate-850 px-6 py-3 flex items-center justify-between border-t border-slate-800 text-slate-400">
              <span className="font-mono text-[9px]">PT. Petrocentral Portal Mutu Terpadu &bull; CMMS Mobile Hub</span>
              <span className="text-[10px] flex items-center gap-1">
                <Info className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                Gunakan kontrol di atas untuk mengatur penayangan visual file.
              </span>
            </div>

          </div>
        </div>
      )}
    </div>
  );
}
