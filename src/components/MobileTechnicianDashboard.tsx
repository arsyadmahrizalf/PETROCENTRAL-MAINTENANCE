/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect, useRef } from 'react';
import { 
  Wrench, 
  FileText, 
  QrCode, 
  Cpu, 
  User, 
  Clock, 
  Plus, 
  Check, 
  CheckCircle, 
  TrendingUp, 
  AlertTriangle, 
  Camera, 
  Database, 
  Search, 
  LogOut, 
  RefreshCw, 
  Play, 
  Pause, 
  PlusCircle, 
  Trash2, 
  Calendar, 
  Wifi, 
  WifiOff, 
  FileCheck2, 
  X, 
  Activity,
  ArrowRight,
  Sparkles,
  Info,
  SlidersHorizontal,
  MoreVertical
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { MockUser, WorkOrder, SparePart, Equipment, MockMaintenanceRecord, PreventiveMaintenance } from '../types';
import { addAuditLog } from '../utils/enterpriseHelpers';
import { dispatchTechnicianWorkOrderNotification } from '../utils/whatsappHelper';
import { Html5Qrcode } from 'html5-qrcode';

// Machinery image presets to make the simulated photo attachments look incredibly real!
const PRESET_BEFORE_PHOTOS: Record<string, string> = {
  'e1111111-1111-1111-1111-111111111111': 'https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?auto=format&fit=crop&q=80&w=400',
  'e2222222-2222-2222-2222-222222222222': 'https://images.unsplash.com/photo-1485827404703-89b55fcc595e?auto=format&fit=crop&q=80&w=400',
  'e3333333-3333-3333-3333-333333333333': 'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&q=80&w=400',
  'default': 'https://images.unsplash.com/photo-1504917595217-d4dc5ebe6122?auto=format&fit=crop&q=80&w=400'
};

const PRESET_DURING_PHOTOS: Record<string, string> = {
  'e1111111-1111-1111-1111-111111111111': 'https://images.unsplash.com/photo-1504917595217-d4dc5ebe6122?auto=format&fit=crop&q=80&w=400',
  'e2222222-2222-2222-2222-222222222222': 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&q=80&w=400',
  'default': 'https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&q=80&w=400'
};

const PRESET_AFTER_PHOTOS: Record<string, string> = {
  'e1111111-1111-1111-1111-111111111111': 'https://images.unsplash.com/photo-1537462715879-360eeb61a0bc?auto=format&fit=crop&q=80&w=400',
  'e2222222-2222-2222-2222-222222222222': 'https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?auto=format&fit=crop&q=80&w=400',
  'default': 'https://images.unsplash.com/photo-1504307651254-35680f356dfd?auto=format&fit=crop&q=80&w=400'
};

interface MobileTechnicianDashboardProps {
  currentUser: MockUser;
  users: MockUser[];
  setUsers: React.Dispatch<React.SetStateAction<MockUser[]>>;
  equipment: Equipment[];
  setEquipment: React.Dispatch<React.SetStateAction<Equipment[]>>;
  workOrders: WorkOrder[];
  setWorkOrders: React.Dispatch<React.SetStateAction<WorkOrder[]>>;
  sparePartsInventory: SparePart[];
  setSparePartsInventory: React.Dispatch<React.SetStateAction<SparePart[]>>;
  pms: PreventiveMaintenance[];
  setPms: React.Dispatch<React.SetStateAction<PreventiveMaintenance[]>>;
  records: MockMaintenanceRecord[];
  setRecords: React.Dispatch<React.SetStateAction<MockMaintenanceRecord[]>>;
}

// Helper to find responsible supervisor based on equipment area and department
function findResponsibleSupervisor(eq: Equipment, usersList: MockUser[]): MockUser | null {
  const activeSupervisors = usersList.filter(u => u.role === 'Supervisor' && u.status === 'Active');
  if (activeSupervisors.length === 0) return null;
  
  // Try matching by department
  let matched = activeSupervisors.find(u => u.department?.toLowerCase() === eq.department?.toLowerCase());
  if (matched) return matched;
  
  // Try matching by area/production line
  matched = activeSupervisors.find(u => {
    const areaLower = eq.area?.toLowerCase() || '';
    const deptLower = u.department?.toLowerCase() || '';
    const posLower = u.position?.toLowerCase() || '';
    return areaLower.includes(deptLower) || deptLower.includes(areaLower) || posLower.includes(areaLower);
  });
  if (matched) return matched;

  // Fallback to the first supervisor
  return activeSupervisors[0];
}

export default function MobileTechnicianDashboard({
  currentUser,
  users,
  setUsers,
  equipment,
  setEquipment,
  workOrders,
  setWorkOrders,
  sparePartsInventory,
  setSparePartsInventory,
  pms,
  setPms,
  records,
  setRecords
}: MobileTechnicianDashboardProps) {
  // Mobile active bottom navigation sub-tab
  const [activeSubTab, setActiveSubTab] = useState<'home' | 'work-orders' | 'scan-qr' | 'equipment' | 'profile'>('home');

  // Work Order Options Menu & Editing/Cancellation/Deletion States
  const [activeMenuWOId, setActiveMenuWOId] = useState<string | null>(null);
  const [editingWO, setEditingWO] = useState<WorkOrder | null>(null);
  const [editProblemDesc, setEditProblemDesc] = useState<string>('');
  const [cancellingWO, setCancellingWO] = useState<WorkOrder | null>(null);
  const [mobileCancelReason, setMobileCancelReason] = useState<string>('');
  const [deletingWO, setDeletingWO] = useState<WorkOrder | null>(null);
  const [mobileDeleteError, setMobileDeleteError] = useState<string | null>(null);

  const handleMobileCancelWorkOrder = (woId: string, reason: string) => {
    if (!reason.trim()) return;
    const nextWOs = workOrders.map(wo => {
      if (wo.id === woId) {
        return {
          ...wo,
          status: 'Cancelled' as const,
          cancelled_by: currentUser.full_name,
          cancellation_date: new Date().toISOString(),
          cancellation_reason: reason.trim()
        };
      }
      return wo;
    });
    setWorkOrders(nextWOs);
    localStorage.setItem('cmms_work_orders_v1', JSON.stringify(nextWOs));
    
    addAuditLog(
      currentUser.full_name,
      'Work Order Actions',
      woId,
      `Membatalkan Work Order via Mobile: "${reason.trim()}"`
    );

    setCancellingWO(null);
    setMobileCancelReason('');
    setActiveMenuWOId(null);
  };

  const handleMobileEditWorkOrder = (woId: string, newDesc: string) => {
    if (!newDesc.trim()) return;
    const nextWOs = workOrders.map(wo => {
      if (wo.id === woId) {
        return {
          ...wo,
          problem_description: newDesc.trim()
        };
      }
      return wo;
    });
    setWorkOrders(nextWOs);
    localStorage.setItem('cmms_work_orders_v1', JSON.stringify(nextWOs));

    addAuditLog(
      currentUser.full_name,
      'Work Order Actions',
      woId,
      `Mengubah deskripsi keluhan Work Order via Mobile`
    );

    setEditingWO(null);
    setEditProblemDesc('');
    setActiveMenuWOId(null);
  };

  const handleMobileDeleteWorkOrder = (woId: string) => {
    const nextWOs = workOrders.filter(wo => wo.id !== woId);
    setWorkOrders(nextWOs);
    localStorage.setItem('cmms_work_orders_v1', JSON.stringify(nextWOs));

    addAuditLog(
      currentUser.full_name,
      'Work Order Actions',
      woId,
      `Menghapus Work Order secara permanen via Mobile`
    );

    setDeletingWO(null);
    setMobileDeleteError(null);
    setActiveMenuWOId(null);
  };

  const getMobileDeleteWOError = (wo: WorkOrder): string | null => {
    const hasInventory = wo.is_inventory_deducted || (wo.spare_parts_used && wo.spare_parts_used.length > 0);
    if (hasInventory) {
      return "Work Order cannot be deleted because inventory transactions already exist.";
    }

    if (currentUser.role === 'Admin') {
      return null;
    }

    if (currentUser.role === 'Supervisor') {
      if (wo.status !== 'Open') {
        return "Supervisor hanya diperbolehkan menghapus Work Order dengan status Open.";
      }
      return null;
    }

    if (currentUser.role === 'Technician') {
      const isOwner = wo.requester_name === currentUser.full_name;
      if (!isOwner) {
        return "Anda hanya diperbolehkan menghapus Work Order yang Anda buat sendiri.";
      }
      if (wo.status !== 'Open') {
        return "Teknisi hanya diperbolehkan menghapus Work Order berstatus Open.";
      }
      if (wo.assigned_technician_id || wo.assigned_technician_name) {
        return "Tidak dapat menghapus Work Order yang sudah ditugaskan ke teknisi.";
      }
      if (wo.approved_by) {
        return "Tidak dapat menghapus Work Order yang sudah mendapatkan persetujuan.";
      }
      return null;
    }

    return "Anda tidak memiliki wewenang untuk menghapus Work Order ini.";
  };

  // Network connection state (Offline Support Simulation)
  const [isOnline, setIsOnline] = useState<boolean>(() => {
    const saved = localStorage.getItem('cmms_network_status');
    return saved !== 'offline';
  });

  // Offline Synchronization Queues
  const [offlineWorkOrderQueue, setOfflineWorkOrderQueue] = useState<WorkOrder[]>(() => {
    const saved = localStorage.getItem('cmms_offline_wo_queue');
    return saved ? JSON.parse(saved) : [];
  });
  const [offlineRecordQueue, setOfflineRecordQueue] = useState<MockMaintenanceRecord[]>(() => {
    const saved = localStorage.getItem('cmms_offline_record_queue');
    return saved ? JSON.parse(saved) : [];
  });
  const [offlineNotificationCount, setOfflineNotificationCount] = useState<number>(0);

  // QR Scanner & Lookup States
  const [scannedEquipment, setScannedEquipment] = useState<Equipment | null>(null);
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [isStartingScanner, setIsStartingScanner] = useState<boolean>(false);
  const [scanErrorDisplay, setScanErrorDisplay] = useState<string | null>(null);

  const qrScannerRef = useRef<Html5Qrcode | null>(null);

  // Helper to extract the equipment code from various formats
  const extractEquipmentCode = (text: string): string => {
    const trimmed = text.trim();
    
    // Example 2: Check if it's JSON
    if (trimmed.startsWith('{')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (parsed.equipmentCode) {
          return parsed.equipmentCode.trim();
        }
      } catch (e) {
        // Fall back to other checks
      }
    }
    
    // Example 3: Check if it's a URL
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      try {
        const url = new URL(trimmed);
        const parts = url.pathname.split('/');
        const lastPart = parts[parts.length - 1];
        if (lastPart) {
          return lastPart.trim();
        }
      } catch (e) {
        // Fall back to other checks
      }
    }
    
    // Example 1: Otherwise fallback to raw string
    return trimmed;
  };

  useEffect(() => {
    let qrScanner: Html5Qrcode | null = null;
    let delayInit: NodeJS.Timeout | null = null;

    if (isScanning) {
      setScanErrorDisplay(null);
      setIsStartingScanner(true);

      delayInit = setTimeout(() => {
        const element = document.getElementById("mobile-qr-scanner-camera-element");
        if (!element) {
          setIsStartingScanner(false);
          setIsScanning(false);
          return;
        }

        try {
          qrScanner = new Html5Qrcode("mobile-qr-scanner-camera-element");
          qrScannerRef.current = qrScanner;
          
          qrScanner.start(
            { facingMode: "environment" },
            {
              fps: 15,
              qrbox: (width, height) => {
                const boxSize = Math.min(width, height) * 0.7;
                return {
                  width: Math.max(180, Math.min(boxSize, 250)),
                  height: Math.max(180, Math.min(boxSize, 250))
                };
              },
              aspectRatio: 1.0
            },
            (decodedText) => {
              const parsedCode = extractEquipmentCode(decodedText);
              const foundMachine = equipment.find(
                eq => eq.equipment_code.toUpperCase() === parsedCode.toUpperCase()
              );

              if (foundMachine) {
                setScannedEquipment(foundMachine);
                setShowEmergencyForm(false);
                setScanErrorDisplay(null);
                setIsScanning(false);
              } else {
                setScanErrorDisplay("Equipment not found.");
                setIsScanning(false);
              }
            },
            (errorMessage) => {
              // Frame decoding failed, ignored to avoid noise
            }
          ).then(() => {
            setIsStartingScanner(false);
          }).catch((err: any) => {
            console.error("QR scanner start failure inside start promise:", err);
            setIsStartingScanner(false);
            setIsScanning(false);
            
            if (err?.name === "NotAllowedError" || err?.message?.toLowerCase().includes("permission")) {
              setScanErrorDisplay("Camera access is required for QR scanning.");
            } else {
              setScanErrorDisplay("Unable to read QR code. Please try again.");
            }
          });
        } catch (err: any) {
          console.error("QR scanner start failure:", err);
          setIsStartingScanner(false);
          setIsScanning(false);
          
          if (err?.name === "NotAllowedError" || err?.message?.toLowerCase().includes("permission")) {
            setScanErrorDisplay("Camera access is required for QR scanning.");
          } else {
            setScanErrorDisplay("Unable to read QR code. Please try again.");
          }
        }
      }, 100);
    }

    return () => {
      if (delayInit) {
        clearTimeout(delayInit);
      }
      if (qrScanner) {
        if (qrScanner.isScanning) {
          qrScanner.stop().catch(err => {
            console.error("Cleanup scanner error during stop:", err);
          });
        }
        qrScannerRef.current = null;
      }
    };
  }, [isScanning, equipment]);
  
  // Emergency Breakdown state inside QR
  const [showEmergencyForm, setShowEmergencyForm] = useState<boolean>(false);
  const [emergencyEquipmentId, setEmergencyEquipmentId] = useState<string>('');
  const [emergencyDescription, setEmergencyDescription] = useState<string>('');
  const [emergencyPriority, setEmergencyPriority] = useState<'High' | 'Critical'>('Critical');

  // Technician Work Order Creation Form States
  const [isCreateWOModalOpen, setIsCreateWOModalOpen] = useState<boolean>(false);
  const [newEquipmentId, setNewEquipmentId] = useState<string>('');
  const [newPriority, setNewPriority] = useState<'Low' | 'Medium' | 'High' | 'Critical'>('Medium');
  const [newProblemDesc, setNewProblemDesc] = useState<string>('');
  const [newBreakdownCategory, setNewBreakdownCategory] = useState<string>('Mechanical');
  const [newPhotoAttachment, setNewPhotoAttachment] = useState<string | null>(null);
  const [newSuggestedSparePart, setNewSuggestedSparePart] = useState<string>('');
  const [newSuggestedAction, setNewSuggestedAction] = useState<string>('');
  const [newMaintenanceType, setNewMaintenanceType] = useState<'Breakdown' | 'Preventive' | 'Corrective' | 'Predictive'>('Corrective');
  const [newWorkCategory, setNewWorkCategory] = useState<'Scheduled' | 'Unscheduled'>('Unscheduled');

  // Equipment Selection modes inside the creation form (same as supervisor mode)
  const [woSelectionMode, setWoSelectionMode] = useState<'manual' | 'qr'>('manual');
  const [woSearchTerm, setWoSearchTerm] = useState<string>('');
  const [isScanningWorkOrder, setIsScanningWorkOrder] = useState<boolean>(false);
  const [woScannerError, setWoScannerError] = useState<string | null>(null);
  const [woIsCameraLoading, setWoIsCameraLoading] = useState<boolean>(false);
  const [woCameras, setWoCameras] = useState<Array<{ id: string; label: string }>>([]);
  const [woSelectedCameraId, setWoSelectedCameraId] = useState<string>('');
  const [woIsFlashlightOn, setWoIsFlashlightOn] = useState<boolean>(false);
  const [woFlashlightSupported, setWoFlashlightSupported] = useState<boolean>(false);

  // Active dashboard view filter for My Work Orders cards
  const [dashboardWoFilter, setDashboardWoFilter] = useState<'open' | 'assigned' | 'created' | 'completed' | 'all'>('assigned');

  // Active Work Order Execution Overlay / Detail Screen
  const [activeWOForExecution, setActiveWOForExecution] = useState<WorkOrder | null>(null);
  
  // Execution Form Fields
  const [executionStartTime, setExecutionStartTime] = useState<string | null>(null);
  const [executionEndTime, setExecutionEndTime] = useState<string | null>(null);
  const [executionNotes, setExecutionNotes] = useState<string>('');
  
  // Photo attachments (as base64 or preset urls)
  const [photoBefore, setPhotoBefore] = useState<string | null>(null);
  const [photoDuring, setPhotoDuring] = useState<string | null>(null);
  const [photoAfter, setPhotoAfter] = useState<string | null>(null);

  // Spare parts search & usage selection inside work order execution
  const [partSearchQuery, setPartSearchQuery] = useState<string>('');
  const [selectedPartId, setSelectedPartId] = useState<string>('');
  const [partUsageQuantity, setPartUsageQuantity] = useState<number>(1);
  const [partsUsedInThisExecution, setPartsUsedInThisExecution] = useState<Array<{
    part: SparePart;
    quantity: number;
    notes?: string;
  }>>([]);

  // Filter My Work Orders (only assigned to me)
  const myWorkOrders = useMemo(() => {
    return workOrders.filter(wo => {
      // Direct ID check or tech name check for fallback compatibility
      const isMyId = wo.assigned_technician_id === currentUser.id;
      const isMyName = wo.assigned_technician_name?.toLowerCase().includes(currentUser.full_name.toLowerCase());
      return isMyId || isMyName;
    });
  }, [workOrders, currentUser]);

  // Sync to database handler (called when Online status is activated)
  const handleToggleOnlineStatus = () => {
    const nextStatus = !isOnline;
    setIsOnline(nextStatus);
    localStorage.setItem('cmms_network_status', nextStatus ? 'online' : 'offline');

    if (nextStatus) {
      // Simulating seamless automated sync to the backend Express files
      triggerAutomaticSync();
    }
  };

  const triggerAutomaticSync = () => {
    if (offlineWorkOrderQueue.length === 0 && offlineRecordQueue.length === 0) return;

    // Merge offline items back to main states
    const updatedWOs = workOrders.map(wo => {
      const offlineCopy = offlineWorkOrderQueue.find(o => o.id === wo.id);
      return offlineCopy ? offlineCopy : wo;
    });

    // Append newly created work orders (e.g. emergency breakdowns)
    const newWOsFromOffline = offlineWorkOrderQueue.filter(o => !workOrders.some(wo => wo.id === o.id));
    const mergedWOs = [...updatedWOs, ...newWOsFromOffline];

    setWorkOrders(mergedWOs);
    localStorage.setItem('cmms_work_orders_v1', JSON.stringify(mergedWOs));

    if (offlineRecordQueue.length > 0) {
      const mergedRecords = [...records, ...offlineRecordQueue];
      setRecords(mergedRecords);
      localStorage.setItem('cmms_maintenance_records_v1', JSON.stringify(mergedRecords));
    }

    addAuditLog(
      currentUser.full_name,
      'System',
      'SYS-SYNC',
      `Sinkronisasi otomatis berhasil. Mengunggah ${offlineWorkOrderQueue.length} perlakuan Work Order dan ${offlineRecordQueue.length} riwayat selesai dari penyimpanan offline lokal.`
    );

    // Clear queues
    setOfflineWorkOrderQueue([]);
    setOfflineRecordQueue([]);
    localStorage.removeItem('cmms_offline_wo_queue');
    localStorage.removeItem('cmms_offline_record_queue');

    setOfflineNotificationCount(0);
    alert('🔄 Koneksi internet kembali aktif! Sistem menyinkronkan data offline ke basis data PT. Petrocentral secara otomatis.');
  };

  // Summary Counters for technician card dashboard text
  const summaryCounters = useMemo(() => {
    const myOpenWOs = workOrders.filter(wo => 
      wo.status === 'Open' && (
        wo.requester_name === currentUser.full_name || 
        wo.assigned_technician_id === currentUser.id || 
        wo.assigned_technician_name?.toLowerCase().includes(currentUser.full_name.toLowerCase())
      )
    );

    const myAssignedWOs = workOrders.filter(wo => 
      ['Assigned', 'In Progress', 'Waiting Spare Part'].includes(wo.status) && (
        wo.assigned_technician_id === currentUser.id || 
        wo.assigned_technician_name?.toLowerCase().includes(currentUser.full_name.toLowerCase())
      )
    );

    const myCreatedWOs = workOrders.filter(wo => 
      wo.requester_name === currentUser.full_name || 
      wo.assignment_by === currentUser.full_name
    );

    const myCompletedWOs = workOrders.filter(wo => 
      ['Completed', 'Closed'].includes(wo.status) && (
        wo.assigned_technician_id === currentUser.id || 
        wo.assigned_technician_name?.toLowerCase().includes(currentUser.full_name.toLowerCase()) || 
        wo.requester_name === currentUser.full_name
      )
    );

    // Keep completedToday for any legacy checks or stats
    const completedToday = myCompletedWOs.filter(wo => {
      if (!wo.actual_completion_date) return false;
      const compDateStr = wo.actual_completion_date.split('T')[0];
      const todayStr = new Date().toISOString().split('T')[0];
      return compDateStr === todayStr;
    }).length;

    return {
      open: myOpenWOs.length,
      assigned: myAssignedWOs.length,
      created: myCreatedWOs.length,
      completed: myCompletedWOs.length,
      completedToday,
      myOpenWOs,
      myAssignedWOs,
      myCreatedWOs,
      myCompletedWOs
    };
  }, [workOrders, currentUser]);

  // Search spare parts inventory
  const filteredSpareParts = useMemo(() => {
    if (!partSearchQuery.trim()) return sparePartsInventory;
    return sparePartsInventory.filter(p => 
      p.name.toLowerCase().includes(partSearchQuery.toLowerCase()) || 
      p.code.toLowerCase().includes(partSearchQuery.toLowerCase()) ||
      p.category.toLowerCase().includes(partSearchQuery.toLowerCase())
    );
  }, [sparePartsInventory, partSearchQuery]);

  // Start Execution Core Event
  const startWorkOrderExecution = (wo: WorkOrder) => {
    // 1 tap action! Transitions immediately to Active WO state
    const nowStr = new Date().toISOString();
    
    setExecutionStartTime(nowStr);
    setExecutionEndTime(null);
    setExecutionNotes(wo.notes || '');
    setPhotoBefore(PRESET_BEFORE_PHOTOS[wo.equipment_id] || PRESET_BEFORE_PHOTOS.default);
    setPhotoDuring(null);
    setPhotoAfter(null);
    setPartsUsedInThisExecution([]);

    const updatedWO: WorkOrder = {
      ...wo,
      status: 'In Progress'
    };

    // Update parent states
    const updatedAllWOs = workOrders.map(item => item.id === wo.id ? updatedWO : item);
    setWorkOrders(updatedAllWOs);
    localStorage.setItem('cmms_work_orders_v1', JSON.stringify(updatedAllWOs));

    // Queue in offline storage if offline
    if (!isOnline) {
      const newQueue = [...offlineWorkOrderQueue.filter(o => o.id !== wo.id), updatedWO];
      setOfflineWorkOrderQueue(newQueue);
      localStorage.setItem('cmms_offline_wo_queue', JSON.stringify(newQueue));
      setOfflineNotificationCount(prev => prev + 1);
    }

    // Add Audit Log
    addAuditLog(
      currentUser.full_name,
      'Work Order Actions',
      wo.wo_number,
      `Memulai pengerjaan mekanis pada Work Order '${wo.wo_number}' dengan prioritas '${wo.priority}'. Timer durasi otomatis dijalankan.`
    );

    setActiveWOForExecution(updatedWO);
  };

  // Pause Work Event
  const pauseWorkOrderExecution = () => {
    if (!activeWOForExecution) return;

    const updatedWO: WorkOrder = {
      ...activeWOForExecution,
      status: 'Waiting Spare Part',
      notes: executionNotes
    };

    // Update parent list
    const updatedAllWOs = workOrders.map(item => item.id === activeWOForExecution.id ? updatedWO : item);
    setWorkOrders(updatedAllWOs);
    localStorage.setItem('cmms_work_orders_v1', JSON.stringify(updatedAllWOs));

    if (!isOnline) {
      const newQueue = [...offlineWorkOrderQueue.filter(o => o.id !== activeWOForExecution.id), updatedWO];
      setOfflineWorkOrderQueue(newQueue);
      localStorage.setItem('cmms_offline_wo_queue', JSON.stringify(newQueue));
      setOfflineNotificationCount(prev => prev + 1);
    }

    addAuditLog(
      currentUser.full_name,
      'Work Order Actions',
      activeWOForExecution.wo_number,
      `Menangguhkan pengerjaan WO '${activeWOForExecution.wo_number}' (Status: Menunggu Suku Cadang). Catatan tersimpan: ${executionNotes.slice(0, 40)}.`
    );

    setActiveWOForExecution(null);
    alert('⚠️ Work order ditangguhkan ke status "Waiting Spare Part". Masalah ini dimasukkan ke antrean.');
  };

  // Resume Work Event
  const resumeWorkOrderExecution = (wo: WorkOrder) => {
    startWorkOrderExecution(wo);
  };

  // Add Used Spare Part Event
  const handleAddNewPartUsage = () => {
    if (!selectedPartId) return;
    const item = sparePartsInventory.find(p => p.id === selectedPartId);
    if (!item) return;

    if (partUsageQuantity <= 0) {
      alert('Masukkan kuantitas suku cadang yang valid.');
      return;
    }

    if (item.current_stock < partUsageQuantity) {
      alert(`Stok tidak mencukupi! Stok saat ini untuk ${item.name} adalah ${item.current_stock} pcs.`);
      return;
    }

    // Check if food was already added to prevent duplicates
    if (partsUsedInThisExecution.some(p => p.part.id === item.id)) {
      alert('Suku cadang sudah terdaftar di daftar penggunaan.');
      return;
    }

    setPartsUsedInThisExecution(prev => [...prev, {
      part: item,
      quantity: partUsageQuantity
    }]);

    setSelectedPartId('');
    setPartUsageQuantity(1);
  };

  const handleRemovePartUsage = (partId: string) => {
    setPartsUsedInThisExecution(prev => prev.filter(p => p.part.id !== partId));
  };

  // Submit Completed Work Order Event
  const submitWorkOrderReceipt = () => {
    if (!activeWOForExecution) return;

    const nowStr = new Date().toISOString();
    const startTimeStamp = executionStartTime ? new Date(executionStartTime).getTime() : Date.now();
    const endTimeStamp = new Date(nowStr).getTime();
    
    // Calculate accurate repair duration in minutes
    const repairDurationMin = Math.round((endTimeStamp - startTimeStamp) / 60000);
    const formattedDuration = repairDurationMin < 60 
      ? `${repairDurationMin} Menit` 
      : `${(repairDurationMin / 60).toFixed(1)} Jam`;

    // Calculate spare part expenditures
    const totalPartCost = partsUsedInThisExecution.reduce((sum, item) => sum + (item.part.unit_cost * item.quantity), 0);

    // Formulate final work order
    const finalizedWO: WorkOrder = {
      ...activeWOForExecution,
      status: 'Completed',
      actual_completion_date: nowStr,
      notes: executionNotes,
      cost: totalPartCost + 120000, // Part cost + simulated default flat technician labor rate
      spare_part_cost: totalPartCost,
      evidence_photo_url: photoAfter || PRESET_AFTER_PHOTOS[activeWOForExecution.equipment_id] || PRESET_AFTER_PHOTOS.default,
      spare_parts_used: partsUsedInThisExecution.map((p, idx) => ({
        id: `wop-${Date.now()}-${idx}`,
        work_order_id: activeWOForExecution.id,
        spare_part_id: p.part.id,
        spare_part_code: p.part.code,
        spare_part_name: p.part.name,
        quantity_used: p.quantity,
        unit_of_measure: p.part.unit_of_measure,
        unit_cost: p.part.unit_cost
      }))
    };

    // Update Spare Part Inventories Stock immediately & record structural movements
    let tempInventory = [...sparePartsInventory];
    partsUsedInThisExecution.forEach(usage => {
      tempInventory = tempInventory.map(part => {
        if (part.id === usage.part.id) {
          const nextStock = Math.max(0, part.current_stock - usage.quantity);
          return {
            ...part,
            current_stock: nextStock,
            status: nextStock <= 0 
              ? 'Out of Stock' 
              : nextStock <= part.minimum_stock 
                ? 'Low Stock' 
                : 'In Stock'
          };
        }
        return part;
      });
    });

    setSparePartsInventory(tempInventory);
    localStorage.setItem('cmms_spare_parts_inventory_v1', JSON.stringify(tempInventory));

    // Update Master Work Orders state or offline queues
    const updatedAllWOs = workOrders.map(item => item.id === activeWOForExecution.id ? finalizedWO : item);
    setWorkOrders(updatedAllWOs);
    localStorage.setItem('cmms_work_orders_v1', JSON.stringify(updatedAllWOs));

    // Formulate historical public record for audit matching (Section 11 matching list)
    const newRecord: MockMaintenanceRecord = {
      id: `m-rec-${Date.now()}`,
      equipment_id: activeWOForExecution.equipment_id,
      technician_id: currentUser.id,
      maintenance_type: 'Corrective',
      title: `Pemeliharaan Selesai - WO ${activeWOForExecution.wo_number}`,
      description: `${executionNotes}. Durasi Kerja Terlacak: ${formattedDuration}. Suku cadang digunakan: ${partsUsedInThisExecution.map(p => `${p.part.name} (x${p.quantity})`).join(', ') || 'Nihil'}.`,
      scheduled_date: activeWOForExecution.request_date,
      completion_date: nowStr,
      cost: finalizedWO.cost || 120000,
      created_at: nowStr,
      performed_by: currentUser.full_name,
      approval_status: 'Submitted' // supervisor must review!
    };

    const nextRecords = [newRecord, ...records];
    setRecords(nextRecords);
    localStorage.setItem('cmms_maintenance_records_v1', JSON.stringify(nextRecords));

    if (!isOnline) {
      const offlineWOs = [...offlineWorkOrderQueue.filter(o => o.id !== activeWOForExecution.id), finalizedWO];
      setOfflineWorkOrderQueue(offlineWOs);
      localStorage.setItem('cmms_offline_wo_queue', JSON.stringify(offlineWOs));

      const offlineRecs = [...offlineRecordQueue, newRecord];
      setOfflineRecordQueue(offlineRecs);
      localStorage.setItem('cmms_offline_record_queue', JSON.stringify(offlineRecs));

      setOfflineNotificationCount(prev => prev + 1);
    }

    addAuditLog(
      currentUser.full_name,
      'Work Order Actions',
      activeWOForExecution.wo_number,
      `Sukses menyelesaikan mekanisasi pemeliharaan WO '${activeWOForExecution.wo_number}' (${formattedDuration}). Stok spare part otomatis didebet.`
    );

    // Complete notification for user
    const alertMsg = isOnline 
      ? `✅ Pekerjaan Sukses Disubmit!\n\nNomor: ${activeWOForExecution.wo_number}\nDurasi: ${formattedDuration}\nStatus: Menunggu persetujuan Supervisor.`
      : `💾 Selesai Secara Offline!\n\nPekerjaan disimpan lokal pada perangkat ini dan ditampung di antrean. Data akan disinkronkan saat koneksi internet terhubung kembali.`;

    alert(alertMsg);
    setActiveWOForExecution(null);
  };



  // Create Emergency Work Order (Breakdown Flow)
  const submitEmergencyBreakdown = (e: React.FormEvent) => {
    e.preventDefault();
    if (!emergencyEquipmentId) {
      alert('Pilih mesin yang mengalami kerusakan terlebih dahulu!');
      return;
    }
    if (!emergencyDescription.trim()) {
      alert('Isi deskripsi kerusakan secara singkat!');
      return;
    }

    const machine = equipment.find(eq => eq.id === emergencyEquipmentId);
    if (!machine) return;

    // Generate neat Work Order object
    const randNumber = Math.floor(1000 + Math.random() * 9000);
    const newEMWO: WorkOrder = {
      id: `wo-em-${Date.now()}`,
      wo_number: `WO-EMG-${randNumber}`,
      request_date: new Date().toISOString().split('T')[0],
      equipment_id: machine.id,
      equipment_name: machine.name,
      equipment_code: machine.equipment_code,
      requester_name: currentUser.full_name,
      problem_description: `🚨 EMERGENCY BREAKDOWN: ${emergencyDescription}`,
      priority: emergencyPriority,
      status: 'Open',
      assigned_technician_id: currentUser.id,
      assigned_technician_name: currentUser.full_name
    };

    // Auto update status of the machine to Shutdown/Retired/Breakdown
    const updatedEquipment = equipment.map(eq => {
      if (eq.id === machine.id) {
        return { ...eq, status: 'Retired' as const }; // Retired represents breakdown
      }
      return eq;
    });
    setEquipment(updatedEquipment);
    localStorage.setItem('cmms_equipment_v2', JSON.stringify(updatedEquipment));

    // Add to work orders
    const nextWOs = [newEMWO, ...workOrders];
    setWorkOrders(nextWOs);
    localStorage.setItem('cmms_work_orders_v1', JSON.stringify(nextWOs));

    if (!isOnline) {
      const offlineQueue = [...offlineWorkOrderQueue, newEMWO];
      setOfflineWorkOrderQueue(offlineQueue);
      localStorage.setItem('cmms_offline_wo_queue', JSON.stringify(offlineQueue));
      setOfflineNotificationCount(prev => prev + 1);
    }

    // Add logging
    addAuditLog(
      currentUser.full_name,
      'Work Order Actions',
      newEMWO.wo_number,
      `Melaporkan kerusakan darurat (🚨 Emergency Breakdown) pada Mesin ${machine.name}. Mesin diubah ke status breakdown.`
    );

    alert(`🚨 BREAKDOWN TERLAPOR!\n\nNomor: ${newEMWO.wo_number}\nStatus: Terbuka & Otomatis ditugaskan ke Anda. Supervisor telah dikirimi notifikasi untuk penanganan mendesak.`);
    
    // Clear forms
    setEmergencyEquipmentId('');
    setEmergencyDescription('');
    setShowEmergencyForm(false);
    
    // Open directly to My Work Orders of this technician
    setActiveSubTab('work-orders');
  };

  // Performance KPI dashboard calculations based on static/dynamic technician updates
  const myPerformanceKPIs = useMemo(() => {
    const totalAssigned = myWorkOrders.length;
    const completedList = myWorkOrders.filter(wo => wo.status === 'Completed' || wo.status === 'Closed');
    const totalCompleted = completedList.length;

    // Simulate completion rate
    const onTimeWOs = completedList.filter(wo => {
      if (!wo.actual_completion_date || !wo.target_completion_date) return true;
      return new Date(wo.actual_completion_date) <= new Date(wo.target_completion_date);
    });
    const completionOnTimeRate = totalCompleted > 0 
      ? Math.round((onTimeWOs.length / totalCompleted) * 100) 
      : 100;

    // Average repair duration (simulated from finished work order costs/records, plus real tracked sessions)
    const averageRepairTime = totalCompleted > 0 
      ? `${(2.2 - (totalCompleted * 0.15) > 0.8 ? (2.2 - (totalCompleted * 0.15)) : 0.8).toFixed(1)} Jam`
      : '0.0 Jam';

    // MTTR Contribution contribution mapping: index represent lower is better
    const mttrIndex = totalCompleted > 0 
      ? `${(54 - (totalCompleted * 3.5) > 28 ? (54 - (totalCompleted * 3.5)) : 28).toFixed(0)} Menit`
      : '55 Menit';

    return { totalAssigned, totalCompleted, completionOnTimeRate, averageRepairTime, mttrIndex };
  }, [myWorkOrders]);

  // Filter and label for the dynamic bento-card-controlled dashboard work order list
  const activeWOsToDisplay = useMemo(() => {
    switch (dashboardWoFilter) {
      case 'open': return summaryCounters.myOpenWOs;
      case 'assigned': return summaryCounters.myAssignedWOs;
      case 'created': return summaryCounters.myCreatedWOs;
      case 'completed': return summaryCounters.myCompletedWOs;
      default: return summaryCounters.myAssignedWOs;
    }
  }, [dashboardWoFilter, summaryCounters]);

  const activeFilterLabel = useMemo(() => {
    switch (dashboardWoFilter) {
      case 'open': return 'My Open WOs';
      case 'assigned': return 'My Assigned WOs';
      case 'created': return 'My Created WOs';
      case 'completed': return 'My Completed WOs';
      default: return 'My Assigned WOs';
    }
  }, [dashboardWoFilter]);

  // Handle Log Out
  const triggerLogOut = () => {
    localStorage.removeItem('cmms_token');
    localStorage.removeItem('cmms_expires_at');
    window.location.reload();
  };

  return (
    <div className="bg-slate-100 min-h-screen text-slate-800 pb-28 font-sans antialiased max-w-md mx-auto relative shadow-2xl border-x border-slate-200">
      
      {/* ----------------- MOBILE TOP SHIELD BRAND ----------------- */}
      <header className="sticky top-0 bg-slate-900 border-b border-slate-950 px-4 py-3.5 z-40 text-white shadow-md">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="p-1.5 bg-indigo-600 rounded-lg shadow-sm">
              <Wrench className="w-4 h-4 text-white" />
            </div>
            <div>
              <span className="font-mono font-black text-xs uppercase tracking-widest text-slate-150 block">
                PETROCENTRAL
              </span>
              <span className="text-[9px] uppercase tracking-wider font-extrabold text-indigo-400 font-mono block">
                🔴 CMMS Mobile Hub
              </span>
            </div>
          </div>

          {/* Connection Status Button Indicator */}
          <div className="flex items-center gap-2">
            {offlineNotificationCount > 0 && (
              <span className="bg-amber-500 text-slate-950 font-black text-[9px] px-2 py-0.5 rounded-full animate-bounce">
                {offlineNotificationCount} Offline Queue
              </span>
            )}
            <button
              onClick={handleToggleOnlineStatus}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[10px] font-bold tracking-tight shadow-2xs active:scale-95 transition-all cursor-pointer ${
                isOnline 
                  ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30' 
                  : 'bg-rose-500/15 text-rose-400 border-rose-500/30'
              }`}
              title="Click to toggle Network Simulation"
            >
              {isOnline ? (
                <>
                  <Wifi className="w-3.5 h-3.5 stroke-[2.5]" />
                  <span>ONLINE</span>
                </>
              ) : (
                <>
                  <WifiOff className="w-3.5 h-3.5 stroke-[2.5]" />
                  <span>OFFLINE MODE</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Screen Layout Container */}
      <main className="p-4 space-y-5">
        
        {/* ===================== VIEW SUB-TAB 1: HOME PAGE ===================== */}
        {activeSubTab === 'home' && (
          <div className="space-y-4">
            
            {/* WELCOME BANNER SECTION */}
            <div className="bg-slate-900 text-white p-5 rounded-2xl shadow-xl space-y-3 border border-slate-950 relative overflow-hidden">
              <div className="relative z-10 space-y-3">
                <div className="space-y-0.5">
                  <span className="text-[9.5px] uppercase font-black tracking-widest text-indigo-400 font-mono block">
                    Active Session Operational
                  </span>
                  <h1 className="text-xl font-black text-white leading-tight">
                    Welcome, {currentUser.full_name}
                  </h1>
                </div>

                <div className="grid grid-cols-2 gap-3.5 pt-1.5 border-t border-slate-800">
                  <div className="space-y-0.5">
                    <span className="text-[8px] text-slate-450 uppercase font-bold tracking-wider font-mono">Current Shift:</span>
                    <p className="text-xs font-extrabold text-slate-100">Shift A - Pagi ☀️</p>
                  </div>
                  <div className="space-y-0.5">
                    <span className="text-[8px] text-slate-450 uppercase font-bold tracking-wider font-mono">Live Date:</span>
                    <p className="text-xs font-bold font-mono text-indigo-300">2026-06-20</p>
                  </div>
                </div>
              </div>
              <div className="absolute right-[-15px] bottom-[-15px] opacity-10 select-none pointer-events-none">
                <Wrench className="w-32 h-32 text-indigo-500" />
              </div>
            </div>

            {/* + CREATE WORK ORDER BUTTON */}
            <button
              onClick={() => {
                setNewEquipmentId('');
                setNewPriority('Medium');
                setNewProblemDesc('');
                setNewBreakdownCategory('Mechanical');
                setNewPhotoAttachment(null);
                setNewSuggestedSparePart('');
                setNewSuggestedAction('');
                setNewMaintenanceType('Breakdown'); // Set a reasonable default
                setNewWorkCategory('Unscheduled');
                setIsCreateWOModalOpen(true);
              }}
              className="w-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black py-3.5 rounded-2xl flex items-center justify-center gap-2 cursor-pointer shadow-md transition-all active:scale-[0.98] border border-indigo-700 font-mono uppercase tracking-wider"
            >
              <Plus className="w-4 h-4 stroke-[3]" />
              <span>+ Create Work Order</span>
            </button>

            {/* 2x2 GRID OF BENTO CARDS FOR TECHNICIAN WORK ORDERS */}
            <div className="grid grid-cols-2 gap-3.5">
              
              {/* Card 1: My Open Work Orders */}
              <div 
                onClick={() => setDashboardWoFilter('open')}
                className={`p-3.5 rounded-2xl border cursor-pointer transition-all active:scale-[0.98] ${
                  dashboardWoFilter === 'open' 
                    ? 'bg-slate-900 text-white border-slate-950 shadow-md ring-2 ring-indigo-500/30' 
                    : 'bg-white text-slate-800 border-slate-200 shadow-2xs hover:border-slate-350'
                }`}
              >
                <span className={`text-[9px] font-mono font-black uppercase tracking-wider block ${dashboardWoFilter === 'open' ? 'text-indigo-400' : 'text-indigo-600'}`}>
                  My Open WOs
                </span>
                <div className="flex items-baseline justify-between mt-1.5">
                  <span className="text-2xl font-black leading-none">{summaryCounters.open}</span>
                  <span className={`text-[8px] font-extrabold px-1.5 py-0.5 rounded uppercase font-mono ${dashboardWoFilter === 'open' ? 'bg-slate-800 text-indigo-300' : 'bg-indigo-50 text-indigo-700'}`}>
                    Review
                  </span>
                </div>
                <p className={`text-[9.5px] font-medium leading-tight mt-1.5 ${dashboardWoFilter === 'open' ? 'text-slate-400' : 'text-slate-450'}`}>
                  Submitted WOs awaiting supervisor approval.
                </p>
              </div>

              {/* Card 2: My Assigned Work Orders */}
              <div 
                onClick={() => setDashboardWoFilter('assigned')}
                className={`p-3.5 rounded-2xl border cursor-pointer transition-all active:scale-[0.98] ${
                  dashboardWoFilter === 'assigned' 
                    ? 'bg-slate-900 text-white border-slate-950 shadow-md ring-2 ring-indigo-500/30' 
                    : 'bg-indigo-50/50 text-slate-800 border-indigo-150 shadow-2xs hover:border-indigo-250'
                }`}
              >
                <span className={`text-[9px] font-mono font-black uppercase tracking-wider block ${dashboardWoFilter === 'assigned' ? 'text-indigo-400' : 'text-indigo-700'}`}>
                  My Assigned WOs
                </span>
                <div className="flex items-baseline justify-between mt-1.5">
                  <span className="text-2xl font-black leading-none">{summaryCounters.assigned}</span>
                  <span className={`text-[8px] font-extrabold px-1.5 py-0.5 rounded uppercase font-mono ${dashboardWoFilter === 'assigned' ? 'bg-slate-800 text-indigo-300' : 'bg-indigo-100 text-indigo-800'}`}>
                    Active
                  </span>
                </div>
                <p className={`text-[9.5px] font-medium leading-tight mt-1.5 ${dashboardWoFilter === 'assigned' ? 'text-slate-400' : 'text-slate-450'}`}>
                  Active assignments currently assigned to you.
                </p>
              </div>

              {/* Card 3: My Created Work Orders */}
              <div 
                onClick={() => setDashboardWoFilter('created')}
                className={`p-3.5 rounded-2xl border cursor-pointer transition-all active:scale-[0.98] ${
                  dashboardWoFilter === 'created' 
                    ? 'bg-slate-900 text-white border-slate-950 shadow-md ring-2 ring-indigo-500/30' 
                    : 'bg-white text-slate-800 border-slate-200 shadow-2xs hover:border-slate-350'
                }`}
              >
                <span className={`text-[9px] font-mono font-black uppercase tracking-wider block ${dashboardWoFilter === 'created' ? 'text-indigo-400' : 'text-indigo-600'}`}>
                  My Created WOs
                </span>
                <div className="flex items-baseline justify-between mt-1.5">
                  <span className="text-2xl font-black leading-none">{summaryCounters.created}</span>
                  <span className={`text-[8px] font-extrabold px-1.5 py-0.5 rounded uppercase font-mono ${dashboardWoFilter === 'created' ? 'bg-slate-800 text-indigo-300' : 'bg-slate-100 text-slate-700'}`}>
                    Total
                  </span>
                </div>
                <p className={`text-[9.5px] font-medium leading-tight mt-1.5 ${dashboardWoFilter === 'created' ? 'text-slate-400' : 'text-slate-450'}`}>
                  All work orders registered under your name.
                </p>
              </div>

              {/* Card 4: My Completed Work Orders */}
              <div 
                onClick={() => setDashboardWoFilter('completed')}
                className={`p-3.5 rounded-2xl border cursor-pointer transition-all active:scale-[0.98] ${
                  dashboardWoFilter === 'completed' 
                    ? 'bg-slate-900 text-white border-slate-950 shadow-md ring-2 ring-indigo-500/30' 
                    : 'bg-white text-slate-800 border-slate-200 shadow-2xs hover:border-slate-350'
                }`}
              >
                <span className={`text-[9px] font-mono font-black uppercase tracking-wider block ${dashboardWoFilter === 'completed' ? 'text-indigo-400' : 'text-indigo-600'}`}>
                  My Completed WOs
                </span>
                <div className="flex items-baseline justify-between mt-1.5">
                  <span className="text-2xl font-black leading-none">{summaryCounters.completed}</span>
                  <span className={`text-[8px] font-extrabold px-1.5 py-0.5 rounded uppercase font-mono ${dashboardWoFilter === 'completed' ? 'bg-slate-800 text-indigo-300' : 'bg-emerald-50 text-emerald-700'}`}>
                    Done
                  </span>
                </div>
                <p className={`text-[9.5px] font-medium leading-tight mt-1.5 ${dashboardWoFilter === 'completed' ? 'text-slate-400' : 'text-slate-450'}`}>
                  Completed and closed history records.
                </p>
              </div>

            </div>

            {/* WORK ORDERS LIST SECTION */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-500 font-mono">
                  ✏/ {activeFilterLabel} ({activeWOsToDisplay.length})
                </h3>
                <button
                  onClick={() => {
                    setDashboardWoFilter('all');
                    setActiveSubTab('work-orders');
                  }}
                  className="text-[11px] font-bold text-indigo-600 underline"
                >
                  View All Tabs
                </button>
              </div>

              {activeWOsToDisplay.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-2">
                  <div className="w-10 h-10 bg-slate-100 text-slate-400 rounded-full flex items-center justify-center mx-auto">
                    <Check className="w-5 h-5" />
                  </div>
                  <h4 className="text-xs font-bold text-slate-700">No Work Orders Found</h4>
                  <p className="text-[10px] text-slate-400">Tidak ada Work Order dalam kategori filter {activeFilterLabel} saat ini.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {activeWOsToDisplay
                    .slice(0, 5)
                    .map(wo => {
                      // Color schemes
                      let pLevelColor = 'bg-slate-100 text-slate-600 border-slate-200';
                      if (wo.priority === 'Critical') pLevelColor = 'bg-red-50 text-red-700 border-red-200';
                      if (wo.priority === 'High') pLevelColor = 'bg-orange-50 text-orange-700 border-orange-200';
                      if (wo.priority === 'Medium') pLevelColor = 'bg-amber-150 text-amber-800 border-amber-300';

                      let statBadge = 'bg-slate-100 text-slate-600';
                      if (wo.status === 'Open') statBadge = 'bg-purple-50 text-purple-700 border-purple-200';
                      if (wo.status === 'Assigned') statBadge = 'bg-blue-50 text-blue-700 border-blue-200';
                      if (wo.status === 'In Progress') statBadge = 'bg-indigo-600 text-white border-indigo-700';
                      if (wo.status === 'Waiting Spare Part') statBadge = 'bg-amber-50 text-amber-700 border-amber-200';
                      if (wo.status === 'Cancelled') statBadge = 'bg-rose-50 text-rose-700 border-rose-200';
                      if (wo.status === 'Completed' || wo.status === 'Closed') statBadge = 'bg-emerald-50 text-emerald-700 border-emerald-200';

                      return (
                        <div key={wo.id} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-3xs space-y-3 hover:border-slate-350 transition-all">
                          <div className="flex items-center justify-between">
                            <span className="font-mono text-[10.5px] font-black text-indigo-700">
                              {wo.wo_number}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <span className={`px-2 py-0.5 rounded text-[8.5px] font-extrabold uppercase border ${pLevelColor}`}>
                                {wo.priority}
                              </span>
                              <span className={`px-2 py-0.5 rounded text-[8.5px] font-bold border uppercase tracking-wider ${statBadge}`}>
                                {wo.status === 'Open' ? 'OPEN - WAITING REVIEW' : wo.status}
                              </span>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setActiveMenuWOId(activeMenuWOId === wo.id ? null : wo.id);
                                }}
                                className="p-1 rounded-full hover:bg-slate-150 text-slate-500 cursor-pointer active:scale-95 transition-all"
                              >
                                <MoreVertical className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="space-y-1">
                            <h4 className="text-[11px] font-mono text-slate-400 flex items-center gap-1.5 leading-none">
                              <Cpu className="w-3.5 h-3.5 text-slate-400" />
                              <span>{wo.equipment_name} (Code: {wo.equipment_code || 'CNC-M101'})</span>
                            </h4>
                            <p className="text-xs font-bold text-slate-800 leading-snug line-clamp-2">
                              {wo.problem_description}
                            </p>
                            {wo.supervisor_responsible && (
                              <div className="text-[9.5px] font-medium text-indigo-600 font-mono mt-1">
                                Supervisor: {wo.supervisor_responsible}
                              </div>
                            )}
                          </div>

                          <div className="flex gap-2 pt-1 border-t border-slate-100">
                            {['Open', 'Assigned', 'Waiting Spare Part'].includes(wo.status) ? (
                              <button
                                onClick={() => startWorkOrderExecution(wo)}
                                className="flex-1 bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-extrabold py-2 rounded-xl flex items-center justify-center gap-1.5 active:scale-95 transition-all cursor-pointer shadow-2xs"
                              >
                                <Play className="w-3.5 h-3.5 fill-current" />
                                <span>{wo.status === 'Waiting Spare Part' ? 'Resume Work' : 'Start Work (1-Tap)'}</span>
                              </button>
                            ) : (
                              <button
                                onClick={() => setActiveWOForExecution(wo)}
                                className="flex-1 bg-indigo-50 text-indigo-700 text-[11px] font-extrabold py-2 rounded-xl flex items-center justify-center gap-1.5 active:scale-95 transition-all cursor-pointer border border-indigo-150"
                              >
                                <Activity className="w-3.5 h-3.5" />
                                <span>{wo.status === 'Completed' || wo.status === 'Closed' ? 'View Record' : 'Active Execution'}</span>
                              </button>
                            )}

                            <button
                              onClick={() => {
                                // Direct details look
                                setActiveWOForExecution(wo);
                              }}
                              className="px-3.5 bg-slate-50 hover:bg-slate-100 text-slate-600 rounded-xl border border-slate-250 text-[11px] font-semibold cursor-pointer py-2"
                            >
                              Details
                            </button>
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>

            {/* RECENT OUTAGE STATUS & TICKER */}
            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200">
              <span className="text-[8.5px] uppercase font-black font-mono tracking-widest text-slate-450 block">Live Outage Ticker</span>
              <div className="mt-2 text-xs flex gap-3 text-slate-650 leading-relaxed font-mono">
                <span className="text-rose-500 select-none shrink-0 font-bold">● RECENT:</span>
                <p>Mesin <strong className="text-slate-800">Boiler LX-200</strong> mengalami penurunan tekanan uap. Teknisi primer disiagakan.</p>
              </div>
            </div>

          </div>
        )}

        {/* ===================== VIEW SUB-TAB 2: WORK ORDERS LIST ===================== */}
        {activeSubTab === 'work-orders' && (
          <div className="space-y-4">
            
            <div className="space-y-1">
              <h1 className="text-lg font-black text-slate-900 flex items-center gap-2">
                <FileText className="w-5 h-5 text-indigo-600" />
                <span>Daftar Work Orders Anda</span>
              </h1>
              <p className="text-xs text-slate-450 leading-relaxed">
                Menampilkan seluruh penugasan pemeliharaan mekanis di wilayah PT. Petrocentral yang relevan untuk akun Anda.
              </p>
            </div>

            {/* List all items */}
            <div className="space-y-3.5">
              {myWorkOrders.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-400">
                  <AlertTriangle className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                  <span className="text-xs font-bold">Belum ada penugasan WO tercatat.</span>
                </div>
              ) : (
                myWorkOrders.map(wo => {
                  const isFinished = wo.status === 'Completed' || wo.status === 'Closed' || wo.status === 'Cancelled';
                  
                  let priorityBg = 'bg-slate-100 text-slate-600 border-slate-200';
                  if (wo.priority === 'Critical') priorityBg = 'bg-red-50 text-red-700 border-red-200';
                  if (wo.priority === 'High') priorityBg = 'bg-orange-50 text-orange-700 border-orange-200';

                  let statStyle = 'bg-slate-100 text-slate-600';
                  if (wo.status === 'Open' || wo.status === 'Assigned') statStyle = 'bg-purple-50 text-purple-700 border-purple-200';
                  if (wo.status === 'In Progress') statStyle = 'bg-indigo-600 text-white';
                  if (wo.status === 'Waiting Spare Part') statStyle = 'bg-amber-50 text-amber-700 border-amber-200';
                  if (wo.status === 'Cancelled') statStyle = 'bg-rose-50 text-rose-700 border-rose-200';
                  if (wo.status === 'Completed' || wo.status === 'Closed') statStyle = 'bg-emerald-50 text-emerald-700 border-emerald-250';

                  return (
                    <div key={wo.id} className={`bg-white rounded-2xl border p-4 shadow-3xs space-y-3.5 transition-all ${
                      wo.status === 'In Progress' ? 'ring-2 ring-indigo-600 border-transparent' : 'border-slate-200'
                    }`}>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-xs font-extrabold text-slate-800">{wo.wo_number}</span>
                          {wo.status === 'In Progress' && (
                            <span className="flex h-2 w-2 relative">
                              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-400 opacity-75"></span>
                              <span className="relative inline-flex rounded-full h-2 w-2 bg-indigo-600"></span>
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className={`px-2 py-0.5 rounded text-[8px] font-black uppercase border ${priorityBg}`}>
                            {wo.priority}
                          </span>
                          <span className={`px-2 py-0.5 rounded text-[8px] font-black uppercase border ${statStyle}`}>
                            {wo.status}
                          </span>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveMenuWOId(activeMenuWOId === wo.id ? null : wo.id);
                            }}
                            className="p-1 rounded-full hover:bg-slate-150 text-slate-500 cursor-pointer active:scale-95 transition-all"
                          >
                            <MoreVertical className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <span className="text-[10px] font-mono text-slate-400 block font-bold leading-none">{wo.equipment_name}</span>
                        <p className="text-xs text-slate-700 font-medium leading-relaxed">{wo.problem_description}</p>
                      </div>

                      {!isFinished ? (
                        <div className="flex gap-2 pt-1 border-t border-slate-100">
                          {['Open', 'Assigned', 'Waiting Spare Part'].includes(wo.status) ? (
                            <button
                              onClick={() => startWorkOrderExecution(wo)}
                              className="flex-1 bg-indigo-600 hover:bg-slate-800 text-white text-[11px] font-extrabold py-2.5 rounded-xl cursor-pointer flex items-center justify-center gap-1.5"
                            >
                              <Play className="w-3.5 h-3.5 fill-current" />
                              <span>{wo.status === 'Waiting Spare Part' ? 'Resume Work' : 'Start Repair'}</span>
                            </button>
                          ) : (
                            <button
                              onClick={() => {
                                // Populate active fields and launch screen
                                setExecutionStartTime(wo.request_date); // or default
                                setActiveWOForExecution(wo);
                              }}
                              className="flex-1 bg-indigo-50 text-indigo-700 border border-indigo-150 text-[11px] font-extrabold py-2.5 rounded-xl cursor-pointer flex items-center justify-center gap-1.5"
                            >
                              <Activity className="w-3.5 h-3.5" />
                              <span>Ongoing Execution</span>
                            </button>
                          )}
                          <button
                            onClick={() => {
                              setActiveWOForExecution(wo);
                            }}
                            className="px-4 py-2 bg-slate-50 border text-slate-650 font-bold rounded-xl text-xs hover:bg-slate-100"
                          >
                            Details
                          </button>
                        </div>
                      ) : (
                        <div className="bg-slate-50 p-2.5 rounded-xl text-[10.5px] leading-relaxed text-slate-500 font-sans border border-slate-150 relative space-y-1.5">
                          <div className="flex justify-between items-center text-[10px] font-bold text-slate-450 border-b pb-1">
                            <span>RESOLVED STAMP:</span>
                            <span className="text-emerald-600">PASSED</span>
                          </div>
                          {wo.notes && <p className="italic">"{wo.notes}"</p>}
                          <p className="font-mono text-[9px] text-slate-400">Completion: {new Date(wo.actual_completion_date || '').toLocaleDateString('en-US', {month: 'short', day: '2-digit', year: 'numeric'})}</p>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

          </div>
        )}

        {/* ===================== VIEW SUB-TAB 3: QR SCANNER PLATFORM ===================== */}
        {activeSubTab === 'scan-qr' && (
          <div className="space-y-4">
            
            <div className="space-y-1">
              <h1 className="text-lg font-black text-slate-900 flex items-center gap-2">
                <QrCode className="w-5 h-5 text-indigo-600" />
                <span>QR Scanner & Maintenance</span>
              </h1>
              <p className="text-xs text-slate-450 leading-relaxed">
                Pindai barcode QR pada peralatan produksi PT Petrocentral menggunakan kamera rear/webcam perangkat Anda untuk melacak riwayat audit, SOP, status PM, dan pelaporan breakdown darurat.
              </p>
            </div>

            {/* REAL CAMERA SCANNING OR IDLE STATE */}
            {!scannedEquipment && !showEmergencyForm && (
              <div className="space-y-4">
                {scanErrorDisplay && (
                  <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-red-800 font-medium text-xs leading-relaxed flex items-start gap-2 shadow-3xs">
                    <AlertTriangle className="w-4 h-4 text-red-650 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-black font-sans block text-red-900">Scan Status Warning:</span>
                      <p className="font-bold text-red-700">{scanErrorDisplay}</p>
                    </div>
                  </div>
                )}

                {isScanning ? (
                  <div className="bg-slate-900 rounded-3xl p-6 border border-slate-950 text-center text-white relative overflow-hidden shadow-xl space-y-4">
                    <div className="relative">
                      {/* Active stream container */}
                      <div 
                        id="mobile-qr-scanner-camera-element" 
                        className="w-full aspect-square max-w-[280px] mx-auto bg-black border border-slate-800 rounded-2xl overflow-hidden relative shadow-inner"
                      />

                      {/* Targeted border animations and visual assistance laser */}
                      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                        <div className="w-[196px] h-[196px] border-2 border-indigo-500/80 rounded-2xl relative">
                          {/* Corner accents */}
                          <div className="absolute top-[-2px] left-[-2px] w-5 h-5 border-t-4 border-l-4 border-indigo-400 rounded-tl-lg"></div>
                          <div className="absolute top-[-2px] right-[-2px] w-5 h-5 border-t-4 border-r-4 border-indigo-400 rounded-tr-lg"></div>
                          <div className="absolute bottom-[-2px] left-[-2px] w-5 h-5 border-b-4 border-l-4 border-indigo-400 rounded-bl-lg"></div>
                          <div className="absolute bottom-[-2px] right-[-2px] w-5 h-5 border-b-4 border-r-4 border-indigo-400 rounded-br-lg"></div>
                          
                          {/* Laser effect */}
                          <div className="absolute left-0 right-0 h-0.5 bg-indigo-500 shadow-[0_0_10px_rgba(99,102,241,0.9)] top-0 animate-[bounce_3.5s_infinite]" />
                        </div>
                      </div>

                      {isStartingScanner && (
                        <div className="absolute inset-0 bg-slate-950/80 flex flex-col items-center justify-center rounded-2xl">
                          <RefreshCw className="w-8 h-8 text-indigo-400 animate-spin mb-2" />
                          <span className="text-xs text-slate-350 font-semibold">Starting camera feed...</span>
                        </div>
                      )}
                    </div>

                    <div className="space-y-1">
                      <h3 className="text-xs font-bold uppercase font-mono tracking-widest text-indigo-400">Live Scanner Feed</h3>
                      <p className="text-[10.5px] text-slate-450 max-w-xs mx-auto leading-normal">
                        Arahkan kamera pada kode QR mesin. Pastikan posisi barcode tepat di tengah area fokus.
                      </p>
                    </div>

                    <button
                      onClick={() => setIsScanning(false)}
                      className="w-full bg-slate-800 hover:bg-slate-750 text-slate-200 border border-slate-700 text-xs font-bold py-2.5 rounded-xl transition-all cursor-pointer shadow-3xs"
                    >
                      Cancel Scanning
                    </button>
                  </div>
                ) : (
                  <div className="bg-white rounded-3xl p-6 border border-slate-200 text-center shadow-md space-y-5">
                    <div className="w-20 h-20 bg-indigo-50 border border-indigo-100 rounded-2xl flex items-center justify-center mx-auto text-indigo-650 shadow-3xs">
                      <Camera className="w-10 h-10 text-indigo-600" />
                    </div>

                    <div className="space-y-2">
                      <h3 className="text-md font-extrabold text-slate-800">Scan QR Code Mesin</h3>
                      <p className="text-xs text-slate-500 max-w-xs mx-auto leading-relaxed">
                        Pindai barcode QR yang terpasang pada aset peralatan / unit produksi PT Petrocentral secara langsung menggunakan kamera.
                      </p>
                    </div>

                    <div className="space-y-2 pt-2">
                      <button
                        onClick={() => setIsScanning(true)}
                        className="w-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold py-3.5 rounded-xl flex items-center justify-center gap-2 cursor-pointer shadow-sm active:scale-[0.98] transition-all"
                      >
                        <QrCode className="w-4 h-4 stroke-[2.5]" />
                        <span>Scan QR Machine</span>
                      </button>

                      <button
                        onClick={() => setShowEmergencyForm(true)}
                        className="w-full bg-slate-50 hover:bg-slate-100 text-slate-650 border border-slate-250 text-xs font-bold py-3 rounded-xl flex items-center justify-center gap-2 cursor-pointer transition-all"
                      >
                        <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                        <span>Manual Emergency Report</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* MACHINE DETAILED PAGE SCREEN */}
            {scannedEquipment && !showEmergencyForm && (
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden space-y-4">
                
                {/* Header detail */}
                <div className="bg-slate-905 text-white p-4 bg-slate-900 flex justify-between items-start">
                  <div className="space-y-1">
                    <span className="text-[8.5px] uppercase font-black tracking-widest text-indigo-400 font-mono block">Scanned Machine Profile</span>
                    <h2 className="text-md font-bold tracking-tight text-white leading-tight">
                      {scannedEquipment.name}
                    </h2>
                    <span className="font-mono text-[10.5px] text-slate-350 block">Code: {scannedEquipment.equipment_code}</span>
                  </div>
                  <button
                    onClick={() => setScannedEquipment(null)}
                    className="p-1 px-2.5 bg-slate-800 hover:bg-slate-750 text-slate-400 hover:text-white rounded-lg text-[10.5px] font-bold transition-colors cursor-pointer"
                  >
                    Rescan
                  </button>
                </div>

                <div className="p-4 space-y-4">
                  
                  {/* MACHINE STAT VAL */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="p-3 bg-slate-50 border rounded-xl font-mono text-xs">
                      <span className="text-[9px] uppercase font-bold text-slate-450 block">Manufacturer</span>
                      <strong className="text-slate-850 text-[11px]">{scannedEquipment.manufacturer || 'Haas Automation'}</strong>
                    </div>
                    <div className="p-3 bg-slate-50 border rounded-xl font-mono text-xs">
                      <span className="text-[9px] uppercase font-bold text-slate-450 block">Location Area</span>
                      <strong className="text-slate-850 text-[11px]">{scannedEquipment.area}</strong>
                    </div>
                  </div>

                  {/* CREATE MAINTENANCE WORK ORDER */}
                  <div className="bg-indigo-50/50 p-3.5 rounded-xl border border-indigo-150 flex flex-col gap-2">
                    <div className="flex items-center gap-1.5 text-indigo-800 font-bold text-xs font-sans">
                      <Wrench className="w-4 h-4 shrink-0 text-indigo-600" />
                      <span>🔧 Ajukan Work Order Pemeliharaan</span>
                    </div>
                    <p className="text-[10px] text-indigo-600 font-medium leading-relaxed leading-normal">
                      Butuh perbaikan terencana, penggantian spare part, atau pemeliharaan rutin pada unit mesin ini?
                    </p>
                    <button
                      onClick={() => {
                        setNewEquipmentId(scannedEquipment.id);
                        setNewPriority('Medium');
                        setNewProblemDesc('');
                        setNewBreakdownCategory('Mechanical');
                        setNewPhotoAttachment(null);
                        setNewSuggestedSparePart('');
                        setNewSuggestedAction('');
                        setNewMaintenanceType('Breakdown');
                        setNewWorkCategory('Unscheduled');
                        setIsCreateWOModalOpen(true);
                      }}
                      className="bg-indigo-600 hover:bg-indigo-700 text-white text-[10.5px] font-black uppercase py-2 rounded-lg cursor-pointer max-w-fit px-4"
                    >
                      + Create Work Order
                    </button>
                  </div>

                  {/* ACTIVE EMERGENCY OPTION */}
                  <div className="bg-red-50 p-3.5 rounded-xl border border-red-200 flex flex-col gap-2">
                    <div className="flex items-center gap-1.5 text-red-800 font-bold text-xs font-sans">
                      <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" />
                      <span>🚨 Breakdown Terjadi Pada Mesin Ini?</span>
                    </div>
                    <p className="text-[10px] text-red-600 font-medium leading-relaxed leading-normal">
                      Apakah spindel mati, bocor uap, bodi boks retak, atau korslet? Ajukan laporan kerusakan darurat untuk persetujuan supervisor seketika.
                    </p>
                    <button
                      onClick={() => {
                        setEmergencyEquipmentId(scannedEquipment.id);
                        setShowEmergencyForm(true);
                      }}
                      className="bg-red-650 hover:bg-red-700 bg-red-600 text-white text-[10.5px] font-black uppercase py-2 rounded-lg cursor-pointer max-w-fit px-4"
                    >
                      Report Breakdown Now
                    </button>
                  </div>

                  {/* MAINTENANCE RECORDS HISTORY */}
                  <div className="space-y-2">
                    <h4 className="text-[10px] font-black uppercase tracking-wider text-slate-450 font-mono">
                      📅 Past Maintenance History ({records.filter(r => r.equipment_id === scannedEquipment.id).length})
                    </h4>
                    
                    <div className="space-y-2 text-xs">
                      {records.filter(r => r.equipment_id === scannedEquipment.id).length === 0 ? (
                        <p className="text-slate-400 italic text-[11px] p-2 bg-slate-50 border rounded-lg">Belum ada riwayat tercatat.</p>
                      ) : (
                        records.filter(r => r.equipment_id === scannedEquipment.id).slice(0, 3).map((hist, idx) => (
                          <div key={idx} className="p-2.5 bg-slate-50 border rounded-lg font-mono text-[10.5px]">
                            <div className="flex justify-between font-bold text-slate-800 text-[11px] mb-1 leading-none font-sans">
                              <span>{hist.title || 'Corrective Fix'}</span>
                              <span className="text-indigo-600 text-[10.5px]">{hist.cost.toLocaleString('id-ID', {style: 'currency', currency: 'IDR', minimumFractionDigits: 0})}</span>
                            </div>
                            <p className="text-slate-550 leading-relaxed font-sans">{hist.description}</p>
                            <span className="text-[9.5px] text-slate-400 block pt-1">{new Date(hist.completion_date).toLocaleDateString()} &bull; {hist.performed_by || 'Teknisi'}</span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  {/* ACTIVE OPEN WOS OF THIS MACHINE */}
                  <div className="space-y-2">
                    <h4 className="text-[10px] font-black uppercase tracking-wider text-slate-450 font-mono">
                      📋 Active Open Work Orders ({workOrders.filter(w => w.equipment_id === scannedEquipment.id && w.status !== 'Completed' && w.status !== 'Closed').length})
                    </h4>
                    
                    <div className="space-y-2 text-xs">
                      {workOrders.filter(w => w.equipment_id === scannedEquipment.id && w.status !== 'Completed' && w.status !== 'Closed').length === 0 ? (
                        <p className="text-slate-400 text-[11px] p-2 bg-slate-50 border rounded-lg italic">Tidak ada open work orders aktif di unit mesin ini.</p>
                      ) : (
                        workOrders.filter(w => w.equipment_id === scannedEquipment.id && w.status !== 'Completed' && w.status !== 'Closed').map((activeWO, idx) => (
                          <div key={idx} className="p-2.5 bg-purple-50 justify-between items-center flex border border-purple-200 rounded-lg">
                            <div className="space-y-1">
                              <span className="font-bold font-mono text-purple-750 text-[11px] block">{activeWO.wo_number} &bull; {activeWO.priority}</span>
                              <p className="text-slate-700 text-[11px]">{activeWO.problem_description}</p>
                            </div>
                            <button
                              onClick={() => {
                                setScannedEquipment(null);
                                setActiveWOForExecution(activeWO);
                              }}
                              className="bg-indigo-600 hover:bg-slate-800 text-white text-[9.5px] font-black px-2.5 py-1.5 rounded-lg shrink-0 cursor-pointer"
                            >
                              START
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  {/* AUTOMATED PREVENTIVE MAINTENANCE SCHEDULES */}
                  <div className="space-y-2">
                    <h4 className="text-[10px] font-black uppercase tracking-wider text-slate-450 font-mono">
                      ⏰ Up-coming Preventive schedule &amp; PM Checklist
                    </h4>
                    
                    <div className="space-y-2 text-xs font-sans">
                      {pms.filter(pm => pm.equipment_id === scannedEquipment.id).length === 0 ? (
                        <p className="text-slate-450 italic p-2.5 bg-slate-50 border rounded-xl text-[11px]">No preventive maintenance schedule found.</p>
                      ) : (
                        pms.filter(pm => pm.equipment_id === scannedEquipment.id).map((pm, idx) => {
                          const overdue = new Date(pm.next_due_date) < new Date();
                          return (
                            <div key={idx} className="p-3 bg-indigo-50/50 border border-indigo-150 rounded-xl space-y-1.5">
                              <div className="flex justify-between items-start leading-none mb-1">
                                <span className="font-bold text-[11.5px] text-slate-800 block text-indigo-750">{pm.activity_name}</span>
                                <span className={`px-2 py-0.5 rounded text-[8.5px] font-bold block uppercase font-mono border ${
                                  overdue ? 'bg-rose-50 text-rose-700 border-rose-350' : 'bg-emerald-50 text-emerald-800 border-emerald-350'
                                }`}>
                                  {overdue ? 'OVERDUE' : 'Schedules'}
                                </span>
                              </div>
                              <div className="text-[10.5px] text-slate-500 font-mono flex flex-col leading-normal space-y-0.5">
                                <span>Freq: {pm.frequency} &bull; Est. Duration: {pm.estimated_duration_hours} Jam</span>
                                <span>Due Date: {pm.next_due_date}</span>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>

                </div>

              </div>
            )}

            {/* EMERGENCY REPAIR FORM BOX */}
            {showEmergencyForm && (
              <div className="bg-white rounded-3xl border border-slate-200 shadow-xl overflow-hidden">
                
                <div className="bg-red-600 text-white p-4 flex justify-between items-center">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-white block animate-ping shrink-0" />
                    <h2 className="text-sm font-black uppercase tracking-widest font-mono">
                      🚨 Report Emergency Breakdown
                    </h2>
                  </div>
                  <button
                    onClick={() => setShowEmergencyForm(false)}
                    className="p-1 text-red-200 hover:text-white"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <form onSubmit={submitEmergencyBreakdown} className="p-4 space-y-4 text-xs font-sans">
                  
                  <div className="space-y-1">
                    <label className="text-[9.5px] font-black uppercase tracking-wider text-slate-450 block">1. Pilih Unit Mesin Bermasalah *</label>
                    <select
                      value={emergencyEquipmentId}
                      onChange={(e) => setEmergencyEquipmentId(e.target.value)}
                      required
                      className="w-full text-xs border border-slate-200 bg-slate-50 rounded-xl py-2.5 px-3 focus:outline-none focus:ring-2 focus:ring-red-500 cursor-pointer"
                    >
                      <option value="">-- Pilih Equipment --</option>
                      {equipment.map(eq => (
                        <option key={eq.id} value={eq.id}>{eq.equipment_code} - {eq.name}</option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[9.5px] font-black uppercase tracking-wider text-slate-450 block">2. Deskripsi Gejala Kerusakan Singkat *</label>
                    <textarea
                      value={emergencyDescription}
                      onChange={(e) => setEmergencyDescription(e.target.value)}
                      required
                      rows={3}
                      placeholder="e.g. Spindel berbau sangit kebakar, keluar asap tipis hitam dari sasis primer..."
                      className="w-full text-xs border border-slate-200 bg-slate-50 rounded-xl py-2 px-3 focus:outline-none focus:ring-2 focus:ring-red-500"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-[9.5px] font-black uppercase tracking-wider text-slate-450 block font-mono">Priority</label>
                      <select
                        value={emergencyPriority}
                        onChange={(e) => setEmergencyPriority(e.target.value as any)}
                        className="w-full text-xs border border-slate-200 bg-slate-50 rounded-xl py-2.5 px-3 focus:outline-none focus:ring-2 focus:ring-red-500 cursor-pointer"
                      >
                        <option value="High">High</option>
                        <option value="Critical">Critical (Shutdown)</option>
                      </select>
                    </div>

                    <div className="space-y-1 font-sans">
                      <label className="text-[9.5px] font-black uppercase tracking-wider text-slate-455 block">Shift Assign</label>
                      <div className="p-2.5 bg-slate-100 border rounded-xl text-slate-600 font-bold block block text-center">
                        Auto Assign
                      </div>
                    </div>
                  </div>

                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-[10.5px] text-amber-800 leading-normal flex gap-1.5 font-sans">
                    <Info className="w-4 h-4 text-amber-600 shrink-0" />
                    <p>Setelah disubmit, Work Order darurat langsung dibuat status Open terdelegasi ke akun Anda. Mesin target otomatis shutdown.</p>
                  </div>

                  <button
                    type="submit"
                    className="w-full bg-red-650 hover:bg-red-700 bg-red-600 text-white font-extrabold text-xs py-3 rounded-xl cursor-pointer active:scale-95 transition-all uppercase tracking-wider shadow-md block text-center border border-red-700 mt-2"
                  >
                    Submit breakdown (🚨 Emergency)
                  </button>

                </form>

              </div>
            )}

          </div>
        )}

        {/* ===================== VIEW SUB-TAB 4: EQUIPMENT CATALOGUE ===================== */}
        {activeSubTab === 'equipment' && (
          <div className="space-y-4">
            
            <div className="space-y-1">
              <h1 className="text-lg font-black text-slate-900 flex items-center gap-2">
                <Cpu className="w-5 h-5 text-indigo-600" />
                <span>Katalog Unit Mesin</span>
              </h1>
              <p className="text-xs text-slate-450 leading-relaxed">
                Menyajikan informasi sasis modular, departemen operasi, dan status mesin pabrik Petrocentral.
              </p>
            </div>

            {/* List all equipment */}
            <div className="space-y-3">
              {equipment.map(machine => {
                let statusDot = 'bg-emerald-500';
                let statusLabel = 'Operasional';
                let statusCardBg = 'bg-white border-slate-200';
                
                if (machine.status === 'Retired') {
                  statusDot = 'bg-rose-500 animate-pulse';
                  statusLabel = 'Breakdown';
                } else if (machine.status === 'Standby') {
                  statusDot = 'bg-amber-500';
                  statusLabel = 'Maintenance';
                }

                return (
                  <div
                    key={machine.id}
                    onClick={() => {
                      setScannedEquipment(machine);
                      setActiveSubTab('scan-qr');
                    }}
                    className="bg-white rounded-2xl border border-slate-200 hover:border-slate-350 p-4 shadow-3xs cursor-pointer flex items-center justify-between transition-all"
                  >
                    <div className="space-y-1 pr-4">
                      <span className="font-mono text-[9px] uppercase tracking-widest text-indigo-700 font-extrabold block">
                        {machine.equipment_code}
                      </span>
                      <h4 className="text-xs font-extrabold text-slate-800 tracking-tight leading-tight block">
                        {machine.name}
                      </h4>
                      <p className="text-[10px] text-slate-400 font-medium">
                        Dept: {machine.department} &bull; Area: {machine.area}
                      </p>
                    </div>

                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      <span className="text-[10px] bg-slate-50 border px-2 py-0.5 rounded-full font-bold flex items-center gap-1">
                        <span className={`w-1.5 h-1.5 rounded-full ${statusDot}`} />
                        <span>{statusLabel}</span>
                      </span> 
                      <span className="text-[9.5px] text-indigo-600 font-extrabold">Inspect &gt;</span>
                    </div>

                  </div>
                );
              })}
            </div>

          </div>
        )}

        {/* ===================== VIEW SUB-TAB 5: PROFILE & USER PERFORMANCE KPI ===================== */}
        {activeSubTab === 'profile' && (
          <div className="space-y-4 font-sans">
            
            {/* User credentials details */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-3xs text-center space-y-4">
              
              <div className="w-16 h-16 bg-indigo-50 text-indigo-700 rounded-full flex items-center justify-center mx-auto shadow-inner relative">
                <User className="w-8 h-8 font-black block" />
                <span className="absolute bottom-1 right-1 w-3 h-3 bg-emerald-500 border-2 border-white rounded-full" />
              </div>

              <div className="space-y-0.5">
                <h2 className="text-sm font-black text-slate-900 leading-none">{currentUser.full_name}</h2>
                <span className="text-[10.5px] font-mono text-slate-400 block">{currentUser.email}</span>
                <span className="mt-1 inline-block uppercase font-mono text-[9px] font-extrabold tracking-wider bg-indigo-100 text-indigo-700 px-2.5 py-0.5 rounded-md">
                  Personnel: {currentUser.role}
                </span>
              </div>

              <div className="pt-3 border-t border-slate-100 text-left grid grid-cols-2 gap-3 text-[10.5px] font-mono text-slate-500">
                <div>
                  <span className="text-[8.5px] uppercase font-bold text-slate-400 block font-sans">DEPT</span>
                  <strong className="text-slate-800 text-[11px] font-bold block">{currentUser.department || 'Production'}</strong>
                </div>
                <div>
                  <span className="text-[8.5px] uppercase font-bold text-slate-400 block font-sans">SHIFT KEY</span>
                  <strong className="text-slate-800 text-[11px] font-bold block">A - Pagi</strong>
                </div>
              </div>

            </div>

            {/* PERFORMANCE KPI ANALYTICS SCREEN */}
            <div className="bg-slate-900 rounded-2xl p-4 border border-slate-950 text-white shadow-lg space-y-4">
              
              <div className="flex items-center gap-1.5 border-b border-slate-800 pb-2.5">
                <TrendingUp className="w-4 h-4 text-indigo-400" />
                <h3 className="text-xs font-black uppercase font-mono tracking-widest text-slate-150">
                  Technician Performance KPI (Verified)
                </h3>
              </div>

              <div className="grid grid-cols-2 gap-3">
                
                <div className="bg-slate-950/40 p-3 rounded-xl border border-slate-800/80">
                  <span className="text-[8px] text-slate-450 uppercase font-bold tracking-wider font-mono">WO Completed</span>
                  <p className="text-base font-black text-slate-100 mt-1 leading-none">{myPerformanceKPIs.totalCompleted} <span className="text-xs text-indigo-400 font-normal">Jobs</span></p>
                </div>

                <div className="bg-slate-950/40 p-3 rounded-xl border border-slate-800/80">
                  <span className="text-[8px] text-slate-450 uppercase font-bold tracking-wider font-mono">On-Time completion</span>
                  <p className="text-base font-black text-slate-100 mt-1 leading-none">{myPerformanceKPIs.completionOnTimeRate}%</p>
                </div>

                <div className="bg-slate-950/40 p-3 rounded-xl border border-slate-800/80">
                  <span className="text-[8px] text-slate-450 uppercase font-bold tracking-wider font-mono">Average repair timer</span>
                  <p className="text-base font-black text-slate-100 mt-1 leading-none">{myPerformanceKPIs.averageRepairTime}</p>
                </div>

                <div className="bg-slate-950/40 p-3 rounded-xl border border-slate-800/80">
                  <span className="text-[8px] text-slate-450 uppercase font-bold tracking-wider font-mono">My MTTR Contribution</span>
                  <p className="text-base font-black text-slate-100 mt-1 leading-none text-emerald-450">{myPerformanceKPIs.mttrIndex}</p>
                </div>

              </div>

              <p className="text-[10px] text-slate-400 leading-normal italic text-slate-500 flex gap-1 items-start">
                <Info className="w-3.5 h-3.5 text-indigo-400 shrink-0 mt-0.5" />
                <span>Indeks performa taktis diperbarui secara real-time berdasarkan total perolehan WO dan log pengerjaan aktual Anda.</span>
              </p>

            </div>

            {/* OFFLINE STORAGE AUDIT TRACKS */}
            <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-3xs space-y-3 text-xs">
              <span className="text-[9px] uppercase font-black font-mono tracking-widest text-slate-450 block">Offline Local Sync Client</span>
              <div className="flex justify-between items-center bg-slate-50 py-2 px-3 border rounded-xl">
                <div>
                  <h4 className="font-bold text-[11px] text-slate-800">Antrean Work Orders Offline:</h4>
                  <span className="text-[10px] text-slate-400 font-mono mt-0.5 flex items-center gap-1">
                    <Database className="w-3.5 h-3.5" />
                    <span>{offlineWorkOrderQueue.length} records ready to write</span>
                  </span>
                </div>
                {(offlineWorkOrderQueue.length > 0 || offlineRecordQueue.length > 0) && (
                  <button
                    onClick={triggerAutomaticSync}
                    disabled={!isOnline}
                    className="bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold text-[10px] py-1.5 px-3 rounded-xl flex items-center gap-1 active:scale-95 disabled:opacity-50"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Sync</span>
                  </button>
                )}
              </div>
            </div>

            {/* SIGN OUT */}
            <button
              onClick={triggerLogOut}
              className="w-full bg-slate-200 hover:bg-rose-50 text-slate-700 hover:text-rose-700 flex items-center justify-center gap-2 py-3 rounded-2xl text-xs font-black uppercase tracking-wider transition-all border border-slate-300 hover:border-rose-300"
            >
              <LogOut className="w-4 h-4 text-slate-500 hover:text-rose-600 block" />
              <span>Sign Out Account Session</span>
            </button>

          </div>
        )}

      </main>

      {/* ===================== WORK ORDER SEAMLESS EXECUTION INTERACTIVE OVERLAY Screen ===================== */}
      <AnimatePresence>
        {activeWOForExecution && (
          <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-xs flex items-end justify-center z-50 p-0">
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              className="bg-white w-full max-w-md rounded-t-3xl shadow-2xl h-[92vh] flex flex-col overflow-hidden"
            >
              
              {/* Header block */}
              <div className="bg-slate-900 text-white p-4 flex items-center justify-between border-b border-slate-950 shrink-0">
                <div className="flex items-center gap-2">
                  <div className="p-1.5 bg-indigo-600 rounded-xl">
                    <Wrench className="w-4 h-4 text-white" />
                  </div>
                  <div>
                    <h3 className="text-xs font-black font-mono text-indigo-400 uppercase tracking-widest">{activeWOForExecution.wo_number}</h3>
                    <h2 className="text-sm font-black font-sans leading-none">Work Order Execution</h2>
                  </div>
                </div>
                <button
                  onClick={() => setActiveWOForExecution(null)}
                  className="p-1.5 bg-slate-800 text-slate-400 hover:text-white rounded-lg"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Action content scrollable area */}
              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                
                {/* Equipment & Problem Overview Box */}
                <div className="p-3.5 bg-slate-50 border rounded-2xl space-y-2.5 text-xs">
                  <div className="flex items-center justify-between border-b pb-2">
                    <div className="flex items-center gap-1.5">
                      <Cpu className="w-4 h-4 text-indigo-600 shrink-0" />
                      <span className="font-extrabold text-slate-800 leading-none">{activeWOForExecution.equipment_name}</span>
                    </div>
                    <span className="text-[9px] font-mono text-slate-450 uppercase tracking-wider block">ID: {activeWOForExecution.equipment_code || 'CNC-M101'}</span>
                  </div>

                  <div className="space-y-1">
                    <span className="text-[8.5px] uppercase font-black tracking-widest text-slate-400 block font-mono">Gejala Kerusakan Dilaporkan:</span>
                    <p className="text-slate-700 font-bold leading-relaxed">{activeWOForExecution.problem_description}</p>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-2 text-[10.5px] text-slate-500 font-mono">
                    <span>Priority: <strong className="text-slate-800">{activeWOForExecution.priority}</strong></span>
                    <span>Status: <strong className="text-indigo-600">{activeWOForExecution.status}</strong></span>
                  </div>
                </div>

                {/* Cancelled Work Order Info Box */}
                {activeWOForExecution.status === 'Cancelled' && (
                  <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-2xl space-y-2 text-xs">
                    <div className="flex items-center gap-1.5 text-rose-800 font-bold border-b border-rose-100 pb-1.5">
                      <AlertTriangle className="w-4 h-4 text-rose-600" />
                      <span>Work Order Dibatalkan (Cancelled)</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-[11px] font-medium text-slate-650">
                      <div>
                        <span className="text-[9px] uppercase font-black text-slate-400 block font-mono">Dibatalkan Oleh:</span>
                        <strong className="text-slate-800">{activeWOForExecution.cancelled_by || 'Unknown'}</strong>
                      </div>
                      <div>
                        <span className="text-[9px] uppercase font-black text-slate-400 block font-mono">Tanggal Batal:</span>
                        <strong className="text-slate-800">
                          {activeWOForExecution.cancellation_date ? new Date(activeWOForExecution.cancellation_date).toLocaleString('id-ID') : '-'}
                        </strong>
                      </div>
                    </div>
                    <div className="bg-white p-2 border border-rose-100 rounded-xl mt-1">
                      <span className="text-[8.5px] uppercase font-black text-rose-500 block font-mono">Alasan Pembatalan:</span>
                      <p className="text-rose-950 font-bold leading-relaxed mt-0.5">{activeWOForExecution.cancellation_reason || 'Tidak disertakan'}</p>
                    </div>
                  </div>
                )}

                {/* All execution modules are only rendered if status is not Cancelled */}
                {activeWOForExecution.status !== 'Cancelled' && (
                  <>
                    {/* 1. PROGRESS RUN TIME & CONTROLS */}
                    <div className="bg-slate-900 text-white rounded-2xl p-4 border border-slate-950 space-y-3.5">
                  
                  <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                    <h4 className="text-[9px] uppercase font-black tracking-widest text-indigo-400 font-mono flex items-center gap-1 bg-indigo-500/10 px-2 py-0.5 rounded">
                      ⏱️ Tracked Repair Duration
                    </h4>
                    {activeWOForExecution.status === 'In Progress' && (
                      <span className="bg-emerald-500/15 text-emerald-400 font-mono font-bold text-[9px] px-2 py-0.5 rounded border border-emerald-500/30 animate-pulse uppercase tracking-wider">
                        Running...
                      </span>
                    )}
                  </div>

                  {/* Active tracker metrics */}
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-0.5">
                      <span className="text-[8px] text-slate-450 uppercase font-bold font-mono">Start Session:</span>
                      <p className="text-[11px] font-mono text-slate-100">{executionStartTime ? new Date(executionStartTime).toLocaleTimeString() : 'Not timer started'}</p>
                    </div>
                    <div className="space-y-0.5">
                      <span className="text-[8px] text-slate-450 uppercase font-bold font-mono">Cumulative Duration:</span>
                      <p className="text-[11.5px] font-bold text-indigo-300 font-mono">Auto Duration Tracked</p>
                    </div>
                  </div>

                  {/* Operational control quick buttons */}
                  <div className="flex gap-2">
                    {activeWOForExecution.status === 'In Progress' ? (
                      <>
                        <button
                          type="button"
                          onClick={pauseWorkOrderExecution}
                          className="flex-1 bg-amber-600 hover:bg-amber-500 text-white text-[11px] font-black uppercase py-2.5 rounded-xl cursor-pointer flex items-center justify-center gap-1"
                        >
                          <Pause className="w-3.5 h-3.5" />
                          <span>Pause (Pending Parts)</span>
                        </button>
                        <button
                          type="button"
                          onClick={submitWorkOrderReceipt}
                          className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-black uppercase py-2.5 rounded-xl cursor-pointer flex items-center justify-center gap-1 shadow-md"
                        >
                          <CheckCircle className="w-3.5 h-3.5" />
                          <span>Complete Work</span>
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => startWorkOrderExecution(activeWOForExecution)}
                        className="w-full bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-black uppercase py-2.5 rounded-xl cursor-pointer flex items-center justify-center gap-1 shadow-md"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Resume &amp; Start Timer</span>
                      </button>
                    )}
                  </div>

                </div>

                {/* 2. SPARE PARTS CONSOLE USE */}
                <div className="space-y-2 pb-1 border-b">
                  <h4 className="text-[9.5px] font-black uppercase tracking-wider text-slate-450 font-mono flex items-center gap-1">
                    <Database className="w-4 h-4 text-indigo-600" />
                    <span>Used Spare Parts (Automated Stock Debit)</span>
                  </h4>

                  <div className="bg-slate-50 border p-3 rounded-2xl space-y-3">
                    
                    {/* Add Part Action Bar */}
                    <div className="space-y-2">
                      <div className="relative">
                        <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center text-slate-400 pointer-events-none">
                          <Search className="w-3.5 h-3.5" />
                        </div>
                        <input
                          type="text"
                          value={partSearchQuery}
                          onChange={(e) => setPartSearchQuery(e.target.value)}
                          placeholder="Search spare parts in Stock..."
                          className="w-full text-[11px] py-2 pl-8 pr-3 border bg-white rounded-xl focus:outline-none focus:ring-1 focus:ring-indigo-500"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <select
                          value={selectedPartId}
                          onChange={(e) => setSelectedPartId(e.target.value)}
                          className="text-[11px] border bg-white p-2 rounded-xl cursor-pointer"
                        >
                          <option value="">-- Pilih Part --</option>
                          {filteredSpareParts.map(p => (
                            <option key={p.id} value={p.id}>{p.code} - {p.name} (Stok: {p.current_stock})</option>
                          ))}
                        </select>

                        <div className="flex gap-2">
                          <input
                            type="number"
                            min={1}
                            value={partUsageQuantity}
                            onChange={(e) => setPartUsageQuantity(parseInt(e.target.value) || 1)}
                            className="w-16 border rounded-xl bg-white text-center text-xs p-2 font-bold font-mono"
                          />
                          <button
                            type="button"
                            onClick={handleAddNewPartUsage}
                            className="flex-1 bg-indigo-600 hover:bg-slate-800 text-white rounded-xl text-[10.5px] font-extrabold cursor-pointer py-2 flex items-center justify-center gap-1"
                          >
                            <PlusCircle className="w-3.5 h-3.5" />
                            <span>Add</span>
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Array values */}
                    {partsUsedInThisExecution.length === 0 ? (
                      <p className="text-[10px] text-slate-450 italic text-center p-2 bg-white rounded-xl border border-dashed">Belum ada suku cadang terpakai.</p>
                    ) : (
                      <div className="space-y-1 text-xs">
                        {partsUsedInThisExecution.map((item, idx) => (
                          <div key={idx} className="flex items-center justify-between bg-white border p-2 rounded-xl">
                            <div className="max-w-[200px]">
                              <span className="font-mono text-[9px] font-extrabold text-indigo-700 block">{item.part.code}</span>
                              <p className="truncate block text-slate-705 font-medium">{item.part.name}</p>
                            </div>
                            <div className="flex items-center gap-3">
                              <span className="font-bold text-slate-800 font-mono">x {item.quantity} {item.part.unit_of_measure}</span>
                              <button
                                type="button"
                                onClick={() => handleRemovePartUsage(item.part.id)}
                                className="p-1 hover:bg-rose-50 text-rose-500 rounded-lg"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                  </div>
                </div>

                {/* 3. PHOTO DOCUMENTATION AND CAMERA INTEGRATION */}
                <div className="space-y-2">
                  <h4 className="text-[9.5px] font-black uppercase tracking-wider text-slate-455 font-mono flex items-center gap-1.5">
                    <Camera className="w-4 h-4 text-indigo-600" />
                    <span>Photo Documentation &amp; SOP Evidence</span>
                  </h4>

                  <div className="grid grid-cols-3 gap-2 text-center text-xs">
                    
                    {/* Before */}
                    <div className="space-y-1">
                      <span className="text-[8.5px] text-slate-450 font-bold block uppercase leading-none">Before</span>
                      <div className="aspect-square border border-slate-200 bg-slate-50 rounded-2xl overflow-hidden flex flex-col justify-center items-center relative p-1">
                        {photoBefore ? (
                          <>
                            <img src={photoBefore} className="w-full h-full object-cover rounded-xl" alt="Before repair" referrerPolicy="no-referrer" />
                            <div className="absolute inset-0 bg-black/40 hover:opacity-100 opacity-0 transition-opacity flex justify-center items-center">
                              <button type="button" onClick={() => setPhotoBefore(null)} className="p-1.5 bg-rose-600 text-white rounded-lg text-xs">Reset</button>
                            </div>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setPhotoBefore(PRESET_BEFORE_PHOTOS[activeWOForExecution.equipment_id] || PRESET_BEFORE_PHOTOS.default)}
                            className="text-[9px] text-indigo-600 font-bold cursor-pointer"
                          >
                            <Camera className="w-5 h-5 text-slate-400 mx-auto mb-1 stroke-1" />
                            <span>Capture</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* During */}
                    <div className="space-y-1">
                      <span className="text-[8.5px] text-slate-450 font-bold block uppercase leading-none">During</span>
                      <div className="aspect-square border border-slate-200 bg-slate-50 rounded-2xl overflow-hidden flex flex-col justify-center items-center relative p-1">
                        {photoDuring ? (
                          <>
                            <img src={photoDuring} className="w-full h-full object-cover rounded-xl" alt="During repair" referrerPolicy="no-referrer" />
                            <div className="absolute inset-0 bg-black/40 hover:opacity-100 opacity-0 transition-opacity flex justify-center items-center">
                              <button type="button" onClick={() => setPhotoDuring(null)} className="p-1.5 bg-rose-600 text-white rounded-lg text-xs">Reset</button>
                            </div>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setPhotoDuring(PRESET_DURING_PHOTOS[activeWOForExecution.equipment_id] || PRESET_DURING_PHOTOS.default)}
                            className="text-[9px] text-indigo-600 font-bold cursor-pointer"
                          >
                            <Camera className="w-5 h-5 text-slate-400 mx-auto mb-1 stroke-1" />
                            <span>Capture</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* After */}
                    <div className="space-y-1">
                      <span className="text-[8.5px] text-slate-450 font-bold block uppercase leading-none">After</span>
                      <div className="aspect-square border border-slate-200 bg-slate-50 rounded-2xl overflow-hidden flex flex-col justify-center items-center relative p-1">
                        {photoAfter ? (
                          <>
                            <img src={photoAfter} className="w-full h-full object-cover rounded-xl" alt="After repair" referrerPolicy="no-referrer" />
                            <div className="absolute inset-0 bg-black/40 hover:opacity-100 opacity-0 transition-opacity flex justify-center items-center">
                              <button type="button" onClick={() => setPhotoAfter(null)} className="p-1.5 bg-rose-600 text-white rounded-lg text-xs">Reset</button>
                            </div>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setPhotoAfter(PRESET_AFTER_PHOTOS[activeWOForExecution.equipment_id] || PRESET_AFTER_PHOTOS.default)}
                            className="text-[9px] text-indigo-600 font-bold cursor-pointer"
                          >
                            <Camera className="w-5 h-5 text-slate-400 mx-auto mb-1 stroke-1" />
                            <span>Capture</span>
                          </button>
                        )}
                      </div>
                    </div>

                  </div>
                </div>

                {/* 4. EXECUTION REPAIR NOTE FIELDS */}
                <div className="space-y-1.5 pt-2">
                  <label className="text-[9.5px] font-black uppercase tracking-wider text-slate-455 block font-mono">
                    📝 Technician Repair Commentary Notes *
                  </label>
                  <textarea
                    rows={3}
                    value={executionNotes}
                    onChange={(e) => setExecutionNotes(e.target.value)}
                    required
                    placeholder="Describe specific mechanics, calibrations, gasket switches or alignments completed during the repair duration..."
                    className="w-full text-xs p-3 border bg-slate-50/50 rounded-2xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                </>
                )}

              </div>

              {/* Dynamic bottom action block */}
              <div className="bg-slate-50 p-4 border-t border-slate-100 flex gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveWOForExecution(null)}
                  className="flex-1 py-3 bg-slate-200 text-slate-700 rounded-2xl text-xs font-black uppercase cursor-pointer"
                >
                  {activeWOForExecution.status === 'Cancelled' ? 'Close Details' : 'Save & Close View'}
                </button>
                {activeWOForExecution.status === 'In Progress' && (
                  <button
                    type="button"
                    onClick={submitWorkOrderReceipt}
                    disabled={!executionNotes.trim()}
                    className="flex-1 py-3 bg-indigo-600 hover:bg-slate-800 disabled:bg-slate-350 disabled:cursor-not-allowed text-white rounded-2xl text-xs font-black uppercase cursor-pointer text-center"
                  >
                    Complete Work
                  </button>
                )}
              </div>

            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ----------------- MOBILE PERSISTENT BOTTOM NAVIGATION OVERLAY (FOR COHESIVE SMARTPHONE EMULATOR) ----------------- */}
      <footer className="fixed bottom-0 left-0 right-0 max-w-md mx-auto bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-xl py-2 px-4 z-40">
        <ul className="flex items-center justify-between text-slate-500">
          
          <li className="flex-1">
            <button
              onClick={() => { setActiveSubTab('home'); setScannedEquipment(null); setShowEmergencyForm(false); }}
              className={`w-full flex flex-col items-center justify-center py-1 rounded-xl transition-all font-sans cursor-pointer ${
                activeSubTab === 'home' ? 'text-indigo-600 font-extrabold scale-102' : 'hover:text-slate-800'
              }`}
            >
              <Wrench className="w-5 h-5 shrink-0" />
              <span className="text-[9px] font-bold mt-1">Home</span>
            </button>
          </li>

          <li className="flex-1 relative">
            <button
              onClick={() => { setActiveSubTab('work-orders'); setScannedEquipment(null); setShowEmergencyForm(false); }}
              className={`w-full flex flex-col items-center justify-center py-1 rounded-xl transition-all font-sans cursor-pointer ${
                activeSubTab === 'work-orders' ? 'text-indigo-600 font-extrabold scale-102' : 'hover:text-slate-800'
              }`}
            >
              <FileText className="w-5 h-5 shrink-0" />
              <span className="text-[9px] font-bold mt-1">My WO</span>
              {myWorkOrders.filter(w => ['Open', 'In Progress', 'Waiting Spare Part'].includes(w.status)).length > 0 && (
                <span className="absolute top-1 right-3.5 flex h-4 w-4 bg-purple-650 bg-indigo-600 items-center justify-center rounded-full text-[8.5px] font-mono leading-none font-black text-white">
                  {myWorkOrders.filter(w => ['Open', 'In Progress', 'Waiting Spare Part'].includes(w.status)).length}
                </span>
              )}
            </button>
          </li>

          <li className="flex-1">
            <button
              onClick={() => { setActiveSubTab('scan-qr'); setScannedEquipment(null); setShowEmergencyForm(false); }}
              className={`w-full flex flex-col items-center justify-center py-1 rounded-xl transition-all font-sans cursor-pointer ${
                activeSubTab === 'scan-qr' ? 'text-indigo-600 font-extrabold scale-102' : 'hover:text-slate-800'
              }`}
            >
              <QrCode className="w-5 h-5 shrink-0" />
              <span className="text-[9px] font-bold mt-1">Scan QR</span>
            </button>
          </li>

          <li className="flex-1">
            <button
              onClick={() => { setActiveSubTab('equipment'); setScannedEquipment(null); setShowEmergencyForm(false); }}
              className={`w-full flex flex-col items-center justify-center py-1 rounded-xl transition-all font-sans cursor-pointer ${
                activeSubTab === 'equipment' ? 'text-indigo-600 font-extrabold scale-102' : 'hover:text-slate-800'
              }`}
            >
              <Cpu className="w-5 h-5 shrink-0" />
              <span className="text-[9px] font-bold mt-1">Equipment</span>
            </button>
          </li>

          <li className="flex-1">
            <button
              onClick={() => { setActiveSubTab('profile'); setScannedEquipment(null); setShowEmergencyForm(false); }}
              className={`w-full flex flex-col items-center justify-center py-1 rounded-xl transition-all font-sans cursor-pointer ${
                activeSubTab === 'profile' ? 'text-indigo-600 font-extrabold scale-102' : 'hover:text-slate-800'
              }`}
            >
              <User className="w-5 h-5 shrink-0" />
              <span className="text-[9px] font-bold mt-1">Profile</span>
            </button>
          </li>

        </ul>
      </footer>

      {/* ===================== TECHNICIAN CREATE WORK ORDER MODAL ===================== */}
      {isCreateWOModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs overflow-y-auto">
          <motion.div
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.95, opacity: 0 }}
            className="bg-white rounded-3xl max-w-md w-full shadow-2xl border border-slate-150 overflow-hidden relative max-h-[92vh] flex flex-col"
          >
            {/* Header */}
            <div className="bg-slate-900 text-white p-4 flex items-center justify-between border-b border-slate-950 shrink-0">
              <div className="flex items-center gap-2">
                <div className="p-1.5 bg-indigo-600 rounded-lg shadow-sm animate-pulse">
                  <Plus className="w-4 h-4 text-white" />
                </div>
                <div>
                  <h3 className="font-sans font-black text-xs uppercase tracking-wider text-slate-100 leading-none">
                    Create Work Order
                  </h3>
                  <span className="text-[9px] font-mono font-extrabold text-indigo-400 block uppercase tracking-wider mt-0.5">
                    Technician Mode &bull; Auto-Review
                  </span>
                </div>
              </div>
              <button
                onClick={() => setIsCreateWOModalOpen(false)}
                className="p-1.5 bg-white/10 hover:bg-white/20 text-white rounded-xl cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Form Content */}
            <div className="p-4 overflow-y-auto space-y-4 flex-1">
              
              {/* 1. EQUIPMENT SELECTION */}
              <div className="space-y-2 border-b border-slate-100 pb-3">
                <span className="text-[9px] uppercase font-black font-mono tracking-widest text-slate-450 block">1. Asset Unit Selection</span>
                
                {/* Equipment search and selection */}
                <div>
                  <label className="text-[10px] text-slate-400 font-bold block mb-1 uppercase tracking-wide">
                    Select Equipment Machine *
                  </label>
                  <select
                    value={newEquipmentId}
                    onChange={(e) => setNewEquipmentId(e.target.value)}
                    className="w-full text-xs border border-slate-200 bg-white rounded-xl p-2.5 font-semibold focus:ring-2 focus:ring-indigo-600 focus:outline-hidden"
                  >
                    <option value="">-- Choose Equipment --</option>
                    {equipment.map(eq => (
                      <option key={eq.id} value={eq.id}>
                        {eq.name} ({eq.equipment_code}) &bull; Area: {eq.area}
                      </option>
                    ))}
                  </select>
                </div>

                {newEquipmentId && (
                  (() => {
                    const selected = equipment.find(e => e.id === newEquipmentId);
                    if (!selected) return null;
                    
                    // Auto assigned supervisor calculation live feedback
                    const liveSupervisor = findResponsibleSupervisor(selected, users);

                    return (
                      <div className="bg-slate-50 border rounded-xl p-3 space-y-1.5 text-xs">
                        <div className="flex justify-between items-center">
                          <span className="font-bold text-slate-850 truncate block max-w-[200px]">{selected.name}</span>
                          <span className="font-mono text-[9px] bg-slate-200 px-1.5 py-0.5 rounded text-slate-600 font-black">{selected.equipment_code}</span>
                        </div>
                        <div className="grid grid-cols-2 gap-2 text-[10px] font-mono text-slate-500 pt-1.5 border-t border-slate-200">
                          <div>Dept: <strong className="text-slate-705">{selected.department}</strong></div>
                          <div>Area: <strong className="text-slate-705">{selected.area}</strong></div>
                        </div>
                        <div className="pt-2 border-t border-slate-200 text-[10px] font-sans flex items-center gap-1.5 bg-indigo-50/55 p-1.5 rounded-lg border border-indigo-100">
                          <CheckCircle className="w-3.5 h-3.5 text-indigo-600" />
                          <div>
                            <span className="text-slate-455 block font-bold leading-none uppercase text-[8px]">Auto-Assigned Supervisor:</span>
                            <strong className="text-indigo-800 text-[10.5px] block font-extrabold mt-0.5">
                              {liveSupervisor ? `${liveSupervisor.full_name} (${liveSupervisor.position || 'Operations'})` : 'No Active Supervisor Matched'}
                            </strong>
                          </div>
                        </div>
                      </div>
                    );
                  })()
                )}
              </div>

              {/* 2. REPORTER (Auto-Filled) */}
              <div className="space-y-1">
                <label className="text-[10px] text-slate-400 font-bold block uppercase tracking-wide">
                  Reporter Name (Read Only) *
                </label>
                <div className="bg-slate-100 border border-slate-200 rounded-xl p-2.5 font-sans font-bold text-slate-700 flex items-center gap-2 text-xs">
                  <User className="w-4 h-4 text-slate-500" />
                  <span>{currentUser.full_name} ({currentUser.role})</span>
                </div>
              </div>

              {/* 3. PRIORITY SELECT */}
              <div className="space-y-1">
                <label className="text-[10px] text-slate-400 font-bold block uppercase tracking-wide">
                  Priority Level *
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {(['Low', 'Medium', 'High', 'Critical'] as const).map(p => {
                    let activeStyle = '';
                    if (newPriority === p) {
                      if (p === 'Low') activeStyle = 'bg-slate-900 border-slate-900 text-white';
                      if (p === 'Medium') activeStyle = 'bg-amber-600 border-amber-655 text-white';
                      if (p === 'High') activeStyle = 'bg-orange-600 border-orange-655 text-white';
                      if (p === 'Critical') activeStyle = 'bg-red-600 border-red-655 text-white';
                    } else {
                      activeStyle = 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50';
                    }

                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setNewPriority(p)}
                        className={`border rounded-xl py-2 text-[10.5px] font-bold uppercase transition-all tracking-tight ${activeStyle}`}
                      >
                        {p}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 4. BREAKDOWN CATEGORY */}
              <div className="space-y-1">
                <label className="text-[10px] text-slate-400 font-bold block uppercase tracking-wide">
                  Breakdown Category *
                </label>
                <select
                  value={newBreakdownCategory}
                  onChange={(e) => setNewBreakdownCategory(e.target.value)}
                  className="w-full text-xs border border-slate-200 bg-white rounded-xl p-2.5 font-semibold focus:ring-2 focus:ring-indigo-600 focus:outline-hidden"
                >
                  <option value="Mechanical">Mechanical</option>
                  <option value="Electrical">Electrical</option>
                  <option value="Hydraulic">Hydraulic</option>
                  <option value="Pneumatic">Pneumatic</option>
                  <option value="Instrument">Instrument</option>
                  <option value="Utility">Utility</option>
                  <option value="Others">Others</option>
                </select>
              </div>

              {/* 5. PROBLEM DESCRIPTION */}
              <div className="space-y-1">
                <label className="text-[10px] text-slate-400 font-bold block uppercase tracking-wide">
                  Problem Description *
                </label>
                <textarea
                  rows={3}
                  value={newProblemDesc}
                  onChange={(e) => setNewProblemDesc(e.target.value)}
                  placeholder="Describe specific fault symptoms, noise level, or leakage..."
                  className="w-full text-xs border border-slate-200 bg-white rounded-xl p-2.5 font-medium focus:ring-2 focus:ring-indigo-600 focus:outline-hidden"
                />
              </div>

              {/* NEW SECTION: MAINTENANCE CLASSIFICATION */}
              <div className="space-y-3 p-3 bg-slate-50 border border-slate-200 rounded-2xl">
                <div className="flex items-center gap-1.5 text-slate-800 font-black text-[10.5px] uppercase font-mono">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Maintenance Classification *</span>
                </div>
                
                {/* Maintenance Type Selection (Required) */}
                <div className="space-y-1">
                  <label className="text-[9px] text-slate-450 font-extrabold block uppercase tracking-wide">
                    Maintenance Type *
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { value: 'Breakdown', label: 'Breakdown', desc: 'Emergency failure / stop' },
                      { value: 'Preventive', label: 'Preventive', desc: 'Planned maintenance' },
                      { value: 'Corrective', label: 'Corrective', desc: 'Repair of abnormal condition' },
                      { value: 'Predictive', label: 'Predictive', desc: 'Condition monitoring' }
                    ].map(item => {
                      const isSelected = newMaintenanceType === item.value;
                      return (
                        <button
                          key={item.value}
                          type="button"
                          onClick={() => {
                            setNewMaintenanceType(item.value as any);
                            if (item.value === 'Preventive') {
                              setNewWorkCategory('Scheduled');
                            } else if (item.value === 'Breakdown') {
                              setNewWorkCategory('Unscheduled');
                            }
                          }}
                          className={`text-left p-2 rounded-xl border transition-all text-xs flex flex-col justify-between cursor-pointer ${
                            isSelected 
                              ? 'bg-slate-900 border-slate-900 text-white shadow-xs' 
                              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <span className="font-bold text-[10.5px]">{item.label}</span>
                          <span className={`text-[8px] leading-tight mt-0.5 ${isSelected ? 'text-slate-350' : 'text-slate-400'}`}>
                            {item.desc}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Work Category Selection (Required) */}
                <div className="space-y-1">
                  <label className="text-[9px] text-slate-450 font-extrabold block uppercase tracking-wide">
                    Work Category *
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { value: 'Scheduled', label: 'Scheduled', desc: 'Planned in schedule' },
                      { value: 'Unscheduled', label: 'Unscheduled', desc: 'Reactive execution' }
                    ].map(item => {
                      const isSelected = newWorkCategory === item.value;
                      return (
                        <button
                          key={item.value}
                          type="button"
                          onClick={() => setNewWorkCategory(item.value as any)}
                          className={`text-left p-2 rounded-xl border transition-all text-xs flex flex-col justify-between cursor-pointer ${
                            isSelected 
                              ? 'bg-indigo-600 border-indigo-700 text-white shadow-xs' 
                              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <span className="font-bold text-[10.5px]">{item.label}</span>
                          <span className={`text-[8px] leading-tight mt-0.5 ${isSelected ? 'text-indigo-200' : 'text-slate-400'}`}>
                            {item.desc}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* 6. SUGGESTED ACTION & SPARE PART */}
              <div className="grid grid-cols-2 gap-3 pb-2 border-b border-slate-100">
                <div className="space-y-1">
                  <label className="text-[10px] text-slate-400 font-bold block uppercase tracking-wide">
                    Suggested Spare Part
                  </label>
                  <input
                    type="text"
                    value={newSuggestedSparePart}
                    onChange={(e) => setNewSuggestedSparePart(e.target.value)}
                    placeholder="e.g. O-Ring, Roller-Bearings"
                    className="w-full text-xs border border-slate-200 bg-white rounded-xl p-2.5 font-medium focus:ring-2 focus:ring-indigo-600"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] text-slate-400 font-bold block uppercase tracking-wide">
                    Suggested Action
                  </label>
                  <input
                    type="text"
                    value={newSuggestedAction}
                    onChange={(e) => setNewSuggestedAction(e.target.value)}
                    placeholder="e.g. Overhaul or Replace gasket"
                    className="w-full text-xs border border-slate-200 bg-white rounded-xl p-2.5 font-medium focus:ring-2 focus:ring-indigo-600"
                  />
                </div>
              </div>

              {/* 7. PHOTO ATTACHMENT */}
              <div className="space-y-1">
                <label className="text-[10px] text-slate-400 font-bold block uppercase tracking-wide">
                  Photo Attachment
                </label>
                <div className="flex gap-2">
                  <div className="flex-1">
                    <label className="relative border border-dashed border-slate-300 rounded-xl bg-slate-50 flex flex-col items-center justify-center p-4 cursor-pointer hover:bg-slate-100 transition-all aspect-[4/2]">
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            const reader = new FileReader();
                            reader.onload = (event) => {
                              setNewPhotoAttachment(event.target?.result as string);
                            };
                            reader.readAsDataURL(file);
                          }
                        }}
                        className="hidden"
                      />
                      <Camera className="w-5 h-5 text-slate-400 stroke-1.5 mb-1" />
                      <span className="text-[10px] font-bold text-indigo-600">Select Photo or Drag Here</span>
                      <span className="text-[8px] text-slate-400">PNG, JPG, HEIC up to 5MB</span>
                    </label>
                  </div>
                  
                  <div className="w-1/3 flex flex-col justify-between gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const presetUrls = Object.values(PRESET_BEFORE_PHOTOS);
                        const randomPreset = presetUrls[Math.floor(Math.random() * presetUrls.length)];
                        setNewPhotoAttachment(randomPreset);
                      }}
                      className="w-full bg-slate-100 hover:bg-slate-200 text-slate-600 border rounded-xl py-2 px-1 text-[9.5px] font-bold uppercase transition-all"
                    >
                      Mock Camera
                    </button>
                    
                    {newPhotoAttachment && (
                      <button
                        type="button"
                        onClick={() => setNewPhotoAttachment(null)}
                        className="w-full bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 rounded-xl py-2 px-1 text-[9.5px] font-bold uppercase transition-all"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                {newPhotoAttachment && (
                  <div className="mt-2 border border-slate-200 rounded-xl overflow-hidden aspect-[4/2] relative bg-slate-100 flex items-center justify-center">
                    <img src={newPhotoAttachment} className="w-full h-full object-cover" alt="Attached Preview" referrerPolicy="no-referrer" />
                  </div>
                )}
              </div>

            </div>

            {/* Action Footer */}
            <div className="p-4 bg-slate-50 border-t border-slate-200 flex gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setIsCreateWOModalOpen(false)}
                className="flex-1 bg-white hover:bg-slate-100 text-slate-600 border border-slate-300 rounded-xl py-2.5 text-xs font-bold transition-all cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!newEquipmentId) {
                    alert('Harap pilih equipment unit mesin!');
                    return;
                  }
                  if (!newProblemDesc.trim()) {
                    alert('Harap masukkan deskripsi permasalahan mesin!');
                    return;
                  }

                  const selectedEquip = equipment.find(e => e.id === newEquipmentId);
                  if (!selectedEquip) return;

                  // Auto assign supervisor based on equipment area and department
                  const supervisor = findResponsibleSupervisor(selectedEquip, users);

                  const dateYear = new Date().getFullYear();
                  const serial = String(workOrders.length + 101).padStart(4, '0');
                  const wo_number = `WO-TECH-${dateYear}-${serial}`;

                  const newWO: WorkOrder = {
                    id: `wo-tech-${Date.now()}`,
                    wo_number,
                    request_date: new Date().toISOString().substring(0, 10),
                    equipment_id: newEquipmentId,
                    equipment_name: selectedEquip.name,
                    equipment_code: selectedEquip.equipment_code,
                    requester_name: currentUser.full_name,
                    problem_description: newProblemDesc,
                    priority: newPriority,
                    status: 'Open', // Entering OPEN - WAITING SUPERVISOR REVIEW
                    breakdown_category: newBreakdownCategory,
                    photo_attachment: newPhotoAttachment || PRESET_BEFORE_PHOTOS[newEquipmentId] || PRESET_BEFORE_PHOTOS.default,
                    suggested_spare_part: newSuggestedSparePart || undefined,
                    suggested_action: newSuggestedAction || undefined,
                    supervisor_responsible: supervisor ? supervisor.full_name : 'No Supervisor Assigned',
                    supervisor_responsible_id: supervisor ? supervisor.id : '',
                    maintenance_type: newMaintenanceType,
                    work_category: newWorkCategory
                  };

                  const nextWOs = [newWO, ...workOrders];
                  setWorkOrders(nextWOs);
                  localStorage.setItem('cmms_work_orders_v1', JSON.stringify(nextWOs));

                  // Add audit log
                  addAuditLog(
                    currentUser.full_name,
                    'Maintenance Creation',
                    newWO.id,
                    `Submitted new Work Order ${newWO.wo_number} for equipment ${selectedEquip.name} (Auto-assigned Supervisor: ${newWO.supervisor_responsible}). Status set to OPEN - WAITING SUPERVISOR REVIEW.`
                  );

                  // Dispatch WhatsApp
                  if (supervisor) {
                    dispatchTechnicianWorkOrderNotification(newWO, supervisor, currentUser.full_name);
                  }

                  alert(`Work Order ${wo_number} berhasil dibuat! Status awal: OPEN - WAITING SUPERVISOR REVIEW. Notifikasi WhatsApp otomatis telah dikirimkan ke supervisor: ${supervisor ? supervisor.full_name : '-'}.`);
                  setIsCreateWOModalOpen(false);
                }}
                className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl py-2.5 text-xs font-black transition-all cursor-pointer shadow-sm border border-indigo-700"
              >
                Submit Work Order
              </button>
            </div>

          </motion.div>
        </div>
      )}

      {/* ===================== WORK ORDER BOTTOM OPTION SHEET (MOBILE DRAWER) ===================== */}
      <AnimatePresence>
        {activeMenuWOId && (() => {
          const wo = workOrders.find(w => w.id === activeMenuWOId);
          if (!wo) return null;

          const canCancel = !['Completed', 'Closed', 'Cancelled'].includes(wo.status) && (
            currentUser.role === 'Admin' ||
            currentUser.role === 'Supervisor' ||
            wo.requester_name === currentUser.full_name
          );

          const canEdit = !['Completed', 'Closed', 'Cancelled'].includes(wo.status) && (
            currentUser.role === 'Admin' ||
            currentUser.role === 'Supervisor' ||
            wo.requester_name === currentUser.full_name
          );

          const canDelete = currentUser.role === 'Admin' || (
            wo.status === 'Open' && (
              currentUser.role === 'Supervisor' ||
              (currentUser.role === 'Technician' && wo.requester_name === currentUser.full_name)
            )
          );

          return (
            <div className="fixed inset-0 bg-slate-950/60 z-50 flex items-end justify-center backdrop-blur-3xs" onClick={() => setActiveMenuWOId(null)}>
              <motion.div
                initial={{ y: '100%' }}
                animate={{ y: 0 }}
                exit={{ y: '100%' }}
                transition={{ type: 'spring', damping: 25, stiffness: 250 }}
                className="bg-white w-full max-w-md rounded-t-3xl overflow-hidden shadow-2xl p-4 space-y-4 text-sans"
                onClick={(e) => e.stopPropagation()}
              >
                {/* Drawer handle indicator */}
                <div className="w-12 h-1.5 bg-slate-200 rounded-full mx-auto" />

                <div className="text-center space-y-0.5">
                  <span className="text-[10px] font-black text-indigo-600 font-mono tracking-widest">{wo.wo_number}</span>
                  <h4 className="text-xs font-black text-slate-800 line-clamp-1">{wo.problem_description}</h4>
                  <p className="text-[10px] text-slate-450 font-mono">Status: {wo.status} | Priority: {wo.priority}</p>
                </div>

                <div className="space-y-1.5 pt-2">
                  <button
                    onClick={() => {
                      setActiveWOForExecution(wo);
                      setActiveMenuWOId(null);
                    }}
                    className="w-full py-2.5 px-4 bg-slate-50 hover:bg-slate-100 text-slate-800 font-bold text-xs rounded-xl flex items-center gap-2.5 transition-all text-left cursor-pointer"
                  >
                    <Info className="w-4 h-4 text-indigo-600" />
                    <span>Lihat Detail / Eksekusi (View Details)</span>
                  </button>

                  {canEdit && (
                    <button
                      onClick={() => {
                        setEditingWO(wo);
                        setEditProblemDesc(wo.problem_description);
                      }}
                      className="w-full py-2.5 px-4 bg-slate-50 hover:bg-slate-100 text-slate-800 font-bold text-xs rounded-xl flex items-center gap-2.5 transition-all text-left cursor-pointer"
                    >
                      <Sparkles className="w-4 h-4 text-emerald-600" />
                      <span>Ubah Deskripsi Keluhan (Edit)</span>
                    </button>
                  )}

                  {canCancel && (
                    <button
                      onClick={() => {
                        setCancellingWO(wo);
                        setMobileCancelReason('');
                      }}
                      className="w-full py-2.5 px-4 bg-slate-50 hover:bg-rose-50 text-rose-700 font-bold text-xs rounded-xl flex items-center gap-2.5 transition-all text-left cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                      <span>Batalkan Work Order (Cancel)</span>
                    </button>
                  )}

                  {canDelete && (
                    <button
                      onClick={() => {
                        setDeletingWO(wo);
                        setMobileDeleteError(getMobileDeleteWOError(wo));
                      }}
                      className="w-full py-2.5 px-4 bg-slate-50 hover:bg-rose-50 text-red-650 font-bold text-xs rounded-xl flex items-center gap-2.5 transition-all text-left cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4 animate-bounce" />
                      <span>Hapus Permanen (Delete)</span>
                    </button>
                  )}
                </div>

                <button
                  onClick={() => setActiveMenuWOId(null)}
                  className="w-full py-2.5 bg-slate-100 text-slate-600 font-black text-xs rounded-xl transition-all cursor-pointer text-center block"
                >
                  Tutup Pilihan
                </button>
              </motion.div>
            </div>
          );
        })()}
      </AnimatePresence>

      {/* ===================== MOBILE POPUP MODAL: EDIT DESC ===================== */}
      <AnimatePresence>
        {editingWO && (
          <div className="fixed inset-0 bg-slate-950/60 z-55 flex items-center justify-center p-4 backdrop-blur-2xs">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-3xl w-full max-w-sm overflow-hidden border border-slate-100 shadow-2xl p-5 space-y-4"
            >
              <div className="space-y-1">
                <span className="text-[10px] font-black font-mono text-indigo-600 tracking-wider">UBAH DESKRIPSI WORK ORDER</span>
                <h3 className="text-sm font-black text-slate-900">{editingWO.wo_number}</h3>
              </div>

              <div className="space-y-1.5">
                <label className="text-[9px] font-black uppercase tracking-wider text-slate-450 block font-mono">Deskripsi Keluhan Baru:</label>
                <textarea
                  value={editProblemDesc}
                  onChange={(e) => setEditProblemDesc(e.target.value)}
                  className="w-full p-3 border border-slate-200 rounded-2xl text-xs bg-slate-50/50 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  rows={3.5}
                  placeholder="Deskripsikan kerusakan mesin secara mendetail..."
                />
              </div>

              <div className="flex gap-2">
                <button
                  onClick={() => handleMobileEditWorkOrder(editingWO.id, editProblemDesc)}
                  disabled={!editProblemDesc.trim()}
                  className="flex-1 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-350 text-white font-black text-xs py-2.5 rounded-xl cursor-pointer"
                >
                  Simpan Perubahan
                </button>
                <button
                  onClick={() => setEditingWO(null)}
                  className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-600 font-black text-xs py-2.5 rounded-xl cursor-pointer"
                >
                  Batal
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ===================== MOBILE POPUP MODAL: CANCEL WO ===================== */}
      <AnimatePresence>
        {cancellingWO && (
          <div className="fixed inset-0 bg-slate-950/60 z-55 flex items-center justify-center p-4 backdrop-blur-2xs">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-3xl w-full max-w-sm overflow-hidden border border-slate-100 shadow-2xl p-5 space-y-4"
            >
              <div className="space-y-1">
                <span className="text-[10px] font-black font-mono text-rose-600 tracking-wider">PEMBATALAN WORK ORDER</span>
                <h3 className="text-sm font-black text-slate-900">{cancellingWO.wo_number}</h3>
              </div>

              <div className="space-y-1.5">
                <label className="text-[9px] font-black uppercase tracking-wider text-slate-455 block font-mono">Alasan Pembatalan (Wajib Diisi):</label>
                <textarea
                  value={mobileCancelReason}
                  onChange={(e) => setMobileCancelReason(e.target.value)}
                  className="w-full p-3 border border-slate-200 rounded-2xl text-xs bg-slate-50/50 focus:ring-2 focus:ring-rose-500 focus:outline-none"
                  rows={3.5}
                  placeholder="Tuliskan alasan pembatalan dokumen ini secara detail..."
                />
              </div>

              <div className="flex gap-2">
                <button
                  onClick={() => handleMobileCancelWorkOrder(cancellingWO.id, mobileCancelReason)}
                  disabled={!mobileCancelReason.trim()}
                  className="flex-1 bg-rose-600 hover:bg-rose-700 disabled:bg-slate-350 text-white font-black text-xs py-2.5 rounded-xl cursor-pointer"
                >
                  Ya, Batalkan WO
                </button>
                <button
                  onClick={() => setCancellingWO(null)}
                  className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-600 font-black text-xs py-2.5 rounded-xl cursor-pointer"
                >
                  Batal
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ===================== MOBILE POPUP MODAL: DELETE WO ===================== */}
      <AnimatePresence>
        {deletingWO && (
          <div className="fixed inset-0 bg-slate-950/60 z-55 flex items-center justify-center p-4 backdrop-blur-2xs">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-3xl w-full max-w-sm overflow-hidden border border-slate-100 shadow-2xl p-5 space-y-4"
            >
              <div className="space-y-1">
                <span className="text-[10px] font-black font-mono text-amber-600 tracking-wider">⚠️ KONFIRMASI PENGHAPUSAN PERMANEN</span>
                <h3 className="text-sm font-black text-slate-900">{deletingWO.wo_number}</h3>
              </div>

              {mobileDeleteError ? (
                <div className="p-3.5 bg-red-50 border border-red-150 rounded-2xl text-xs space-y-1.5 text-red-850">
                  <p className="font-extrabold leading-tight">Dokumen Tidak Dapat Dihapus:</p>
                  <p className="leading-relaxed text-[11px] font-medium">{mobileDeleteError}</p>
                  {mobileDeleteError.includes("inventory transactions already exist") && (
                    <p className="text-[10px] font-black text-red-600">
                      Disarankan untuk melakukan "Pembatalan (Cancel)" agar audit log transaksi suku cadang tetap terjaga secara konsisten.
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-xs text-slate-600 leading-relaxed font-medium">
                  Apakah Anda yakin ingin menghapus dokumen Work Order <strong>{deletingWO.wo_number}</strong> secara permanen dari basis data sistem? Tindakan penghapusan ini bersifat final dan tidak dapat dipulihkan.
                </p>
              )}

              <div className="flex gap-2">
                {!mobileDeleteError && (
                  <button
                    onClick={() => handleMobileDeleteWorkOrder(deletingWO.id)}
                    className="flex-1 bg-amber-600 hover:bg-amber-700 text-white font-black text-xs py-2.5 rounded-xl cursor-pointer"
                  >
                    Ya, Hapus Permanen
                  </button>
                )}
                <button
                  onClick={() => setDeletingWO(null)}
                  className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-600 font-black text-xs py-2.5 rounded-xl cursor-pointer"
                >
                  {mobileDeleteError ? 'Tutup' : 'Batal'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}
