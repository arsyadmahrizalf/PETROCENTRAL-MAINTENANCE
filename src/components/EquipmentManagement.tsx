/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect, useRef } from 'react';
import { 
  Cpu, 
  Search, 
  Filter, 
  Plus, 
  Edit3, 
  Trash2, 
  Play, 
  PowerOff,
  Briefcase,
  Layers,
  MapPin,
  Settings,
  Calendar,
  X,
  AlertTriangle,
  FileCheck,
  QrCode,
  FileText,
  Camera,
  RefreshCw,
  Zap,
  ZapOff
} from 'lucide-react';
import { Equipment, MockUser, MockMaintenanceRecord, WorkOrder, PreventiveMaintenance } from '../types';
import EquipmentAssetPortal from './EquipmentAssetPortal';
import { Html5Qrcode } from 'html5-qrcode';

interface EquipmentManagementProps {
  currentUser: MockUser;
  equipment: Equipment[];
  setEquipment: React.Dispatch<React.SetStateAction<Equipment[]>>;
  onAddLog: (text: string, type: 'success' | 'warn' | 'info') => void;
  records?: MockMaintenanceRecord[];
  setRecords?: React.Dispatch<React.SetStateAction<MockMaintenanceRecord[]>>;
  workOrders?: WorkOrder[];
  setWorkOrders?: React.Dispatch<React.SetStateAction<WorkOrder[]>>;
  pms?: PreventiveMaintenance[];
  setPms?: React.Dispatch<React.SetStateAction<PreventiveMaintenance[]>>;
  selectedPortalEquipment?: Equipment | null;
  setSelectedPortalEquipment?: React.Dispatch<React.SetStateAction<Equipment | null>>;
}

export default function EquipmentManagement({
  currentUser,
  equipment,
  setEquipment,
  onAddLog,
  records = [],
  setRecords = () => {},
  workOrders = [],
  setWorkOrders = () => {},
  pms = [],
  setPms = () => {},
  selectedPortalEquipment: propSelectedPortalEquipment,
  setSelectedPortalEquipment: propSetSelectedPortalEquipment
}: EquipmentManagementProps) {
  // Filters & Search State
  const [searchTerm, setSearchTerm] = useState('');
  const [filterCode, setFilterCode] = useState('');
  const [filterArea, setFilterArea] = useState('all');
  const [filterDept, setFilterDept] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');

  // Form Modal States
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Equipment | null>(null);

  // Equipment Asset Portal & scanner states
  const [localSelectedPortalEquipment, setLocalSelectedPortalEquipment] = useState<Equipment | null>(null);
  const selectedPortalEquipment = propSelectedPortalEquipment !== undefined ? propSelectedPortalEquipment : localSelectedPortalEquipment;
  const setSelectedPortalEquipment = propSetSelectedPortalEquipment !== undefined ? propSetSelectedPortalEquipment : setLocalSelectedPortalEquipment;
  const isGlobalPortalHandled = propSelectedPortalEquipment !== undefined;

  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [scannedResultError, setScannedResultError] = useState<string | null>(null);

  // Real QR mobile scanner state
  interface CameraDevice { id: string; label: string; }
  const [cameras, setCameras] = useState<CameraDevice[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>('');
  const [isFlashlightOn, setIsFlashlightOn] = useState<boolean>(false);
  const [flashlightSupported, setFlashlightSupported] = useState<boolean>(false);
  const [cameraAccessFailed, setCameraAccessFailed] = useState<boolean>(false);
  const [isSecure, setIsSecure] = useState<boolean>(true);
  const [isCameraLoading, setIsCameraLoading] = useState<boolean>(false);

  const scannerInstRef = useRef<Html5Qrcode | null>(null);
  const isTransitioningRef = useRef<boolean>(false);

  // Helper to handle decode QR value & auto navigate to Equipment detail page
  const handleScannedValue = (decodedText: string) => {
    // Extract ID from URL
    let detectedId = '';
    if (decodedText.includes('/equipment/')) {
      const parts = decodedText.split('/equipment/');
      const rawId = parts[parts.length - 1] || '';
      const cleanIdNoParams = rawId.split('?')[0].split('#')[0];
      detectedId = cleanIdNoParams.replace(/\/+$/, '').trim();
    } else {
      detectedId = decodedText.trim();
    }

    const matched = equipment.find(eq => eq.id === detectedId || eq.equipment_code === detectedId);
    if (matched) {
      onAddLog(`Pindai QR Berhasil: ${matched.name} (${matched.equipment_code}) terdeteksi!`, 'success');
      setSelectedPortalEquipment(matched);
      setIsScanning(false);
    } else {
      // Try code exact matching
      const matchedByCode = equipment.find(eq => eq.equipment_code.toLowerCase() === detectedId.toLowerCase());
      if (matchedByCode) {
        onAddLog(`Pindai QR Berhasil: ${matchedByCode.name} (${matchedByCode.equipment_code}) terdeteksi!`, 'success');
        setSelectedPortalEquipment(matchedByCode);
        setIsScanning(false);
      } else {
        setScannedResultError(`Peralatan dengan kode "${detectedId}" tidak terdaftar di database pabrik.`);
      }
    }
  };

  // Real mobile QR scan control cycle using HTML5 QR Code API
  useEffect(() => {
    let activeScanner: Html5Qrcode | null = null;
    let isMounted = true;

    if (!isScanning) {
      const stopAll = async () => {
        if (isTransitioningRef.current) return;
        if (scannerInstRef.current) {
          isTransitioningRef.current = true;
          try {
            if (scannerInstRef.current.isScanning) {
              await scannerInstRef.current.stop();
            }
          } catch (e) {
            console.warn("Error stopping scanner in non-scanning effect:", e);
          } finally {
            scannerInstRef.current = null;
            isTransitioningRef.current = false;
          }
        }
      };
      stopAll();

      setFlashlightSupported(false);
      setIsFlashlightOn(false);
      setCameraAccessFailed(false);
      setIsCameraLoading(false);
      return;
    }

    // Since we are scanning, wait for the DOM element to be guaranteed present
    const startTimeout = setTimeout(async () => {
      if (!isMounted || !isScanning) return;

      const element = document.getElementById("qr-reader-element");
      if (!element) {
        console.warn("Scanner element not found in DOM yet.");
        return;
      }

      // Check protocol security
      const secure = window.location.protocol === 'https:' || 
                     window.location.hostname === 'localhost' || 
                     window.location.hostname === '127.0.0.1';
      setIsSecure(secure);
      if (!secure) {
        setScannedResultError("Camera access requires HTTPS or localhost.");
        setCameraAccessFailed(true);
        return;
      }

      setIsCameraLoading(true);
      setScannedResultError(null);
      setCameraAccessFailed(false);

      try {
        if (isTransitioningRef.current) return;
        isTransitioningRef.current = true;

        // Clean up any stale instances first
        if (scannerInstRef.current) {
          try {
            if (scannerInstRef.current.isScanning) {
              await scannerInstRef.current.stop();
            }
          } catch(e) {
            console.warn("Pre-cleanup error:", e);
          }
          scannerInstRef.current = null;
        }

        const scanner = new Html5Qrcode("qr-reader-element");
        scannerInstRef.current = scanner;
        activeScanner = scanner;

        let activeCameraConfig: any = { facingMode: "environment" };
        if (selectedCameraId) {
          activeCameraConfig = { deviceId: { exact: selectedCameraId } };
        }

        await scanner.start(
          activeCameraConfig,
          {
            fps: 15,
            qrbox: { width: 220, height: 220 }
          },
          (decodedText) => {
            handleScannedValue(decodedText);
          },
          () => {
            // Ignored errorCallback for performance stability
          }
        );

        if (!isMounted) {
          // If unmounted while starting, stop right away
          if (scanner.isScanning) {
            await scanner.stop();
          }
          scannerInstRef.current = null;
          isTransitioningRef.current = false;
          return;
        }

        setIsCameraLoading(false);
        setCameraAccessFailed(false);
        isTransitioningRef.current = false;

        // Check flashlight support
        try {
          const tracks = (scanner as any).getRunningTrack();
          const track = Array.isArray(tracks) ? tracks[0] : tracks;
          if (track && typeof track.getCapabilities === 'function') {
            const caps = track.getCapabilities();
            if (caps.torch) {
              setFlashlightSupported(true);
            }
          }
        } catch(e) {
          console.warn("Flashlight capabilities check failed:", e);
        }

        // Fetch cameras
        try {
          const devices = await Html5Qrcode.getCameras();
          if (devices && devices.length > 0 && isMounted) {
            const formatted = devices.map(d => ({ id: d.id, label: d.label }));
            setCameras(formatted);
            if (!selectedCameraId) {
              setSelectedCameraId(devices[0].id);
            }
          }
        } catch (e) {
          console.warn("Retrieving cameras failed:", e);
        }

      } catch (err) {
        console.error("Camera startup failed:", err);
        if (isMounted) {
          setIsCameraLoading(false);
          setCameraAccessFailed(true);
          setScannedResultError("Unable to access the camera.");
        }
        scannerInstRef.current = null;
        isTransitioningRef.current = false;
      }
    }, 100);

    return () => {
      isMounted = false;
      clearTimeout(startTimeout);

      // Clean up async helper
      const cleanUpScanner = async () => {
        if (activeScanner) {
          try {
            if (activeScanner.isScanning) {
              await activeScanner.stop();
            }
          } catch(e) {
            console.warn("Cleanup stop scanner error:", e);
          }
          if (scannerInstRef.current === activeScanner) {
            scannerInstRef.current = null;
          }
        }
      };
      
      cleanUpScanner();
    };
  }, [isScanning, selectedCameraId]);

  // Flashlight toggle handler
  const toggleFlashlight = async () => {
    try {
      if (scannerInstRef.current) {
        const tracks = (scannerInstRef.current as any).getRunningTrack();
        const track = Array.isArray(tracks) ? tracks[0] : tracks;
        if (track && typeof track.getCapabilities === 'function') {
          const capabilities = track.getCapabilities();
          if (capabilities.torch) {
            const nextState = !isFlashlightOn;
            await track.applyConstraints({
              advanced: [{ torch: nextState }]
            });
            setIsFlashlightOn(nextState);
            onAddLog(`Lampu senter ${nextState ? 'Dinyalakan' : 'Dimatikan'}`, 'info');
          } else {
            alert("Senter tidak didukung kamera.");
          }
        }
      }
    } catch(err) {
      console.error("Senter toggle error", err);
    }
  };

  // Form Fields State
  const [formCode, setFormCode] = useState('');
  const [formName, setFormName] = useState('');
  const [formArea, setFormArea] = useState('');
  const [formDept, setFormDept] = useState('Machining');
  const [formMachineType, setFormMachineType] = useState('');
  const [formManufacturer, setFormManufacturer] = useState('');
  const [formModel, setFormModel] = useState('');
  const [formInstallationDate, setFormInstallationDate] = useState(new Date().toISOString().slice(0, 10));
  const [formStatus, setFormStatus] = useState<'Running' | 'Standby' | 'Retired'>('Running');

  // Authority levels
  const isAdmin = currentUser.role === 'Admin';
  const isSupervisor = currentUser.role === 'Supervisor';
  const canEdit = isAdmin || isSupervisor;
  const canDelete = isAdmin;
  const canAdd = isAdmin;

  // Options lists for filters
  const areaOptions = useMemo(() => {
    return Array.from(new Set(equipment.map(e => e.area))).filter(Boolean);
  }, [equipment]);

  const deptOptions = useMemo(() => {
    return Array.from(new Set(equipment.map(e => e.department))).filter(Boolean);
  }, [equipment]);

  // Open modal for either Add or Edit
  const handleOpenModal = (item?: Equipment) => {
    if (item) {
      setEditingItem(item);
      setFormCode(item.equipment_code);
      setFormName(item.name);
      setFormArea(item.area);
      setFormDept(item.department);
      setFormMachineType(item.machine_type);
      setFormManufacturer(item.manufacturer);
      setFormModel(item.model);
      setFormInstallationDate(item.installation_date);
      setFormStatus(item.status);
    } else {
      setEditingItem(null);
      setFormCode(`EQ-${Math.floor(Math.random() * 9000 + 1000)}`);
      setFormName('');
      setFormArea('');
      setFormDept('Machining');
      setFormMachineType('');
      setFormManufacturer('');
      setFormModel('');
      setFormInstallationDate(new Date().toISOString().slice(0, 10));
      setFormStatus('Running');
    }
    setIsModalOpen(true);
  };

  // Submit Modal Form
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!formCode || !formName || !formArea || !formDept) {
      alert('Mohon isi semua kolom wajib!');
      return;
    }

    if (editingItem) {
      // Edit mode
      setEquipment(prev => {
        const next = prev.map(item => item.id === editingItem.id ? {
          ...item,
          equipment_code: formCode,
          name: formName,
          area: formArea,
          department: formDept,
          machine_type: formMachineType || 'Machinery',
          manufacturer: formManufacturer || 'N/A',
          model: formModel || 'N/A',
          installation_date: formInstallationDate,
          status: formStatus
        } : item);
        localStorage.setItem('cmms_equipment_v2', JSON.stringify(next));
        return next;
      });
      onAddLog(`Aset Peralatan Diperbarui: ${formCode} - ${formName} oleh ${currentUser.full_name}`, 'success');
    } else {
      // Add mode
      const newItem: Equipment = {
        id: `eq-gen-${Date.now()}`,
        equipment_code: formCode,
        name: formName,
        area: formArea,
        department: formDept,
        machine_type: formMachineType || 'Machinery',
        manufacturer: formManufacturer || 'N/A',
        model: formModel || 'N/A',
        installation_date: formInstallationDate,
        status: formStatus,
        created_at: new Date().toISOString()
      };
      setEquipment(prev => {
        const next = [...prev, newItem];
        localStorage.setItem('cmms_equipment_v2', JSON.stringify(next));
        return next;
      });
      onAddLog(`Aset Peralatan Terdaftar: ${formCode} - ${formName} ditambahkan ke sistem oleh ${currentUser.full_name}`, 'success');
    }

    setIsModalOpen(false);
  };

  // Delete equipment
  const handleDelete = (id: string, code: string, name: string) => {
    if (!window.confirm(`Apakah Anda yakin ingin menghapus Unit Peralatan ${code} - ${name}? Tindakan ini bersifat permanen.`)) {
      return;
    }

    setEquipment(prev => {
      const next = prev.filter(item => item.id !== id);
      localStorage.setItem('cmms_equipment_v2', JSON.stringify(next));
      return next;
    });

    onAddLog(`Aset Terhapus: ${code} dihapus oleh Administrator`, 'warn');
  };

  // Toggle status shortcut (Activate / Deactivate)
  const handleToggleStatus = (id: string, currentStatus: 'Running' | 'Standby' | 'Retired') => {
    const nextStatus: 'Running' | 'Standby' | 'Retired' = currentStatus === 'Running' ? 'Standby' : 'Running';
    
    setEquipment(prev => {
      const next = prev.map(item => item.id === id ? { ...item, status: nextStatus } : item);
      localStorage.setItem('cmms_equipment_v2', JSON.stringify(next));
      return next;
    });

    const targetItem = equipment.find(e => e.id === id);
    onAddLog(`Kondisi Alat Berubah: ${targetItem?.equipment_code} beralih ke status "${nextStatus}"`, 'info');
  };

  // Filtering Logic
  const filteredEquipment = useMemo(() => {
    return equipment.filter(item => {
      // Text search (checks code and name)
      const matchesSearch = item.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
                            item.equipment_code.toLowerCase().includes(searchTerm.toLowerCase());
      
      const matchesCode = filterCode ? item.equipment_code.toLowerCase().includes(filterCode.toLowerCase()) : true;
      const matchesArea = filterArea !== 'all' ? item.area === filterArea : true;
      const matchesDept = filterDept !== 'all' ? item.department === filterDept : true;
      const matchesStatus = filterStatus !== 'all' ? item.status === filterStatus : true;

      return matchesSearch && matchesCode && matchesArea && matchesDept && matchesStatus;
    });
  }, [equipment, searchTerm, filterCode, filterArea, filterDept, filterStatus]);

  return (
    <div className="space-y-6">
      
      {/* MODULE HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b pb-5">
        <div>
          <h2 className="text-lg font-black text-slate-900 flex items-center gap-2">
            <Cpu className="w-5 h-5 text-indigo-600" />
            Equipment Management (Daftar Aset Kilang)
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Pantau keandalan aset instrumen pabrik PT. PETROCENTRAL. Cari, filter, tambahkan, serta ganti spesifikasi manufaktur mesin.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 shrink-0">
          <button
            onClick={() => {
              setScannedResultError(null);
              setIsScanning(true);
            }}
            className="flex items-center justify-center gap-1.5 bg-slate-900 hover:bg-black text-white font-bold py-2.5 px-4 rounded-xl text-xs shadow-md active:scale-95 transition-all cursor-pointer font-sans"
            id="btn-scan-qr-header"
          >
            <Camera className="w-4.5 h-4.5 text-indigo-400 shrink-0" />
            <span>Pindai QR Mesin</span>
          </button>

          {canAdd && (
            <button
              onClick={() => handleOpenModal()}
              className="flex items-center justify-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2.5 px-4 rounded-xl text-xs shadow-md active:scale-95 transition-all cursor-pointer font-sans"
            >
              <Plus className="w-4 h-4" />
              <span>Daftarkan Aset Baru</span>
            </button>
          )}
        </div>
      </div>

      {/* FILTER CONTROLS */}
      <div className="bg-slate-50 border p-4 rounded-2xl grid grid-cols-1 md:grid-cols-5 gap-4 items-end text-xs">
        {/* Search */}
        <div className="space-y-1 md:col-span-1">
          <label className="text-[10px] font-extrabold uppercase text-slate-500 flex items-center gap-1">
            <Search className="w-3 h-3 text-slate-400" /> Kata Kunci Aset
          </label>
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Cari Code / Nama..."
            className="w-full text-xs px-3 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 text-slate-800"
          />
        </div>

        {/* Filter Code */}
        <div className="space-y-1">
          <label className="text-[10px] font-extrabold uppercase text-slate-500">Kode Alat (Spesifik)</label>
          <input
            type="text"
            value={filterCode}
            onChange={(e) => setFilterCode(e.target.value)}
            placeholder="e.g. CNC"
            className="w-full text-xs px-3 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 text-slate-800"
          />
        </div>

        {/* Filter Area */}
        <div className="space-y-1">
          <label className="text-[10px] font-extrabold uppercase text-slate-500 flex items-center gap-1">
            <MapPin className="w-3 h-3 text-slate-400" /> Area Kerja / Sektor
          </label>
          <select
            value={filterArea}
            onChange={(e) => setFilterArea(e.target.value)}
            className="w-full text-xs px-3 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 text-slate-800"
          >
            <option value="all">Semua Area</option>
            {areaOptions.map((area, idx) => (
              <option key={idx} value={area}>{area}</option>
            ))}
          </select>
        </div>

        {/* Filter Dept */}
        <div className="space-y-1">
          <label className="text-[10px] font-extrabold uppercase text-slate-500 flex items-center gap-1">
            <Briefcase className="w-3 h-3 text-slate-400" /> Departemen
          </label>
          <select
            value={filterDept}
            onChange={(e) => setFilterDept(e.target.value)}
            className="w-full text-xs px-3 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 text-slate-800"
          >
            <option value="all">Semua Departemen</option>
            {deptOptions.map((dept, idx) => (
              <option key={idx} value={dept}>{dept}</option>
            ))}
          </select>
        </div>

        {/* Filter Status */}
        <div className="space-y-1">
          <label className="text-[10px] font-extrabold uppercase text-slate-500">Status Operasi</label>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="w-full text-xs px-3 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 text-slate-800"
          >
            <option value="all">Semua Status</option>
            <option value="Running">Running (Aktif)</option>
            <option value="Standby">Standby (Siaga)</option>
            <option value="Retired">Retired (Pensiun)</option>
          </select>
        </div>
      </div>

      {/* TABLE DATA LIST */}
      <div className="bg-white border rounded-2xl overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                <th className="py-3 px-4">Equipment Code</th>
                <th className="py-3 px-4">Equipment Name</th>
                <th className="py-3 px-4">Area & Dept</th>
                <th className="py-3 px-4">Type / Model</th>
                <th className="py-3 px-4">Manufaktur</th>
                <th className="py-3 px-4">Tgl Instalasi</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-center">Portal & Tindakan</th>
              </tr>
            </thead>
            <tbody>
              {filteredEquipment.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-450 border-b">
                    <AlertTriangle className="w-6 h-6 mx-auto text-amber-500 mb-2" />
                    <p className="font-bold">Aset tidak ditemukan</p>
                    <p className="text-[11px]">Silakan sesuaikan filter pencarian atau masukan kata kunci pencarian baru.</p>
                  </td>
                </tr>
              ) : (
                filteredEquipment.map((item) => {
                  const statusStyles = 
                    item.status === 'Running' 
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200' 
                      : item.status === 'Standby'
                      ? 'bg-amber-50 text-amber-700 border-amber-200'
                      : 'bg-red-50 text-red-700 border-red-200';

                  return (
                    <tr key={item.id} className="border-b border-slate-100 hover:bg-slate-50 transition-colors">
                      <td className="py-3.5 px-4 font-mono font-extrabold text-indigo-600">
                        {item.equipment_code}
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="font-bold text-slate-900">{item.name}</div>
                        <div className="text-[10px] text-slate-450 font-mono">ID: {item.id}</div>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="font-medium text-slate-800 flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-slate-400 shrink-0" /> {item.area}
                        </div>
                        <div className="text-[10px] font-semibold text-slate-450 flex items-center gap-1 mt-0.5">
                          <Briefcase className="w-3 h-3 text-slate-400 shrink-0" /> {item.department}
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="font-bold text-slate-800">{item.machine_type}</div>
                        <div className="text-[10.5px] font-mono text-slate-500 mt-0.5">Model: {item.model}</div>
                      </td>

                      <td className="py-3.5 px-4 text-slate-600 font-medium">
                        {item.manufacturer}
                      </td>

                      <td className="py-3.5 px-4 font-mono text-slate-500">
                        {item.installation_date}
                      </td>

                      <td className="py-3.5 px-4">
                        <span className={`inline-flex px-2 py-0.5 rounded text-[10px] font-mono font-bold leading-normal border ${statusStyles}`}>
                          ● {item.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-center col-span-1">
                        <div className="inline-flex items-center gap-1.5 justify-center">
                          {/* Portal Open Button */}
                          <button
                            onClick={() => setSelectedPortalEquipment(item)}
                            className="p-1 px-2 hover:bg-indigo-600 text-indigo-700 hover:text-white bg-indigo-50 border border-indigo-200 hover:border-indigo-600 rounded-lg transition-colors flex items-center gap-1 font-bold text-[10px] shadow-3xs cursor-pointer select-none"
                            title="Buka Portal Detail Spesifikasi, QR, & Dokumen"
                          >
                            <QrCode className="w-3.5 h-3.5 shrink-0" />
                            <span>Portal</span>
                          </button>

                          {canEdit && (
                            <div className="inline-flex gap-1 border-l pl-1.5 ml-0.5 border-slate-200">
                              {/* Toggle Condition State (Activate/Deactivate) */}
                              {isAdmin && (
                                <button
                                  onClick={() => handleToggleStatus(item.id, item.status)}
                                  className={`p-1.5 rounded-lg border transition-colors ${
                                    item.status === 'Running'
                                      ? 'bg-amber-50 hover:bg-amber-100 text-amber-600 border-amber-200'
                                      : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-600 border-emerald-200'
                                  }`}
                                  title={item.status === 'Running' ? 'Alihkan ke Siaga (Standby)' : 'Aktifkan (Running)'}
                                >
                                  {item.status === 'Running' ? <PowerOff className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                                </button>
                              )}

                              {/* Edit */}
                              <button
                                onClick={() => handleOpenModal(item)}
                                className="p-1.5 bg-slate-50 hover:bg-indigo-50 hover:text-indigo-600 text-slate-600 border border-slate-200 hover:border-indigo-200 rounded-lg transition-colors"
                                title="Edit Detail Aset"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>

                              {/* Delete */}
                              {canDelete && (
                                <button
                                  onClick={() => handleDelete(item.id, item.equipment_code, item.name)}
                                  className="p-1.5 bg-rose-50 hover:bg-rose-600 text-rose-600 hover:text-white border border-rose-200 hover:border-rose-600 rounded-lg transition-colors"
                                  title="Hapus Aset Permanen"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL WINDOW FOR ADD / EDIT */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-white border rounded-2xl max-w-lg w-full shadow-xl overflow-hidden flex flex-col my-8 max-h-[90vh]">
            {/* Header */}
            <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Cpu className="w-4.5 h-4.5 text-indigo-400" />
                <h3 className="font-bold text-sm tracking-wide uppercase">
                  {editingItem ? 'Edit Detail Aset' : 'Registrasi Aset Kilang Baru'}
                </h3>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-white transition-colors"
              >
                <X className="w-4.5 h-4.5" />
              </button>
            </div>

            {/* Form Box */}
            <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs overflow-y-auto flex-1">
              <div className="grid grid-cols-2 gap-4">
                
                {/* Code */}
                <div className="space-y-1">
                  <label className="text-[10px] font-extrabold uppercase text-slate-500">Equipment Code <span className="text-red-500">*</span></label>
                  <input
                    type="text"
                    required
                    value={formCode}
                    onChange={(e) => setFormCode(e.target.value.toUpperCase())}
                    placeholder="e.g. CNC-M102"
                    className="w-full text-xs px-3 py-2 bg-slate-50 border rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 text-slate-800 font-mono font-bold"
                  />
                </div>

                {/* Name */}
                <div className="space-y-1 col-span-2">
                  <label className="text-[10px] font-extrabold uppercase text-slate-500">Equipment Name <span className="text-red-500">*</span></label>
                  <input
                    type="text"
                    required
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="e.g. Heat Exchanger Boiler"
                    className="w-full text-xs px-3 py-2 bg-slate-50 border rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 text-slate-800"
                  />
                </div>

                {/* Area Location */}
                <div className="space-y-1">
                  <label className="text-[10px] font-extrabold uppercase text-slate-500">Area / Lokasi <span className="text-red-500">*</span></label>
                  <input
                    type="text"
                    required
                    value={formArea}
                    onChange={(e) => setFormArea(e.target.value)}
                    placeholder="e.g. Utility Building Floor 1"
                    className="w-full text-xs px-3 py-2 bg-slate-50 border rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 text-slate-800"
                  />
                </div>

                {/* Department */}
                <div className="space-y-1">
                  <label className="text-[10px] font-extrabold uppercase text-slate-500">Departemen <span className="text-red-500">*</span></label>
                  <select
                    value={formDept}
                    onChange={(e) => setFormDept(e.target.value)}
                    className="w-full text-xs px-3 py-2 bg-slate-50 border rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 text-slate-800"
                  >
                    <option value="Machining">Machining</option>
                    <option value="Assembly">Assembly</option>
                    <option value="Utility">Utility</option>
                    <option value="Packaging">Packaging</option>
                  </select>
                </div>

                {/* Machine Type */}
                <div className="space-y-1">
                  <label className="text-[10px] font-extrabold uppercase text-slate-500">Machine Type</label>
                  <input
                    type="text"
                    value={formMachineType}
                    onChange={(e) => setFormMachineType(e.target.value)}
                    placeholder="e.g. High Pressure Boiler"
                    className="w-full text-xs px-3 py-2 bg-slate-50 border rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 text-slate-800"
                  />
                </div>

                {/* Model */}
                <div className="space-y-1">
                  <label className="text-[10px] font-extrabold uppercase text-slate-500">Model / Type No</label>
                  <input
                    type="text"
                    value={formModel}
                    onChange={(e) => setFormModel(e.target.value)}
                    placeholder="e.g. MX-200S"
                    className="w-full text-xs px-3 py-2 bg-slate-50 border rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 text-slate-800"
                  />
                </div>

                {/* Manufacturer */}
                <div className="space-y-1 col-span-2">
                  <label className="text-[10px] font-extrabold uppercase text-slate-500">Manufacturer (Manufaktur)</label>
                  <input
                    type="text"
                    value={formManufacturer}
                    onChange={(e) => setFormManufacturer(e.target.value)}
                    placeholder="e.g. Mitsubishi Heavy Industries"
                    className="w-full text-xs px-3 py-2 bg-slate-50 border rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 text-slate-800"
                  />
                </div>

                {/* Installation Date */}
                <div className="space-y-1">
                  <label className="text-[10px] font-extrabold uppercase text-slate-500">Tanggal Instalasi</label>
                  <input
                    type="date"
                    value={formInstallationDate}
                    onChange={(e) => setFormInstallationDate(e.target.value)}
                    className="w-full text-xs px-3 py-2 bg-slate-50 border rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 text-slate-800"
                  />
                </div>

                {/* Status */}
                <div className="space-y-1">
                  <label className="text-[10px] font-extrabold uppercase text-slate-500">Status Operasional</label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as any)}
                    className="w-full text-xs px-3 py-2 bg-slate-50 border rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 text-slate-800"
                  >
                    <option value="Running">Running</option>
                    <option value="Standby">Standby</option>
                    <option value="Retired">Retired</option>
                  </select>
                </div>

              </div>

              {/* Footer */}
              <div className="flex justify-end gap-2.5 pt-4 border-t mt-4">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 border rounded-xl font-bold hover:bg-slate-50 text-slate-600 transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl shadow-md transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <FileCheck className="w-4 h-4" /> Save changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SCANNING OVERLAY MODAL */}
      {isScanning && (
        <div className="fixed inset-0 bg-slate-900/85 backdrop-blur-xs flex items-center justify-center p-2 z-50 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-800 text-white rounded-3xl max-w-[95vw] sm:max-w-md max-h-[90vh] overflow-y-auto w-full p-6 shadow-2xl relative overflow-hidden flex flex-col space-y-4 animate-in fade-in zoom-in-95 duration-200">
            
            {/* Ambient glowing radial effect */}
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-64 h-64 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />

            <div className="flex items-center justify-between border-b border-slate-800 pb-3 z-10">
              <div className="flex items-center gap-2">
                <Camera className="w-5 h-5 text-indigo-400 animate-pulse" />
                <h3 className="font-extrabold text-sm text-slate-100 font-sans">Live QR Mobile Scanner</h3>
              </div>
              <button
                onClick={() => setIsScanning(false)}
                className="p-1 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-white transition-all cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4 z-10">
              {/* Loader or state info */}
              {isCameraLoading && (
                <div className="flex flex-col items-center justify-center py-6 space-y-2 text-slate-400 text-xs">
                  <RefreshCw className="w-6 h-6 animate-spin text-indigo-500" />
                  <span className="font-semibold">Starting camera stream...</span>
                </div>
              )}

              {/* HTTPS or hostname security warning */}
              {!isSecure && (
                <div className="bg-red-500/15 border border-red-500/35 p-4 rounded-xl text-center space-y-2">
                  <AlertTriangle className="w-6 h-6 text-red-500 mx-auto" />
                  <p className="text-red-400 font-bold text-xs">Camera access requires HTTPS or localhost.</p>
                  <p className="text-[10px] text-slate-455">Pelanggaran protokol keamanan peramban. Sesi kamera dinonaktifkan.</p>
                </div>
              )}

              {/* The Live Video Element Box */}
              {isSecure && !cameraAccessFailed && (
                <div className="flex flex-col items-center space-y-3">
                  <div className="relative border-2 border-indigo-500/30 rounded-2xl bg-black overflow-hidden flex items-center justify-center w-[280px] h-[280px]">
                    <div id="qr-reader-element" className="absolute inset-0 w-full h-full" />
                    
                    {/* Targeting reticle overlay overlaying html5-qrcode video */}
                    <div className="absolute w-44 h-44 border-2 border-indigo-500 rounded-2xl pointer-events-none opacity-40 animate-pulse flex items-center justify-center">
                      <div className="w-2 h-2 bg-indigo-500 rounded-full" />
                    </div>
                  </div>

                  <span className="text-[10px] text-indigo-300 font-semibold tracking-wider uppercase text-center block">
                    Pindai Kode QR Pada Mesin
                  </span>

                  {/* Camera control actions */}
                  <div className="flex flex-wrap items-center justify-center gap-2 w-full pt-1">
                    {/* Camera Switch Dropdown */}
                    {cameras.length > 1 && (
                      <div className="flex items-center gap-1 bg-slate-950 border border-slate-800 rounded-lg px-2 py-1 text-[11px] text-slate-300">
                        <RefreshCw className="w-3 h-3 text-indigo-400" />
                        <select
                          value={selectedCameraId}
                          onChange={(e) => setSelectedCameraId(e.target.value)}
                          className="bg-transparent border-none text-slate-200 focus:outline-none focus:ring-0 max-w-[120px] font-medium text-xs"
                        >
                          {cameras.map((cam, idx) => (
                            <option key={cam.id} value={cam.id} className="bg-slate-900 text-white">
                              Camera {idx + 1}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {/* Flashlight Toggle */}
                    {flashlightSupported && (
                      <button
                        onClick={toggleFlashlight}
                        className={`flex items-center gap-1.5 px-3 py-1 rounded-lg border text-[11px] font-bold transition-all cursor-pointer ${
                          isFlashlightOn 
                            ? 'bg-amber-600/20 border-amber-500/40 text-amber-300' 
                            : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                        }`}
                      >
                        {isFlashlightOn ? <Zap className="w-3 h-3 text-amber-400 animate-pulse" /> : <ZapOff className="w-3 h-3" />}
                        <span>Senter</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Scanned errors or unrecognized formats */}
              {scannedResultError && !cameraAccessFailed && (
                <div className="bg-amber-500/10 border border-amber-500/20 p-4 rounded-xl text-center space-y-3 font-sans">
                  <div className="text-amber-200 text-xs font-semibold leading-relaxed">
                    ⚠️ {scannedResultError}
                  </div>
                  {/* If equipment is not found, show the required action buttons */}
                  {(scannedResultError.toLowerCase().includes("tidak terdaftar") || scannedResultError.toLowerCase().includes("not found") || scannedResultError.toLowerCase().includes("tidak ditemukan")) && (
                    <div className="pt-2 border-t border-slate-800/60 flex flex-col items-center gap-2">
                      <p className="text-[11px] text-slate-300 font-bold shrink-0">Equipment not found.</p>
                      <div className="flex flex-wrap items-center justify-center gap-2 mt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setScannedResultError(null);
                          }}
                          className="px-3 py-1.5 bg-indigo-650 hover:bg-indigo-600 active:scale-95 text-white rounded-lg text-[11px] font-bold transition-all cursor-pointer shadow-md shrink-0"
                        >
                          Scan Again
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            // Enable cameraAccessFailed to reveal manual selection dropdown
                            setCameraAccessFailed(true);
                          }}
                          className="px-3 py-1.5 bg-slate-850 hover:bg-slate-800 active:scale-95 text-slate-200 rounded-lg text-[11px] font-bold transition-all cursor-pointer shadow-md shrink-0"
                        >
                          Select Equipment Manually
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* CAMERA INTERFACE FAIL FALLBACK */}
              {cameraAccessFailed && (
                <div className="bg-red-500/10 border border-red-500/25 p-4 rounded-2xl text-center space-y-4 font-sans">
                  <AlertTriangle className="w-8 h-8 text-red-500 mx-auto" />
                  <div className="space-y-1">
                    <p className="font-bold text-red-400">Unable to access the camera.</p>
                    <p className="text-[10px] text-slate-400">
                      Gagal mendeteksi feed video atau izin ditolak. Mohon aktifkan izin perangkat.
                    </p>
                  </div>
                  
                  <div className="border-t border-slate-800 pt-3.5 space-y-2">
                    <label className="text-[10px] font-extrabold uppercase text-indigo-400 tracking-wider block text-left">
                      Pilih Peralatan Secara Manual (Select Equipment Manually):
                    </label>
                    <select
                      onChange={(e) => {
                        const id = e.target.value;
                        if (!id) return;
                        const matched = equipment.find(eq => eq.id === id);
                        if (matched) {
                          onAddLog(`Peralatan dipilih manual: ${matched.name}`, 'info');
                          setSelectedPortalEquipment(matched);
                          setIsScanning(false);
                        }
                      }}
                      className="w-full text-xs px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white font-semibold focus:outline-none focus:ring-1 focus:ring-indigo-500"
                      value=""
                    >
                      <option value="" disabled>-- Pilihlah Unit Mesin Lapangan --</option>
                      {equipment.map((eq) => (
                        <option key={eq.id} value={eq.id}>
                          {eq.equipment_code} &bull; {eq.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-800 z-10">
              <button
                onClick={() => setIsScanning(false)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold rounded-xl shadow-md transition-all cursor-pointer"
              >
                Batal (Cancel)
              </button>
            </div>

          </div>
        </div>
      )}

      {/* PORTAL OVERLAY CONTAINER (Only render if parent has not handled it) */}
      {selectedPortalEquipment && !isGlobalPortalHandled && (
        <EquipmentAssetPortal
          equipment={selectedPortalEquipment}
          onClose={() => setSelectedPortalEquipment(null)}
          records={records}
          setRecords={setRecords}
          workOrders={workOrders}
          setWorkOrders={setWorkOrders}
          pms={pms}
          setPms={setPms}
          currentUser={currentUser}
          onAddLog={onAddLog}
        />
      )}

    </div>
  );
}
