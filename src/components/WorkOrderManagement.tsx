import React, { useState, useMemo, useEffect } from 'react';
import { 
  FileText, 
  Plus, 
  Search, 
  Filter, 
  Clock, 
  AlertCircle, 
  CheckCircle, 
  Play, 
  Settings, 
  Send, 
  User, 
  AlertTriangle, 
  Wrench, 
  Archive, 
  Calendar,
  X,
  ChevronRight,
  Database,
  Users,
  Activity,
  TrendingUp,
  Camera,
  QrCode,
  RefreshCw,
  Zap,
  ZapOff,
  Check,
  Building,
  MapPin,
  Laptop,
  Trash2,
  ChevronDown,
  Mic
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { WorkOrder, MockUser, Equipment, SparePart, StockMovement, WorkOrderSparePart, AdditionalCost } from '../types';
import { dispatchWorkOrderNotification } from '../utils/whatsappHelper';
import { addAuditLog, addNotification } from '../utils/enterpriseHelpers';
import { Html5Qrcode } from 'html5-qrcode';

const PRESET_BEFORE_PHOTOS: Record<string, string> = {
  'e1111111-1111-1111-1111-111111111111': 'https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?auto=format&fit=crop&q=80&w=400',
  'e2222222-2222-2222-2222-222222222222': 'https://images.unsplash.com/photo-1485827404703-89b55fcc595e?auto=format&fit=crop&q=80&w=400',
  'e3333333-3333-3333-3333-333333333333': 'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&q=80&w=400',
  'default': 'https://images.unsplash.com/photo-1504917595217-d4dc5ebe6122?auto=format&fit=crop&q=80&w=400'
};

interface WorkOrderManagementProps {
  currentUser: MockUser;
  equipment: Equipment[];
  users: MockUser[];
  workOrders: WorkOrder[];
  setWorkOrders: React.Dispatch<React.SetStateAction<WorkOrder[]>>;
  sparePartsInventory: SparePart[];
  setSparePartsInventory: React.Dispatch<React.SetStateAction<SparePart[]>>;
  stockMovements: StockMovement[];
  setStockMovements: React.Dispatch<React.SetStateAction<StockMovement[]>>;
  onAddLog: (text: string, type: 'success' | 'warn' | 'info') => void;
}

export default function WorkOrderManagement({
  currentUser,
  equipment,
  users,
  workOrders,
  setWorkOrders,
  sparePartsInventory,
  setSparePartsInventory,
  stockMovements,
  setStockMovements,
  onAddLog
}: WorkOrderManagementProps) {
  // Navigation & filtering states
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [priorityFilter, setPriorityFilter] = useState<string>('All');
  const [selectedWOId, setSelectedWOId] = useState<string | null>(null);
  const [onlyMyAssignments, setOnlyMyAssignments] = useState<boolean>(currentUser.role === 'Technician');

  // Cancel/Delete state variables
  const [isCancelling, setIsCancelling] = useState<boolean>(false);
  const [cancelReason, setCancelReason] = useState<string>('');
  const [deleteConfirmWOId, setDeleteConfirmWOId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Form states for Create WO modal
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [newEquipmentId, setNewEquipmentId] = useState('');
  const [newProblemDesc, setNewProblemDesc] = useState('');
  const [newPriority, setNewPriority] = useState<'Low' | 'Medium' | 'High' | 'Critical'>('Medium');
  const [newRequester, setNewRequester] = useState(currentUser.full_name || 'Operator');
  const [selectedTechIds, setSelectedTechIds] = useState<string[]>([]);
  const [newMaintenanceType, setNewMaintenanceType] = useState<'Breakdown' | 'Preventive' | 'Corrective' | 'Predictive'>('Breakdown');
  const [newWorkCategory, setNewWorkCategory] = useState<'Scheduled' | 'Unscheduled'>('Unscheduled');

  // Interactive Work Order Machine selection states
  const [woSelectionMode, setWoSelectionMode] = useState<'qr' | 'manual'>('qr');
  const [woSearchTerm, setWoSearchTerm] = useState('');
  const [isScanningWorkOrder, setIsScanningWorkOrder] = useState<boolean>(false);
  const [woScannerError, setWoScannerError] = useState<string | null>(null);
  const [woCameras, setWoCameras] = useState<{ id: string; label: string }[]>([]);
  const [woSelectedCameraId, setWoSelectedCameraId] = useState<string>('');
  const [woFlashlightSupported, setWoFlashlightSupported] = useState<boolean>(false);
  const [woIsFlashlightOn, setWoIsFlashlightOn] = useState<boolean>(false);
  const [woIsCameraLoading, setWoIsCameraLoading] = useState<boolean>(false);
  const [woIsSecure, setWoIsSecure] = useState<boolean>(true);

  // States for advanced Work Order creation dialog
  const [newSupervisorId, setNewSupervisorId] = useState('');
  const [newDueDate, setNewDueDate] = useState('');
  const [newEstDuration, setNewEstDuration] = useState('');
  const [newAttachment, setNewAttachment] = useState<string | null>(null);
  const [newVoiceAttachment, setNewVoiceAttachment] = useState<string | null>(null);
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [voiceDuration, setVoiceDuration] = useState(0);
  const [newSpareParts, setNewSpareParts] = useState<WorkOrderSparePart[]>([]);
  const [newDepartment, setNewDepartment] = useState('');
  const [newArea, setNewArea] = useState('');
  
  // Spare parts in creation form
  const [createPartSearchTerm, setCreatePartSearchTerm] = useState('');
  const [createSelectedPartId, setCreateSelectedPartId] = useState('');
  const [createPartQty, setCreatePartQty] = useState<number | ''>(1);

  // Accordion state
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({
    equipment: true,
    basic: true,
    problem: false,
    assignment: false,
    spareParts: false,
  });

  const toggleSection = (section: string) => {
    setExpandedSections(prev => {
      const next = { ...prev, [section]: !prev[section] };
      const activeKeys = Object.keys(next).filter(k => next[k]);
      if (activeKeys.length > 2) {
        const otherActiveKeys = activeKeys.filter(k => k !== section);
        if (otherActiveKeys.length > 0) {
          next[otherActiveKeys[0]] = false;
        }
      }
      return next;
    });
  };

  const woScannerInstRef = React.useRef<Html5Qrcode | null>(null);
  const woIsTransitioningRef = React.useRef<boolean>(false);

  // Real mobile QR scan control cycle for Work Order Form using HTML5 QR Code API
  useEffect(() => {
    let activeScanner: Html5Qrcode | null = null;
    let isMounted = true;

    if (!isScanningWorkOrder) {
      const stopAll = async () => {
        if (woIsTransitioningRef.current) return;
        if (woScannerInstRef.current) {
          woIsTransitioningRef.current = true;
          try {
            if (woScannerInstRef.current.isScanning) {
              await woScannerInstRef.current.stop();
            }
          } catch (e) {
            console.warn("Error stopping WO scanner in non-scanning effect:", e);
          } finally {
            woScannerInstRef.current = null;
            woIsTransitioningRef.current = false;
          }
        }
      };
      stopAll();

      setWoFlashlightSupported(false);
      setWoIsFlashlightOn(false);
      return;
    }

    // Since we are scanning, wait for the DOM element to be guaranteed present
    const startTimeout = setTimeout(async () => {
      if (!isMounted || !isScanningWorkOrder) return;

      const element = document.getElementById("wo-qr-reader-element");
      if (!element) {
        console.warn("WO Scanner element not found in DOM yet.");
        return;
      }

      // Check protocol security
      const secure = window.location.protocol === 'https:' || 
                     window.location.hostname === 'localhost' || 
                     window.location.hostname === '127.0.0.1';
      setWoIsSecure(secure);
      if (!secure) {
        setWoScannerError("Camera access requires HTTPS or localhost.");
        return;
      }

      setWoIsCameraLoading(true);
      setWoScannerError(null);

      try {
        if (woIsTransitioningRef.current) return;
        woIsTransitioningRef.current = true;

        // Clean up any stale instances first
        if (woScannerInstRef.current) {
          try {
            if (woScannerInstRef.current.isScanning) {
              await woScannerInstRef.current.stop();
            }
          } catch(e) {
            console.warn("Pre-cleanup WO error:", e);
          }
          woScannerInstRef.current = null;
        }

        const scanner = new Html5Qrcode("wo-qr-reader-element");
        woScannerInstRef.current = scanner;
        activeScanner = scanner;

        let activeCameraConfig: any = { facingMode: "environment" };
        if (woSelectedCameraId) {
          activeCameraConfig = { deviceId: { exact: woSelectedCameraId } };
        }

        await scanner.start(
          activeCameraConfig,
          {
            fps: 15,
            qrbox: { width: 220, height: 220 }
          },
          (decodedText) => {
            // Success handler for WO scanned QR value
            let detectedId = '';
            if (decodedText.includes('/equipment/')) {
              const parts = decodedText.split('/equipment/');
              const rawId = parts[parts.length - 1] || '';
              const cleanIdNoParams = rawId.split('?')[0].split('#')[0];
              detectedId = cleanIdNoParams.replace(/\/+$/, '').trim();
            } else {
              detectedId = decodedText.trim();
            }

            if (detectedId) {
              const matched = equipment.find(eq => eq.id === detectedId || eq.equipment_code.toLowerCase() === detectedId.toLowerCase());
              if (matched) {
                setNewEquipmentId(matched.id);
                setIsScanningWorkOrder(false);
                setWoScannerError(null);
                onAddLog(`Pindai QR Berhasil: ${matched.name} (${matched.equipment_code}) terdeteksi untuk Work Order!`, 'success');
              } else {
                setWoScannerError(`Peralatan dengan kode/ID "${detectedId}" tidak terdaftar di database pabrik.`);
              }
            }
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
          woScannerInstRef.current = null;
          woIsTransitioningRef.current = false;
          return;
        }

        setWoIsCameraLoading(false);
        woIsTransitioningRef.current = false;

        // Check flashlight support
        try {
          const tracks = (scanner as any).getRunningTrack();
          const track = Array.isArray(tracks) ? tracks[0] : tracks;
          if (track && typeof track.getCapabilities === 'function') {
            const caps = track.getCapabilities();
            if (caps.torch) {
              setWoFlashlightSupported(true);
            }
          }
        } catch(e) {
          console.warn("WO Flashlight capabilities check failed:", e);
        }

        // Fetch cameras
        try {
          const devices = await Html5Qrcode.getCameras();
          if (devices && devices.length > 0 && isMounted) {
            const formatted = devices.map(d => ({ id: d.id, label: d.label }));
            setWoCameras(formatted);
            if (!woSelectedCameraId) {
              setWoSelectedCameraId(devices[0].id);
            }
          }
        } catch (e) {
          console.warn("Retrieving cameras failed:", e);
        }

      } catch (err) {
        console.error("WO Camera startup failed:", err);
        if (isMounted) {
          setWoIsCameraLoading(false);
          setWoScannerError("Unable to access the camera or no back camera detected.");
        }
        woScannerInstRef.current = null;
        woIsTransitioningRef.current = false;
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
          if (woScannerInstRef.current === activeScanner) {
            woScannerInstRef.current = null;
          }
        }
      };
      
      cleanUpScanner();
    };
  }, [isScanningWorkOrder, woSelectedCameraId, equipment]);

  const toggleWoFlashlight = async () => {
    if (!woScannerInstRef.current || !woScannerInstRef.current.isScanning) return;
    try {
      const nextTorch = !woIsFlashlightOn;
      const tracks = (woScannerInstRef.current as any).getRunningTrack();
      const track = Array.isArray(tracks) ? tracks[0] : tracks;
      if (track) {
        await track.applyConstraints({
          advanced: [{ torch: nextTorch }]
        });
        setWoIsFlashlightOn(nextTorch);
      }
    } catch (e) {
      console.warn("Failed to toggle WO flashlight:", e);
    }
  };

  // Turn off scanner if modal is closed
  useEffect(() => {
    if (!isCreateModalOpen) {
      setIsScanningWorkOrder(false);
      setWoSearchTerm('');
    }
  }, [isCreateModalOpen]);

  // Form states for Assignment action
  const [assignTechId, setAssignTechId] = useState('');
  const [targetDate, setTargetDate] = useState('');

  // Form states for Close notes
  const [completionNotes, setCompletionNotes] = useState('');
  const [completionCost, setCompletionCost] = useState('0');
  const [evidencePhoto, setEvidencePhoto] = useState<string | null>(null);

  const handleEvidenceUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === 'string') {
          setEvidencePhoto(reader.result);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  // Find technicians for assignment
  const techniciansList = useMemo(() => {
    return users.filter(u => u.role === 'Technician' || u.role === 'Admin');
  }, [users]);

  // Dynamic Dashboard Widgets / KPIs
  const widgets = useMemo(() => {
    const today = new Date();
    const currentMonthStr = today.toISOString().substring(0, 7); // "YYYY-MM"

    const openCount = workOrders.filter(wo => ['Open', 'Assigned', 'In Progress', 'Waiting Spare Part'].includes(wo.status)).length;
    
    const overdueCount = workOrders.filter(wo => {
      if (['Completed', 'Closed', 'Cancelled'].includes(wo.status)) return false;
      if (!wo.target_completion_date) return false;
      const target = new Date(wo.target_completion_date);
      return target < today;
    }).length;

    const criticalCount = workOrders.filter(wo => 
      wo.priority === 'Critical' && !['Closed', 'Cancelled'].includes(wo.status)
    ).length;

    const closedThisMonth = workOrders.filter(wo => {
      if (wo.status !== 'Closed' || !wo.actual_completion_date) return false;
      return wo.actual_completion_date.startsWith(currentMonthStr);
    }).length;

    return {
      openCount,
      overdueCount,
      criticalCount,
      closedThisMonth
    };
  }, [workOrders]);

  // Filtered list
  const filteredWOs = useMemo(() => {
    return workOrders.filter(wo => {
      const matchSearch = 
        wo.wo_number.toLowerCase().includes(searchTerm.toLowerCase()) ||
        wo.problem_description.toLowerCase().includes(searchTerm.toLowerCase()) ||
        wo.equipment_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (wo.assigned_technician_name || '').toLowerCase().includes(searchTerm.toLowerCase());

      let matchStatus = false;
      if (statusFilter === 'All') {
        matchStatus = true;
      } else if (statusFilter === 'Active') {
        matchStatus = ['Open', 'Assigned', 'In Progress', 'Waiting Spare Part'].includes(wo.status);
      } else {
        matchStatus = wo.status === statusFilter;
      }
      const matchPriority = priorityFilter === 'All' || wo.priority === priorityFilter;
      const matchAssignedToMe = !onlyMyAssignments || wo.assigned_technician_id === currentUser.id;

      return matchSearch && matchStatus && matchPriority && matchAssignedToMe;
    });
  }, [workOrders, searchTerm, statusFilter, priorityFilter, onlyMyAssignments, currentUser.id]);

  // Load selected WO detail
  const selectedWO = useMemo(() => {
    return workOrders.find(wo => wo.id === selectedWOId) || null;
  }, [workOrders, selectedWOId]);

  // Integration States for Spare Parts & Additional Costs
  const [tmpSparePartsUsed, setTmpSparePartsUsed] = useState<WorkOrderSparePart[]>([]);
  const [tmpAdditionalCosts, setTmpAdditionalCosts] = useState<AdditionalCost[]>([]);

  // Local state for selecting/adding spare parts
  const [selectedPartId, setSelectedPartId] = useState('');
  const [partQty, setPartQty] = useState<number | ''>(1);
  const [partNotes, setPartNotes] = useState('');

  // Local state for adding additional costs
  const [addCostCategory, setAddCostCategory] = useState<'Labor' | 'Overtime' | 'External Contractor' | 'Transportation' | 'Miscellaneous'>('Labor');
  const [addCostDesc, setAddCostDesc] = useState('');
  const [addCostAmount, setAddCostAmount] = useState<string>('');

  // Local edit states for the active selected work order details view
  const [editProblemDesc, setEditProblemDesc] = useState('');
  const [editSupervisorId, setEditSupervisorId] = useState('');
  const [editTechnicianId, setEditTechnicianId] = useState('');
  const [editDueDate, setEditDueDate] = useState('');
  const [editSpareParts, setEditSpareParts] = useState<WorkOrderSparePart[]>([]);
  const [editComments, setEditComments] = useState<{ id: string; date: string; author: string; text: string }[]>([]);
  const [editAttachment, setEditAttachment] = useState<string | null>(null);

  const [editPartSearchTerm, setEditPartSearchTerm] = useState('');
  const [editSelectedPartId, setEditSelectedPartId] = useState('');
  const [editPartQty, setEditPartQty] = useState<number | ''>(1);
  const [newCommentText, setNewCommentText] = useState('');

  // Load editing values when selectedWOId/selectedWO changes
  useEffect(() => {
    if (selectedWO) {
      setEditProblemDesc(selectedWO.problem_description || '');
      setEditSupervisorId(selectedWO.supervisor_responsible_id || '');
      setEditTechnicianId(selectedWO.assigned_technician_id || '');
      setEditDueDate(selectedWO.target_completion_date || '');
      setEditSpareParts(selectedWO.spare_parts_used || []);
      setEditComments(selectedWO.comments || []);
      setEditAttachment(selectedWO.evidence_photo_url || selectedWO.photo_attachment || null);
    } else {
      setEditProblemDesc('');
      setEditSupervisorId('');
      setEditTechnicianId('');
      setEditDueDate('');
      setEditSpareParts([]);
      setEditComments([]);
      setEditAttachment(null);
    }
  }, [selectedWOId, selectedWO]);

  // Load existing parts and additional costs when selectedWOId shifts
  useEffect(() => {
    const wo = workOrders.find(w => w.id === selectedWOId);
    if (wo) {
      setTmpSparePartsUsed(wo.spare_parts_used || []);
      setTmpAdditionalCosts(wo.additional_costs || []);
    } else {
      setTmpSparePartsUsed([]);
      setTmpAdditionalCosts([]);
    }
  }, [selectedWOId]);

  // Reactive cost sums
  const calculatedTotals = useMemo(() => {
    const sparePartCost = tmpSparePartsUsed.reduce((sum, item) => sum + (item.unit_cost * item.quantity_used), 0);
    const additionalCostTotal = tmpAdditionalCosts.reduce((sum, item) => sum + item.amount, 0);
    const grandTotal = sparePartCost + additionalCostTotal;
    return {
      sparePartCost,
      additionalCostTotal,
      grandTotal
    };
  }, [tmpSparePartsUsed, tmpAdditionalCosts]);

  // Reactive stock safety validator
  const isSparePartsStockValid = useMemo(() => {
    for (const item of tmpSparePartsUsed) {
      const inventoryItem = sparePartsInventory.find(p => p.id === item.spare_part_id);
      const currentAvailable = inventoryItem ? inventoryItem.current_stock : 0;
      if (item.quantity_used > currentAvailable) {
        return false;
      }
    }
    return true;
  }, [tmpSparePartsUsed, sparePartsInventory]);

  // Update Work Order record in parent state
  const updateWOParsing = (updatedParts: WorkOrderSparePart[], updatedCosts: AdditionalCost[]) => {
    const nextWOs = workOrders.map(wo => {
      if (wo.id === selectedWOId) {
        const partCost = updatedParts.reduce((sum, item) => sum + (item.unit_cost * item.quantity_used), 0);
        const accCost = updatedCosts.reduce((sum, item) => sum + item.amount, 0);
        return {
          ...wo,
          spare_parts_used: updatedParts,
          additional_costs: updatedCosts,
          spare_part_cost: partCost,
          additional_cost_total: accCost,
          cost: partCost + accCost
        };
      }
      return wo;
    });
    setWorkOrders(nextWOs);
    localStorage.setItem('cmms_work_orders_v1', JSON.stringify(nextWOs));
  };

  // Add Spare Part Handler
  const handleAddSparePartToWO = () => {
    if (!selectedPartId) return;
    const part = sparePartsInventory.find(p => p.id === selectedPartId);
    if (!part) return;

    const qtyVal = partQty === '' ? 1 : Number(partQty);

    if (qtyVal <= 0) {
      alert('Kuantitas suku cadang harus lebih besar dari nol.');
      return;
    }

    const existingIndex = tmpSparePartsUsed.findIndex(p => p.spare_part_id === selectedPartId);
    let updated: WorkOrderSparePart[] = [];
    if (existingIndex !== -1) {
      updated = [...tmpSparePartsUsed];
      const newQty = updated[existingIndex].quantity_used + qtyVal;
      updated[existingIndex] = {
        ...updated[existingIndex],
        quantity_used: newQty,
        notes: partNotes ? `${updated[existingIndex].notes || ''}; ${partNotes}` : updated[existingIndex].notes
      };
    } else {
      updated = [
        ...tmpSparePartsUsed,
        {
          id: 'wosp-' + Date.now() + '-' + Math.random().toString(36).substr(2, 4),
          work_order_id: selectedWOId || '',
          spare_part_id: part.id,
          spare_part_code: part.code,
          spare_part_name: part.name,
          quantity_used: qtyVal,
          unit_of_measure: part.unit_of_measure,
          unit_cost: part.unit_cost,
          notes: partNotes
        }
      ];
    }
    setTmpSparePartsUsed(updated);
    updateWOParsing(updated, tmpAdditionalCosts);
    
    // Reset inputs
    setSelectedPartId('');
    setPartQty(1);
    setPartNotes('');
    onAddLog(`Suku cadang '${part.name}' ditambahkan sementara ke alokasi WO ini.`, 'info');
  };

  // Remove Spare Part Handler
  const handleRemoveSparePartFromWO = (id: string) => {
    const updated = tmpSparePartsUsed.filter(item => item.id !== id);
    setTmpSparePartsUsed(updated);
    updateWOParsing(updated, tmpAdditionalCosts);
    onAddLog('Suku cadang dikeluarkan dari alokasi WO.', 'info');
  };

  // Add Additional Cost Handler
  const handleAddAdditionalCost = () => {
    if (!addCostDesc.trim() || !addCostAmount) {
      alert('Tulis deskripsi dan nilai biaya tambahan.');
      return;
    }
    const amountVal = parseFloat(addCostAmount);
    if (isNaN(amountVal) || amountVal <= 0) {
      alert('Nilai biaya tambahan harus berupa nomor valid lebih besar dari nol.');
      return;
    }

    const updated = [
      ...tmpAdditionalCosts,
      {
        id: 'ac-' + Date.now() + '-' + Math.random().toString(36).substr(2, 4),
        work_order_id: selectedWOId || '',
        category: addCostCategory,
        description: addCostDesc,
        amount: amountVal
      }
    ];
    setTmpAdditionalCosts(updated);
    updateWOParsing(tmpSparePartsUsed, updated);

    // Reset inputs
    setAddCostDesc('');
    setAddCostAmount('');
    onAddLog(`Biaya tambahan kategori ${addCostCategory} berhasil dibebankan ke draf WO.`, 'info');
  };

  // Remove Additional Cost Handler
  const handleRemoveAdditionalCost = (id: string) => {
    const updated = tmpAdditionalCosts.filter(item => item.id !== id);
    setTmpAdditionalCosts(updated);
    updateWOParsing(tmpSparePartsUsed, updated);
    onAddLog('Biaya tambahan dihapus dari biaya alokasi WO ini.', 'info');
  };

  const resetCreateForm = () => {
    setNewEquipmentId('');
    setNewProblemDesc('');
    setNewPriority('Medium');
    setNewRequester(currentUser.full_name || 'Operator');
    setSelectedTechIds([]);
    setIsScanningWorkOrder(false);
    setWoSearchTerm('');
    setWoScannerError(null);
    setNewSupervisorId('');
    setNewDueDate('');
    setNewEstDuration('');
    setNewAttachment(null);
    setNewVoiceAttachment(null);
    setNewSpareParts([]);
    setNewDepartment('');
    setNewArea('');
    setCreatePartSearchTerm('');
    setCreateSelectedPartId('');
    setCreatePartQty(1);
    setExpandedSections({
      equipment: true,
      basic: true,
      problem: false,
      assignment: false,
      spareParts: false,
    });
    setIsCreateModalOpen(false);
  };

  // Save Draft WO Handler
  const handleSaveDraftWorkOrder = () => {
    if (!newEquipmentId) {
      alert('Please select or scan the equipment before saving the draft.');
      return;
    }
    if (!newProblemDesc.trim()) {
      alert('Tuliskan deskripsi masalah / keluhan mesin.');
      return;
    }

    const selectedEquip = equipment.find(e => e.id === newEquipmentId);
    const equipName = selectedEquip ? selectedEquip.name : 'Unknown Equipment';
    const equipCode = selectedEquip ? selectedEquip.equipment_code : '';

    // Collect technician details if any
    const selectedTechs = users.filter(u => selectedTechIds.includes(u.id));
    const techIdsStr = selectedTechs.map(t => t.id).join(',');
    const techNamesStr = selectedTechs.map(t => t.full_name).join(', ');
    const techWhatsappsStr = selectedTechs.map(t => t.whatsapp_number || '').filter(Boolean).join(',');

    const selectedSupervisor = users.find(u => u.id === newSupervisorId);

    // Auto generate sequential number Based on current date
    const dateYear = new Date().getFullYear();
    const serial = String(workOrders.length + 101).padStart(4, '0');
    const wo_number = `WO-${dateYear}-${serial}`;

    const timestampNow = new Date().toISOString();

    const newWO: WorkOrder = {
      id: `wo-gen-${Date.now()}`,
      wo_number,
      request_date: new Date().toISOString().substring(0, 10),
      equipment_id: newEquipmentId,
      equipment_name: equipName,
      equipment_code: equipCode,
      requester_name: newRequester,
      problem_description: newProblemDesc,
      priority: newPriority,
      status: 'Open', // Open status for Drafts
      assigned_technician_id: techIdsStr || undefined,
      assigned_technician_name: techNamesStr || undefined,
      assigned_technician_whatsapp: techWhatsappsStr || undefined,
      assignment_date: techIdsStr ? timestampNow : undefined,
      assignment_by: techIdsStr ? currentUser.full_name : undefined,
      maintenance_type: newMaintenanceType,
      work_category: newWorkCategory,
      supervisor_responsible_id: newSupervisorId || undefined,
      supervisor_responsible: selectedSupervisor ? selectedSupervisor.full_name : undefined,
      target_completion_date: newDueDate || undefined,
      notes: newEstDuration ? `Estimated Duration: ${newEstDuration}` : undefined,
      evidence_photo_url: newAttachment || undefined,
      photo_attachment: newAttachment || undefined,
      spare_parts_used: newSpareParts,
      assignment_history: techIdsStr ? [
        {
          date: timestampNow,
          by: currentUser.full_name,
          technicians: techNamesStr
        }
      ] : []
    };

    const nextWOs = [newWO, ...workOrders];
    setWorkOrders(nextWOs);
    localStorage.setItem('cmms_work_orders_v1', JSON.stringify(nextWOs));

    onAddLog(`Draf Work Order ${wo_number} berhasil disimpan.`, 'success');

    // Audit log
    addAuditLog(
      currentUser.full_name,
      'Work Order Actions',
      newWO.id,
      `Menyimpan draf Work Order baru '${newWO.wo_number}' (${newWO.priority}) oleh '${currentUser.full_name}'.`
    );

    resetCreateForm();
  };

  // Create WO Command
  const handleCreateWorkOrder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEquipmentId) {
      alert('Please select or scan the equipment before submitting the Work Order.');
      return;
    }
    if (!newProblemDesc.trim()) {
      alert('Tuliskan deskripsi masalah / keluhan mesin.');
      return;
    }
    if (selectedTechIds.length === 0) {
      alert('Mohon pilih setidaknya satu Teknisi (Assigned Technician *).');
      return;
    }

    const selectedEquip = equipment.find(e => e.id === newEquipmentId);
    const equipName = selectedEquip ? selectedEquip.name : 'Unknown Equipment';
    const equipCode = selectedEquip ? selectedEquip.equipment_code : '';

    // Collect technician details
    const selectedTechs = users.filter(u => selectedTechIds.includes(u.id));
    const techIdsStr = selectedTechs.map(t => t.id).join(',');
    const techNamesStr = selectedTechs.map(t => t.full_name).join(', ');
    const techWhatsappsStr = selectedTechs.map(t => t.whatsapp_number || '').filter(Boolean).join(',');

    const selectedSupervisor = users.find(u => u.id === newSupervisorId);

    // Auto generate sequential number Based on current date
    const dateYear = new Date().getFullYear();
    const serial = String(workOrders.length + 101).padStart(4, '0');
    const wo_number = `WO-${dateYear}-${serial}`;

    const timestampNow = new Date().toISOString();

    const newWO: WorkOrder = {
      id: `wo-gen-${Date.now()}`,
      wo_number,
      request_date: new Date().toISOString().substring(0, 10),
      equipment_id: newEquipmentId,
      equipment_name: equipName,
      equipment_code: equipCode,
      requester_name: newRequester,
      problem_description: newProblemDesc,
      priority: newPriority,
      status: 'Assigned', // Set status directly to Assigned as technician is assigned immediately
      assigned_technician_id: techIdsStr,
      assigned_technician_name: techNamesStr,
      assigned_technician_whatsapp: techWhatsappsStr,
      assignment_date: timestampNow,
      assignment_by: currentUser.full_name,
      maintenance_type: newMaintenanceType,
      work_category: newWorkCategory,
      supervisor_responsible_id: newSupervisorId || undefined,
      supervisor_responsible: selectedSupervisor ? selectedSupervisor.full_name : undefined,
      target_completion_date: newDueDate || undefined,
      notes: newEstDuration ? `Estimated Duration: ${newEstDuration}` : undefined,
      evidence_photo_url: newAttachment || undefined,
      photo_attachment: newAttachment || undefined,
      spare_parts_used: newSpareParts,
      assignment_history: [
        {
          date: timestampNow,
          by: currentUser.full_name,
          technicians: techNamesStr
        }
      ]
    };

    const nextWOs = [newWO, ...workOrders];
    setWorkOrders(nextWOs);
    localStorage.setItem('cmms_work_orders_v1', JSON.stringify(nextWOs));

    onAddLog(`Work Order ${wo_number} berhasil dibuat & ditugaskan ke ${techNamesStr}`, 'success');
    
    // Audit log & Critical notification tracking
    addAuditLog(
      currentUser.full_name,
      'Work Order Actions',
      newWO.id,
      `Membuat & menugaskan Work Order baru '${newWO.wo_number}' (${newWO.priority}) ke teknisi '${techNamesStr}' oleh '${currentUser.full_name}'.`
    );

    if (newWO.priority === 'Critical') {
      addNotification(
        'Critical Work Orders',
        `Peka terhadap keselamatan! Work Order baru berkategori KRITIS '${newWO.wo_number}' terbit untuk '${equipName}'.`,
        'critical_wo',
        newWO.id
      );
    }

    // Trigger WhatsApp notification via our helper
    dispatchWorkOrderNotification(
      newWO,
      users,
      selectedTechs,
      currentUser.full_name
    );
    
    // Reset Form
    resetCreateForm();
  };

  // Workflow transitions
  const handleAssignTechnician = (woId: string) => {
    if (!assignTechId) {
      alert('Pilih teknisi yang akan didelegasikan.');
      return;
    }
    const tech = users.find(u => u.id === assignTechId);
    if (!tech) return;

    const timestampNow = new Date().toISOString();

    const nextWOs = workOrders.map(wo => {
      if (wo.id === woId) {
        const history = wo.assignment_history || [];
        const updatedHistory = [
          ...history,
          {
            date: timestampNow,
            by: currentUser.full_name,
            technicians: tech.full_name
          }
        ];

        const updatedWO = {
          ...wo,
          status: 'Assigned' as const,
          assigned_technician_id: tech.id,
          assigned_technician_name: tech.full_name,
          assigned_technician_whatsapp: tech.whatsapp_number || '',
          assignment_date: timestampNow,
          assignment_by: currentUser.full_name,
          assignment_history: updatedHistory,
          target_completion_date: targetDate || new Date(Date.now() + 86400000 * 2).toISOString().substring(0, 10)
        };

        // Dispatch WhatsApp Notification for this assignment
        dispatchWorkOrderNotification(
          updatedWO,
          users,
          [tech],
          currentUser.full_name
        );

        return updatedWO;
      }
      return wo;
    });

    setWorkOrders(nextWOs);
    localStorage.setItem('cmms_work_orders_v1', JSON.stringify(nextWOs));
    onAddLog(`Work Order ditugasikan ke ${tech.full_name}, Target: ${targetDate || '2 hari mendatang'}`, 'info');
    
    // Audit & Notification tracking
    addAuditLog(
      currentUser.full_name,
      'Work Order Actions',
      woId,
      `Mendelegasikan penanganan Work Order ke teknisi '${tech.full_name}' dengan tenggat waktu '${targetDate || '2 hari mendatang'}'.`
    );

    addNotification(
      'Work Order Assigned',
      `Anda ditugaskan mengatasi Work Order '${woId}' oleh supervisor.`,
      'm_approved',
      woId
    );

    // Reset state
    setAssignTechId('');
    setTargetDate('');
  };

  const handleStartWork = (woId: string) => {
    const nextWOs = workOrders.map(wo => {
      if (wo.id === woId) {
        return {
          ...wo,
          status: 'In Progress' as const
        };
      }
      return wo;
    });
    setWorkOrders(nextWOs);
    localStorage.setItem('cmms_work_orders_v1', JSON.stringify(nextWOs));
    onAddLog(`Pekerjaan dimulai pada Work Order oleh teknisi`, 'info');

    // Audit Trail
    addAuditLog(
      currentUser.full_name,
      'Work Order Actions',
      woId,
      `Skema perbaikan Work Order dimulai (Status: In Progress).`
    );
  };

  const handleRequestSparePart = (woId: string) => {
    const nextWOs = workOrders.map(wo => {
      if (wo.id === woId) {
        return {
          ...wo,
          status: 'Waiting Spare Part' as const
        };
      }
      return wo;
    });
    setWorkOrders(nextWOs);
    localStorage.setItem('cmms_work_orders_v1', JSON.stringify(nextWOs));
    onAddLog(`Status WO dipindahkan ke *Menunggu Suku Cadang*`, 'warn');

    // Audit Trail & Alerts
    addAuditLog(
      currentUser.full_name,
      'Work Order Actions',
      woId,
      `Perbaikan dipindahkan ke status 'Waiting Spare Part' untuk perolehan suku cadang.`
    );

    addNotification(
      'Low Spare Part Stock',
      `Kekurangan material! Suku cadang dideklarasikan habis untuk pengerjaan Work Order '${woId}'.`,
      'low_stock',
      woId
    );
  };

  const handleResumeWork = (woId: string) => {
    const nextWOs = workOrders.map(wo => {
      if (wo.id === woId) {
        return {
          ...wo,
          status: 'In Progress' as const
        };
      }
      return wo;
    });
    setWorkOrders(nextWOs);
    localStorage.setItem('cmms_work_orders_v1', JSON.stringify(nextWOs));
    onAddLog(`Suku cadang tersedia. Pekerjaan dilanjutkan`, 'info');

    // Audit Trail
    addAuditLog(
      currentUser.full_name,
      'Work Order Actions',
      woId,
      `Pekerjaan dilanjutkan (Status: In Progress). Persiapan part tuntas.`
    );
  };

  const handleCompleteWork = (woId: string) => {
    // Validate inventory availability before technician can submit
    let hasInsufficientStock = false;
    let insufficientDetails = '';

    for (const item of tmpSparePartsUsed) {
      const inventoryItem = sparePartsInventory.find(p => p.id === item.spare_part_id);
      const currentAvailable = inventoryItem ? inventoryItem.current_stock : 0;
      if (item.quantity_used > currentAvailable) {
        hasInsufficientStock = true;
        insufficientDetails += `• ${item.spare_part_name} (Dibutuhkan: ${item.quantity_used} ${item.unit_of_measure}, Stok: ${currentAvailable} ${item.unit_of_measure})\n`;
      }
    }

    if (hasInsufficientStock) {
      alert(`Insufficient stock. Please contact the supervisor or warehouse.\n\nDetail Suku Cadang:\n${insufficientDetails}`);
      return;
    }

    const nextWOs = workOrders.map(wo => {
      if (wo.id === woId) {
        return {
          ...wo,
          status: 'Completed' as const,
          actual_completion_date: new Date().toISOString().substring(0, 10),
          notes: completionNotes || 'Perbaikan selesai dengan mendeteksi parameter standar.',
          evidence_photo_url: evidencePhoto || undefined,
          spare_parts_used: tmpSparePartsUsed
        };
      }
      return wo;
    });
    setWorkOrders(nextWOs);
    localStorage.setItem('cmms_work_orders_v1', JSON.stringify(nextWOs));
    onAddLog(`Laporan perbaikan WO diselesaikan teknisi dengan ${tmpSparePartsUsed.length} suku cadang terpasang. Menunggu verifikasi supervisor`, 'success');

    // Audit & Notification triggering
    addAuditLog(
      currentUser.full_name,
      'Work Order Actions',
      woId,
      `Teknisi merampungkan perbaikan lapangan. Catatan: "${completionNotes || 'Normal'}".`
    );

    addNotification(
      'Pending Approvals',
      `Penutupan pending! Pekerjaan Work Order '${woId}' telah tuntas dan butuh validasi akhir supervisor.`,
      'pending_approval',
      woId
    );

    setCompletionNotes('');
    setEvidencePhoto(null);
  };

  const handleCloseWorkOrder = (woId: string) => {
    const currentWO = workOrders.find(w => w.id === woId);
    if (!currentWO) return;

    // Check duplicate deduction guard
    const isAlreadyDeducted = currentWO.is_inventory_deducted === true;

    const originalInventory = [...sparePartsInventory];
    const originalMovements = [...stockMovements];

    try {
      const partsUsed = currentWO.spare_parts_used || [];
      const partCostTotal = partsUsed.reduce((sum, item) => sum + (item.unit_cost * item.quantity_used), 0);
      const addCostTotal = tmpAdditionalCosts.reduce((sum, item) => sum + item.amount, 0);
      const grandCost = partCostTotal + addCostTotal;

      let updatedInventory = [...sparePartsInventory];
      const newMovements: StockMovement[] = [];

      const prevStockSnapshot: {[id: string]: number} = {};
      const remStockSnapshot: {[id: string]: number} = {};

      if (!isAlreadyDeducted && partsUsed.length > 0) {
        // Begin Transaction
        for (const item of partsUsed) {
          const partInInv = updatedInventory.find(p => p.id === item.spare_part_id);
          if (!partInInv) {
            throw new Error(`Suku cadang "${item.spare_part_name}" tidak ditemukan di database.`);
          }

          if (partInInv.current_stock < item.quantity_used) {
            throw new Error(`Stok "${partInInv.name}" tidak mencukupi. Tersedia: ${partInInv.current_stock}, Dibutuhkan: ${item.quantity_used}`);
          }

          prevStockSnapshot[partInInv.id] = partInInv.current_stock;
          const remainder = partInInv.current_stock - item.quantity_used;
          remStockSnapshot[partInInv.id] = remainder;

          updatedInventory = updatedInventory.map(p => {
            if (p.id === partInInv.id) {
              const nextStock = remainder;
              let statusVal: 'In Stock' | 'Low Stock' | 'Out of Stock' = 'In Stock';
              if (nextStock === 0) statusVal = 'Out of Stock';
              else if (nextStock <= p.minimum_stock) statusVal = 'Low Stock';
              return {
                ...p,
                current_stock: nextStock,
                status: statusVal
              };
            }
            return p;
          });

          // Generate Stockmovement
          newMovements.push({
            id: 'sm-' + Date.now() + '-' + Math.random().toString(36).substr(2, 4),
            transaction_date: new Date().toISOString(),
            spare_part_id: partInInv.id,
            spare_part_name: partInInv.name,
            movement_type: 'Work Order Usage',
            quantity_in: 0,
            quantity_out: item.quantity_used,
            balance: remainder,
            maintenance_id: currentWO.wo_number, // display WO code e.g. WO-2026-0001
            performed_by: currentWO.assigned_technician_name || currentUser.full_name,
            
            // Extended Usage History details
            reference_number: currentWO.wo_number,
            equipment_id: currentWO.equipment_id,
            equipment_name: currentWO.equipment_name,
            work_order_number: currentWO.wo_number,
            unit_of_measure: item.unit_of_measure || partInInv.unit_of_measure,
            previous_stock: partInInv.current_stock,
            remaining_stock: remainder,
            requested_by: currentWO.requester_name || 'Operator',
            approved_by: currentUser.full_name,
            remarks: item.notes || `Dispatched for Work Order ${currentWO.wo_number}`
          });
        }
      }

      // Update parent list and close the WO
      const nextWOs = workOrders.map(wo => {
        if (wo.id === woId) {
          return {
            ...wo,
            status: 'Closed' as const,
            cost: grandCost,
            spare_part_cost: partCostTotal,
            additional_cost_total: addCostTotal,
            additional_costs: tmpAdditionalCosts,
            approved_by: currentUser.full_name,
            is_inventory_deducted: true,
            previous_stocks_snapshot: prevStockSnapshot,
            remaining_stocks_snapshot: remStockSnapshot
          };
        }
        return wo;
      });

      // Commit changes
      setWorkOrders(nextWOs);
      localStorage.setItem('cmms_work_orders_v1', JSON.stringify(nextWOs));

      if (newMovements.length > 0) {
        const finalMovements = [...newMovements, ...stockMovements];
        setStockMovements(finalMovements);
        localStorage.setItem('cmms_stock_movements_v1', JSON.stringify(finalMovements));

        setSparePartsInventory(updatedInventory);
        localStorage.setItem('cmms_spare_parts_inventory_v1', JSON.stringify(updatedInventory));
      }

      onAddLog(`Work Order ${currentWO.wo_number} berhasil disetujui & ditutup. Biaya: Rp ${grandCost.toLocaleString('id-ID')} (Suku Cadang: Rp ${partCostTotal.toLocaleString('id-ID')}, Biaya Tambahan: Rp ${addCostTotal.toLocaleString('id-ID')}).`, 'success');

      addAuditLog(
        currentUser.full_name,
        'Approvals',
        woId,
        `Menyetujui secara final Work Order ${currentWO.wo_number}. Total Biaya pemeliharaan yang dibukukan Rp ${grandCost.toLocaleString('id-ID')}.`
      );

      addNotification(
        'Work Order Cost Finalized',
        `Persetujuan tuntas! Work Order ${currentWO.wo_number} telah ditutup oleh Supervisor ${currentUser.full_name}.`,
        'm_approved',
        woId
      );

      setCompletionCost('0');

    } catch (error: any) {
      // Rollback
      setSparePartsInventory(originalInventory);
      setStockMovements(originalMovements);
      alert(`[TRANSACTION ROLLBACK] Gagal memproses penutupan:\n${error.message}`);
      onAddLog(`Transaksi penutupan batal: ${error.message}`, 'warn');
    }
  };

  const handleCancelWorkOrder = (woId: string, reason: string) => {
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
    const target = workOrders.find(w => w.id === woId);
    onAddLog(`Work Order ${target?.wo_number || ''} dibatalkan: ${reason.trim()}`, 'warn');

    // Audit Log
    addAuditLog(
      currentUser.full_name,
      'Work Order Actions',
      woId,
      `Membatalkan Work Order: "${reason.trim()}"`
    );

    setIsCancelling(false);
    setCancelReason('');
  };

  const getDeleteWOError = (wo: WorkOrder): string | null => {
    // Inventory Protection: If spare parts were already consumed, block deletion.
    const hasInventory = wo.is_inventory_deducted || (wo.spare_parts_used && wo.spare_parts_used.length > 0);
    if (hasInventory) {
      return "Work Order cannot be deleted because inventory transactions already exist.";
    }

    if (currentUser.role === 'Admin') {
      return null; // Admin can delete any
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

  const handleDeleteWorkOrder = (woId: string) => {
    const targetWO = workOrders.find(wo => wo.id === woId);
    if (!targetWO) return;

    const errorMsg = getDeleteWOError(targetWO);
    if (errorMsg) {
      alert(errorMsg);
      return;
    }

    const nextWOs = workOrders.filter(wo => wo.id !== woId);
    setWorkOrders(nextWOs);
    localStorage.setItem('cmms_work_orders_v1', JSON.stringify(nextWOs));
    
    onAddLog(`Work Order ${targetWO.wo_number} dihapus permanen`, 'warn');

    // Audit Log
    addAuditLog(
      currentUser.full_name,
      'Work Order Actions',
      woId,
      `Menghapus secara permanen dokumen Work Order ${targetWO.wo_number}`
    );

    if (selectedWOId === woId) {
      setSelectedWOId(null);
    }
  };

  // Helper styles
  const getPriorityBadge = (prio: string) => {
    switch (prio) {
      case 'Critical':
        return 'bg-red-50 text-red-700 border-red-200';
      case 'High':
        return 'bg-amber-50 text-amber-700 border-amber-200';
      case 'Medium':
        return 'bg-blue-50 text-blue-700 border-blue-200';
      default:
        return 'bg-slate-50 text-slate-755 border-slate-200';
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'Open':
        return 'bg-purple-100 text-purple-800 border-purple-200';
      case 'Assigned':
        return 'bg-sky-100 text-sky-800 border-sky-200';
      case 'In Progress':
        return 'bg-yellow-100 text-yellow-800 border-yellow-200';
      case 'Waiting Spare Part':
        return 'bg-orange-100 text-orange-850 border-orange-200';
      case 'Completed':
        return 'bg-indigo-100 text-indigo-800 border-indigo-200';
      case 'Closed':
        return 'bg-green-100 text-green-800 border-green-200';
      default:
        return 'bg-rose-100 text-rose-800 border-rose-200';
    }
  };

  const isAdminOrSupervisor = currentUser.role === 'Admin' || currentUser.role === 'Supervisor';

  if (selectedWOId !== null && selectedWO) {
    return (
      <motion.div 
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 15 }}
        transition={{ duration: 0.25 }}
        className="max-w-4xl mx-auto space-y-6 font-sans text-slate-800 p-1"
        id="wo_details_view"
      >
        {/* Navigation Header */}
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <button 
              onClick={() => {
                setSelectedWOId(null);
                onAddLog('Detail/Edit operation closed.', 'info');
              }}
              className="flex items-center gap-1 text-xs font-bold text-indigo-600 hover:text-indigo-700 transition-all cursor-pointer p-1.5 rounded-lg hover:bg-indigo-50"
            >
              <ChevronRight className="w-4 h-4 rotate-180" />
              <span>Work Orders</span>
            </button>
            <span className="text-slate-300 font-medium">/</span>
            <span className="font-mono text-xs font-black text-slate-500 bg-slate-100 px-2 py-0.5 rounded">{selectedWO.wo_number}</span>
          </div>
          <span className="text-[10px] uppercase tracking-widest font-black text-slate-400 font-mono">Operations Control Center</span>
        </div>

        {/* 1. Equipment Information */}
        <div className="bg-white border border-slate-150 rounded-2xl p-6 shadow-3xs space-y-5">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <Building className="w-4 h-4 text-indigo-500" />
            <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest">
              Equipment Information
            </h3>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Machine Photo and QR Code Row */}
            <div className="grid grid-cols-2 gap-4 bg-slate-50 p-4.5 rounded-xl border border-slate-100">
              <div className="flex flex-col items-center">
                <span className="text-[9px] font-black text-slate-400 uppercase mb-2 tracking-wider">Machine Photo</span>
                <div className="w-full aspect-video rounded-lg overflow-hidden border bg-white shadow-3xs flex items-center justify-center">
                  <img 
                    src={PRESET_BEFORE_PHOTOS[selectedWO.equipment_id] || PRESET_BEFORE_PHOTOS.default} 
                    alt="Machine" 
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                </div>
              </div>
              <div className="flex flex-col items-center">
                <span className="text-[9px] font-black text-slate-400 uppercase mb-2 tracking-wider">QR Code</span>
                <div className="p-2 bg-white rounded-lg border shadow-3xs flex flex-col items-center justify-center aspect-video w-full">
                  <QrCode className="w-10 h-10 text-slate-700" />
                  <span className="text-[8px] font-mono font-bold text-indigo-600 tracking-wider mt-1.5 uppercase truncate max-w-full">
                    {selectedWO.equipment_code || 'M-CODE-GEN'}
                  </span>
                </div>
              </div>
            </div>
            
            {/* Machine Details List */}
            {(() => {
              const eq = equipment.find(e => e.id === selectedWO.equipment_id) || equipment.find(e => e.equipment_code === selectedWO.equipment_code);
              return (
                <div className="grid grid-cols-2 gap-x-4 gap-y-3.5 text-xs font-sans">
                  <div>
                    <span className="text-[10px] text-slate-400 font-extrabold uppercase block tracking-wider">Machine</span>
                    <span className="font-extrabold text-slate-800 text-[13px] mt-0.5 block leading-tight">{eq?.name || selectedWO.equipment_name}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 font-extrabold uppercase block tracking-wider">Location</span>
                    <span className="font-semibold text-slate-700 flex items-center gap-1 mt-0.5">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" /> {eq?.area || 'Area Produksi Pabrik'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 font-extrabold uppercase block tracking-wider">Department</span>
                    <span className="font-semibold text-slate-700 mt-0.5 block">{eq?.department || 'Utility / Machining'}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 font-extrabold uppercase block tracking-wider">Status</span>
                    <div className="mt-0.5">
                      <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 border rounded-full text-[10px] font-bold ${
                        eq?.status === 'Running' 
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-150' 
                          : eq?.status === 'Standby'
                          ? 'bg-amber-50 text-amber-700 border-amber-200'
                          : 'bg-red-50 text-red-700 border-red-200'
                      }`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${eq?.status === 'Running' ? 'bg-emerald-500' : eq?.status === 'Standby' ? 'bg-amber-500' : 'bg-red-500'}`} />
                        {eq?.status || 'Operational'}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>

        {/* 2. Problem Description */}
        <div className="bg-white border border-slate-150 rounded-2xl p-6 shadow-3xs space-y-3">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <AlertTriangle className="w-4 h-4 text-amber-500" />
            <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest">
              Problem Description
            </h3>
          </div>
          <div className="space-y-1.5">
            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Troubleshooting Details / Issue Report</label>
            <textarea
              value={editProblemDesc}
              onChange={(e) => setEditProblemDesc(e.target.value)}
              className="w-full text-xs p-3.5 border border-slate-200 rounded-xl focus:ring-1 focus:ring-indigo-600 focus:outline-hidden font-sans min-h-[100px] leading-relaxed font-semibold bg-slate-50/10 hover:bg-slate-50/20 transition-all"
              placeholder="Detailed description of the machine problem..."
              required
            />
          </div>
        </div>

        {/* 3. Assignment */}
        <div className="bg-white border border-slate-150 rounded-2xl p-6 shadow-3xs space-y-5">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <User className="w-4 h-4 text-indigo-500" />
            <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest">
              Assignment
            </h3>
          </div>
          
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 text-xs">
            {/* Supervisor selection */}
            <div className="space-y-1.5">
              <label className="text-[10px] font-bold text-slate-400 uppercase block tracking-wider">Supervisor</label>
              <select
                value={editSupervisorId}
                onChange={(e) => setEditSupervisorId(e.target.value)}
                className="w-full text-xs border border-slate-200 bg-white rounded-xl p-2.5 font-semibold focus:ring-1 focus:ring-indigo-600 focus:outline-hidden text-slate-800"
              >
                <option value="">-- Pilih Supervisor --</option>
                {users.filter(u => u.role === 'Supervisor' || u.role === 'Admin').map(u => (
                  <option key={u.id} value={u.id}>{u.full_name}</option>
                ))}
              </select>
            </div>
            
            {/* Technician selection */}
            <div className="space-y-1.5">
              <label className="text-[10px] font-bold text-slate-400 uppercase block tracking-wider">Technician</label>
              <select
                value={editTechnicianId}
                onChange={(e) => setEditTechnicianId(e.target.value)}
                className="w-full text-xs border border-slate-200 bg-white rounded-xl p-2.5 font-semibold focus:ring-1 focus:ring-indigo-600 focus:outline-hidden text-slate-800"
              >
                <option value="">-- Pilih Teknisi --</option>
                {users.filter(u => u.role === 'Technician' || u.role === 'Admin').map(u => (
                  <option key={u.id} value={u.id}>{u.full_name}</option>
                ))}
              </select>
            </div>
            
            {/* Due Date selection */}
            <div className="space-y-1.5">
              <label className="text-[10px] font-bold text-slate-400 uppercase block tracking-wider">Due Date</label>
              <input
                type="date"
                value={editDueDate}
                onChange={(e) => setEditDueDate(e.target.value)}
                className="w-full text-xs border border-slate-200 bg-white rounded-xl p-2 font-mono focus:ring-1 focus:ring-indigo-600 focus:outline-hidden text-slate-800 font-bold"
              />
            </div>
          </div>
        </div>

        {/* 4. Spare Parts */}
        <div className="bg-white border border-slate-150 rounded-2xl p-6 shadow-3xs space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <Settings className="w-4 h-4 text-indigo-500" />
            <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest">
              Spare Parts
            </h3>
          </div>
          
          <div className="space-y-3 bg-slate-50/50 p-4.5 rounded-xl border border-slate-100">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5 items-end">
              {/* Search Part Input */}
              <div className="sm:col-span-6 space-y-1.5">
                <label className="text-[10px] font-bold text-slate-400 uppercase block tracking-wider">Search Part</label>
                <div className="relative">
                  <Search className="absolute left-2.5 top-2.5 w-3.5 h-3.5 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search sedia, nama, atau kode..."
                    value={editPartSearchTerm}
                    onChange={(e) => setEditPartSearchTerm(e.target.value)}
                    className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white focus:outline-hidden focus:ring-1 focus:ring-indigo-600"
                  />
                </div>
              </div>
              
              {/* Part Quantity */}
              <div className="sm:col-span-3 space-y-1.5">
                <label className="text-[10px] font-bold text-slate-400 uppercase block tracking-wider">Qty</label>
                <input
                  type="number"
                  min={1}
                  value={editPartQty}
                  onChange={(e) => setEditPartQty(Math.max(1, parseInt(e.target.value) || 1))}
                  className="w-full p-1.5 text-xs border border-slate-200 rounded-lg bg-white font-mono focus:outline-hidden text-center font-bold"
                />
              </div>
              
              {/* Add Button */}
              <div className="sm:col-span-3">
                <button
                  type="button"
                  onClick={() => {
                    if (!editSelectedPartId) {
                      alert('Silakan cari dan klik suku cadang di bawah untuk memilih.');
                      return;
                    }
                    const part = sparePartsInventory.find(p => p.id === editSelectedPartId);
                    if (!part) return;
                    
                    const qtyVal = editPartQty === '' ? 1 : Number(editPartQty);

                    const existingIndex = editSpareParts.findIndex(sp => sp.spare_part_id === part.id);
                    let updated: WorkOrderSparePart[] = [];
                    if (existingIndex !== -1) {
                      updated = [...editSpareParts];
                      updated[existingIndex] = {
                        ...updated[existingIndex],
                        quantity_used: updated[existingIndex].quantity_used + qtyVal
                      };
                    } else {
                      updated = [
                        ...editSpareParts,
                        {
                          id: 'wosp-edit-' + Date.now() + '-' + Math.random().toString(36).substr(2, 4),
                          work_order_id: selectedWO.id,
                          spare_part_id: part.id,
                          spare_part_code: part.code,
                          spare_part_name: part.name,
                          quantity_used: qtyVal,
                          unit_of_measure: part.unit_of_measure,
                          unit_cost: part.unit_cost,
                          notes: 'Added from Enterprise detail pane'
                        }
                      ];
                    }
                    setEditSpareParts(updated);
                    setEditSelectedPartId('');
                    setEditPartSearchTerm('');
                    setEditPartQty(1);
                    onAddLog(`Suku cadang '${part.name}' ditambahkan.`, 'info');
                  }}
                  className="w-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold py-2 px-3 rounded-lg flex items-center justify-center gap-1.5 shadow-3xs cursor-pointer transition-all"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>+ Add</span>
                </button>
              </div>
            </div>
            
            {/* Searched matching spare parts */}
            {editPartSearchTerm && (
              <div className="border border-slate-150 rounded-lg bg-white divide-y max-h-32 overflow-y-auto animate-in fade-in duration-200">
                {(() => {
                  const q = editPartSearchTerm.toLowerCase();
                  const matches = sparePartsInventory.filter(p => 
                    p.name.toLowerCase().includes(q) || 
                    p.code.toLowerCase().includes(q) || 
                    p.category.toLowerCase().includes(q)
                  );
                  if (matches.length === 0) {
                    return <div className="p-2 text-center text-slate-400 text-[11px]">Tidak ada suku cadang yang cocok.</div>;
                  }
                  return matches.map(part => {
                    const isSelected = part.id === editSelectedPartId;
                    return (
                      <button
                        key={part.id}
                        type="button"
                        onClick={() => setEditSelectedPartId(part.id)}
                        className={`w-full text-left p-2.5 text-xs flex justify-between items-center cursor-pointer transition ${
                          isSelected ? 'bg-indigo-50 font-black text-indigo-700' : 'hover:bg-slate-50 text-slate-700 font-medium'
                        }`}
                      >
                        <span>{part.code} - {part.name}</span>
                        <span className="text-[10px] font-mono font-bold text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded">Stok: {part.current_stock} {part.unit_of_measure}</span>
                      </button>
                    );
                  });
                })()}
              </div>
            )}
          </div>
          
          {/* Selected/Allocated Parts List */}
          <div className="space-y-2">
            <span className="text-[10px] font-bold text-slate-400 uppercase block tracking-wider">Selected Spare Parts Inventory Impact</span>
            {editSpareParts.length === 0 ? (
              <p className="text-slate-400 italic text-xs py-3 text-center bg-slate-50/50 rounded-xl border border-dashed">Belum ada suku cadang teralokasi pada work order ini.</p>
            ) : (
              <div className="border border-slate-150 rounded-xl overflow-hidden divide-y text-xs">
                {editSpareParts.map(sp => (
                  <div key={sp.id} className="flex justify-between items-center p-3 bg-white hover:bg-slate-50 transition-colors">
                    <div>
                      <div className="font-bold text-slate-800">{sp.spare_part_name}</div>
                      <div className="text-[10px] text-slate-400 font-mono mt-0.5">{sp.spare_part_code} • Rp {sp.unit_cost.toLocaleString('id-ID')}/{sp.unit_of_measure}</div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-bold text-slate-700 bg-slate-100 px-2.5 py-0.5 rounded">{sp.quantity_used} {sp.unit_of_measure}</span>
                      <span className="font-mono font-black text-slate-900 min-w-[90px] text-right">Rp {(sp.unit_cost * sp.quantity_used).toLocaleString('id-ID')}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setEditSpareParts(editSpareParts.filter(item => item.id !== sp.id));
                          onAddLog(`Spare part removed from draft.`, 'info');
                        }}
                        className="text-red-500 hover:bg-red-50 hover:text-red-700 border border-red-100 p-1.5 rounded-lg text-xs font-black shrink-0 transition"
                        title="Hapus Part"
                      >
                        ×
                      </button>
                    </div>
                  </div>
                ))}
                {/* Sum */}
                <div className="p-3 bg-indigo-50/15 flex justify-between font-bold text-slate-800 font-sans border-t border-dashed">
                  <span>Total Spare Parts Cost:</span>
                  <span className="font-mono text-indigo-700">Rp {editSpareParts.reduce((sum, item) => sum + (item.unit_cost * item.quantity_used), 0).toLocaleString('id-ID')}</span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 5. Timeline */}
        <div className="bg-white border border-slate-150 rounded-2xl p-6 shadow-3xs space-y-5">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <Activity className="w-4 h-4 text-indigo-500" />
            <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest">
              Timeline
            </h3>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 font-sans text-xs">
            {/* 5A. History */}
            <div className="space-y-3.5 border-b pb-4 md:border-b-0 md:pb-0 md:border-r md:pr-4 border-slate-100">
              <span className="text-[10px] font-black text-slate-400 uppercase block tracking-wider">History Logs</span>
              <div className="space-y-4.5 relative before:absolute before:left-2 before:top-2.5 before:bottom-2 before:w-0.5 before:bg-slate-100 max-h-72 overflow-y-auto pr-2">
                
                {/* Core Request Date Log */}
                <div className="flex gap-3 items-start relative pl-6">
                  <div className="absolute left-[5.5px] top-1.5 w-2.5 h-2.5 rounded-full border-2 border-white ring-2 ring-slate-350 bg-slate-400" />
                  <div>
                    <span className="font-bold text-slate-800">Work Order Created</span>
                    <p className="text-[10px] text-slate-500 mt-0.5">Disubmit oleh {selectedWO.requester_name}</p>
                    <span className="text-[9px] text-slate-400 font-mono block mt-0.5">{selectedWO.request_date}</span>
                  </div>
                </div>
                
                {/* Assignment History logs */}
                {selectedWO.assignment_history && selectedWO.assignment_history.length > 0 ? (
                  selectedWO.assignment_history.map((log, idx) => (
                    <div key={idx} className="flex gap-3 items-start relative pl-6">
                      <div className="absolute left-[5.5px] top-1.5 w-2.5 h-2.5 rounded-full border-2 border-white ring-2 ring-rose-350 bg-rose-500" />
                      <div>
                        <span className="font-bold text-rose-800">Delegated Assignment</span>
                        <p className="text-[10px] text-slate-600 mt-0.5">
                          Ditugaskan ke <strong className="text-rose-700">{log.technicians}</strong> oleh <strong className="text-slate-700">{log.by}</strong>
                        </p>
                        <span className="text-[9px] text-slate-400 font-mono block mt-0.5">
                          {new Date(log.date).toLocaleString('id-ID')}
                        </span>
                      </div>
                    </div>
                  ))
                ) : selectedWO.assigned_technician_name ? (
                  <div className="flex gap-3 items-start relative pl-6">
                    <div className="absolute left-[5.5px] top-1.5 w-2.5 h-2.5 rounded-full border-2 border-white ring-2 ring-rose-350 bg-rose-500" />
                    <div>
                      <span className="font-bold text-rose-800">Technician Assigned</span>
                      <p className="text-[10px] text-slate-600 mt-0.5">Ditugaskan ke {selectedWO.assigned_technician_name}</p>
                      {selectedWO.assignment_date && <span className="text-[9px] text-slate-400 font-mono block mt-0.5">{new Date(selectedWO.assignment_date).toLocaleString('id-ID')}</span>}
                    </div>
                  </div>
                ) : null}
                
                {/* If completed or closed, add logs */}
                {selectedWO.actual_completion_date && (
                  <div className="flex gap-3 items-start relative pl-6">
                    <div className="absolute left-[5.5px] top-1.5 w-2.5 h-2.5 rounded-full border-2 border-white ring-2 ring-emerald-350 bg-emerald-500" />
                    <div>
                      <span className="font-bold text-emerald-800">Work Completed</span>
                      <p className="text-[10px] text-slate-500 mt-0.5">Selesai diperbaiki oleh teknisi</p>
                      <span className="text-[9px] text-slate-400 font-mono block mt-0.5">{selectedWO.actual_completion_date}</span>
                    </div>
                  </div>
                )}
                
                {selectedWO.status === 'Closed' && (
                  <div className="flex gap-3 items-start relative pl-6">
                    <div className="absolute left-[5.5px] top-1.5 w-2.5 h-2.5 rounded-full border-2 border-white ring-2 ring-indigo-350 bg-indigo-500" />
                    <div>
                      <span className="font-bold text-indigo-800">Work Order Closed</span>
                      <p className="text-[10px] text-slate-500 mt-0.5">Diverifikasi & ditutup oleh {selectedWO.approved_by || 'Supervisor Pabrik'}</p>
                    </div>
                  </div>
                )}
              </div>
            </div>
            
            {/* 5B. Comments & Attachments */}
            <div className="space-y-4">
              {/* Comments */}
              <div className="space-y-2">
                <span className="text-[10px] font-black text-slate-400 uppercase block tracking-wider">Comment</span>
                
                <div className="space-y-2 max-h-40 overflow-y-auto border border-slate-100 p-2.5 rounded-xl bg-slate-50/50">
                  {editComments.length === 0 ? (
                    <p className="text-slate-400 italic text-[11px] text-center py-4 select-none">Belum ada komentar.</p>
                  ) : (
                    editComments.map(comment => (
                      <div key={comment.id} className="bg-white border border-slate-150 rounded-xl p-2.5 shadow-3xs space-y-1 animate-in fade-in duration-150">
                        <div className="flex justify-between items-center text-[9.5px] border-b pb-1 border-slate-100">
                          <span className="font-extrabold text-indigo-700">{comment.author}</span>
                          <span className="text-slate-400 font-mono">{comment.date}</span>
                        </div>
                        <p className="text-slate-600 font-medium leading-relaxed">{comment.text}</p>
                      </div>
                    ))
                  )}
                </div>
                
                {/* Add comment box */}
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Tulis tanggapan atau komentar..."
                    value={newCommentText}
                    onChange={(e) => setNewCommentText(e.target.value)}
                    className="flex-1 text-xs px-3 py-1.5 border border-slate-200 rounded-lg bg-white focus:outline-hidden focus:ring-1 focus:ring-indigo-600 font-medium"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newCommentText.trim()) return;
                      const newComment = {
                        id: 'comment-' + Date.now() + '-' + Math.random().toString(36).substr(2, 4),
                        date: new Date().toLocaleString('id-ID'),
                        author: currentUser.full_name || 'Anonymous',
                        text: newCommentText.trim()
                      };
                      const updated = [...editComments, newComment];
                      setEditComments(updated);
                      setNewCommentText('');
                      onAddLog(`Komentar ditambahkan!`, 'success');
                    }}
                    className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold px-3 py-1.5 rounded-lg shrink-0 cursor-pointer transition-all"
                  >
                    Kirim
                  </button>
                </div>
              </div>
              
              {/* Attachment Section */}
              <div className="space-y-2 border-t border-slate-100 pt-3">
                <span className="text-[10px] font-black text-slate-400 uppercase block tracking-wider">Attachment</span>
                {editAttachment ? (
                  <div className="relative rounded-xl border border-slate-150 overflow-hidden bg-slate-100 max-w-xs shadow-3xs group">
                    <img src={editAttachment} alt="Attachment" className="w-full h-24 object-cover" referrerPolicy="no-referrer" />
                    <button
                      type="button"
                      onClick={() => {
                        setEditAttachment(null);
                        onAddLog(`Lampiran foto dihapus dari draf.`, 'info');
                      }}
                      className="absolute top-1.5 right-1.5 bg-red-600 hover:bg-red-700 text-white rounded-full w-5 h-5 flex items-center justify-center cursor-pointer text-xs font-black shadow-md"
                    >
                      ×
                    </button>
                  </div>
                ) : (
                  <div className="flex gap-2.5">
                    <label className="flex-1 flex flex-col items-center justify-center py-2 border border-dashed border-slate-350 rounded-xl cursor-pointer bg-slate-50 hover:bg-slate-100 text-slate-500 text-[10px] font-bold transition-colors">
                      <Plus className="w-4 h-4 mb-0.5 text-slate-400" />
                      <span>Upload Attachment</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            const r = new FileReader();
                            r.onloadend = () => {
                              if (typeof r.result === 'string') {
                                setEditAttachment(r.result);
                                onAddLog(`Berhasil melampirkan file!`, 'success');
                              }
                            };
                            r.readAsDataURL(file);
                          }
                        }}
                        className="hidden"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setEditAttachment("https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=600&q=80");
                        onAddLog(`Simulasi foto mesin dilampirkan.`, 'info');
                      }}
                      className="bg-white border text-slate-655 text-[10px] p-2 hover:bg-slate-50 font-bold rounded-xl cursor-pointer transition-colors"
                    >
                      Mock Photo
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* 6. Footer Buttons */}
        <div className="bg-slate-50 border border-slate-150 rounded-2xl p-4 flex justify-between gap-3 shadow-3xs">
          {/* Cancel button */}
          <button
            type="button"
            onClick={() => {
              setSelectedWOId(null);
              onAddLog('Detail/Edit operation cancelled.', 'info');
            }}
            className="px-4 py-2 border border-slate-200 bg-white rounded-xl text-xs font-bold text-slate-500 hover:bg-slate-50 cursor-pointer transition-all shadow-3xs hover:text-slate-700"
          >
            Cancel
          </button>
          
          <div className="flex gap-2.5">
            {/* Save Draft button */}
            <button
              type="button"
              onClick={() => {
                const nextWOs = workOrders.map(wo => {
                  if (wo.id === selectedWO.id) {
                    const selectedSupervisor = users.find(u => u.id === editSupervisorId);
                    const selectedTech = users.find(u => u.id === editTechnicianId);
                    
                    return {
                      ...wo,
                      problem_description: editProblemDesc,
                      supervisor_responsible_id: editSupervisorId,
                      supervisor_responsible: selectedSupervisor ? selectedSupervisor.full_name : wo.supervisor_responsible,
                      assigned_technician_id: editTechnicianId,
                      assigned_technician_name: selectedTech ? selectedTech.full_name : wo.assigned_technician_name,
                      assigned_technician_whatsapp: selectedTech ? selectedTech.whatsapp_number : wo.assigned_technician_whatsapp,
                      target_completion_date: editDueDate,
                      spare_parts_used: editSpareParts,
                      comments: editComments,
                      evidence_photo_url: editAttachment || wo.evidence_photo_url,
                      photo_attachment: editAttachment || wo.photo_attachment
                    };
                  }
                  return wo;
                });
                
                setWorkOrders(nextWOs);
                localStorage.setItem('cmms_work_orders_v1', JSON.stringify(nextWOs));
                onAddLog(`Draf Work Order ${selectedWO.wo_number} disimpan.`, 'success');
                setSelectedWOId(null);
              }}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-bold cursor-pointer transition-all shadow-3xs"
            >
              Save Draft
            </button>
            
            {/* Submit button */}
            <button
              type="button"
              onClick={() => {
                if (!editProblemDesc.trim()) {
                  alert('Deskripsi masalah tidak boleh kosong!');
                  return;
                }
                
                let submittedWO: WorkOrder | null = null;
                const nextWOs = workOrders.map(wo => {
                  if (wo.id === selectedWO.id) {
                    const selectedSupervisor = users.find(u => u.id === editSupervisorId);
                    const selectedTech = users.find(u => u.id === editTechnicianId);
                    const timestampNow = new Date().toISOString();
                    
                    const nextStatus = (wo.status === 'Open' && editTechnicianId) ? 'Assigned' : wo.status;
                    
                    let updatedHistory = wo.assignment_history || [];
                    if (editTechnicianId && editTechnicianId !== wo.assigned_technician_id) {
                      updatedHistory = [
                        ...updatedHistory,
                        {
                          date: timestampNow,
                          by: currentUser.full_name,
                          technicians: selectedTech ? selectedTech.full_name : 'Belum ditugaskan'
                        }
                      ];
                    }
                    
                    submittedWO = {
                      ...wo,
                      problem_description: editProblemDesc,
                      supervisor_responsible_id: editSupervisorId,
                      supervisor_responsible: selectedSupervisor ? selectedSupervisor.full_name : wo.supervisor_responsible,
                      assigned_technician_id: editTechnicianId,
                      assigned_technician_name: selectedTech ? selectedTech.full_name : wo.assigned_technician_name,
                      assigned_technician_whatsapp: selectedTech ? selectedTech.whatsapp_number : wo.assigned_technician_whatsapp,
                      target_completion_date: editDueDate,
                      spare_parts_used: editSpareParts,
                      comments: editComments,
                      evidence_photo_url: editAttachment || wo.evidence_photo_url,
                      photo_attachment: editAttachment || wo.photo_attachment,
                      status: nextStatus,
                      assignment_history: updatedHistory
                    };
                    return submittedWO;
                  }
                  return wo;
                });
                
                setWorkOrders(nextWOs);
                localStorage.setItem('cmms_work_orders_v1', JSON.stringify(nextWOs));
                onAddLog(`Work Order ${selectedWO.wo_number} berhasil dikirim dan diverifikasi.`, 'success');
                
                addAuditLog(
                  currentUser.full_name,
                  'Work Order Actions',
                  selectedWO.id,
                  `Submit & verifikasi perubahan dokumen Work Order ${selectedWO.wo_number}`
                );
                
                if (submittedWO && editTechnicianId) {
                  const selectedTechs = users.filter(u => u.id === editTechnicianId);
                  dispatchWorkOrderNotification(
                    submittedWO,
                    users,
                    selectedTechs,
                    currentUser.full_name
                  );
                }
                
                setSelectedWOId(null);
              }}
              className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold cursor-pointer transition-all shadow-3xs"
            >
              Submit
            </button>
          </div>
        </div>
      </motion.div>
    );
  }

  return (
    <div className="space-y-6" id="cmms_wo_module">
      
      {/* 1. DASHBOARD WIDGETS / KPI ROW */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        
        <div className="bg-white border p-4.5 rounded-2xl shadow-3xs flex items-center gap-4">
          <div className="p-3 bg-purple-50 text-purple-600 rounded-xl">
            <FileText className="w-6 h-6" />
          </div>
          <div>
            <span className="text-[10.5px] uppercase font-bold tracking-wider text-slate-400 block leading-none">Open Work Orders</span>
            <span className="text-2xl font-black text-slate-800 mt-1 block leading-none">{widgets.openCount} WO</span>
          </div>
        </div>

        <div className="bg-white border p-4.5 rounded-2xl shadow-3xs flex items-center gap-4">
          <div className="p-3 bg-rose-50 text-rose-600 rounded-xl animate-pulse">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div>
            <span className="text-[10.5px] uppercase font-bold tracking-wider text-slate-400 block leading-none">Overdue Schedule</span>
            <span className="text-2xl font-black text-rose-650 mt-1 block leading-none">{widgets.overdueCount} WO</span>
          </div>
        </div>

        <div className="bg-white border p-4.5 rounded-2xl shadow-3xs flex items-center gap-4">
          <div className="p-3 bg-red-50 text-danger rounded-xl">
            <AlertCircle className="w-6 h-6 text-red-650" />
          </div>
          <div>
            <span className="text-[10.5px] uppercase font-bold tracking-wider text-slate-400 block leading-none">Critical Priority</span>
            <span className="text-2xl font-black text-red-650 mt-1 block leading-none">{widgets.criticalCount} Active</span>
          </div>
        </div>

        <div className="bg-white border p-4.5 rounded-2xl shadow-3xs flex items-center gap-4">
          <div className="p-3 bg-green-50 text-green-600 rounded-xl">
            <CheckCircle className="w-6 h-6" />
          </div>
          <div>
            <span className="text-[10.5px] uppercase font-bold tracking-wider text-slate-400 block leading-none">Closed This Month</span>
            <span className="text-2xl font-black text-slate-800 mt-1 block leading-none">{widgets.closedThisMonth} WO</span>
          </div>
        </div>

      </div>

      {/* 2. ACTIONS AND SEARCH BAR */}
      <div className="bg-white border rounded-2xl p-4 shadow-3xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        
        {/* Search */}
        <div className="flex flex-wrap items-center gap-2.5 flex-1 max-w-2xl">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3.5 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Cari nomor WO, deskripsi isu, mesin atau teknisi..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9.5 pr-4 py-2 w-full text-xs border border-slate-200 rounded-xl focus:outline-hidden focus:ring-1 focus:ring-indigo-600 focus:border-indigo-600 font-sans"
            />
          </div>

          {/* Status Filter */}
          <div className="flex items-center gap-1.5 shrink-0">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="border border-slate-200 rounded-xl text-[11px] font-bold p-1.5 focus:ring-1 focus:ring-indigo-600"
            >
              <option value="All">📑 Semua (All)</option>
              <option value="Active">⚡ Aktif (Active)</option>
              <option value="Completed">✅ Completed (Tuntas)</option>
              <option value="Closed">🔒 Closed (Ditutup)</option>
              <option value="Cancelled">❌ Cancelled (Dibatalkan)</option>
            </select>
          </div>

          {/* Priority Filter */}
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="border border-slate-200 rounded-xl text-[11px] font-bold p-1.5 focus:ring-1 focus:ring-indigo-600"
          >
            <option value="All">Semua Prioritas</option>
            <option value="Low">Low</option>
            <option value="Medium">Medium</option>
            <option value="High">High</option>
            <option value="Critical">Critical</option>
          </select>

          {/* Assigned To Me filter for quickly filtering assigned tasks */}
          <button
            type="button"
            onClick={() => setOnlyMyAssignments(!onlyMyAssignments)}
            className={`px-3 py-1.5 rounded-xl border text-[11px] font-black transition-all flex items-center gap-1.5 cursor-pointer ${
              onlyMyAssignments 
                ? 'bg-indigo-600 text-white border-indigo-600 shadow-3xs' 
                : 'bg-slate-50 text-slate-600 hover:bg-slate-100 border-slate-205'
            }`}
            title="Saring hanya perintah kerja yang ditugaskan ke ID Anda"
          >
            <User className="w-3.5 h-3.5" />
            <span>Tugas Saya</span>
            {onlyMyAssignments && <span className="w-1.5 h-1.5 bg-green-400 rounded-full animate-ping"></span>}
          </button>
        </div>

        {/* Buttons */}
        <button
          onClick={() => setIsCreateModalOpen(true)}
          className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 rounded-xl text-xs font-bold transition-all shadow-3xs hover:shadow-xs cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Buat Work Order Baru</span>
        </button>

      </div>

      {/* 3. CORE TWO COLUMN GRID */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        
        {/* Left Side: Work Orders table list */}
        <div className="lg:col-span-7 bg-white border rounded-2xl shadow-3xs overflow-hidden">
          <div className="p-4 border-b bg-slate-50/50 flex justify-between items-center">
            <div className="flex items-center gap-2">
              <Database className="w-4 h-4 text-slate-400" />
              <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">Antrian Work Orders ({filteredWOs.length})</h3>
            </div>
          </div>

          {filteredWOs.length === 0 ? (
            <div className="p-8 text-center text-slate-400 space-y-2">
              <FileText className="w-10 h-10 mx-auto text-slate-300" />
              <p className="text-xs font-semibold">Tidak ditemukan Work Order yang sesuai filter pencarian.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50 text-[10px] text-slate-400 uppercase font-black tracking-wider">
                    <th className="py-3 px-4">WO & Prioritas</th>
                    <th className="py-3 px-4">Mesin / Area</th>
                    <th className="py-3 px-4">Penanggung Jawab</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-2 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredWOs.map((wo) => {
                    const isSelected = selectedWOId === wo.id;
                    return (
                      <tr 
                        key={wo.id}
                        onClick={() => setSelectedWOId(wo.id)}
                        className={`hover:bg-slate-50/60 transition-all cursor-pointer ${
                          isSelected ? 'bg-indigo-50/40 border-l-2 border-indigo-600' : ''
                        }`}
                      >
                        <td className="py-3 px-4">
                          <div className="font-mono font-black text-slate-900 flex items-center gap-1.5">
                            {wo.wo_number}
                          </div>
                          <div className="mt-1">
                            <span className={`inline-block px-1.5 py-0.5 rounded-sm text-[9.5px] font-black uppercase tracking-wider border leading-none ${getPriorityBadge(wo.priority)}`}>
                              {wo.priority}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-750 line-clamp-1">{wo.equipment_name}</div>
                          <div className="text-[10px] text-slate-400 block mt-0.5">Minta: {wo.request_date}</div>
                        </td>
                        <td className="py-3 px-4 font-medium text-slate-600">
                          {wo.assigned_technician_name ? (
                            <div className="flex items-center gap-1">
                              <User className="w-3 h-3 text-indigo-500" />
                              <span className="line-clamp-1">{wo.assigned_technician_name}</span>
                            </div>
                          ) : (
                            <span className="text-slate-400 italic font-normal text-[11px]">Belum ditugaskan</span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <span className={`inline-block px-2 py-1 rounded-full text-[10px] font-bold border ${getStatusBadge(wo.status)}`}>
                            {wo.status}
                          </span>
                        </td>
                        <td className="py-3 px-2 text-right">
                          <div className="p-1 rounded-md hover:bg-slate-100 inline-block text-slate-450 mr-2">
                            <ChevronRight className="w-4 h-4" />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Right Side: Detail inspection pane */}
        <div className="lg:col-span-5">
          <AnimatePresence mode="wait">
            {selectedWO ? (
              <motion.div 
                key={selectedWO.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="bg-white border rounded-2xl shadow-3xs overflow-hidden"
              >
                {/* Header */}
                <div className="p-4 border-b bg-slate-50 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Inspeksi Work Order</span>
                    <h3 className="text-sm font-black font-mono text-slate-800 flex items-center gap-1.5 mt-0.5">
                      <FileText className="w-4.5 h-4.5 text-indigo-600" />
                      {selectedWO.wo_number}
                    </h3>
                  </div>
                  <button 
                    onClick={() => setSelectedWOId(null)}
                    className="p-1.5 hover:bg-slate-200 text-slate-400 rounded-md transition-all"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Body Content */}
                <div className="p-4.5 space-y-4">
                  
                  {/* Status Strip */}
                  <div className="flex justify-between items-center border-b pb-3.5">
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-black block">Status Alur Kerja</span>
                      <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-bold border mt-1 ${getStatusBadge(selectedWO.status)}`}>
                        {selectedWO.status}
                      </span>
                    </div>

                    <div className="text-right">
                      <span className="text-[10px] text-slate-400 uppercase font-black block">Tingkat Kegawatan</span>
                      <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-black uppercase tracking-wider border mt-1 ${getPriorityBadge(selectedWO.priority)}`}>
                        {selectedWO.priority}
                      </span>
                    </div>
                  </div>

                  {/* DETAIL SECTIONS EXPANSION: GENERAL INFO, PARTS, ADD COSTS, TOTAL SUMMARY, INVENTORY IMPACT */}
                  <div className="space-y-4 font-sans text-xs">
                    
                    {/* 1. GENERAL INFORMATION */}
                    <div className="border border-slate-150 rounded-xl overflow-hidden bg-white shadow-2xs">
                      <div className="bg-slate-50 px-3 py-2 border-b flex items-center gap-1.5 font-bold text-slate-800 text-[11px]">
                        <FileText className="w-3.5 h-3.5 text-indigo-500" />
                        1. Informasi Umum (General Info)
                      </div>
                      <div className="p-3 space-y-2.5">
                        <div className="grid grid-cols-2 gap-2 text-[11px]">
                          <div>
                            <span className="text-slate-400 font-semibold block uppercase text-[9px] tracking-wider">Mesin Produksi:</span>
                            <span className="text-slate-800 font-bold block truncate">{selectedWO.equipment_name}</span>
                          </div>
                          <div>
                            <span className="text-slate-400 font-semibold block uppercase text-[9px] tracking-wider">Pelapor (Operator):</span>
                            <span className="text-slate-800 font-bold block truncate">{selectedWO.requester_name}</span>
                          </div>
                          <div>
                            <span className="text-slate-400 font-semibold block uppercase text-[9px] tracking-wider">Tanggal Pengajuan:</span>
                            <span className="text-slate-700 font-mono block">{selectedWO.request_date}</span>
                          </div>
                          <div>
                            <span className="text-slate-400 font-semibold block uppercase text-[9px] tracking-wider">Target Penyelesaian:</span>
                            <span className="text-slate-700 font-mono font-bold block">
                              {selectedWO.target_completion_date || <span className="italic text-slate-400">Belum diputuskan</span>}
                            </span>
                          </div>
                        </div>
                        <div className="bg-slate-50 p-2.5 rounded-lg border">
                          <span className="text-[9px] font-black uppercase text-slate-400 tracking-wider block">Laporan Keluhan & Masalah:</span>
                          <p className="text-slate-755 leading-relaxed font-semibold mt-1">
                            {selectedWO.problem_description}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* 1.5. RIWAYAT PENUGASAN & STATUS WORK ORDER */}
                    <div className="border border-slate-150 rounded-xl overflow-hidden bg-white shadow-2xs">
                      <div className="bg-slate-50 px-3 py-2 border-b flex items-center justify-between font-bold text-slate-800 text-[11px]">
                        <span className="flex items-center gap-1.5">
                          <Users className="w-3.5 h-3.5 text-rose-500" />
                          1.5 Riwayat Penugasan & Status (Assignment History)
                        </span>
                      </div>
                      <div className="p-4 space-y-3.5 text-xs">
                        <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-100 font-sans">
                          <div>
                            <span className="text-slate-400 font-semibold block uppercase text-[9px] tracking-wider">Dibuat Oleh (Created By):</span>
                            <span className="text-slate-800 font-bold block">{selectedWO.requester_name}</span>
                          </div>
                          <div>
                            <span className="text-slate-400 font-semibold block uppercase text-[9px] tracking-wider">Ditugaskan Kepada (Assigned To):</span>
                            <span className="text-rose-700 font-extrabold block">
                              {selectedWO.assigned_technician_name || <span className="italic text-slate-400">Belum Ditugaskan</span>}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-400 font-semibold block uppercase text-[9px] tracking-wider">Tanggal Penugasan (Assignment Date):</span>
                            <span className="text-slate-700 font-mono block">
                              {selectedWO.assignment_date ? new Date(selectedWO.assignment_date).toLocaleString('id-ID') : <span className="italic text-slate-400">-</span>}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-400 font-semibold block uppercase text-[9px] tracking-wider">Penugasan Oleh (Assigned By):</span>
                            <span className="text-slate-800 font-medium block">
                              {selectedWO.assignment_by || <span className="italic text-slate-400">-</span>}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-400 font-semibold block uppercase text-[9px] tracking-wider">Status Saat Ini (Current Status):</span>
                            <span className={`inline-flex px-1.5 py-0.5 rounded-full text-[10px] font-bold border ${getStatusBadge(selectedWO.status)}`}>
                              {selectedWO.status}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-400 font-semibold block uppercase text-[9px] tracking-wider">Tanggal Penyelesaian (Completion Date):</span>
                            <span className="text-slate-750 font-mono block">
                              {selectedWO.completion_date ? new Date(selectedWO.completion_date).toLocaleDateString('id-ID') : <span className="italic text-slate-400">Belum selesai</span>}
                            </span>
                          </div>
                        </div>

                        {/* Assignment History Log */}
                        <div>
                          <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider block mb-2">Kronologi Log Penugasan:</span>
                          {selectedWO.assignment_history && selectedWO.assignment_history.length > 0 ? (
                            <div className="space-y-1.5">
                              {selectedWO.assignment_history.map((log, i) => (
                                <div key={i} className="flex items-start gap-2 text-[11px] bg-white border border-slate-100 rounded-lg p-2 shadow-3xs hover:border-slate-250 transition-all">
                                  <div className="w-1.5 h-1.5 rounded-full bg-rose-500 mt-1.5 shrink-0" />
                                  <div className="flex-1">
                                    <p className="text-slate-800 leading-relaxed">
                                      Ditugaskan ke <strong className="text-rose-700">{log.technicians}</strong> oleh <strong className="text-slate-700">{log.by}</strong>
                                    </p>
                                    <span className="text-[9.5px] text-slate-400 font-mono block mt-0.5">
                                      {new Date(log.date).toLocaleString('id-ID')}
                                    </span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div className="text-center p-3 border border-dashed border-slate-150 rounded-xl text-slate-450 italic text-[11px]">
                              Tidak ada riwayat pergantian delegasi tercatat.
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* 1.8. INFORMASI PEMBATALAN (CANCELLED INFORMATION) */}
                    {selectedWO.status === 'Cancelled' && (
                      <div className="border border-red-200 rounded-xl overflow-hidden bg-red-50/10 shadow-2xs">
                        <div className="bg-red-50/40 px-3 py-2 border-b flex items-center gap-1.5 font-bold text-red-800 text-[11px]">
                          <AlertTriangle className="w-3.5 h-3.5 text-red-600" />
                          1.8 Informasi Pembatalan (Cancellation Details)
                        </div>
                        <div className="p-4 space-y-3 text-xs">
                          <div className="grid grid-cols-2 gap-3 bg-white p-3 rounded-xl border border-red-100 font-sans">
                            <div>
                              <span className="text-red-400 font-semibold block uppercase text-[9px] tracking-wider">Dibatalkan Oleh (Cancelled By):</span>
                              <span className="text-red-950 font-bold block">{selectedWO.cancelled_by || 'Unknown'}</span>
                            </div>
                            <div>
                              <span className="text-red-400 font-semibold block uppercase text-[9px] tracking-wider">Tanggal Batal (Cancellation Date):</span>
                              <span className="text-red-950 font-mono block font-semibold">
                                {selectedWO.cancellation_date ? new Date(selectedWO.cancellation_date).toLocaleString('id-ID') : '-'}
                              </span>
                            </div>
                          </div>
                          <div className="bg-white p-3 rounded-xl border border-red-100">
                            <span className="text-red-500 font-black uppercase text-[9px] tracking-wider block mb-1">Alasan Pembatalan (Cancellation Reason):</span>
                            <p className="text-red-950 font-bold leading-relaxed">{selectedWO.cancellation_reason || 'Tidak ada alasan yang diberikan.'}</p>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* 2. SPARE PARTS USED */}
                    <div className="border border-slate-150 rounded-xl overflow-hidden bg-white shadow-2xs">
                      <div className="bg-slate-50 px-3 py-2 border-b flex items-center justify-between font-bold text-slate-800 text-[11px]">
                        <span className="flex items-center gap-1.5">
                          <Settings className="w-3.5 h-3.5 text-indigo-500" />
                          2. Suku Cadang Terpasang (Spare Parts Used)
                        </span>
                        <span className="bg-indigo-100 text-indigo-800 text-[10px] px-1.5 py-0.2 rounded-full font-black">
                          {selectedWO.spare_parts_used?.length || 0}
                        </span>
                      </div>
                      <div className="p-3">
                        {(!selectedWO.spare_parts_used || selectedWO.spare_parts_used.length === 0) ? (
                          <p className="text-slate-400 italic text-center py-1">Belum ada suku cadang terpasang pada WO ini.</p>
                        ) : (
                          <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                              <thead>
                                <tr className="border-b border-slate-100 text-[9px] font-bold text-slate-400 uppercase tracking-wider">
                                  <th className="pb-1">Nama Part</th>
                                  <th className="pb-1 text-center">Jumlah</th>
                                  <th className="pb-1 text-right">Harga Unit</th>
                                  <th className="pb-1 text-right">Total</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-50 text-[10.5px]">
                                {selectedWO.spare_parts_used.map(sp => (
                                  <tr key={sp.id} className="text-slate-700">
                                    <td className="py-1.5">
                                      <div className="font-bold text-slate-800">{sp.spare_part_name}</div>
                                      <div className="text-[9px] text-slate-400 font-mono tracking-wider">{sp.spare_part_code}</div>
                                      {sp.notes && <div className="text-[9px] text-indigo-500 italic mt-0.5">Ket: {sp.notes}</div>}
                                    </td>
                                    <td className="py-1.5 text-center font-bold">
                                      {sp.quantity_used} {sp.unit_of_measure}
                                    </td>
                                    <td className="py-1.5 text-right font-mono">
                                      Rp {sp.unit_cost.toLocaleString('id-ID')}
                                    </td>
                                    <td className="py-1.5 text-right font-mono font-black text-slate-900">
                                      Rp {(sp.unit_cost * sp.quantity_used).toLocaleString('id-ID')}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* 3. ADDITIONAL COSTS */}
                    <div className="border border-slate-150 rounded-xl overflow-hidden bg-white shadow-2xs">
                      <div className="bg-slate-50 px-3 py-2 border-b flex items-center justify-between font-bold text-slate-800 text-[11px]">
                        <span className="flex items-center gap-1.5">
                          <Plus className="w-3.5 h-3.5 text-indigo-500" />
                          3. Biaya Tambahan Operasional (Additional Costs)
                        </span>
                        <span className="bg-amber-100 text-amber-900 text-[10px] px-1.5 py-0.2 rounded-full font-black">
                          {selectedWO.additional_costs?.length || 0}
                        </span>
                      </div>
                      <div className="p-3">
                        {(!selectedWO.additional_costs || selectedWO.additional_costs.length === 0) ? (
                          <p className="text-slate-400 italic text-center py-1">Belum ada biaya operasional tambahan.</p>
                        ) : (
                          <div className="space-y-1.5">
                            {selectedWO.additional_costs.map(ac => (
                              <div key={ac.id} className="flex justify-between items-center text-[10.5px] p-2 bg-slate-50 border border-slate-100 rounded-lg">
                                <div>
                                  <div className="font-bold text-slate-800">{ac.category}</div>
                                  <div className="text-slate-400 text-[9.5px] font-medium leading-none mt-0.5">{ac.description}</div>
                                </div>
                                <span className="font-mono text-slate-800 font-bold">
                                  Rp {ac.amount.toLocaleString('id-ID')}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* 4. TOTAL COST SUMMARY */}
                    <div className="border border-slate-150 rounded-xl overflow-hidden bg-white shadow-2xs">
                      <div className="bg-slate-50 px-3 py-2 border-b flex items-center gap-1.5 font-bold text-slate-800 text-[11px]">
                        <Activity className="w-3.5 h-3.5 text-emerald-500" />
                        4. Ringkasan Finansial Realisasi (Cost Summary)
                      </div>
                      <div className="p-3 bg-gradient-to-br from-slate-50 to-indigo-50/25 text-[11px] space-y-1">
                        <div className="flex justify-between text-slate-500">
                          <span>Subtotal Suku Cadang:</span>
                          <span className="font-mono font-bold text-slate-800">Rp {(selectedWO.spare_part_cost || 0).toLocaleString('id-ID')}</span>
                        </div>
                        <div className="flex justify-between text-slate-500">
                          <span>Subtotal Biaya Tambahan:</span>
                          <span className="font-mono font-bold text-slate-800">Rp {(selectedWO.additional_cost_total || 0).toLocaleString('id-ID')}</span>
                        </div>
                        <div className="flex justify-between border-t border-dashed border-slate-200 pt-2 text-[12px] font-black text-indigo-900 mt-1">
                          <span>Grand Total Biaya Pemeliharaan:</span>
                          <span className="font-mono">Rp {(selectedWO.cost || (selectedWO.spare_part_cost || 0) + (selectedWO.additional_cost_total || 0)).toLocaleString('id-ID')}</span>
                        </div>
                      </div>
                    </div>

                    {/* 5. INVENTORY IMPACT */}
                    <div className="border border-slate-150 rounded-xl overflow-hidden bg-white shadow-2xs">
                      <div className="bg-slate-50 px-3 py-2 border-b flex items-center gap-1.5 font-bold text-slate-800 text-[11px]">
                        <TrendingUp className="w-3.5 h-3.5 text-orange-500" />
                        5. Dampak Inventori Pabrik (Inventory Impact)
                      </div>
                      <div className="p-3">
                        {selectedWO.status === 'Closed' ? (
                          <div className="space-y-2">
                            <span className="text-[10px] bg-green-500/10 text-green-700 font-bold px-1.5 py-0.5 rounded-sm inline-block">
                              STATUS REKONSILIASI: BEREDAR DIKURANGI (STABLE)
                            </span>
                            <div className="text-[11px] text-slate-600 leading-normal space-y-1.5">
                              <div>Approved By: <strong className="text-slate-800">{selectedWO.approved_by || 'Supervisor Pabrik'}</strong></div>
                              {selectedWO.spare_parts_used && selectedWO.spare_parts_used.length > 0 ? (
                                <div className="space-y-1 pt-1">
                                  {selectedWO.spare_parts_used.map(sp => {
                                    const prev = selectedWO.previous_stocks_snapshot?.[sp.spare_part_id] ?? (sparePartsInventory.find(item => item.id === sp.spare_part_id)?.current_stock ?? 0) + sp.quantity_used;
                                    const nextVal = selectedWO.remaining_stocks_snapshot?.[sp.spare_part_id] ?? prev - sp.quantity_used;
                                    return (
                                      <div key={sp.id} className="flex justify-between text-[10px] bg-slate-50 p-1.5 rounded border font-mono">
                                        <span className="text-slate-500 truncate max-w-[200px]">{sp.spare_part_name}:</span>
                                        <span className="font-bold text-slate-800">
                                          {prev} → {nextVal} {sp.unit_of_measure} (Keluar: {sp.quantity_used})
                                        </span>
                                      </div>
                                    );
                                  })}
                                </div>
                              ) : (
                                <p className="text-[10px] text-slate-400">Tidak ada penyesuaian kuantitas karena tidak ada suku cadang terpasang.</p>
                              )}
                            </div>
                          </div>
                        ) : (
                          <div className="flex gap-2 items-start bg-amber-50 text-amber-850 p-3 rounded-lg border border-amber-200">
                            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 animate-pulse" />
                            <div className="text-[10.5px] leading-relaxed font-semibold">
                              Draf Alokasi Sementara: Suku cadang di atas belum memotong inventori pabrik. Pengurangan kuantitas secara terstruktur terjadi setelah Supervisor melakukan verifikasi dan finalasi penutupan (Closed).
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                  </div>

                  {selectedWO.notes && (
                    <div className="bg-emerald-50/50 border border-emerald-150 p-3 rounded-xl text-xs space-y-2">
                      <div className="space-y-1">
                        <span className="text-[10px] font-black uppercase text-emerald-700 tracking-wider block">Catatan Perbaikan Lapangan (Teknisi):</span>
                        <p className="text-emerald-850 font-bold leading-relaxed">
                          {selectedWO.notes}
                        </p>
                      </div>
                      
                      {selectedWO.evidence_photo_url && (
                        <div className="space-y-1 border-t border-emerald-200/50 pt-2 mt-1">
                          <span className="text-[10px] font-black uppercase text-emerald-700 tracking-wider block">Foto Bukti Lapangan / Evidence:</span>
                          <div className="relative group overflow-hidden rounded-lg border border-emerald-200 bg-white">
                            <img 
                              src={selectedWO.evidence_photo_url} 
                              alt="Bukti Pemeliharaan Lapangan" 
                              className="w-full max-h-36 object-cover hover:scale-105 transition-transform duration-250 cursor-pointer"
                              referrerPolicy="no-referrer"
                              onClick={() => {
                                const w = window.open();
                                if(w) {
                                  w.document.write(`<img src="${selectedWO.evidence_photo_url}" style="max-width:100%; max-height:100vh; display:block; margin:auto;" />`);
                                  w.document.title = `Bukti WO: ${selectedWO.wo_number}`;
                                }
                              }}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  <hr className="border-slate-100" />

                  {/* 4. WORKFLOW TRANSITION ACTION PAD */}
                  <div className="space-y-3">
                    <h4 className="text-[10.5px] font-black uppercase text-slate-400 tracking-wider flex items-center gap-1.5">
                      <Settings className="w-3.5 h-3.5 animate-spin" style={{ animationDuration: '6s' }} />
                      Opsi Panel TindakanCMMS
                    </h4>

                    {/* Step 1: Open -> Supervisor Assigns Technician */}
                    {selectedWO.status === 'Open' && (
                      <div className="space-y-3 p-3 bg-indigo-50/50 border border-indigo-100 rounded-xl">
                        <span className="text-[11px] font-bold text-indigo-800 block">Tinjau & Tugaskan Teknisi (Hak Supervisor)</span>
                        
                        {!isAdminOrSupervisor ? (
                          <p className="text-[11px] text-slate-500 leading-normal">
                            ⚠️ Hanya user berhak Atasan (Admin / Supervisor) yang mendapat otorisasi menugaskan teknisi. Silakan login sebagai Supervisor.
                          </p>
                        ) : (
                          <div className="space-y-2">
                            <div>
                              <label className="text-[10px] text-slate-400 font-bold block mb-1">Pilih Teknisi Penanggung Jawab:</label>
                              <select
                                value={assignTechId}
                                onChange={(e) => setAssignTechId(e.target.value)}
                                className="w-full text-xs border border-slate-200 bg-white rounded-lg p-1.5 focus:ring-1 focus:ring-indigo-600 focus:outline-hidden font-semibold"
                              >
                                <option value="">-- Pilih Teknisi --</option>
                                {techniciansList.map(t => (
                                  <option key={t.id} value={t.id}>{t.full_name} ({t.role})</option>
                                ))}
                              </select>
                            </div>

                            <div>
                              <label className="text-[10px] text-slate-400 font-bold block mb-1">Target Penyelesaian Tanggal:</label>
                              <input
                                type="date"
                                value={targetDate}
                                onChange={(e) => setTargetDate(e.target.value)}
                                className="w-full text-xs border border-slate-200 bg-white rounded-lg p-1.5 font-mono focus:ring-1 focus:ring-indigo-600 focus:outline-hidden"
                              />
                            </div>

                            <button
                              onClick={() => handleAssignTechnician(selectedWO.id)}
                              className="w-full bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold py-2 rounded-lg cursor-pointer transition-all flex justify-center items-center gap-1.5 shadow-3xs"
                            >
                              <Send className="w-3.5 h-3.5" />
                              Tugaskan Teknisi & Publikasikan
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Step 2: Assigned -> Start Work (Technician can trigger) */}
                    {selectedWO.status === 'Assigned' && (
                      <div className="p-3.5 bg-yellow-50/50 border border-yellow-100 rounded-xl space-y-2">
                        <span className="text-[11px] font-bold text-yellow-800 block">Pekerjaan Siap Dieksekusi</span>
                        <p className="text-[11px] text-slate-500 leading-normal">
                          Laporan perbaikan telah disetujui untuk ditangani oleh <strong>{selectedWO.assigned_technician_name}</strong>.
                        </p>
                        <button
                          onClick={() => handleStartWork(selectedWO.id)}
                          className="w-full bg-yellow-500 hover:bg-yellow-600 text-slate-950 text-xs font-black py-2 rounded-lg cursor-pointer transition-all flex justify-center items-center gap-1.5 shadow-3xs"
                        >
                          <Play className="w-3.5 h-3.5 shrink-0" />
                          Mulai Eksekusi Pemeliharaan (In Progress)
                        </button>
                      </div>
                    )}

                    {/* Step 3: In Progress -> Complete Work or Request Spare Part (Technician can trigger) */}
                    {selectedWO.status === 'In Progress' && (
                      <div className="space-y-3 p-3.5 bg-sky-50/50 border border-sky-100 rounded-xl">
                        <span className="text-[11px] font-bold text-sky-850 block">Pekerjaan Sedang Berlangsung</span>
                        
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            onClick={() => handleRequestSparePart(selectedWO.id)}
                            className="bg-orange-500 hover:bg-orange-600 text-slate-950 text-[10.5px] font-black py-2 rounded-lg cursor-pointer transition-all flex justify-center items-center gap-1"
                          >
                            <Settings className="w-3.5 h-3.5" />
                            Butuh Suku Cadang
                          </button>

                          <button
                            onClick={() => setSelectedWOId(selectedWO.id)} // stay focused but toggle completion inputs
                            className="bg-slate-800 text-white hover:bg-slate-900 text-[10.5px] font-black py-2 rounded-lg cursor-pointer transition-all flex justify-center items-center gap-1"
                          >
                            <CheckCircle className="w-3.5 h-3.5" />
                            Selesaikan WO
                          </button>
                        </div>

                        {/* Complete inputs directly inside the workflow bubble */}
                        <div className="border-t pt-3 mt-2 space-y-3.5 font-sans">
                          {/* PARTS ALLOCATION FOR TECHNICIAN IN IN-PROGRESS STAGE */}
                          <div className="bg-slate-100 p-3 rounded-xl border border-slate-200 space-y-2">
                            <div className="flex items-center gap-1.5 border-b pb-1.5 mb-1.5">
                              <Settings className="w-4 h-4 text-indigo-600" />
                              <span className="text-[10px] font-black text-slate-700 uppercase block">Alokasi Suku Cadang (Spare Parts Used)</span>
                            </div>

                            <div className="grid grid-cols-1 gap-2.5">
                              {/* Selection dropdown */}
                              <div>
                                <label className="text-[9.5px] text-slate-500 font-bold block mb-1">Pilih Suku Cadang dari Inventori:</label>
                                <select
                                  value={selectedPartId}
                                  onChange={(e) => setSelectedPartId(e.target.value)}
                                  className="w-full text-xs border border-slate-250 bg-white rounded-lg p-1.5 font-semibold"
                                >
                                  <option value="">-- Pilih Suku Cadang Pabrik --</option>
                                  {sparePartsInventory.map(part => (
                                    <option key={part.id} value={part.id}>
                                      {part.code} - {part.name} (Stok: {part.current_stock} {part.unit_of_measure})
                                    </option>
                                  ))}
                                </select>
                              </div>

                              {selectedPartId && (
                                <div className="p-2 bg-indigo-50/55 border border-indigo-100 rounded-lg text-[10px] space-y-1 text-indigo-950 font-bold animate-in fade-in">
                                  {(() => {
                                    const part = sparePartsInventory.find(p => p.id === selectedPartId);
                                    if (!part) return null;
                                    return (
                                      <>
                                        <div className="flex justify-between">
                                          <span>Kode Part: <strong>{part.code}</strong></span>
                                          <span>Unit: <strong>{part.unit_of_measure}</strong></span>
                                        </div>
                                        <div className="flex justify-between">
                                          <span>Harga Master: <strong>Rp {part.unit_cost.toLocaleString('id-ID')}</strong></span>
                                          <span>Stok Tersedia: <strong className={part.current_stock === 0 ? 'text-red-650 animate-pulse' : 'text-indigo-650'}>{part.current_stock} {part.unit_of_measure}</strong></span>
                                        </div>
                                      </>
                                    );
                                  })()}
                                </div>
                              )}

                              <div className="grid grid-cols-2 gap-2">
                                <div>
                                  <label className="text-[9.5px] text-slate-500 font-bold block mb-1">Jumlah/Qty Digunakan:</label>
                                  <input
                                    type="number"
                                    min={1}
                                    value={partQty}
                                    onChange={(e) => setPartQty(Math.max(1, parseInt(e.target.value) || 1))}
                                    className="w-full text-xs border border-slate-200 bg-white rounded-lg p-1.5 font-mono"
                                  />
                                </div>
                                <div>
                                  <label className="text-[9.5px] text-slate-500 font-bold block mb-1">Catatan Penggunaan:</label>
                                  <input
                                    type="text"
                                    placeholder="Ket. perbaikan"
                                    value={partNotes}
                                    onChange={(e) => setPartNotes(e.target.value)}
                                    className="w-full text-xs border border-slate-200 bg-white rounded-lg p-1.5"
                                  />
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={handleAddSparePartToWO}
                                className="w-full bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] py-1.5 font-black rounded-lg cursor-pointer transition-all flex justify-center items-center gap-1 shadow-3xs"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                Alokasikan Suku Cadang ke WO
                              </button>
                            </div>

                            {/* Usulan Spare Parts list */}
                            {tmpSparePartsUsed.length > 0 && (
                              <div className="mt-2.5 border-t border-slate-200 pt-2 space-y-1.5">
                                <span className="text-[9px] font-black uppercase text-slate-500 block tracking-wider">Suku Cadang Terkait WO ini:</span>
                                {tmpSparePartsUsed.map(item => (
                                  <div key={item.id} className="flex items-center justify-between p-1.5 bg-white border border-slate-150 rounded-lg text-[10px]">
                                    <div className="space-y-0.5">
                                      <div className="font-bold text-slate-800">{item.spare_part_name}</div>
                                      <div className="text-slate-450 text-[9px] font-semibold">
                                        Jumlah: <strong className="text-indigo-650">{item.quantity_used} {item.unit_of_measure}</strong> • {item.notes || 'No Note'}
                                      </div>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveSparePartFromWO(item.id)}
                                      className="text-red-650 hover:bg-red-50 px-2 py-0.5 rounded border border-red-200 cursor-pointer text-xs font-black transition-colors"
                                      title="Hapus"
                                    >
                                      ×
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>

                          <span className="text-[10px] font-bold text-slate-450 uppercase block">Input Laporan Perbaikan Lapangan:</span>
                          <textarea
                            placeholder="Tuliskan tindakan perbaikan, diagnosa kerusakan, atau part pengganti yang disubstitusikan di sini..."
                            value={completionNotes}
                            onChange={(e) => setCompletionNotes(e.target.value)}
                            rows={3}
                            className="w-full text-xs p-2 border border-slate-200 bg-white rounded-lg focus:outline-hidden focus:ring-1 focus:ring-indigo-600 leading-normal font-medium"
                          />
                          
                          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                            <span className="text-[10px] font-bold text-slate-500 uppercase block leading-none font-bold">Unggah Bukti Lapangan / Evidence Photo *</span>
                            {evidencePhoto ? (
                              <div className="relative rounded-lg border overflow-hidden bg-slate-100 mb-1 max-w-full animate-in zoom-in-95">
                                <img src={evidencePhoto} alt="Evidence Preview" className="w-full h-24 object-cover" />
                                <button
                                  type="button"
                                  onClick={() => setEvidencePhoto(null)}
                                  className="absolute top-1.5 right-1.5 bg-red-600 hover:bg-red-700 text-white rounded-full p-1 shadow-md cursor-pointer text-[10px] leading-none font-bold w-5 h-5 flex items-center justify-center"
                                >
                                  ×
                                </button>
                              </div>
                            ) : (
                              <div className="flex gap-2">
                                <label className="flex-1 flex flex-col items-center justify-center py-2.5 border border-dashed border-slate-300 rounded-lg cursor-pointer bg-white hover:bg-slate-50 text-slate-500 text-[10px] font-semibold">
                                  <Plus className="w-4 h-4 mb-0.5 text-slate-450" />
                                  <span>Pilih / Ambil Foto</span>
                                  <input
                                    type="file"
                                    accept="image/*"
                                    onChange={handleEvidenceUpload}
                                    className="hidden"
                                  />
                                </label>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEvidencePhoto("https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=600&q=80");
                                    onAddLog("Menggunakan simulasi foto kamera lapangan: Haas Spindle Spatters", "info");
                                  }}
                                  className="bg-white border text-slate-700 text-[10px] p-2 hover:bg-slate-100 font-bold rounded-lg cursor-pointer transition-colors"
                                >
                                  Simulasi Jepret
                                </button>
                              </div>
                            )}
                          </div>

                          <button
                            onClick={() => handleCompleteWork(selectedWO.id)}
                            className="w-full bg-green-600 hover:bg-green-700 text-white text-xs font-bold py-2 rounded-lg cursor-pointer transition-all flex justify-center items-center gap-1 shadow-3xs"
                          >
                            <CheckCircle className="w-3.5 h-3.5" />
                            Kirim Hasil Pemeliharaan (Complete)
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Step 4: Waiting Spare Part -> Resume Work */}
                    {selectedWO.status === 'Waiting Spare Part' && (
                      <div className="p-3.5 bg-orange-50 border border-orange-200 rounded-xl space-y-2">
                        <span className="text-[11px] font-bold text-orange-900 block flex items-center gap-1">
                          <AlertTriangle className="w-4 h-4 text-orange-600" />
                          Menunggu Ketersediaan Suku Cadang
                        </span>
                        <p className="text-[11.5px] text-slate-600 leading-normal">
                          Gunakan menu <strong>Spare Part Inventory</strong> untuk menambah stok atau jika part telah dialokasikan, klik tombol di bawah untuk melanjutkan pekerjaan.
                        </p>
                        <button
                          onClick={() => handleResumeWork(selectedWO.id)}
                          className="w-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold py-2 rounded-lg cursor-pointer transition-all flex justify-center items-center gap-1.5"
                        >
                          <Play className="w-3.5 h-3.5" />
                          Part Tersedia, Lanjutkan Pemeliharaan
                        </button>
                      </div>
                    )}

                    {/* Step 5: Completed -> Close Work Order (Supervisor only) */}
                    {selectedWO.status === 'Completed' && (
                      <div className="p-3.5 bg-green-50 border border-green-200 rounded-xl space-y-3">
                        <span className="text-[11px] font-bold text-green-950 block">Verifikasi & Tutup Work Order (Supervisor Atasan)</span>
                        <p className="text-[11px] text-slate-600 leading-normal">
                          Perbaikan telah rampung dilakukan teknisi. Penutupan Work Order akan mengunci dokumentasi ini, membebankan biaya perbaikan ke laporan, dan memotong stok inventori secara teratur.
                        </p>

                        {!isAdminOrSupervisor ? (
                          <div className="p-2.5 bg-amber-50 text-amber-900 rounded-lg text-[10.5px] border border-amber-100">
                            Hanya akun <strong>Supervisor</strong> atau <strong>Admin</strong> yang berhak melakukan peninjauan akhir dan menutup Work Order ini.
                          </div>
                        ) : (
                          <div className="space-y-4 border-t border-green-200/50 pt-3">
                            {/* DYNAMIC ADDITIONAL COSTS FOR SUPERVISOR */}
                            <div className="bg-slate-100 p-3 rounded-xl border border-slate-200 space-y-2">
                              <div className="flex items-center gap-1.5 border-b pb-1.5">
                                <Plus className="w-4 h-4 text-indigo-600" />
                                <span className="text-[10px] font-black text-slate-700 uppercase block">Tambahan Biaya Operasional (Non-Inventory Costs)</span>
                              </div>

                              <div className="grid grid-cols-1 gap-2 text-xs">
                                <div>
                                  <label className="text-[9.5px] text-slate-500 font-bold block mb-1">Pilih Kategori Biaya Tambahan:</label>
                                  <select
                                    value={addCostCategory}
                                    onChange={(e) => setAddCostCategory(e.target.value as any)}
                                    className="w-full text-xs border border-slate-205 bg-white rounded-lg p-1.5 font-medium"
                                  >
                                    <option value="Labor">Labor (Tenaga Kerja)</option>
                                    <option value="Overtime">Overtime (Lembur Lapangan)</option>
                                    <option value="External Contractor">External Contractor (Mitra Luar)</option>
                                    <option value="Transportation">Transportation (Logistik)</option>
                                    <option value="Miscellaneous">Miscellaneous (Lain-lain)</option>
                                  </select>
                                </div>

                                <div className="grid grid-cols-2 gap-2">
                                  <div>
                                    <label className="text-[9.5px] text-slate-500 font-bold block mb-1">Keterangan Biaya:</label>
                                    <input
                                      type="text"
                                      placeholder="Sewa Crane, Upah Khusus dll"
                                      value={addCostDesc}
                                      onChange={(e) => setAddCostDesc(e.target.value)}
                                      className="w-full text-xs border border-slate-200 bg-white rounded-lg p-1.5"
                                    />
                                  </div>
                                  <div>
                                    <label className="text-[9.5px] text-slate-500 font-bold block mb-1">Nilai Biaya (Rp):</label>
                                    <input
                                      type="number"
                                      placeholder="500000"
                                      value={addCostAmount}
                                      onChange={(e) => setAddCostAmount(e.target.value)}
                                      className="w-full text-xs border border-slate-200 bg-white rounded-lg p-1.5 font-mono"
                                    />
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  onClick={handleAddAdditionalCost}
                                  className="w-full bg-slate-800 hover:bg-slate-905 text-white text-[10px] py-1.5 font-black rounded-lg cursor-pointer transition-all flex justify-center items-center gap-1 shadow-3xs"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  Tambahkan Beban Biaya Tambahan
                                </button>
                              </div>

                              {/* Additional costs list */}
                              {tmpAdditionalCosts.length > 0 && (
                                <div className="mt-2 border-t border-slate-200 pt-2 space-y-1">
                                  <span className="text-[9px] font-black uppercase text-slate-500 block tracking-wider">Daftar Beban Tambahan Saat Ini:</span>
                                  {tmpAdditionalCosts.map(ac => (
                                    <div key={ac.id} className="flex justify-between items-center bg-white p-1.5 border border-slate-150 rounded-lg text-[10px]">
                                      <div className="space-y-0.5">
                                        <div className="font-bold text-slate-800 truncate max-w-[130px]">{ac.category}</div>
                                        <div className="text-slate-400 text-[9px] truncate max-w-[130px]">{ac.description}</div>
                                      </div>
                                      <div className="flex items-center gap-1">
                                        <span className="font-mono text-slate-800 font-black">
                                          Rp {ac.amount.toLocaleString('id-ID')}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => handleRemoveAdditionalCost(ac.id)}
                                          className="text-red-500 border border-red-200 px-1.5 py-0.2 rounded hover:bg-rose-50 font-black cursor-pointer text-xs"
                                        >
                                          ×
                                        </button>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>

                            {/* CALCULATED COST GRAND SUMMARY */}
                            <div className="bg-gradient-to-br from-indigo-950 to-slate-950 p-3.5 rounded-xl text-white font-sans space-y-2 shadow-md border border-indigo-900">
                              <span className="text-[9px] uppercase font-mono text-indigo-300 block font-black tracking-widest">Kalkulasi Mandiri Finansial (Financial Balance)</span>
                              <div className="text-[10.5px] space-y-1 pt-0.5 opacity-90 font-bold">
                                <div className="flex justify-between">
                                  <span>Jumlah Biaya Suku Cadang:</span>
                                  <span className="font-mono text-slate-200">Rp {calculatedTotals.sparePartCost.toLocaleString('id-ID')}</span>
                                </div>
                                <div className="flex justify-between">
                                  <span>Jumlah Biaya Tambahan:</span>
                                  <span className="font-mono text-slate-200">Rp {calculatedTotals.additionalCostTotal.toLocaleString('id-ID')}</span>
                                </div>
                              </div>
                              <div className="flex justify-between border-t border-indigo-800/80 pt-2 text-[12px] font-black text-emerald-400">
                                <span>Grand Total Pemeliharaan WO:</span>
                                <span className="font-mono">Rp {calculatedTotals.grandTotal.toLocaleString('id-ID')}</span>
                              </div>
                            </div>

                            <button
                              onClick={() => handleCloseWorkOrder(selectedWO.id)}
                              className="w-full bg-green-600 hover:bg-green-700 text-white text-xs font-bold py-2 rounded-lg cursor-pointer transition-all flex justify-center items-center gap-1.5 shadow-3xs"
                            >
                              <Archive className="w-3.5 h-3.5" />
                              Verifikasi & Tutup Work Order (Closed)
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Cancellation & Deletion Section */}
                    <div className="space-y-3 pt-3 border-t">
                      {/* Cancel Action */}
                      {!['Closed', 'Cancelled'].includes(selectedWO.status) && (
                        <div className="space-y-2">
                          {!isCancelling ? (
                            <button
                              onClick={() => {
                                setIsCancelling(true);
                                setCancelReason('');
                              }}
                              className="w-full border border-rose-200 hover:bg-rose-50 text-rose-700 text-xs font-bold py-1.5 rounded-lg cursor-pointer transition-all flex justify-center items-center gap-1.5"
                            >
                              <X className="w-3.5 h-3.5" />
                              Batalkan Work Order (Cancel)
                            </button>
                          ) : (
                            <div className="p-3 bg-rose-50/50 border border-rose-100 rounded-xl space-y-2">
                              <span className="text-[10px] font-black text-rose-800 uppercase tracking-wider block">Formulir Pembatalan Work Order</span>
                              <textarea
                                value={cancelReason}
                                onChange={(e) => setCancelReason(e.target.value)}
                                placeholder="Tuliskan alasan pembatalan secara detail di sini..."
                                className="w-full p-2 border border-slate-200 rounded-lg text-xs bg-white focus:outline-hidden focus:ring-1 focus:ring-rose-500 focus:border-rose-500"
                                rows={2.5}
                              />
                              <div className="flex gap-2">
                                <button
                                  onClick={() => {
                                    if (!cancelReason.trim()) {
                                      alert('Alasan pembatalan wajib diisi!');
                                      return;
                                    }
                                    handleCancelWorkOrder(selectedWO.id, cancelReason);
                                  }}
                                  className="flex-1 bg-rose-600 hover:bg-rose-700 text-white font-bold text-[11px] py-1.5 rounded-lg cursor-pointer"
                                >
                                  Submit Pembatalan
                                </button>
                                <button
                                  onClick={() => setIsCancelling(false)}
                                  className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold text-[11px] py-1.5 rounded-lg cursor-pointer"
                                >
                                  Batal
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Delete Action (Available for permitted roles) */}
                      {(currentUser.role === 'Admin' || selectedWO.status === 'Open') && (
                        <div className="space-y-2">
                          {deleteConfirmWOId !== selectedWO.id ? (
                            <button
                              onClick={() => {
                                setDeleteConfirmWOId(selectedWO.id);
                                setDeleteError(getDeleteWOError(selectedWO));
                              }}
                              className="w-full border border-amber-200 hover:bg-amber-50 text-amber-700 text-xs font-bold py-1.5 rounded-lg cursor-pointer transition-all flex justify-center items-center gap-1.5"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Hapus Work Order Permanen (Delete)
                            </button>
                          ) : (
                            <div className="p-3 bg-amber-50/70 border border-amber-100 rounded-xl space-y-2">
                              <span className="text-[10px] font-black text-amber-800 uppercase tracking-wider block">⚠️ Konfirmasi Penghapusan Permanen</span>
                              
                              {deleteError ? (
                                <div className="p-2 bg-red-50 border border-red-100 text-red-800 rounded-lg text-[10.5px] font-medium">
                                  <p className="font-bold">Dokumen Tidak Bisa Dihapus:</p>
                                  <p className="mt-0.5">{deleteError}</p>
                                  {deleteError.includes("inventory transactions already exist") && (
                                    <p className="text-[9.5px] text-red-600 font-bold mt-1">
                                      Disarankan melakukan "Pembatalan (Cancel)" daripada penghapusan dokumen.
                                    </p>
                                  )}
                                </div>
                              ) : (
                                <p className="text-[10.5px] text-amber-900 leading-relaxed font-medium">
                                  Apakah Anda yakin ingin menghapus Work Order <strong>{selectedWO.wo_number}</strong> ini secara permanen dari sistem database? Tindakan ini tidak bisa dibatalkan.
                                </p>
                              )}

                              <div className="flex gap-2 pt-1">
                                {!deleteError && (
                                  <button
                                    onClick={() => {
                                      handleDeleteWorkOrder(selectedWO.id);
                                      setDeleteConfirmWOId(null);
                                    }}
                                    className="flex-1 bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px] py-1.5 rounded-lg cursor-pointer"
                                  >
                                    Ya, Hapus Permanen
                                  </button>
                                )}
                                <button
                                  onClick={() => setDeleteConfirmWOId(null)}
                                  className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold text-[11px] py-1.5 rounded-lg cursor-pointer"
                                >
                                  {deleteError ? 'Tutup' : 'Batal'}
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Closed or Cancelled static confirmation */}
                    {['Closed', 'Cancelled'].includes(selectedWO.status) && (
                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-center text-slate-500 text-xs font-semibold">
                        {selectedWO.status === 'Closed' ? '✅ Work Order ini telah selesai dan dikunci secara permanen.' : '❌ Work Order ini telah dibatalkan.'}
                      </div>
                    )}

                  </div>

                </div>
              </motion.div>
            ) : (
              <div className="bg-white border rounded-2xl p-6 text-center text-slate-400 space-y-2 shadow-3xs">
                <Wrench className="w-10 h-10 mx-auto text-slate-300" />
                <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">Silakan Pilih Work Order</h4>
                <p className="text-[11px] leading-relaxed select-none">
                  Klik entri dalam daftar antrian di sebelah kiri untuk melihat deskripsi keluhan, riwayat delegasi, dan melakukan pembaruan alur kerja secara aktual.
                </p>
              </div>
            )}
          </AnimatePresence>
        </div>

      </div>

      {/* 5. FLOATING MODAL FOR CREATE WORK ORDER */}
      <AnimatePresence>
        {isCreateModalOpen && (
          <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4 backdrop-blur-2xs">
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 15 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 15 }}
              transition={{ duration: 0.25, ease: "easeOut" }}
              className="bg-white rounded-2xl w-[85%] max-w-[1500px] h-[90vh] max-h-[90vh] flex flex-col shadow-2xl overflow-hidden border border-slate-200"
            >
              {/* FIXED DIALOG HEADER */}
              <div className="p-4 border-b border-slate-150 bg-slate-50/80 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-3">
                  <div className="bg-indigo-50 p-2 rounded-xl border border-indigo-100">
                    <Wrench className="w-5 h-5 text-indigo-600" />
                  </div>
                  <div>
                    <h3 className="text-xs font-black text-slate-900 uppercase tracking-widest leading-tight">Create Work Order</h3>
                    <p className="text-[10px] text-slate-450 font-mono">Enterprise CMMS System • Control Tower</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => resetCreateForm()}
                  className="p-1.5 hover:bg-slate-200/60 text-slate-400 hover:text-slate-600 rounded-lg transition-colors cursor-pointer"
                  title="Close Dialog"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* FLEX FORM CONTAINER */}
              <form onSubmit={handleCreateWorkOrder} className="flex-1 flex flex-col overflow-hidden">
                
                {/* SCROLLABLE FORM BODY */}
                <div className="flex-1 overflow-y-auto p-6 space-y-6 bg-slate-50/30">
                  
                  {/* Two-Column Responsive Grid */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    
                    {/* LEFT COLUMN */}
                    <div className="space-y-6">
                      
                      {/* SECTION 1: EQUIPMENT SELECTION */}
                      <div className="border border-slate-150 rounded-2xl bg-white overflow-hidden shadow-xs">
                        <button
                          type="button"
                          onClick={() => toggleSection('equipment')}
                          className="w-full flex items-center justify-between p-4 bg-slate-50/50 hover:bg-slate-50 transition-colors text-left border-b border-slate-100"
                        >
                          <div className="flex items-center gap-3">
                            <div className="bg-indigo-50 p-1.5 rounded-lg">
                              <Database className="w-4 h-4 text-indigo-600" />
                            </div>
                            <div>
                              <h4 className="text-xs font-black text-slate-800 uppercase tracking-wider">Equipment Selection</h4>
                              <p className="text-[10px] text-slate-400 font-medium">Identify target machine using QR or manual search</p>
                            </div>
                          </div>
                          <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform duration-300 ${expandedSections.equipment ? 'rotate-180' : ''}`} />
                        </button>
                        
                        {expandedSections.equipment && (
                          <div className="p-4 space-y-4">
                            <div>
                              <label id="wo-equipment-label" className="text-[11px] font-bold text-slate-600 block mb-1.5">Pilih Mesin Produksi / Equipment *</label>
                              
                              {/* Selection Modes */}
                              <div className="grid grid-cols-2 gap-2 mb-3">
                                <button
                                  type="button"
                                  id="wo-btn-mode-qr"
                                  onClick={() => {
                                    setWoSelectionMode('qr');
                                    setIsScanningWorkOrder(true);
                                    setWoScannerError(null);
                                  }}
                                  className={`flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-xl border transition-all text-xs font-bold cursor-pointer ${
                                    woSelectionMode === 'qr'
                                      ? 'bg-indigo-600 border-indigo-600 text-white shadow-xs'
                                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                                  }`}
                                >
                                  <Camera className="w-3.5 h-3.5" />
                                  Scan QR Machine
                                </button>
                                <button
                                  type="button"
                                  id="wo-btn-mode-manual"
                                  onClick={() => {
                                    setWoSelectionMode('manual');
                                    setIsScanningWorkOrder(false);
                                  }}
                                  className={`flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-xl border transition-all text-xs font-bold cursor-pointer ${
                                    woSelectionMode === 'manual'
                                      ? 'bg-indigo-600 border-indigo-600 text-white shadow-xs'
                                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                                  }`}
                                >
                                  <FileText className="w-3.5 h-3.5" />
                                  Select Manually
                                </button>
                              </div>

                              {/* QR SCAN WORKFLOW SECTION */}
                              {woSelectionMode === 'qr' && (
                                <div className="space-y-2 border border-slate-100 rounded-2xl p-3 bg-slate-50/50">
                                  {!isScanningWorkOrder ? (
                                    <div className="text-center py-4 space-y-2.5">
                                      <p className="text-[10.5px] text-slate-500 font-semibold">QR Scanner is inactive or finished.</p>
                                      <button
                                        type="button"
                                        id="wo-btn-start-scanning"
                                        onClick={() => {
                                          setIsScanningWorkOrder(true);
                                          setWoScannerError(null);
                                        }}
                                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white rounded-lg text-xs font-bold transition-all shadow-xs cursor-pointer"
                                      >
                                        <Camera className="w-3.5 h-3.5" />
                                        Start Scanning QR Machine
                                      </button>
                                    </div>
                                  ) : (
                                    <div className="space-y-3">
                                      {/* Live Camera Feed Container */}
                                      <div className="relative aspect-video rounded-xl overflow-hidden bg-slate-900 border border-slate-800 flex flex-col items-center justify-center text-white p-4">
                                        <div id="wo-qr-reader-element" className="absolute inset-0 w-full h-full object-cover" />

                                        {woIsCameraLoading && (
                                          <div className="absolute inset-0 bg-slate-950 flex flex-col items-center justify-center gap-3 animate-pulse">
                                            <RefreshCw className="w-5 h-5 text-indigo-400 animate-spin" />
                                            <span className="text-[9px] text-slate-400 font-bold font-mono tracking-wider">INITIALIZING CAMERA TRACK...</span>
                                          </div>
                                        )}

                                        {!woIsCameraLoading && (
                                          <div className="absolute inset-0 pointer-events-none border-2 border-dashed border-indigo-500/40 m-6 rounded-lg flex items-center justify-center">
                                            <div className="absolute top-2 left-2 w-4 h-4 border-t-2 border-l-2 border-indigo-400" />
                                            <div className="absolute top-2 right-2 w-4 h-4 border-t-2 border-r-2 border-indigo-400" />
                                            <div className="absolute bottom-2 left-2 w-4 h-4 border-b-2 border-l-2 border-indigo-400" />
                                            <div className="absolute bottom-2 right-2 w-4 h-4 border-b-2 border-r-2 border-indigo-400" />
                                            <div className="text-[9px] text-indigo-300 font-bold bg-slate-950/85 px-2 py-0.5 rounded-full font-mono uppercase tracking-widest animate-pulse">
                                              Live Scan Area
                                            </div>
                                          </div>
                                        )}
                                      </div>

                                      {/* Scanner Helpers */}
                                      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-100/85 p-2 rounded-xl text-xs">
                                        <div className="flex items-center gap-1.5 min-w-[130px] flex-1">
                                          <span className="text-[10px] text-slate-500 font-bold shrink-0">Camera:</span>
                                          {woCameras.length === 0 ? (
                                            <span className="text-[9px] text-slate-450 font-medium">Detecting lenses...</span>
                                          ) : (
                                            <select
                                              id="wo-camera-selector"
                                              value={woSelectedCameraId}
                                              onChange={(e) => setWoSelectedCameraId(e.target.value)}
                                              className="bg-transparent text-[10px] font-bold text-slate-700 outline-hidden max-w-[180px] truncate"
                                            >
                                              {woCameras.map(c => (
                                                <option key={c.id} value={c.id}>{c.label}</option>
                                              ))}
                                            </select>
                                          )}
                                        </div>

                                        <div className="flex items-center gap-1.5">
                                          {woFlashlightSupported && (
                                            <button
                                              type="button"
                                              id="wo-torch-button"
                                              onClick={toggleWoFlashlight}
                                              className={`p-1.5 rounded-lg active:scale-90 transition-all ${
                                                woIsFlashlightOn 
                                                  ? "bg-amber-100 text-amber-600 border border-amber-300" 
                                                  : "bg-slate-200 text-slate-600 hover:bg-slate-300"
                                              }`}
                                              title="Toggle Torch"
                                            >
                                              {woIsFlashlightOn ? <Zap className="w-3.5 h-3.5" /> : <ZapOff className="w-3.5 h-3.5" />}
                                            </button>
                                          )}

                                          <button
                                            type="button"
                                            id="wo-stop-scanner-button"
                                            onClick={() => setIsScanningWorkOrder(false)}
                                            className="px-2.5 py-1 bg-slate-200 hover:bg-slate-300 rounded-lg text-[9px] font-bold text-slate-750 transition"
                                          >
                                            Close Scanner
                                          </button>
                                        </div>
                                      </div>

                                      {/* Scanner Error Notice */}
                                      {woScannerError && (
                                        <div className="bg-amber-500/10 border border-amber-500/20 p-2.5 rounded-xl text-center text-amber-600 text-[10px] font-semibold flex flex-col items-center justify-center gap-1.5">
                                          <span>⚠️ {woScannerError}</span>
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setWoSelectionMode('manual');
                                              setIsScanningWorkOrder(false);
                                            }}
                                            className="underline font-sans font-black text-indigo-700 text-[10px] cursor-pointer"
                                          >
                                            Select Manually Instead
                                          </button>
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </div>
                              )}

                              {/* MANUAL SEARCH DROPDOWN SECTION */}
                              {woSelectionMode === 'manual' && (
                                <div className="space-y-2 border border-slate-100 rounded-2xl p-3 bg-slate-50/50">
                                  <div className="relative">
                                    <Search className="absolute left-2.5 top-2.5 w-3.5 h-3.5 text-slate-400" />
                                    <input
                                      type="text"
                                      id="wo-search-input"
                                      placeholder="Search Code, Name, or Area..."
                                      value={woSearchTerm}
                                      onChange={(e) => setWoSearchTerm(e.target.value)}
                                      className="w-full text-xs pl-8 pr-8 py-2 border border-slate-200 rounded-lg bg-white focus:outline-hidden focus:ring-1 focus:ring-indigo-600 font-medium"
                                    />
                                    {woSearchTerm && (
                                      <button
                                        type="button"
                                        onClick={() => setWoSearchTerm('')}
                                        className="absolute right-2 top-2 p-1 text-slate-400 hover:text-slate-600"
                                      >
                                        <X className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>

                                  <div className="max-h-36 overflow-y-auto border border-slate-150 rounded-xl bg-white divide-y divide-slate-100">
                                    {(() => {
                                      const query = woSearchTerm.toLowerCase().trim();
                                      const matches = equipment.filter(e => 
                                        e.equipment_code.toLowerCase().includes(query) ||
                                        e.name.toLowerCase().includes(query) ||
                                        e.area.toLowerCase().includes(query)
                                      );

                                      if (matches.length === 0) {
                                        return (
                                          <div className="p-3 text-center text-[10.5px] text-slate-400 font-medium">
                                            No matching machinery found.
                                          </div>
                                        );
                                      }

                                      return matches.map(e => {
                                        const isCurrentlySelected = e.id === newEquipmentId;
                                        return (
                                          <button
                                            key={e.id}
                                            type="button"
                                            onClick={() => {
                                              setNewEquipmentId(e.id);
                                              setWoSearchTerm('');
                                            }}
                                            className={`w-full text-left p-2.5 transition flex items-center justify-between text-xs cursor-pointer ${
                                              isCurrentlySelected 
                                                ? 'bg-indigo-50/65 text-indigo-700 font-semibold' 
                                                : 'hover:bg-slate-50 text-slate-700'
                                            }`}
                                          >
                                            <div className="space-y-0.5 max-w-[85%]">
                                              <div className="flex items-center gap-1.5">
                                                <span className="font-mono font-extrabold text-indigo-600 text-[10.5px] block">{e.equipment_code}</span>
                                                <span className={`text-[8.5px] px-1.5 py-0.2 rounded border uppercase font-bold ${
                                                  e.status === 'Running' 
                                                    ? 'bg-emerald-50 text-emerald-600 border-emerald-100' 
                                                    : e.status === 'Standby'
                                                    ? 'bg-amber-50 text-amber-600 border-amber-150'
                                                    : 'bg-red-50 text-red-600 border-red-100'
                                                }`}>
                                                  {e.status}
                                                </span>
                                              </div>
                                              <div className="truncate text-[11px] font-bold text-slate-800">{e.name}</div>
                                              <div className="text-[9.5px] text-slate-500 font-medium truncate flex items-center gap-0.5">
                                                <MapPin className="w-2.5 h-2.5 text-slate-400" /> {e.area}
                                              </div>
                                            </div>
                                            {isCurrentlySelected && <Check className="w-4 h-4 text-indigo-600 stroke-[3]" />}
                                          </button>
                                        );
                                      });
                                    })()}
                                  </div>
                                </div>
                              )}
                            </div>

                            {/* COMPACT SINGLE-ROW EQUIPMENT CARD */}
                            {(() => {
                              const selected = equipment.find(e => e.id === newEquipmentId);
                              if (!selected) {
                                return (
                                  <div className="text-center p-2.5 border border-dashed border-amber-200 bg-amber-50/20 text-amber-800 text-[10.5px] font-bold rounded-xl animate-pulse">
                                    ⚠️ No equipment selected yet. Use QR scanner or search manually.
                                  </div>
                                );
                              }

                              return (
                                <div className="p-3 bg-indigo-50/40 border border-indigo-150 rounded-xl flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 animate-in fade-in duration-200">
                                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-sans min-w-0">
                                    <div className="shrink-0">
                                      <span className="text-[9px] text-slate-400 font-extrabold uppercase tracking-wider block">Code</span>
                                      <span className="font-mono font-black text-indigo-700 text-xs">{selected.equipment_code}</span>
                                    </div>
                                    <div className="min-w-[120px] max-w-[180px] truncate">
                                      <span className="text-[9px] text-slate-400 font-extrabold uppercase tracking-wider block">Machine Name</span>
                                      <span className="font-extrabold text-slate-800 text-xs block truncate" title={selected.name}>{selected.name}</span>
                                    </div>
                                    <div>
                                      <span className="text-[9px] text-slate-400 font-extrabold uppercase tracking-wider block">Department</span>
                                      <span className="font-semibold text-slate-700 text-[11px] block">{selected.department || 'Production'}</span>
                                    </div>
                                    <div className="min-w-[80px] truncate">
                                      <span className="text-[9px] text-slate-400 font-extrabold uppercase tracking-wider block">Location</span>
                                      <span className="font-semibold text-slate-700 text-[11px] flex items-center gap-0.5 truncate" title={selected.area}>
                                        <MapPin className="w-3 h-3 text-slate-400 shrink-0" /> {selected.area}
                                      </span>
                                    </div>
                                  </div>
                                  
                                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                                    <span className={`inline-flex px-2 py-0.5 border rounded-full text-[9px] font-black items-center gap-1 ${
                                      selected.status === 'Running' 
                                        ? 'bg-emerald-50 text-emerald-700 border-emerald-100' 
                                        : selected.status === 'Standby'
                                        ? 'bg-amber-50 text-amber-700 border-amber-200'
                                        : 'bg-red-50 text-red-700 border-red-200'
                                    }`}>
                                      <span className={`w-1 h-1 rounded-full ${selected.status === 'Running' ? 'bg-emerald-500' : selected.status === 'Standby' ? 'bg-amber-500' : 'bg-red-500'}`} />
                                      {selected.status}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => setNewEquipmentId('')}
                                      className="p-1 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                                      title="Clear Selection"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                              );
                            })()}
                          </div>
                        )}
                      </div>

                      {/* SECTION 2: BASIC & WORK INFORMATION */}
                      <div className="border border-slate-150 rounded-2xl bg-white overflow-hidden shadow-xs">
                        <button
                          type="button"
                          onClick={() => toggleSection('basic')}
                          className="w-full flex items-center justify-between p-4 bg-slate-50/50 hover:bg-slate-50 transition-colors text-left border-b border-slate-100"
                        >
                          <div className="flex items-center gap-3">
                            <div className="bg-indigo-50 p-1.5 rounded-lg">
                              <FileText className="w-4 h-4 text-indigo-600" />
                            </div>
                            <div>
                              <h4 className="text-xs font-black text-slate-800 uppercase tracking-wider">Basic & Work Information</h4>
                              <p className="text-[10px] text-slate-400 font-medium">Standard classifications, reporter, and department</p>
                            </div>
                          </div>
                          <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform duration-300 ${expandedSections.basic ? 'rotate-180' : ''}`} />
                        </button>
                        
                        {expandedSections.basic && (
                          <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                            {/* Reporter */}
                            <div>
                              <label className="text-[11px] font-bold text-slate-600 block mb-1">Reporter / Operator *</label>
                              <div className="relative">
                                <User className="absolute left-2.5 top-2.5 w-3.5 h-3.5 text-slate-400" />
                                <input
                                  type="text"
                                  value={newRequester}
                                  onChange={(e) => setNewRequester(e.target.value)}
                                  className="w-full text-xs pl-8 pr-3 py-2 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-indigo-600 font-bold text-slate-850 bg-white"
                                  required
                                />
                              </div>
                            </div>

                            {/* Priority */}
                            <div>
                              <label className="text-[11px] font-bold text-slate-600 block mb-1">Priority Level</label>
                              <select
                                value={newPriority}
                                onChange={(e) => setNewPriority(e.target.value as any)}
                                className={`w-full text-xs border border-slate-200 rounded-lg p-2 bg-white focus:outline-hidden focus:ring-1 focus:ring-indigo-600 font-bold ${
                                  newPriority === 'Critical' ? 'text-red-600 bg-red-50/20' : newPriority === 'High' ? 'text-amber-600' : 'text-slate-800'
                                }`}
                              >
                                <option value="Low">Low</option>
                                <option value="Medium">Medium</option>
                                <option value="High">High</option>
                                <option value="Critical">Critical</option>
                              </select>
                            </div>

                            {/* Maintenance Type */}
                            <div>
                              <label className="text-[11px] font-bold text-slate-600 block mb-1">Maintenance Type *</label>
                              <select
                                value={newMaintenanceType}
                                onChange={(e) => {
                                  const val = e.target.value as any;
                                  setNewMaintenanceType(val);
                                  if (val === 'Preventive') {
                                    setNewWorkCategory('Scheduled');
                                  } else if (val === 'Breakdown') {
                                    setNewWorkCategory('Unscheduled');
                                  }
                                }}
                                className="w-full text-xs border border-slate-200 rounded-lg p-2 bg-white focus:outline-hidden focus:ring-1 focus:ring-indigo-600 font-semibold text-slate-800"
                              >
                                <option value="Breakdown">Breakdown (Emergency stop)</option>
                                <option value="Preventive">Preventive (Planned routine)</option>
                                <option value="Corrective">Corrective (Repair abnormal)</option>
                                <option value="Predictive">Predictive (Condition-based)</option>
                              </select>
                            </div>

                            {/* Work Category */}
                            <div>
                              <label className="text-[11px] font-bold text-slate-600 block mb-1">Work Category *</label>
                              <select
                                value={newWorkCategory}
                                onChange={(e) => setNewWorkCategory(e.target.value as any)}
                                className="w-full text-xs border border-slate-200 rounded-lg p-2 bg-white focus:outline-hidden focus:ring-1 focus:ring-indigo-600 font-semibold text-slate-800"
                              >
                                <option value="Scheduled">Scheduled (Planned)</option>
                                <option value="Unscheduled">Unscheduled (Unplanned)</option>
                              </select>
                            </div>

                            {/* Department */}
                            <div>
                              <label className="text-[11px] font-bold text-slate-600 block mb-1">Department</label>
                              <input
                                type="text"
                                value={(equipment.find(e => e.id === newEquipmentId)?.department) || newDepartment || 'Production'}
                                onChange={(e) => setNewDepartment(e.target.value)}
                                className="w-full text-xs border border-slate-200 rounded-lg p-2 bg-slate-50 font-semibold text-slate-700"
                                placeholder="e.g. Utility, Production"
                                readOnly={!!newEquipmentId}
                              />
                            </div>

                            {/* Area */}
                            <div>
                              <label className="text-[11px] font-bold text-slate-600 block mb-1">Area / Location</label>
                              <div className="relative">
                                <MapPin className="absolute left-2.5 top-2.5 w-3.5 h-3.5 text-slate-400" />
                                <input
                                  type="text"
                                  value={(equipment.find(e => e.id === newEquipmentId)?.area) || newArea || 'Area Produksi'}
                                  onChange={(e) => setNewArea(e.target.value)}
                                  className="w-full text-xs pl-8 pr-3 py-2 border border-slate-200 rounded-lg bg-slate-50 font-semibold text-slate-700"
                                  placeholder="e.g. Line B"
                                  readOnly={!!newEquipmentId}
                                />
                              </div>
                            </div>
                          </div>
                        )}
                      </div>

                    </div>
                    
                    {/* RIGHT COLUMN */}
                    <div className="space-y-6">
                      
                      {/* SECTION 3: PROBLEM DESCRIPTION & ATTACHMENTS */}
                      <div className="border border-slate-150 rounded-2xl bg-white overflow-hidden shadow-xs">
                        <button
                          type="button"
                          onClick={() => toggleSection('problem')}
                          className="w-full flex items-center justify-between p-4 bg-slate-50/50 hover:bg-slate-50 transition-colors text-left border-b border-slate-100"
                        >
                          <div className="flex items-center gap-3">
                            <div className="bg-indigo-50 p-1.5 rounded-lg">
                              <AlertTriangle className="w-4 h-4 text-indigo-600" />
                            </div>
                            <div>
                              <h4 className="text-xs font-black text-slate-800 uppercase tracking-wider">Problem Description & Media</h4>
                              <p className="text-[10px] text-slate-400 font-medium">Text logs, photos, and voice note guidelines</p>
                            </div>
                          </div>
                          <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform duration-300 ${expandedSections.problem ? 'rotate-180' : ''}`} />
                        </button>
                        
                        {expandedSections.problem && (
                          <div className="p-4 space-y-4">
                            {/* Problem Desc */}
                            <div>
                              <label className="text-[11px] font-bold text-slate-600 block mb-1">Deskripsi Masalah / Troubleshooting *</label>
                              <textarea
                                rows={3}
                                placeholder="Contoh: Bunyi derit abnormal di rotor sebelah utama Haas, motor bergetar kencang, silakan cek ball bearing poros tengah."
                                value={newProblemDesc}
                                onChange={(e) => setNewProblemDesc(e.target.value)}
                                className="w-full text-xs p-2.5 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-indigo-600 leading-relaxed font-sans bg-white"
                                required
                              />
                            </div>

                            {/* Media Attachments */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                              {/* Photo Attachment */}
                              <div className="space-y-1.5">
                                <label className="text-[11px] font-bold text-slate-600 block">Photo Attachment</label>
                                {newAttachment ? (
                                  <div className="relative rounded-xl border border-slate-200 overflow-hidden bg-slate-100 max-w-xs shadow-3xs group">
                                    <img src={newAttachment} alt="Attachment" className="w-full h-20 object-cover" referrerPolicy="no-referrer" />
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setNewAttachment(null);
                                        onAddLog(`Lampiran foto dihapus.`, 'info');
                                      }}
                                      className="absolute top-1 right-1 bg-red-600 hover:bg-red-700 text-white rounded-full w-5 h-5 flex items-center justify-center cursor-pointer text-xs font-black shadow-md"
                                    >
                                      ×
                                    </button>
                                  </div>
                                ) : (
                                  <div className="flex gap-2">
                                    <label className="flex-1 flex flex-col items-center justify-center py-3 border border-dashed border-slate-300 rounded-xl cursor-pointer bg-slate-50 hover:bg-slate-100 text-slate-500 text-[10px] font-bold transition-colors">
                                      <Camera className="w-4 h-4 mb-1 text-slate-400" />
                                      <span>Upload Image</span>
                                      <input
                                        type="file"
                                        accept="image/*"
                                        onChange={(e) => {
                                          const file = e.target.files?.[0];
                                          if (file) {
                                            const r = new FileReader();
                                            r.onloadend = () => {
                                              if (typeof r.result === 'string') {
                                                setNewAttachment(r.result);
                                                onAddLog(`Berhasil melampirkan file!`, 'success');
                                              }
                                            };
                                            r.readAsDataURL(file);
                                          }
                                        }}
                                        className="hidden"
                                      />
                                    </label>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setNewAttachment("https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=600&q=80");
                                        onAddLog(`Simulasi foto mesin dilampirkan.`, 'info');
                                      }}
                                      className="bg-white border border-slate-200 text-slate-600 text-[10px] px-2.5 py-1 hover:bg-slate-50 font-bold rounded-xl cursor-pointer transition-colors shrink-0 self-center"
                                    >
                                      Mock Photo
                                    </button>
                                  </div>
                                )}
                              </div>

                              {/* Voice memo */}
                              <div className="space-y-1.5">
                                <label className="text-[11px] font-bold text-slate-600 block">Voice Note Memo</label>
                                <div className="p-2 border border-slate-200 rounded-xl bg-slate-50/50 flex flex-col justify-center items-center h-[72px] text-center gap-1">
                                  {isRecordingVoice ? (
                                    <div className="flex items-center gap-1 text-rose-600 animate-pulse">
                                      <span className="w-2 h-2 rounded-full bg-rose-600 shrink-0" />
                                      <span className="font-mono text-[10px] font-bold">Recording... {voiceDuration}s</span>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setIsRecordingVoice(false);
                                          setNewVoiceAttachment("VoiceMemo_HAAS_Rotor.wav");
                                          onAddLog("Voice memo captured!", "success");
                                        }}
                                        className="text-[8px] bg-rose-600 text-white px-1.5 py-0.5 rounded-lg font-bold hover:bg-rose-700 cursor-pointer ml-1"
                                      >
                                        Stop
                                      </button>
                                    </div>
                                  ) : newVoiceAttachment ? (
                                    <div className="flex items-center justify-between w-full bg-white border p-1 rounded-lg text-[10.5px]">
                                      <div className="flex items-center gap-1 text-indigo-600 min-w-0">
                                        <Mic className="w-3 h-3 shrink-0" />
                                        <span className="font-mono text-[9px] font-bold truncate max-w-[80px]">{newVoiceAttachment}</span>
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setNewVoiceAttachment(null);
                                          onAddLog("Voice note removed.", "info");
                                        }}
                                        className="text-red-500 font-bold hover:bg-red-50 px-1 py-0.5 rounded text-[10px]"
                                      >
                                        ×
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setIsRecordingVoice(true);
                                        setVoiceDuration(0);
                                        const interval = setInterval(() => {
                                          setVoiceDuration(d => {
                                            if (d >= 5) {
                                              clearInterval(interval);
                                              setIsRecordingVoice(false);
                                              setNewVoiceAttachment("VoiceMemo_HAAS_Rotor.wav");
                                              onAddLog("Voice note captured!", "success");
                                              return 5;
                                            }
                                            return d + 1;
                                          });
                                        }, 1000);
                                      }}
                                      className="flex items-center gap-1 bg-white hover:bg-slate-100 border text-slate-600 text-[9.5px] font-bold py-1 px-2 rounded-lg cursor-pointer transition-all"
                                    >
                                      <Mic className="w-3 text-indigo-500" />
                                      <span>Record Memo</span>
                                    </button>
                                  )}
                                  <p className="text-[8px] text-slate-400 font-medium">Auto-transcribe reports</p>
                                </div>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* SECTION 4: ASSIGNMENT & DELEGATION */}
                      <div className="border border-slate-150 rounded-2xl bg-white overflow-hidden shadow-xs">
                        <button
                          type="button"
                          onClick={() => toggleSection('assignment')}
                          className="w-full flex items-center justify-between p-4 bg-slate-50/50 hover:bg-slate-50 transition-colors text-left border-b border-slate-100"
                        >
                          <div className="flex items-center gap-3">
                            <div className="bg-indigo-50 p-1.5 rounded-lg">
                              <Users className="w-4 h-4 text-indigo-600" />
                            </div>
                            <div>
                              <h4 className="text-xs font-black text-slate-800 uppercase tracking-wider">Assignment & Delegation</h4>
                              <p className="text-[10px] text-slate-400 font-medium">Assign active technicians and target supervisors</p>
                            </div>
                          </div>
                          <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform duration-300 ${expandedSections.assignment ? 'rotate-180' : ''}`} />
                        </button>
                        
                        {expandedSections.assignment && (
                          <div className="p-4 space-y-4 animate-in fade-in duration-200">
                            {/* Compact Technician cards */}
                            <div className="space-y-1.5">
                              <label className="text-[11px] font-bold text-slate-600 block">Assigned Technician * <span className="text-[9.5px] font-normal text-slate-450 normal-case">(Pilih satu atau lebih teknisi aktif)</span></label>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto pr-1">
                                {users.filter(u => u.role === 'Technician').map(tech => {
                                  const isSelected = selectedTechIds.includes(tech.id);
                                  return (
                                    <div
                                      key={tech.id}
                                      onClick={() => {
                                        if (isSelected) {
                                          setSelectedTechIds(prev => prev.filter(id => id !== tech.id));
                                        } else {
                                          setSelectedTechIds(prev => [...prev, tech.id]);
                                        }
                                      }}
                                      className={`p-2 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-2.5 ${
                                        isSelected 
                                          ? 'bg-indigo-50/60 border-indigo-200 ring-1 ring-indigo-200' 
                                          : 'bg-slate-50/30 border-slate-200 hover:bg-slate-50'
                                      }`}
                                    >
                                      <div className="flex items-center gap-2 min-w-0">
                                        <input
                                          type="checkbox"
                                          checked={isSelected}
                                          onChange={(e) => {
                                            e.stopPropagation();
                                            if (e.target.checked) {
                                              setSelectedTechIds(prev => [...prev, tech.id]);
                                            } else {
                                              setSelectedTechIds(prev => prev.filter(id => id !== tech.id));
                                            }
                                          }}
                                          className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 w-3.5 h-3.5 cursor-pointer shrink-0"
                                        />
                                        
                                        <div className="w-6 h-6 rounded-full bg-indigo-100 flex items-center justify-center font-bold text-indigo-700 text-[10px] uppercase shrink-0">
                                          {tech.full_name.substring(0, 2)}
                                        </div>

                                        <div className="min-w-0">
                                          <span className="text-[11px] font-bold text-slate-800 block truncate leading-tight">{tech.full_name}</span>
                                          <span className="text-[8.5px] font-mono text-slate-400 block truncate">{tech.whatsapp_number || 'No WhatsApp'}</span>
                                        </div>
                                      </div>

                                      <div className="flex flex-col items-end gap-0.5 shrink-0 text-right">
                                        <span className="text-[8.5px] font-bold text-slate-500 uppercase tracking-wider">{tech.department || 'Utility'}</span>
                                        <span className={`inline-flex px-1.5 py-0.2 rounded text-[7.5px] font-bold ${
                                          tech.status === 'Active'
                                            ? 'bg-emerald-50 text-emerald-600 border border-emerald-100'
                                            : 'bg-slate-150 text-slate-500 border border-slate-200'
                                        }`}>
                                          {tech.status || 'Active'}
                                        </span>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                              {selectedTechIds.length === 0 && (
                                <p className="text-[10px] text-rose-500 font-bold">⚠️ Harus memilih setidaknya satu teknisi untuk penugasan.</p>
                              )}
                            </div>

                            {/* Supervisor, Due Date, Est Duration Row */}
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 border-t border-slate-100 pt-3">
                              {/* Supervisor */}
                              <div>
                                <label className="text-[10.5px] font-bold text-slate-600 block mb-1">Supervisor</label>
                                <select
                                  value={newSupervisorId}
                                  onChange={(e) => setNewSupervisorId(e.target.value)}
                                  className="w-full text-xs border border-slate-200 bg-white rounded-lg p-1.5 font-semibold text-slate-700 focus:outline-hidden focus:ring-1 focus:ring-indigo-600"
                                >
                                  <option value="">-- Choose --</option>
                                  {users.filter(u => u.role === 'Supervisor' || u.role === 'Admin').map(u => (
                                    <option key={u.id} value={u.id}>{u.full_name}</option>
                                  ))}
                                </select>
                              </div>

                              {/* Due Date */}
                              <div>
                                <label className="text-[10.5px] font-bold text-slate-600 block mb-1">Target Date</label>
                                <input
                                  type="date"
                                  value={newDueDate}
                                  onChange={(e) => setNewDueDate(e.target.value)}
                                  className="w-full text-xs border border-slate-200 rounded-lg p-1 font-bold text-slate-700 focus:outline-hidden focus:ring-1 focus:ring-indigo-600 font-mono"
                                />
                              </div>

                              {/* Est Duration */}
                              <div>
                                <label className="text-[10.5px] font-bold text-slate-600 block mb-1">Est. Duration</label>
                                <input
                                  type="text"
                                  placeholder="4 hours"
                                  value={newEstDuration}
                                  onChange={(e) => setNewEstDuration(e.target.value)}
                                  className="w-full text-xs border border-slate-200 rounded-lg p-1.5 text-slate-700 focus:outline-hidden focus:ring-1 focus:ring-indigo-600"
                                />
                              </div>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* SECTION 5: SPARE PARTS (OPTIONAL) */}
                      <div className="border border-slate-150 rounded-2xl bg-white overflow-hidden shadow-xs">
                        <button
                          type="button"
                          onClick={() => toggleSection('spareParts')}
                          className="w-full flex items-center justify-between p-4 bg-slate-50/50 hover:bg-slate-50 transition-colors text-left border-b border-slate-100"
                        >
                          <div className="flex items-center gap-3">
                            <div className="bg-indigo-50 p-1.5 rounded-lg">
                              <Archive className="w-4 h-4 text-indigo-600" />
                            </div>
                            <div>
                              <h4 className="text-xs font-black text-slate-800 uppercase tracking-wider">Spare Parts (Optional)</h4>
                              <p className="text-[10px] text-slate-400 font-medium">Add required inventory and calculate estimated cost</p>
                            </div>
                          </div>
                          <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform duration-300 ${expandedSections.spareParts ? 'rotate-180' : ''}`} />
                        </button>
                        
                        {expandedSections.spareParts && (
                          <div className="p-4 space-y-3 animate-in fade-in duration-200">
                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                              {/* Search Part Input */}
                              <div className="sm:col-span-6 space-y-1">
                                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Search Part</label>
                                <div className="relative">
                                  <Search className="absolute left-2.5 top-2.5 w-3.5 h-3.5 text-slate-400" />
                                  <input
                                    type="text"
                                    placeholder="Search name, code..."
                                    value={createPartSearchTerm}
                                    onChange={(e) => setCreatePartSearchTerm(e.target.value)}
                                    className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white focus:outline-hidden focus:ring-1 focus:ring-indigo-600"
                                  />
                                </div>
                              </div>
                              
                              {/* Part Quantity */}
                              <div className="sm:col-span-3 space-y-1">
                                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Qty</label>
                                <input
                                  type="number"
                                  min={1}
                                  value={createPartQty}
                                  onChange={(e) => setCreatePartQty(Math.max(1, parseInt(e.target.value) || 1))}
                                  className="w-full p-1.5 text-xs border border-slate-200 rounded-lg bg-white font-mono focus:outline-hidden text-center font-bold"
                                />
                              </div>
                              
                              {/* Add Button */}
                              <div className="sm:col-span-3">
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (!createSelectedPartId) {
                                      alert('Silakan cari dan klik suku cadang di bawah untuk memilih.');
                                      return;
                                    }
                                    const part = sparePartsInventory.find(p => p.id === createSelectedPartId);
                                    if (!part) return;
                                    
                                    const existingIndex = newSpareParts.findIndex(sp => sp.spare_part_id === part.id);
                                    let updated: WorkOrderSparePart[] = [];
                                    if (existingIndex !== -1) {
                                      updated = [...newSpareParts];
                                      updated[existingIndex] = {
                                        ...updated[existingIndex],
                                        quantity_used: updated[existingIndex].quantity_used + createPartQty
                                      };
                                    } else {
                                      updated = [
                                        ...newSpareParts,
                                        {
                                          id: 'wosp-create-' + Date.now() + '-' + Math.random().toString(36).substr(2, 4),
                                          work_order_id: '',
                                          spare_part_id: part.id,
                                          spare_part_code: part.code,
                                          spare_part_name: part.name,
                                          quantity_used: createPartQty,
                                          unit_of_measure: part.unit_of_measure,
                                          unit_cost: part.unit_cost,
                                          notes: 'Added during WO creation'
                                        }
                                      ];
                                    }
                                    setNewSpareParts(updated);
                                    setCreateSelectedPartId('');
                                    setCreatePartSearchTerm('');
                                    setCreatePartQty(1);
                                    onAddLog(`Suku cadang '${part.name}' ditambahkan ke draf.`, 'info');
                                  }}
                                  className="w-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold py-1.5 px-3 rounded-lg flex items-center justify-center gap-1 shadow-3xs cursor-pointer transition-all h-8"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>+ Add</span>
                                </button>
                              </div>
                            </div>
                            
                            {/* Searched matching spare parts */}
                            {createPartSearchTerm && (
                              <div className="border border-slate-150 rounded-lg bg-white divide-y max-h-24 overflow-y-auto">
                                {(() => {
                                  const q = createPartSearchTerm.toLowerCase();
                                  const matches = sparePartsInventory.filter(p => 
                                    p.name.toLowerCase().includes(q) || 
                                    p.code.toLowerCase().includes(q) || 
                                    p.category.toLowerCase().includes(q)
                                  );
                                  if (matches.length === 0) {
                                    return <div className="p-2 text-center text-slate-400 text-[10px]">No matching parts found.</div>;
                                  }
                                  return matches.map(part => {
                                    const isSelected = part.id === createSelectedPartId;
                                    return (
                                      <button
                                        key={part.id}
                                        type="button"
                                        onClick={() => setCreateSelectedPartId(part.id)}
                                        className={`w-full text-left p-2 text-xs flex justify-between items-center cursor-pointer transition ${
                                          isSelected ? 'bg-indigo-50 font-black text-indigo-700' : 'hover:bg-slate-50 text-slate-700 font-medium'
                                        }`}
                                      >
                                        <span>{part.code} - {part.name}</span>
                                        <span className="text-[9px] font-mono font-bold text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded">
                                          Rp {part.unit_cost.toLocaleString('id-ID')} (Stock: {part.current_stock})
                                        </span>
                                      </button>
                                    );
                                  });
                                })()}
                              </div>
                            )}

                            {/* Display allocated spare parts */}
                            {newSpareParts.length > 0 && (
                              <div className="border border-slate-150 rounded-lg overflow-hidden divide-y text-xs bg-white">
                                {newSpareParts.map(sp => (
                                  <div key={sp.id} className="flex justify-between items-center p-2 hover:bg-slate-50 transition-colors">
                                    <div className="pl-2">
                                      <div className="font-bold text-slate-800 text-[11px]">{sp.spare_part_name}</div>
                                      <div className="text-[9.5px] text-slate-400 font-mono mt-0.5">{sp.spare_part_code} • Rp {sp.unit_cost.toLocaleString('id-ID')}</div>
                                    </div>
                                    <div className="flex items-center gap-2">
                                      <span className="font-bold text-slate-700 bg-slate-100 px-1.5 py-0.2 rounded">{sp.quantity_used} {sp.unit_of_measure}</span>
                                      <span className="font-mono font-black text-slate-900 min-w-[70px] text-right">Rp {(sp.unit_cost * sp.quantity_used).toLocaleString('id-ID')}</span>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setNewSpareParts(newSpareParts.filter(item => item.id !== sp.id));
                                          onAddLog(`Spare part removed.`, 'info');
                                        }}
                                        className="text-red-500 hover:bg-red-50 hover:text-red-700 p-1.5 rounded font-bold text-sm"
                                      >
                                        ×
                                      </button>
                                    </div>
                                  </div>
                                ))}
                                <div className="p-2 bg-indigo-50/10 flex justify-between font-bold text-slate-800 text-[11px] border-t border-dashed">
                                  <span>Estimated Cost:</span>
                                  <span className="font-mono text-indigo-700">Rp {newSpareParts.reduce((sum, item) => sum + (item.unit_cost * item.quantity_used), 0).toLocaleString('id-ID')}</span>
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                    </div>
                    
                  </div>
                  
                </div>

                {/* FIXED DIALOG FOOTER */}
                <div className="border-t border-slate-150 bg-slate-50/95 p-4 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
                  {/* Info Indicator */}
                  <div className="flex items-center gap-2 text-slate-500">
                    <Clock className="w-4 h-4 text-slate-400" />
                    <p className="text-[10px] text-slate-400 font-medium leading-none">
                      Work Order triggers instant real-time WhatsApp dispatch notifications upon submission.
                    </p>
                  </div>

                  {/* Button Group */}
                  <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
                    <button
                      type="button"
                      onClick={() => resetCreateForm()}
                      className="px-4 py-2 border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 rounded-lg text-xs font-bold transition-all cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSaveDraftWorkOrder()}
                      className="px-4 py-2 border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-lg text-xs font-bold transition-all cursor-pointer"
                    >
                      Simpan Draf
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-2 bg-indigo-600 hover:bg-indigo-750 text-white rounded-lg text-xs font-bold shadow-xs transition-all cursor-pointer"
                    >
                      Ajukan Work Order
                    </button>
                  </div>
                </div>

              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}
