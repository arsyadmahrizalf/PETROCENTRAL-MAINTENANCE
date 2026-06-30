/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import { 
  MOCK_EQUIPMENT, 
  MOCK_RECORDS, 
  MOCK_SPARE_PARTS, 
  MOCK_OPERATING_HOURS 
} from '../schemaData';
import { 
  BarChart2, 
  Wrench, 
  Clock, 
  FileText, 
  History, 
  ShieldCheck, 
  Plus, 
  X,
  CheckCircle2,
  AlertTriangle,
  FileSpreadsheet,
  Users,
  User,
  Cpu,
  Package,
  Layers,
  Calendar,
  Settings,
  ChevronLeft,
  ChevronRight,
  Activity
} from 'lucide-react';
import { 
  MockUser, 
  MockEquipment, 
  MockMaintenanceRecord, 
  MockSparePartUsed, 
  MockOperatingHour, 
  MockApprovalLog, 
  Equipment, 
  SparePart, 
  StockMovement, 
  MaintenanceSparePart,
  WorkOrder,
  PreventiveMaintenance
} from '../types';
import WorkOrderManagement from './WorkOrderManagement';
import PMScheduler from './PMScheduler';
import MaintenanceDashboard from './MaintenanceDashboard';
import HistoricalMaintenance from './HistoricalMaintenance';
import ApprovalManager from './ApprovalManager';
import AccountManagement from './AccountManagement';
import MaintenanceReport from './MaintenanceReport';
import EquipmentManagement from './EquipmentManagement';
import EquipmentAssetPortal from './EquipmentAssetPortal';
import SparePartInventory from './SparePartInventory';
import StockMovementHistory from './StockMovementHistory';
import AuditTrail from './AuditTrail';
import EnterpriseAnalytics from './EnterpriseAnalytics';
import SecurityRLSHub from './SecurityRLSHub';
import MobileTechnicianDashboard from './MobileTechnicianDashboard';
import WhatsappNotificationSettings from './WhatsappNotificationSettings';
import Reliability from './Reliability';
import { addAuditLog, addNotification, syncStaticStatusAlerts } from '../utils/enterpriseHelpers';
import { dispatchPMOverdueNotification } from '../utils/whatsappHelper';
import { useEffect } from 'react';

interface MockDashboardProps {
  currentUser: MockUser;
  users: MockUser[];
  setUsers: React.Dispatch<React.SetStateAction<MockUser[]>>;
}

export default function MockDashboard({ currentUser, users, setUsers }: MockDashboardProps) {
  // Navigation active tab: 'dashboard' is the default landing page (operational dashboard)
  const [activeTab, setActiveTab] = useState<'dashboard' | 'reliability' | 'history' | 'approval' | 'account' | 'report' | 'equipment' | 'inventory' | 'movements' | 'work-orders' | 'pm-scheduler' | 'analytics' | 'audit-trail' | 'security-rls' | 'whatsapp-settings'>('dashboard');
  
  // Custom mobile drawer state
  const [isMenuDrawerOpen, setIsMenuDrawerOpen] = useState<boolean>(false);
  
  // Lifted selection state for global deep link or cross-tab access
  const [selectedPortalEquipment, setSelectedPortalEquipment] = useState<Equipment | null>(null);

  // Database states
  const [equipment, setEquipment] = useState<Equipment[]>(() => {
    const saved = localStorage.getItem('cmms_equipment_v2');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) { console.error(e); }
    }
    // Fallback: Map from initial MOCK_EQUIPMENT
    return MOCK_EQUIPMENT.map(item => {
      let status: 'Running' | 'Standby' | 'Retired' = 'Running';
      if (item.status === 'Breakdown') status = 'Retired';
      else if (item.status === 'Under Maintenance') status = 'Standby';

      return {
        id: item.id,
        equipment_code: item.equipment_code,
        name: item.name,
        area: item.location,
        department: item.category === 'Assembly' ? 'Assembly' : item.category === 'Utility' ? 'Utility' : 'Machining',
        machine_type: item.category === 'Utility' ? 'Power Machinery' : 'Production Machine',
        manufacturer: item.equipment_code.includes('M101') ? 'Haas Automation' : item.equipment_code.includes('A205') ? 'Fanuc Corp' : 'Miura Co.',
        model: item.equipment_code.includes('M101') ? 'VF-2' : item.equipment_code.includes('A205') ? 'ARC 100' : 'LX-200',
        installation_date: item.purchase_date,
        status,
        created_at: item.created_at
      };
    });
  });

  const [records, setRecords] = useState<MockMaintenanceRecord[]>(() => {
    const saved = localStorage.getItem('cmms_maintenance_records_v1');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) {}
    }
    // Populate realistic initial approval logs
    const initial = MOCK_RECORDS.map((rec, i) => {
      if (i === 0) return { ...rec, approval_status: 'Approved' as const, approval_comment: 'Pekerjaan rapi dan kalibrasi presisi. Dilanjutkan.' };
      if (i === 1) return { ...rec, approval_status: 'Submitted' as const };
      if (i === 2) return { ...rec, approval_status: 'Submitted' as const };
      if (i === 3) return { ...rec, approval_status: 'Rejected' as const, approval_comment: 'Kuitansi pembelian gasket cadangan hilang.' };
      return { ...rec, approval_status: 'Submitted' as const };
    });
    localStorage.setItem('cmms_maintenance_records_v1', JSON.stringify(initial));
    return initial;
  });

  // Enterprise Work Orders state
  const [workOrders, setWorkOrders] = useState<WorkOrder[]>(() => {
    const saved = localStorage.getItem('cmms_work_orders_v1');
    let loaded: WorkOrder[] | null = null;
    if (saved) {
      try { loaded = JSON.parse(saved); } catch (e) {}
    }
    if (loaded && loaded.length > 0) {
      // Migrate / add defaults for missing fields to prevent crashes or empty analytics
      let modified = false;
      const updated = loaded.map(wo => {
        let updatedWo = { ...wo };
        if (!updatedWo.maintenance_type) {
          modified = true;
          if (updatedWo.id === 'wo-2' || updatedWo.wo_number.includes('0102') || updatedWo.priority === 'Critical') {
            updatedWo.maintenance_type = 'Breakdown';
          } else if (updatedWo.id === 'wo-5' || updatedWo.wo_number.includes('0105')) {
            updatedWo.maintenance_type = 'Preventive';
          } else if (updatedWo.id === 'wo-3' || updatedWo.wo_number.includes('0103')) {
            updatedWo.maintenance_type = 'Predictive';
          } else {
            updatedWo.maintenance_type = 'Corrective';
          }
        }
        if (!updatedWo.work_category) {
          modified = true;
          if (updatedWo.maintenance_type === 'Preventive' || updatedWo.maintenance_type === 'Predictive') {
            updatedWo.work_category = 'Scheduled';
          } else {
            updatedWo.work_category = 'Unscheduled';
          }
        }
        return updatedWo;
      });
      if (modified) {
        localStorage.setItem('cmms_work_orders_v1', JSON.stringify(updated));
      }
      return updated;
    }
    const initial: WorkOrder[] = [
      {
        id: 'wo-1',
        wo_number: 'WO-2026-0101',
        request_date: '2026-06-12',
        equipment_id: 'e1111111-1111-1111-1111-111111111111',
        equipment_name: 'Haas Machining Spindle VF-2',
        requester_name: 'Operator Ahmad',
        problem_description: 'Terdapat bunyi getaran kencang serta derit abnormal di rotor spindle utama saat memotong pelat aluminium.',
        priority: 'High',
        assigned_technician_id: 'u1111111-1111-1111-1111-111111111111',
        assigned_technician_name: 'Agus Setiawan',
        target_completion_date: '2026-06-15',
        status: 'In Progress',
        maintenance_type: 'Corrective',
        work_category: 'Unscheduled'
      },
      {
        id: 'wo-2',
        wo_number: 'WO-2026-0102',
        request_date: '2026-06-14',
        equipment_id: 'e3333333-3333-3333-3333-333333333333',
        equipment_name: 'Miura Steam Boiler LX-200',
        requester_name: 'Hadi Siswanto',
        problem_description: 'Kebocoran uap panas pada sambungan pipa saluran sekunder utama Boiler unit-B. Suhu terdeteksi fluktuatif.',
        priority: 'Critical',
        status: 'Open',
        maintenance_type: 'Breakdown',
        work_category: 'Unscheduled'
      },
      {
        id: 'wo-3',
        wo_number: 'WO-2026-0103',
        request_date: '2026-06-10',
        equipment_id: 'e2222222-2222-2222-2222-222222222222',
        equipment_name: 'Fanuc Robotic Arm ARC-100',
        requester_name: 'Sudirman Jatmiko',
        problem_description: 'Kalibrasi sumbu rotasi artikulasi ke-4 menyimpang dari target presisi perakitan sasis metal.',
        priority: 'Medium',
        assigned_technician_id: 'u1111111-1111-1111-1111-111111111111',
        assigned_technician_name: 'Agus Setiawan',
        target_completion_date: '2026-06-13',
        actual_completion_date: '2026-06-13',
        status: 'Completed',
        notes: 'Kalibrasi ulang sensor encoder optik pada persendian sasis, mengencangkan bracket servo motor. Pengujian presisi kembali di bawah 0.05mm.',
        maintenance_type: 'Predictive',
        work_category: 'Scheduled'
      },
      {
        id: 'wo-4',
        wo_number: 'WO-2026-0104',
        request_date: '2026-06-13',
        equipment_id: 'e1111111-1111-1111-1111-111111111111',
        equipment_name: 'Haas Machining Spindle VF-2',
        requester_name: 'Arsyad Mahrizal',
        problem_description: 'Suhu bearing melebihi batas operasional normal (overheating >85 derajat). Butuh penggantian seal separator.',
        priority: 'High',
        assigned_technician_id: 'admin-1',
        assigned_technician_name: 'Hendra Wijaya',
        target_completion_date: '2026-06-18',
        status: 'Waiting Spare Part',
        maintenance_type: 'Corrective',
        work_category: 'Scheduled'
      },
      {
        id: 'wo-5',
        wo_number: 'WO-2026-0105',
        request_date: '2026-06-08',
        equipment_id: 'e3333333-3333-3333-3333-333333333333',
        equipment_name: 'Miura Steam Boiler LX-200',
        requester_name: 'Hendra Wijaya',
        problem_description: 'Pengurasan kerak lumpur air demineralisasi di tangki utama ketel uap demi menjaga aliran fluida.',
        priority: 'Low',
        assigned_technician_id: 'u1111111-1111-1111-1111-111111111111',
        assigned_technician_name: 'Agus Setiawan',
        target_completion_date: '2026-06-09',
        actual_completion_date: '2026-06-09',
        status: 'Closed',
        notes: 'Pembersihan tuntas sisa sedimentasi padatan menggunakan cairan asam korosif terkontrol. Air murni kembali normal mengalir.',
        cost: 350000,
        maintenance_type: 'Preventive',
        work_category: 'Scheduled'
      }
    ];
    localStorage.setItem('cmms_work_orders_v1', JSON.stringify(initial));
    return initial;
  });

  // Enterprise PM Schedules state
  const [pms, setPms] = useState<PreventiveMaintenance[]>(() => {
    const saved = localStorage.getItem('cmms_preventive_schedules_v1');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) {}
    }
    const initial: PreventiveMaintenance[] = [
      {
        id: 'pm-1',
        equipment_id: 'e3333333-3333-3333-3333-333333333333',
        equipment_name: 'Miura Steam Boiler LX-200',
        activity_name: 'Inspeksi & Kalibrasi Boiler Bulanan',
        frequency: 'Monthly',
        next_due_date: '2026-06-18',
        assigned_technician_id: 'admin-1',
        assigned_technician_name: 'Hendra Wijaya',
        estimated_duration_hours: 4,
        status: 'Upcoming',
        checklist: [
          { id: 'cl-1-1', task: 'Uji kekuatan katup pengaman tekanan (Safety Valve)', done: false },
          { id: 'cl-1-2', task: 'Kuras konsentrasi mineral kerak tangki (Blowdown)', done: false },
          { id: 'cl-1-3', task: 'Periksa sensor ketinggian air (Water Level Regulator)', done: false },
          { id: 'cl-1-4', task: 'Uji burner gas dan kalibrasi pasokan oksigen', done: false }
        ]
      },
      {
        id: 'pm-2',
        equipment_id: 'e1111111-1111-1111-1111-111111111111',
        equipment_name: 'Haas Machining Spindle VF-2',
        activity_name: 'Ganti Pelumas Spindle CNC Haas',
        frequency: 'Weekly',
        next_due_date: '2026-06-15',
        assigned_technician_id: 'u1111111-1111-1111-1111-111111111111',
        assigned_technician_name: 'Agus Setiawan',
        estimated_duration_hours: 2,
        status: 'Upcoming',
        checklist: [
          { id: 'cl-2-1', task: 'Isi ulang tangki oli hidrametik servo', done: false },
          { id: 'cl-2-2', task: 'Bersihkan parit saringan scrap aluminium di tray bawah', done: false },
          { id: 'cl-2-3', task: 'Ganti cairan pendingin emulsi (Coolant Fluid 5%)', done: false }
        ]
      },
      {
        id: 'pm-3',
        equipment_id: 'e2222222-2222-2222-2222-222222222222',
        equipment_name: 'Fanuc Robotic Arm ARC-100',
        activity_name: 'Sanitasi & Pembersihan Persendian Robot',
        frequency: 'Monthly',
        next_due_date: '2026-06-12',
        assigned_technician_id: 'u1111111-1111-1111-1111-111111111111',
        assigned_technician_name: 'Agus Setiawan',
        estimated_duration_hours: 3.5,
        status: 'Overdue',
        checklist: [
          { id: 'cl-3-1', task: 'Periksa keausan sabuk sinkron sumbu ke-5 dan ke-6', done: false },
          { id: 'cl-3-2', task: 'Bersihkan lensa pelindung sensor inframerah gripper', done: false },
          { id: 'cl-3-3', task: 'Periksa sirkuit proteksi arus listrik servo motor', done: false }
        ]
      },
      {
        id: 'pm-4',
        equipment_id: 'e3333333-3333-3333-3333-333333333333',
        equipment_name: 'Miura Steam Boiler LX-200',
        activity_name: 'Safety Walk & Kontrol Kebocoran Harian',
        frequency: 'Daily',
        next_due_date: '2026-06-14',
        assigned_technician_id: 'u1111111-1111-1111-1111-111111111111',
        assigned_technician_name: 'Agus Setiawan',
        estimated_duration_hours: 1,
        status: 'Upcoming',
        checklist: [
          { id: 'cl-4-1', task: 'Cek suhu exhaust gas buang boiler', done: false },
          { id: 'cl-4-2', task: 'Pastikan indikator tekanan gauge stabil pada 8 bar', done: false },
          { id: 'cl-4-3', task: 'Dengar kebisingan abnormal di pompa air umpan', done: false }
        ]
      }
    ];
    localStorage.setItem('cmms_preventive_schedules_v1', JSON.stringify(initial));
    return initial;
  });

  const [spareParts, setSpareParts] = useState<MockSparePartUsed[]>(MOCK_SPARE_PARTS);
  const [operatingHours, setOperatingHours] = useState<MockOperatingHour[]>(MOCK_OPERATING_HOURS);

  // 1. New Spare Part Inventory state helper
  const [sparePartsInventory, setSparePartsInventory] = useState<SparePart[]>(() => {
    const saved = localStorage.getItem('cmms_spare_parts_inventory_v1');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) { }
    }
    // Default fallback initial items
    return [
      {
        id: 'sp-1',
        code: 'BRG-6205',
        name: 'SKF Ball Bearing 6205 ZZ',
        category: 'Bearings',
        unit_of_measure: 'pcs',
        current_stock: 12,
        minimum_stock: 4,
        location: 'Shed A - Row 3 - Shelf 1',
        supplier: 'SKF Indonesia Ltd.',
        status: 'In Stock',
        unit_cost: 125000,
        created_at: new Date().toISOString()
      },
      {
        id: 'sp-2',
        code: 'VBLT-A45',
        name: 'Mitsuboshi V-Belt A45',
        category: 'Belts & Chains',
        unit_of_measure: 'pcs',
        current_stock: 15,
        minimum_stock: 5,
        location: 'Shed B - Row 1 - Shelf 4',
        supplier: 'Mitsuboshi Distributor Pratama',
        status: 'In Stock',
        unit_cost: 45000,
        created_at: new Date().toISOString()
      },
      {
        id: 'sp-3',
        code: 'GSK-N30',
        name: 'Nitrile O-Ring Gasket 3\"',
        category: 'Valves & Gaskets',
        unit_of_measure: 'pcs',
        current_stock: 3, // LOW STOCK TRIGGER FOR TESTING!
        minimum_stock: 5,
        location: 'Shed A - Row 5 - Shelf 3',
        supplier: 'Gasket Indo Sejahtera',
        status: 'Low Stock',
        unit_cost: 75000,
        created_at: new Date().toISOString()
      },
      {
        id: 'sp-4',
        code: 'FILTR-CH10',
        name: 'Hydraulic Return Filter Element CH10',
        category: 'Filters',
        unit_of_measure: 'pcs',
        current_stock: 0, // OUT OF STOCK TRIGGER FOR TESTING!
        minimum_stock: 2,
        location: 'Shed A - Row 2 - Shelf 5',
        supplier: 'Donaldson Filtration Indonesia',
        status: 'Out of Stock',
        unit_cost: 180000,
        created_at: new Date().toISOString()
      },
      {
        id: 'sp-5',
        code: 'CONT-S11',
        name: 'Schneider AC Contactor 3-Pole 11kW',
        category: 'Electrical Components',
        unit_of_measure: 'pcs',
        current_stock: 8,
        minimum_stock: 3,
        location: 'Shed C - Cabin 2',
        supplier: 'Schneider Electric Indonesia',
        status: 'In Stock',
        unit_cost: 420000,
        created_at: new Date().toISOString()
      }
    ];
  });

  // 2. Active Stock Movements Log
  const [stockMovements, setStockMovements] = useState<StockMovement[]>(() => {
    const saved = localStorage.getItem('cmms_stock_movements_v1');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) {}
    }
    // Push some initial movements corresponding to default stocks as "Initial Stock"
    return [
      {
        id: 'sm-init-1',
        transaction_date: new Date(Date.now() - 3600000 * 24 * 3).toISOString(),
        spare_part_id: 'sp-1',
        spare_part_name: 'SKF Ball Bearing 6205 ZZ',
        movement_type: 'Initial Stock',
        quantity_in: 12,
        quantity_out: 0,
        balance: 12,
        performed_by: 'Administrator'
      },
      {
        id: 'sm-init-2',
        transaction_date: new Date(Date.now() - 3600000 * 24 * 3).toISOString(),
        spare_part_id: 'sp-2',
        spare_part_name: 'Mitsuboshi V-Belt A45',
        movement_type: 'Initial Stock',
        quantity_in: 15,
        quantity_out: 0,
        balance: 15,
        performed_by: 'Administrator'
      },
      {
        id: 'sm-init-3',
        transaction_date: new Date(Date.now() - 3600000 * 24 * 3).toISOString(),
        spare_part_id: 'sp-3',
        spare_part_name: 'Nitrile O-Ring Gasket 3\"',
        movement_type: 'Initial Stock',
        quantity_in: 3,
        quantity_out: 0,
        balance: 3,
        performed_by: 'Administrator'
      },
      {
        id: 'sm-init-4',
        transaction_date: new Date(Date.now() - 3600000 * 24 * 3).toISOString(),
        spare_part_id: 'sp-4',
        spare_part_name: 'Hydraulic Return Filter Element CH10',
        movement_type: 'Initial Stock',
        quantity_in: 5,
        quantity_out: 0,
        balance: 5,
        performed_by: 'Administrator'
      },
      {
        id: 'sm-init-5',
        transaction_date: new Date(Date.now() - 3600000 * 24 * 3).toISOString(),
        spare_part_id: 'sp-5',
        spare_part_name: 'Schneider AC Contactor 3-Pole 11kW',
        movement_type: 'Initial Stock',
        quantity_in: 8,
        quantity_out: 0,
        balance: 8,
        performed_by: 'Administrator'
      }
    ];
  });

  // 3. Junction links (MaintenanceRecord -> SparePart) representing allocated parts
  const [maintenanceSpareParts, setMaintenanceSpareParts] = useState<MaintenanceSparePart[]>(() => {
    const saved = localStorage.getItem('cmms_maintenance_spare_parts_v1');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) {}
    }
    // Allocate some fake allocations for existing Submitted/Approved records to test!
    return [
      {
        id: 'msp-init-1',
        maintenance_record_id: 'm1111111-1111-1111-1111-111111111111',
        spare_part_id: 'sp-1',
        quantity_used: 1 // Bearing 6205 used in the Haaz VF-2 spindle tuning
      },
      {
        id: 'msp-init-2',
        maintenance_record_id: 'm-ex-4001',
        spare_part_id: 'sp-3',
        quantity_used: 2 // Nitrogen seals used in welding robotic arm
      }
    ];
  });

  // Simulated approval log history
  const [approvalLogs, setApprovalLogs] = useState<MockApprovalLog[]>([
    {
      id: 'ap-1',
      maintenance_record_id: 'm1111111-1111-1111-1111-111111111111',
      maintenance_title: 'Kalibrasi Spindle & Ganti Cairan Coolant',
      actor_id: 'u3333333-3333-3333-3333-u333333333333',
      actor_name: 'Citra Lestari',
      actor_role: 'Supervisor',
      action: 'Approve',
      comment: 'Pekerjaan rapi dan kalibrasi presisi. Dilanjutkan.',
      timestamp: '2026-06-11T09:00:00Z'
    },
    {
      id: 'ap-2',
      maintenance_record_id: 'm-ex-4001',
      maintenance_title: 'Sensor Proximity Macet Karena Debu Sisa Box',
      actor_id: 'admin-1',
      actor_name: 'Hendra Wijaya',
      actor_role: 'Admin',
      action: 'Reject',
      comment: 'Kuitansi pembelian gasket cadangan hilang.',
      timestamp: '2026-06-06T14:30:00Z'
    }
  ]);

  const [recentActionsLog, setRecentActionsLog] = useState<Array<{ text: string, time: string, type: 'info' | 'success' | 'warn' }>>([
    { text: 'Sistem basis data terinisialisasi dengan data unit pabrik.', time: '08:00', type: 'info' },
    { text: 'Steam Boiler (BOI-U302) meluncurkan alarm Overdue Perbaikan.', time: '08:15', type: 'warn' }
  ]);

  const handleAddLog = (text: string, type: 'success' | 'warn' | 'info') => {
    setRecentActionsLog(prev => [{ text, time: new Date().toLocaleTimeString('id-ID'), type }, ...prev]);
  };

  useEffect(() => {
    syncStaticStatusAlerts(sparePartsInventory, pms, records, workOrders);
  }, [sparePartsInventory, pms, records, workOrders]);

  // Background scanner to trigger WhatsApp warnings for overdue PM Schedules (Trigger 4)
  useEffect(() => {
    if (!pms || pms.length === 0) return;
    const today = new Date();
    
    // Load sent warning lists
    let sentWarnings: string[] = [];
    try {
      sentWarnings = JSON.parse(localStorage.getItem('cmms_sent_pm_overdue_warnings') || '[]');
    } catch (e) {
      sentWarnings = [];
    }

    const newlySent: string[] = [...sentWarnings];
    let triggered = false;

    pms.forEach(pm => {
      if (pm.status !== 'Completed') {
        const due = new Date(pm.next_due_date);
        if (due < today && !sentWarnings.includes(pm.id)) {
          const eq = equipment.find(e => e.id === pm.equipment_id);
          const eqName = eq ? eq.name : pm.equipment_name || 'Mesin';
          const eqCode = eq ? eq.equipment_code : 'Unknown';

          dispatchPMOverdueNotification(
            pm.title,
            eqName,
            eqCode,
            pm.next_due_date,
            users
          );
          
          newlySent.push(pm.id);
          triggered = true;
        }
      }
    });

    if (triggered) {
      localStorage.setItem('cmms_sent_pm_overdue_warnings', JSON.stringify(newlySent));
    }
  }, [pms, equipment, users]);

  // Deep Link handler for /equipment/:id QR scans
  useEffect(() => {
    const parseUrlRoute = () => {
      const path = window.location.pathname + window.location.hash;
      if (path.includes('/equipment/')) {
        const parts = path.split('/equipment/');
        const rawId = parts[parts.length - 1] || '';
        const cleanIdNoParams = rawId.split('?')[0].split('#')[0];
        const detectedId = cleanIdNoParams.replace(/\/+$/, '').trim();

        if (detectedId) {
          const matched = equipment.find(eq => eq.id === detectedId || eq.equipment_code === detectedId);
          if (matched) {
            setSelectedPortalEquipment(matched);
            setActiveTab('equipment');
            handleAddLog(`Deep link otomatis diarahkan ke rekam medis: ${matched.name} (${matched.equipment_code})`, 'success');
          } else {
            const matchedByCode = equipment.find(eq => eq.equipment_code.toLowerCase() === detectedId.toLowerCase());
            if (matchedByCode) {
              setSelectedPortalEquipment(matchedByCode);
              setActiveTab('equipment');
              handleAddLog(`Deep link otomatis diarahkan ke rekam medis: ${matchedByCode.name} (${matchedByCode.equipment_code})`, 'success');
            } else {
              handleAddLog(`Peralatan dengan ID/Kode "${detectedId}" tidak terdaftar dalam sistem.`, 'warn');
            }
          }
        }
      }
    };
    // Delay slightly to ensure component state is fully mounted
    const timer = setTimeout(parseUrlRoute, 300);
    return () => clearTimeout(timer);
  }, [equipment]);

  const handleAddHistoricalRecord = (recordData: {
    equipment_id: string;
    technician_id: string;
    maintenance_type: 'Preventive' | 'Corrective' | 'Breakdown' | 'Predictive';
    title: string;
    description: string;
    scheduled_date: string;
    completion_date: string;
    cost: number;
    downtime_hours: number;
  }) => {
    const mntRecordId = `m-pm-${Date.now()}`;
    const newRecord: MockMaintenanceRecord = {
      id: mntRecordId,
      equipment_id: recordData.equipment_id,
      technician_id: recordData.technician_id,
      maintenance_type: recordData.maintenance_type,
      title: recordData.title,
      description: recordData.description,
      scheduled_date: recordData.scheduled_date,
      completion_date: recordData.completion_date + 'T12:00:00Z',
      cost: recordData.cost,
      created_at: new Date().toISOString(),
      downtime_hours: recordData.downtime_hours,
      root_cause: 'Scheduled Preventive Maintenance',
      approval_status: 'Approved' // PM is pre-approved
    };
    setRecords(prev => {
      const next = [newRecord, ...prev];
      localStorage.setItem('cmms_maintenance_records_v1', JSON.stringify(next));
      return next;
    });

    addAuditLog(
      currentUser.full_name,
      'Maintenance Creation',
      mntRecordId,
      `Selesai melaksanakan Preventive PM: '${recordData.title}' pada unit ID ${recordData.equipment_id}.`
    );

    addNotification(
      'm_approved',
      `Preventive PM Selesai & Teregistrasi: '${recordData.title}'.`,
      'm_approved',
      mntRecordId
    );
  };

  // Filter records so Technicians ONLY see their own records, and Supervisor/Admins see all records
  const recordsForView = useMemo(() => {
    if (currentUser.role === 'Technician') {
      return records.filter(r => {
        const techUser = users.find(u => u.id === r.technician_id);
        const emailMatch = techUser ? techUser.email.toLowerCase() === currentUser.email.toLowerCase() : false;
        return r.technician_id === currentUser.id || emailMatch || r.technician_id === 'u1111111-1111-1111-1111-111111111111';
      });
    }
    return records;
  }, [records, currentUser, users]);

  // Calculate dynamic aggregated inventory values
  const totalServicesCost = useMemo(() => records.reduce((sum, r) => sum + r.cost, 0), [records]);
  const totalPartsCost = useMemo(() => spareParts.reduce((sum, p) => sum + (p.unit_cost * p.quantity), 0), [spareParts]);
  const grandTotalCost = totalServicesCost + totalPartsCost;

  // Compatibility Translation Layer for older views
  const mappedMockEquipment = useMemo<MockEquipment[]>(() => {
    return equipment.map(e => ({
      id: e.id,
      equipment_code: e.equipment_code,
      name: e.name,
      category: (e.department === 'Assembly' ? 'Assembly' : e.department === 'Utility' ? 'Utility' : 'Machining') as any,
      location: e.area,
      status: e.status === 'Running' ? 'Operational' : e.status === 'Standby' ? 'Under Maintenance' : 'Breakdown',
      purchase_date: e.installation_date,
      created_at: e.created_at || new Date().toISOString()
    }));
  }, [equipment]);

  // Render proper navigation tabs based on roles
  const isAdmin = currentUser.role === 'Admin';
  const isSupervisor = currentUser.role === 'Supervisor';
  const isAuthorizedForApproval = currentUser.role === 'Supervisor' || currentUser.role === 'Admin';
  const isAuthorizedForAccount = currentUser.role === 'Admin';

  if (currentUser.role === 'Technician') {
    return (
      <MobileTechnicianDashboard
        currentUser={currentUser}
        users={users}
        setUsers={setUsers}
        equipment={equipment}
        setEquipment={setEquipment}
        workOrders={workOrders}
        setWorkOrders={setWorkOrders}
        sparePartsInventory={sparePartsInventory}
        setSparePartsInventory={setSparePartsInventory}
        pms={pms}
        setPms={setPms}
        records={records}
        setRecords={setRecords}
      />
    );
  }

  // Left sidebar collapse preference
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() => {
    return localStorage.getItem('cmms_sidebar_collapsed') === 'true';
  });

  const toggleSidebar = () => {
    setIsSidebarCollapsed(prev => {
      const next = !prev;
      localStorage.setItem('cmms_sidebar_collapsed', String(next));
      return next;
    });
  };

  // Counts for sidebar badges
  const activeWorkOrdersCount = workOrders.filter(wo => ['Open', 'In Progress', 'Waiting Spare Part'].includes(wo.status)).length;
  const overduePMsCount = pms.filter(pm => {
    const overdue = new Date(pm.next_due_date) < new Date();
    return overdue && pm.status !== 'Completed';
  }).length;
  const submittedApprovalCount = records.filter(r => r.approval_status === 'Submitted' || !r.approval_status).length;
  const lowStockSparePartsCount = sparePartsInventory.filter(p => p.current_stock <= p.minimum_stock).length;

  const renderSidebarItem = (
    tab: typeof activeTab, 
    label: string, 
    IconComponent: React.ComponentType<any>, 
    badge?: number, 
    badgeColor: string = 'bg-indigo-100 text-indigo-800 border-indigo-200',
    isMobile: boolean = false
  ) => {
    const isActive = activeTab === tab;
    
    const handleClick = () => {
      setActiveTab(tab);
      if (isMobile) {
        setIsMenuDrawerOpen(false);
      }
    };

    return (
      <div className="group relative w-full" key={tab}>
        <button
          onClick={handleClick}
          className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-bold transition-all relative cursor-pointer ${
            isActive
              ? 'bg-indigo-600 text-white shadow-xs font-extrabold'
              : 'text-slate-650 hover:bg-slate-100 hover:text-slate-900 border border-transparent'
          }`}
          id={`sidebar-item-${tab}`}
        >
          <IconComponent className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-slate-500 group-hover:text-slate-800'}`} />
          {(!isSidebarCollapsed || isMobile) && <span className="truncate text-left flex-1">{label}</span>}
          
          {/* Badge */}
          {(!isSidebarCollapsed || isMobile) && badge && badge > 0 ? (
            <span className={`ml-auto px-1.5 py-0.5 rounded-md text-[9px] font-bold border ${badgeColor}`}>
              {badge}
            </span>
          ) : null}
          
          {isSidebarCollapsed && !isMobile && badge && badge > 0 ? (
            <span className="absolute top-1 right-1 flex h-2 w-2 rounded-full bg-rose-500"></span>
          ) : null}
        </button>

        {/* Tooltip for collapsed state */}
        {isSidebarCollapsed && !isMobile && (
          <div className="absolute left-full top-1/2 -translate-y-1/2 ml-3 px-2.5 py-1.5 bg-slate-950 text-white text-[10.5px] font-bold rounded-lg opacity-0 group-hover:opacity-100 pointer-events-none transition-all duration-200 whitespace-nowrap z-50 shadow-md">
            {label} {badge && badge > 0 ? `(${badge})` : ''}
          </div>
        )}
      </div>
    );
  };

  const renderSectionHeader = (title: string, isMobile: boolean = false) => {
    if (isSidebarCollapsed && !isMobile) {
      return <div className="border-t border-slate-100 my-2 mx-1"></div>;
    }
    return (
      <div className="px-3 pt-3.5 pb-1 text-[9px] font-black text-slate-400 uppercase tracking-widest font-mono">
        {title}
      </div>
    );
  };

  return (
    <div className="flex flex-col md:flex-row min-h-[calc(100vh-81px)] w-full text-slate-800">
      
      {/* ----------------- LEFT SIDEBAR (DESKTOP & TABLET) ----------------- */}
      <aside className={`bg-white border-r border-slate-200 hidden md:flex flex-col shrink-0 sticky top-[81px] h-[calc(100vh-81px)] overflow-y-auto select-none transition-all duration-300 z-20 ${isSidebarCollapsed ? 'w-16' : 'w-64'}`}>
        
        {/* Toggle button */}
        <div className="p-3 border-b border-slate-100 flex items-center justify-between">
          {!isSidebarCollapsed && (
            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest font-mono">
              CMMS Menu
            </span>
          )}
          <button 
            onClick={toggleSidebar}
            className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-500 hover:text-slate-800 transition-colors mx-auto md:mx-0 cursor-pointer"
            title={isSidebarCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
          >
            {isSidebarCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        {/* Sidebar Items scrollable container */}
        <div className="flex-1 p-2 space-y-0.5">
          {renderSidebarItem('dashboard', 'Dashboard Operasional', BarChart2)}
          {(isAdmin || isSupervisor) && renderSidebarItem('reliability', '📊 Reliability', Activity)}

          {renderSectionHeader('Work Order')}
          {renderSidebarItem('work-orders', 'Work Order Workflow', FileText, activeWorkOrdersCount, 'bg-purple-100 text-purple-800 border-purple-200')}
          {renderSidebarItem('history', 'Work Order History', History)}
          {isAuthorizedForApproval && renderSidebarItem('approval', 'Review & Approval', ShieldCheck, submittedApprovalCount, 'bg-rose-100 text-rose-800 border-rose-200')}

          {isAdmin && (
            <>
              {renderSectionHeader('Maintenance')}
              {renderSidebarItem('pm-scheduler', 'Preventive PM Scheduler', Calendar, overduePMsCount, 'bg-amber-100 text-amber-800 border-amber-200')}
            </>
          )}

          {isAdmin && (
            <>
              {renderSectionHeader('Assets')}
              {renderSidebarItem('equipment', 'Equipment Management', Cpu)}
              {renderSidebarItem('inventory', 'Spare Part Inventory', Package, lowStockSparePartsCount, 'bg-amber-100 text-amber-800 border-amber-200')}
            </>
          )}

          {renderSectionHeader('Reports')}
          {renderSidebarItem('report', 'Maintenance Report (Excel)', FileSpreadsheet)}

          {renderSectionHeader('Management')}
          {isAuthorizedForAccount && renderSidebarItem('account', 'Account Management', Users)}
          {renderSidebarItem('analytics', 'Cost & Performance', BarChart2)}
          {isAdmin && renderSidebarItem('audit-trail', 'Audit Trail', ShieldCheck)}
          {isAdmin && renderSidebarItem('security-rls', 'Security & RLS', ShieldCheck)}
          {(isAdmin || isSupervisor) && renderSidebarItem('whatsapp-settings', 'WhatsApp Settings', Settings)}
        </div>

        {/* User profile inside expanded sidebar footer */}
        {!isSidebarCollapsed && (
          <div className="p-3 border-t border-slate-100 bg-slate-50/50 shrink-0 text-left">
            <p className="text-[9px] text-slate-400 font-extrabold uppercase font-mono">Operator: {currentUser.role}</p>
            <h5 className="text-[11px] font-black text-slate-800 leading-tight truncate">{currentUser.full_name}</h5>
          </div>
        )}
      </aside>

      {/* ----------------- CONTENT CONTAINER AREA ----------------- */}
      <div className="flex-1 flex flex-col min-w-0 bg-slate-50/20">
        
        {/* MOBILE HEADER (HIDDEN ON DESKTOP) */}
        <div className="md:hidden flex items-center justify-between bg-slate-900 text-white px-4 py-3 shadow-md w-full">
          <div className="flex items-center gap-2">
            <Wrench className="w-5 h-5 text-indigo-400" />
            <span className="font-mono font-black text-xs uppercase tracking-widest text-slate-100">PETROCENTRAL CMMS</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[9px] bg-slate-800 border border-slate-700 text-indigo-300 font-bold px-2 py-0.5 rounded font-mono uppercase">
              {currentUser.role}
            </span>
          </div>
        </div>

        {/* Main interactive content frame */}
        <div className="flex-1 p-4 md:p-6 space-y-6">
          
          {/* Quick Stats Banner Ticker (Hidden on Mobile) */}
          <div className="hidden lg:flex items-center justify-between bg-white px-4 py-2.5 border border-slate-200 rounded-xl shadow-2xs">
            <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
              <Clock className="w-4 h-4 text-indigo-500 animate-pulse" />
              <span>Sistem Operasional Aktif</span>
            </div>
            <div className="flex items-center gap-2 text-[11px] text-slate-450 font-mono pr-2">
              <span>Total Database: <strong>{records.length}</strong> WO &bull; <strong>{equipment.length}</strong> Unit Mesin &bull; <strong>{sparePartsInventory.length}</strong> Suku Cadang</span>
            </div>
          </div>

          {/* ----------------- MOBILE PERSISTENT STICKY BOTTOM NAVIGATION BAR ----------------- */}
          <div className="md:hidden fixed bottom-1 left-3 right-3 bg-white/95 backdrop-blur-md border border-slate-200 shadow-2xl rounded-2xl p-1.5 flex justify-around items-center z-40 max-w-[95vw] mx-auto select-none">
            
            {/* Tab 1: Dashboard */}
            <button
              onClick={() => { setActiveTab('dashboard'); setIsMenuDrawerOpen(false); }}
              className={`flex flex-col items-center justify-center p-2 rounded-xl transition-all cursor-pointer min-w-[50px] ${
                activeTab === 'dashboard' ? 'text-indigo-600 bg-indigo-50' : 'text-slate-500 hover:text-indigo-600'
              }`}
            >
              <BarChart2 className="w-5 h-5 shrink-0" />
              <span className="text-[9px] font-bold mt-0.5">Beranda</span>
            </button>

            {/* Tab 2: Work Orders */}
            <button
              onClick={() => { setActiveTab('work-orders'); setIsMenuDrawerOpen(false); }}
              className={`flex flex-col items-center justify-center p-2 rounded-xl transition-all cursor-pointer relative min-w-[50px] ${
                activeTab === 'work-orders' ? 'text-indigo-600 bg-indigo-50' : 'text-slate-500 hover:text-indigo-600'
              }`}
            >
              <FileText className="w-5 h-5 shrink-0" />
              <span className="text-[9px] font-bold mt-0.5">WO</span>
              {activeWorkOrdersCount > 0 && (
                <span className="absolute top-1 right-1 flex h-4 w-4 items-center justify-center rounded-full bg-purple-500 text-[8px] font-bold text-white scale-90 leading-none">
                  {activeWorkOrdersCount}
                </span>
              )}
            </button>

            {/* Tab 3: Equipment */}
            <button
              onClick={() => { setActiveTab('equipment'); setIsMenuDrawerOpen(false); }}
              className={`flex flex-col items-center justify-center p-2 rounded-xl transition-all cursor-pointer min-w-[50px] ${
                activeTab === 'equipment' ? 'text-indigo-600 bg-indigo-50' : 'text-slate-500 hover:text-indigo-600'
              }`}
            >
              <Cpu className="w-5 h-5 shrink-0" />
              <span className="text-[9px] font-bold mt-0.5">Aset</span>
            </button>

            {/* Tab 4: Spare Parts */}
            <button
              onClick={() => { setActiveTab('inventory'); setIsMenuDrawerOpen(false); }}
              className={`flex flex-col items-center justify-center p-2 rounded-xl transition-all cursor-pointer relative min-w-[50px] ${
                activeTab === 'inventory' ? 'text-indigo-600 bg-indigo-50' : 'text-slate-500 hover:text-indigo-600'
              }`}
            >
              <Package className="w-5 h-5 shrink-0" />
              <span className="text-[9px] font-bold mt-0.5">Gudang</span>
              {lowStockSparePartsCount > 0 && (isAdmin || isSupervisor) && (
                <span className="absolute top-1 right-1 flex h-4 w-4 items-center justify-center rounded-full bg-amber-500 text-[8.5px] font-black text-slate-900 scale-90">
                  !
                </span>
              )}
            </button>

            {/* Tab 5: Hamburger / Menu More Drawer trigger */}
            <button
              onClick={() => setIsMenuDrawerOpen(!isMenuDrawerOpen)}
              className={`flex flex-col items-center justify-center p-2 rounded-xl transition-all cursor-pointer relative min-w-[50px] ${
                isMenuDrawerOpen ? 'text-indigo-600 bg-indigo-50' : 'text-slate-500'
              }`}
            >
              <Layers className="w-5 h-5 shrink-0" />
              <span className="text-[9px] font-bold mt-0.5">Lainnya</span>
              {(overduePMsCount > 0 || submittedApprovalCount > 0) && (
                <span className="absolute top-1 right-1 flex h-2.5 w-2.5 items-center justify-center rounded-full bg-rose-500" />
              )}
            </button>
          </div>

          {/* ----------------- MOBILE MENU OVERLAY DRAWER ----------------- */}
          {isMenuDrawerOpen && (
            <div className="md:hidden fixed inset-0 z-50 flex justify-end">
              {/* Backdrop screen */}
              <div 
                className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs transition-opacity"
                onClick={() => setIsMenuDrawerOpen(false)}
              />

              {/* Drawer container */}
              <div className="relative bg-white w-[280px] h-full shadow-2xl flex flex-col p-5 overflow-y-auto space-y-4 animate-in slide-in-from-right duration-200 border-l border-slate-100 pb-24">
                
                {/* Header */}
                <div className="flex items-center justify-between border-b pb-3 mb-2 shrink-0">
                  <div className="flex items-center gap-2">
                    <Layers className="w-4.5 h-4.5 text-indigo-600" />
                    <span className="font-mono font-black text-xs uppercase text-slate-800">NAVIGASI CMMS</span>
                  </div>
                  <button 
                    onClick={() => setIsMenuDrawerOpen(false)}
                    className="p-1 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-slate-800 transition-colors"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Menu Items for Mobile Drawer - Identical hierarchy and order */}
                <div className="flex-1 flex flex-col space-y-1 font-sans">
                  {renderSidebarItem('dashboard', 'Dashboard Operasional', BarChart2, undefined, '', true)}
                  {(isAdmin || isSupervisor) && renderSidebarItem('reliability', '📊 Reliability', Activity, undefined, '', true)}

                  {renderSectionHeader('Work Order', true)}
                  {renderSidebarItem('work-orders', 'Work Order Workflow', FileText, activeWorkOrdersCount, 'bg-purple-100 text-purple-800 border-purple-200', true)}
                  {renderSidebarItem('history', 'Work Order History', History, undefined, '', true)}
                  {isAuthorizedForApproval && renderSidebarItem('approval', 'Review & Approval', ShieldCheck, submittedApprovalCount, 'bg-rose-100 text-rose-800 border-rose-200', true)}

                  {isAdmin && (
                    <>
                      {renderSectionHeader('Maintenance', true)}
                      {renderSidebarItem('pm-scheduler', 'Preventive PM Scheduler', Calendar, overduePMsCount, 'bg-amber-100 text-amber-800 border-amber-200', true)}
                    </>
                  )}

                  {isAdmin && (
                    <>
                      {renderSectionHeader('Assets', true)}
                      {renderSidebarItem('equipment', 'Equipment Management', Cpu, undefined, '', true)}
                      {renderSidebarItem('inventory', 'Spare Part Inventory', Package, lowStockSparePartsCount, 'bg-amber-100 text-amber-800 border-amber-200', true)}
                    </>
                  )}

                  {renderSectionHeader('Reports', true)}
                  {renderSidebarItem('report', 'Maintenance Report (Excel)', FileSpreadsheet, undefined, '', true)}

                  {renderSectionHeader('Management', true)}
                  {isAuthorizedForAccount && renderSidebarItem('account', 'Account Management', Users, undefined, '', true)}
                  {renderSidebarItem('analytics', 'Cost & Performance', BarChart2, undefined, '', true)}
                  {isAdmin && renderSidebarItem('audit-trail', 'Audit Trail', ShieldCheck, undefined, '', true)}
                  {isAdmin && renderSidebarItem('security-rls', 'Security & RLS', ShieldCheck, undefined, '', true)}
                  {(isAdmin || isSupervisor) && renderSidebarItem('whatsapp-settings', 'WhatsApp Settings', Settings, undefined, '', true)}
                </div>

                {/* User footer profile inside Drawer */}
                <div className="border-t pt-4 shrink-0 text-left">
                  <p className="text-[10px] text-slate-400 font-extrabold uppercase font-mono">Operator Sesi</p>
                  <h5 className="text-[11px] font-black text-slate-800 leading-tight mt-0.5">{currentUser.full_name}</h5>
                  <p className="text-[9px] text-slate-500 font-mono mt-0.5">{currentUser.email}</p>
                </div>
              </div>
            </div>
          )}

          {/* ----------------- CORE VIEWS ----------------- */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 md:p-6 shadow-sm min-h-[500px]">
        {activeTab === 'dashboard' && (
          <MaintenanceDashboard 
            currentUser={currentUser}
            equipment={mappedMockEquipment}
            records={records}
            operatingHours={operatingHours}
            grandTotalCost={grandTotalCost}
            totalServicesCost={totalServicesCost}
            totalPartsCost={totalPartsCost}
            workOrders={workOrders}
            pms={pms}
            sparePartsInventory={sparePartsInventory}
            setActiveTab={(tab) => {
              if (tab === 'input') {
                setActiveTab('work-orders');
              } else if (tab === 'dashboard') {
                setActiveTab('dashboard');
              } else {
                setActiveTab('history');
              }
            }}
          />
        )}

        {activeTab === 'reliability' && (
          <Reliability 
            currentUser={currentUser}
            equipment={mappedMockEquipment}
            records={records}
            operatingHours={operatingHours}
            workOrders={workOrders}
            pms={pms}
          />
        )}

        {activeTab === 'history' && (
          <HistoricalMaintenance 
            currentUser={currentUser}
            records={recordsForView}
            equipment={mappedMockEquipment}
            users={users}
            spareParts={spareParts}
          />
        )}

        {activeTab === 'work-orders' && (
          <WorkOrderManagement 
            currentUser={currentUser}
            equipment={equipment}
            users={users}
            workOrders={workOrders}
            setWorkOrders={setWorkOrders}
            sparePartsInventory={sparePartsInventory}
            setSparePartsInventory={setSparePartsInventory}
            stockMovements={stockMovements}
            setStockMovements={setStockMovements}
            onAddLog={handleAddLog}
          />
        )}

        {activeTab === 'pm-scheduler' && (
          <PMScheduler 
            currentUser={currentUser}
            equipment={equipment}
            users={users}
            pms={pms}
            setPms={setPms}
            onAddLog={handleAddLog}
            onAddHistoricalRecord={handleAddHistoricalRecord}
          />
        )}

        {activeTab === 'equipment' && (
          <EquipmentManagement 
            currentUser={currentUser}
            equipment={equipment}
            setEquipment={setEquipment}
            onAddLog={handleAddLog}
            records={records}
            setRecords={setRecords}
            workOrders={workOrders}
            setWorkOrders={setWorkOrders}
            pms={pms}
            setPms={setPms}
            selectedPortalEquipment={selectedPortalEquipment}
            setSelectedPortalEquipment={setSelectedPortalEquipment}
          />
        )}

        {activeTab === 'inventory' && (
          <SparePartInventory 
            currentUser={currentUser}
            spareParts={sparePartsInventory}
            setSpareParts={setSparePartsInventory}
            stockMovements={stockMovements}
            setStockMovements={setStockMovements}
            onAddLog={handleAddLog}
            onNavigateToMovements={() => setActiveTab('movements')}
            users={users}
          />
        )}

        {activeTab === 'movements' && (
          <StockMovementHistory 
            stockMovements={stockMovements}
          />
        )}

        {activeTab === 'report' && (
          <MaintenanceReport 
            currentUser={currentUser}
            records={records}
            equipment={mappedMockEquipment}
            users={users}
            spareParts={spareParts}
            operatingHours={operatingHours}
            onAddLog={handleAddLog}
          />
        )}

        {activeTab === 'approval' && isAuthorizedForApproval && (
          <ApprovalManager 
            records={records}
            setRecords={setRecords}
            users={users}
            approvalLogs={approvalLogs}
            setApprovalLogs={setApprovalLogs}
            equipment={mappedMockEquipment}
            onAddLog={handleAddLog}
            sparePartInventory={sparePartsInventory}
            setSparePartInventory={setSparePartsInventory}
            maintenanceSpareParts={maintenanceSpareParts}
            stockMovements={stockMovements}
            setStockMovements={setStockMovements}
            currentUser={currentUser}
          />
        )}

        {activeTab === 'account' && isAuthorizedForAccount && (
          <AccountManagement 
            currentUser={currentUser}
            users={users}
            setUsers={setUsers}
            onAddLog={handleAddLog}
          />
        )}

        {activeTab === 'analytics' && (
          <EnterpriseAnalytics 
            currentUser={currentUser}
            records={records}
            equipment={mappedMockEquipment}
            users={users}
            pms={pms}
            workOrders={workOrders}
          />
        )}

        {activeTab === 'audit-trail' && (
          <AuditTrail 
            currentUser={currentUser}
          />
        )}

        {activeTab === 'security-rls' && (
          <SecurityRLSHub 
            currentUser={currentUser}
            onAddLog={handleAddLog}
          />
        )}

        {activeTab === 'whatsapp-settings' && (isAdmin || isSupervisor) && (
          <WhatsappNotificationSettings 
            currentUser={currentUser}
            onAddLog={handleAddLog}
          />
        )}
      </div>

      {/* GLOBAL PORTAL OVERLAY CONTAINER FOR ALL DEEP LINKS AND QUICK ACCESS */}
      {selectedPortalEquipment && (
        <EquipmentAssetPortal
          equipment={selectedPortalEquipment}
          onClose={() => {
            setSelectedPortalEquipment(null);
            if (window.location.pathname.includes('/equipment/') || window.location.hash.includes('/equipment/')) {
              window.history.pushState(null, '', '/');
            }
          }}
          records={records}
          setRecords={setRecords}
          workOrders={workOrders}
          setWorkOrders={setWorkOrders}
          pms={pms}
          setPms={setPms}
          currentUser={currentUser}
          onAddLog={handleAddLog}
        />
      )}

        </div>
      </div>
    </div>
  );
}
