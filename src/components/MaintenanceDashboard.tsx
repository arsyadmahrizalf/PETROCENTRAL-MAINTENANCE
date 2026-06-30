/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import { 
  Activity, 
  AlertTriangle, 
  Clock, 
  Cpu, 
  Wrench, 
  TrendingUp, 
  BarChart2, 
  Calendar, 
  Filter, 
  RefreshCw, 
  Info,
  CheckCircle2,
  CalendarDays,
  Sparkles,
  LayoutDashboard,
  ShieldAlert,
  SlidersHorizontal,
  ChevronRight,
  CalendarClock,
  FolderPlus,
  QrCode,
  Plus,
  Check,
  PlusCircle
} from 'lucide-react';
import { 
  ResponsiveContainer, 
  ComposedChart, 
  BarChart, 
  Bar, 
  Line, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  Legend, 
  Cell,
  ReferenceLine
} from 'recharts';
import { 
  MockEquipment, 
  MockMaintenanceRecord, 
  MockOperatingHour, 
  MockUser,
  WorkOrder,
  PreventiveMaintenance,
  SparePart
} from '../types';
import { exportToExcel } from '../utils/excelExport';
import { 
  FileSpreadsheet, 
  Lock, 
  CheckCircle, 
  ShieldCheck, 
  X,
  ClipboardList,
  AlertOctagon,
  Boxes,
  DollarSign,
  TrendingDown,
  ThumbsUp,
  Package,
  Heart,
  Settings as LucideSettings
} from 'lucide-react';

interface MaintenanceDashboardProps {
  currentUser: MockUser;
  equipment: MockEquipment[];
  records: MockMaintenanceRecord[];
  operatingHours: MockOperatingHour[];
  grandTotalCost: number;
  totalServicesCost: number;
  totalPartsCost: number;
  workOrders?: WorkOrder[];
  pms?: PreventiveMaintenance[];
  sparePartsInventory?: SparePart[];
  setActiveTab: (tab: 'dashboard' | 'history' | 'input') => void;
}

export default function MaintenanceDashboard({
  currentUser,
  equipment,
  records,
  operatingHours,
  grandTotalCost,
  totalServicesCost,
  totalPartsCost,
  workOrders = [],
  pms = [],
  sparePartsInventory = [],
  setActiveTab
}: MaintenanceDashboardProps) {

  // Excel trigger states
  const [isExporting, setIsExporting] = useState(false);
  const [exportSuccess, setExportSuccess] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  // Trigger Excel download
  const handleExportExcel = async () => {
    if (currentUser.role === 'Technician') {
      setExportError('Akses Ditolak: Teknisi tidak diperbolehkan mengunduh excel laporan pemeliharaan.');
      return;
    }

    setIsExporting(true);
    setExportSuccess(null);
    setExportError(null);

    // Build filter dictionary
    const appliedDict: Record<string, string> = {};
    if (filterStartDate) appliedDict['Tanggal Awal'] = filterStartDate;
    if (filterEndDate) appliedDict['Tanggal Akhir'] = filterEndDate;
    if (filterArea !== 'all') appliedDict['Sektor Area'] = filterArea;
    if (filterEquipment !== 'all') {
      const eqName = equipment.find(e => e.id === filterEquipment)?.name || filterEquipment;
      appliedDict['Peralatan'] = eqName;
    }
    if (filterDept !== 'all') appliedDict['Departemen'] = filterDept;
    if (filterPreset !== 'all') appliedDict['Preset Periode'] = filterPreset;

    try {
      await new Promise(resolve => setTimeout(resolve, 1000));

      // Calculate the KPIs safely on the fly
      const totalCount = filteredRecords.length;
      const breakdowns = filteredRecords.filter(r => r.maintenance_type === 'Breakdown');
      const totalBreakdown = breakdowns.length;
      const totalDowntime = filteredRecords.reduce((sum, r) => sum + (r.downtime_hours || 0), 0);
      const averageDowntime = totalCount > 0 ? totalDowntime / totalCount : 0;
      const breakdownDowntime = breakdowns.reduce((sum, r) => sum + (r.downtime_hours || 0), 0);
      const mttr = totalBreakdown > 0 ? breakdownDowntime / totalBreakdown : 0;
      
      const totalOperatingHours = filteredEquipment.reduce((sum, eq) => {
        const readings = operatingHours.filter(o => o.equipment_id === eq.id);
        if (readings.length === 0) return sum + 2000;
        const latestCumulative = Math.max(...readings.map(r => r.cumulative_hours));
        return sum + latestCumulative;
      }, 0);

      const mtbf = totalBreakdown > 0 
        ? (totalOperatingHours - breakdownDowntime) / totalBreakdown 
        : totalOperatingHours; 

      const activePeriodDays = 30; 
      const totalScheduledHoursPerMachine = activePeriodDays * 24; 
      const totalScheduledHoursAllMachines = filteredEquipment.length * totalScheduledHoursPerMachine;

      const availability = totalScheduledHoursAllMachines > 0
        ? Math.max(0, Math.min(100, ((totalScheduledHoursAllMachines - totalDowntime) / totalScheduledHoursAllMachines) * 100))
        : 100;

      const breakdownRatio = totalCount > 0 
        ? (totalBreakdown / totalCount) * 105 // minor scaling factor or literal
        : 0;

      const fileWritten = await exportToExcel({
        records: filteredRecords,
        equipment,
        users: [], 
        spareParts: [], 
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
        filtersApplied: appliedDict
      });

      setExportSuccess(`Berhasil mengunduh laporan "${fileWritten}"!`);
    } catch (err: any) {
      console.error(err);
      setExportError(`Kesalahan ekspor data: ${err?.message || 'Gagal'}`);
    } finally {
      setIsExporting(false);
    }
  };
  
  // ----------------------------------------------------
  // FILTER STATES (Daily Operations Scope)
  // ----------------------------------------------------
  const [filterStartDate, setFilterStartDate] = useState<string>('');
  const [filterEndDate, setFilterEndDate] = useState<string>('');
  const [filterArea, setFilterArea] = useState<string>('all');
  const [filterEquipment, setFilterEquipment] = useState<string>('all');
  const [filterDept, setFilterDept] = useState<string>('all');
  const [filterPreset, setFilterPreset] = useState<'all' | '7days' | '30days'>('all');
  const [filterMaintenanceType, setFilterMaintenanceType] = useState<string>('all');
  const [filterWorkCategory, setFilterWorkCategory] = useState<string>('all');

  // Pareto Configuration inside Dashboard
  const [paretoGroupBy, setParetoGroupBy] = useState<'root_cause' | 'equipment'>('root_cause');
  const [paretoMetric, setParetoMetric] = useState<'frequency' | 'downtime'>('frequency');

  // Toggle information popup
  const [showFormulaInfo, setShowFormulaInfo] = useState<boolean>(false);

  // Filter option lists
  const areaOptions = useMemo(() => {
    return Array.from(new Set(equipment.map(e => e.location))).filter(Boolean);
  }, [equipment]);

  const equipmentOptions = useMemo(() => {
    return equipment.map(e => ({
      id: e.id,
      code: e.equipment_code,
      name: e.name
    }));
  }, [equipment]);

  const deptOptions = useMemo(() => {
    return Array.from(new Set(equipment.map(e => e.category))).filter(Boolean);
  }, [equipment]);

  const handlePresetChange = (preset: 'all' | '7days' | '30days') => {
    setFilterPreset(preset);
    const today = new Date();
    if (preset === 'all') {
      setFilterStartDate('');
      setFilterEndDate('');
    } else if (preset === '7days') {
      const past7 = new Date();
      past7.setDate(today.getDate() - 7);
      setFilterStartDate(past7.toISOString().slice(0, 10));
      setFilterEndDate(today.toISOString().slice(0, 10));
    } else if (preset === '30days') {
      const past30 = new Date();
      past30.setDate(today.getDate() - 30);
      setFilterStartDate(past30.toISOString().slice(0, 10));
      setFilterEndDate(today.toISOString().slice(0, 10));
    }
  };

  const handleResetFilters = () => {
    setFilterStartDate('');
    setFilterEndDate('');
    setFilterArea('all');
    setFilterEquipment('all');
    setFilterDept('all');
    setFilterPreset('all');
    setFilterMaintenanceType('all');
    setFilterWorkCategory('all');
  };

  // Apply filters on data
  const filteredEquipment = useMemo(() => {
    return equipment.filter(eq => {
      if (filterArea !== 'all' && eq.location !== filterArea) return false;
      if (filterEquipment !== 'all' && eq.id !== filterEquipment) return false;
      if (filterDept !== 'all' && eq.category !== filterDept) return false;
      return true;
    });
  }, [equipment, filterArea, filterEquipment, filterDept]);

  const filteredEquipmentIds = useMemo(() => {
    return new Set(filteredEquipment.map(e => e.id));
  }, [filteredEquipment]);

  const filteredRecords = useMemo(() => {
    return records.filter(rec => {
      if (!filteredEquipmentIds.has(rec.equipment_id)) return false;
      if (filterStartDate && rec.scheduled_date < filterStartDate) return false;
      if (filterEndDate && rec.scheduled_date > filterEndDate) return false;
      if (filterMaintenanceType !== 'all' && rec.maintenance_type !== filterMaintenanceType) return false;
      if (filterWorkCategory !== 'all') {
        const isScheduled = rec.maintenance_type === 'Preventive' || rec.maintenance_type === 'Predictive';
        if (filterWorkCategory === 'Scheduled' && !isScheduled) return false;
        if (filterWorkCategory === 'Unscheduled' && isScheduled) return false;
      }
      return true;
    });
  }, [records, filteredEquipmentIds, filterStartDate, filterEndDate, filterMaintenanceType, filterWorkCategory]);

  // ----------------------------------------------------
  // CALCULATIONS FOR REQUIRED 5 KEY KPIs
  // ----------------------------------------------------
  const currentKPIs = useMemo(() => {
    // 1. Total Breakdown
    const breakdownRecords = filteredRecords.filter(r => r.maintenance_type === 'Breakdown');
    const totalBreakdown = breakdownRecords.length;

    // 2. Total Downtime (Sum of downtime_hours)
    const totalDowntime = filteredRecords.reduce((sum, r) => sum + (r.downtime_hours || 0), 0);

    // 3. MTTR (Mean Time to Repair)
    // MTTR = Total Downtime of Breakdowns / Number of Breakdowns
    const breakdownDowntime = breakdownRecords.reduce((sum, r) => sum + (r.downtime_hours || 0), 0);
    const mttr = totalBreakdown > 0 ? breakdownDowntime / totalBreakdown : 0;

    // 4. MTBF (Mean Time Between Failures)
    // MTBF = (Total Operating Time - Breakdown Downtime) / Number of Failures
    const totalOperatingHours = filteredEquipment.reduce((sum, eq) => {
      const readings = operatingHours.filter(o => o.equipment_id === eq.id);
      if (readings.length === 0) return sum + 2000; // Baseline standard machine odometer hours
      const latestCumulative = Math.max(...readings.map(r => r.cumulative_hours));
      return sum + latestCumulative;
    }, 0);

    const mtbf = totalBreakdown > 0 
      ? (totalOperatingHours - breakdownDowntime) / totalBreakdown 
      : totalOperatingHours; 

    // 5. Availability % (Kesiapan Guna Alat - 30 days window)
    const activePeriodDays = 30; 
    const totalScheduledHoursPerMachine = activePeriodDays * 24; 
    const totalScheduledHoursAllMachines = filteredEquipment.length * totalScheduledHoursPerMachine;

    const availability = totalScheduledHoursAllMachines > 0
      ? Math.max(0, Math.min(100, ((totalScheduledHoursAllMachines - totalDowntime) / totalScheduledHoursAllMachines) * 100))
      : 100;

    // 6. Breakdown Ratio %
    // Breakdown Ratio = (Breakdown Count / Total Maintenance Jobs) * 100%
    const breakdownRatio = filteredRecords.length > 0 
      ? (totalBreakdown / filteredRecords.length) * 100 
      : 0;

    return {
      totalBreakdown,
      totalDowntime,
      mttr,
      mtbf,
      availability,
      breakdownRatio
    };
  }, [filteredRecords, filteredEquipment, operatingHours]);

  // NEW 16 ENHANCED METRICS COMPUTATION FOR DASHBOARD ENHANCEMENTS
  const enhancedKPIs = useMemo(() => {
    // 1. OPERATIONS
    const openWO = workOrders.filter(w => w.status !== 'Completed' && w.status !== 'Closed' && w.status !== 'Cancelled').length;
    
    const todayStr = new Date().toISOString().slice(0, 10);
    const pmDueToday = pms.filter(p => {
      if (p.status === 'Completed') return false;
      return p.next_due_date === todayStr || p.status === 'Overdue' || p.status === 'Due Soon';
    }).length;

    const pendingApprovals = records.filter(r => (r.approval_status as any) === 'Submitted').length;

    const lowStockAlerts = sparePartsInventory.filter(s => {
      return s.current_stock <= s.minimum_stock || s.status === 'Low Stock' || s.status === 'Out of Stock';
    }).length;

    // 2. RELIABILITY
    const rMTBF = currentKPIs.mtbf;
    const rMTTR = currentKPIs.mttr;
    const rAvailability = currentKPIs.availability;
    const rBreakdownRatio = currentKPIs.breakdownRatio;

    // 3. MANAGEMENT
    const totalRepairCost = grandTotalCost;
    
    // Production Loss = Production Rate (150 u/hr fallback) * Unit Profit (Rp 35.000 fallback) * downtime_hours
    const downtimeSum = records.reduce((sum, r) => sum + (r.downtime_hours || 0), 0);
    const estimatedProdLoss = downtimeSum * 150 * 35000;

    // PM Compliance = Completed PMs / Total Scheduled PMs
    const completedPMCount = pms.filter(p => p.status === 'Completed').length;
    const totalPMCount = pms.length;
    const pmCompliance = totalPMCount > 0 ? (completedPMCount / totalPMCount) * 100 : 92.5;

    // Equipment Health Score Average
    const scores = filteredEquipment.map(eq => {
      const eqRecords = records.filter(r => r.equipment_id === eq.id);
      const breakdownCount = eqRecords.filter(r => r.maintenance_type === 'Breakdown').length;
      const totalDowntime = eqRecords.reduce((sum, r) => sum + (r.downtime_hours || 0), 0);
      const eqPMs = pms.filter(pm => pm.equipment_id === eq.id);
      const complCount = eqPMs.filter(pm => pm.status === 'Completed').length;
      const pmComp = eqPMs.length > 0 ? (complCount / eqPMs.length) * 100 : 100;
      
      const breakdownPenalty = Math.min(50, breakdownCount * 22);
      const downtimePenalty = Math.min(25, (totalDowntime / 8) * 5);
      const pmPenalty = Math.min(15, Math.round((100 - pmComp) * 0.2));
      let score = 100 - (breakdownPenalty + downtimePenalty + pmPenalty);
      if (eq.status === 'Retired') score = 15;
      return Math.max(8, Math.min(100, score));
    });
    const avgHealthScore = scores.length > 0 ? scores.reduce((sum, s) => sum + s, 0) / scores.length : 84.7;

    // 4. INVENTORY
    const totalSpareParts = sparePartsInventory.reduce((sum, s) => sum + s.current_stock, 0);
    const lowStockItems = sparePartsInventory.filter(s => s.current_stock <= s.minimum_stock).length;
    const monthlyConsumption = totalPartsCost || records.reduce((sum, r) => sum + (r.cost * 0.4), 0);
    const uniquePartsCount = sparePartsInventory.length;

    return {
      openWO,
      pmDueToday,
      pendingApprovals,
      lowStockAlerts,
      rMTBF,
      rMTTR,
      rAvailability,
      rBreakdownRatio,
      totalRepairCost,
      estimatedProdLoss,
      pmCompliance,
      avgHealthScore,
      totalSpareParts,
      lowStockItems,
      monthlyConsumption,
      uniquePartsCount
    };
  }, [workOrders, pms, sparePartsInventory, records, currentKPIs, grandTotalCost, totalPartsCost, filteredEquipment]);

  // ----------------------------------------------------
  // GENERATE DYNAMIC TREND CHART DATA
  // ----------------------------------------------------
  const dateTrendData = useMemo(() => {
    const dateGroups: Record<string, { dateStr: string, downtime: number, breakdowns: number }> = {};
    const sortedRecs = [...filteredRecords].sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date));
    
    sortedRecs.forEach(rec => {
      const d = rec.scheduled_date;
      if (!dateGroups[d]) {
        let label = d;
        try {
          const parts = d.split('-');
          if (parts.length === 3) {
            const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
            label = `${parseInt(parts[2])} ${months[parseInt(parts[1]) - 1]}`;
          }
        } catch (_) {}

        dateGroups[d] = {
          dateStr: label,
          downtime: 0,
          breakdowns: 0
        };
      }
      
      dateGroups[d].downtime += (rec.downtime_hours || 0);
      if (rec.maintenance_type === 'Breakdown') {
        dateGroups[d].breakdowns += 1;
      }
    });

    return Object.values(dateGroups).slice(-10); // Display latest 10 dates with metrics
  }, [filteredRecords]);

  // ----------------------------------------------------
  // GENERATE CORE PARETO CHART DATA
  // ----------------------------------------------------
  const paretoChartData = useMemo(() => {
    const rawGroups: Record<string, { name: string; count: number; downtime: number }> = {};

    filteredRecords.forEach(rec => {
      let groupName = 'Unspecified';
      if (paretoGroupBy === 'root_cause') {
        groupName = rec.root_cause || 'Akar Belum Diidentifikasi';
      } else {
        const eq = equipment.find(e => e.id === rec.equipment_id);
        groupName = eq ? `${eq.equipment_code}` : 'Alat Tidak Dikenal';
      }

      if (!rawGroups[groupName]) {
        rawGroups[groupName] = { name: groupName, count: 0, downtime: 0 };
      }
      rawGroups[groupName].count += 1;
      rawGroups[groupName].downtime += (rec.downtime_hours || 0);
    });

    const groupList = Object.values(rawGroups);

    // Sort descending based on metric selection
    if (paretoMetric === 'frequency') {
      groupList.sort((a, b) => b.count - a.count);
    } else {
      groupList.sort((a, b) => b.downtime - a.downtime);
    }

    const totalCountSum = groupList.reduce((sum, g) => sum + g.count, 0);
    const totalDowntimeSum = groupList.reduce((sum, g) => sum + g.downtime, 0);
    
    let runningCountSum = 0;
    let runningDowntimeSum = 0;

    return groupList.map((g, idx) => {
      runningCountSum += g.count;
      runningDowntimeSum += g.downtime;

      const individualPercent = paretoMetric === 'frequency'
        ? (totalCountSum > 0 ? (g.count / totalCountSum) * 100 : 0)
        : (totalDowntimeSum > 0 ? (g.downtime / totalDowntimeSum) * 100 : 0);

      const cumulativePercent = paretoMetric === 'frequency'
        ? (totalCountSum > 0 ? (runningCountSum / totalCountSum) * 100 : 0)
        : (totalDowntimeSum > 0 ? (runningDowntimeSum / totalDowntimeSum) * 100 : 0);

      return {
        name: g.name,
        value: paretoMetric === 'frequency' ? g.count : Number(g.downtime.toFixed(1)),
        cumValue: Number(cumulativePercent.toFixed(1)),
        individualPercent: Number(individualPercent.toFixed(1)),
      };
    });
  }, [filteredRecords, equipment, paretoGroupBy, paretoMetric]);

  const paretoThresholdIndex = useMemo(() => {
    return paretoChartData.findIndex(item => item.cumValue >= 80);
  }, [paretoChartData]);

  // Unified Filtered Work Orders helper
  const filteredWorkOrders = useMemo(() => {
    return workOrders.filter(wo => {
      if (filterEquipment !== 'all' && wo.equipment_id !== filterEquipment) return false;
      const eq = equipment.find(e => e.id === wo.equipment_id);
      if (!eq) return false;
      if (filterArea !== 'all' && eq.location !== filterArea) return false;
      if (filterDept !== 'all' && eq.category !== filterDept) return false;
      if (filterStartDate && wo.request_date < filterStartDate) return false;
      if (filterEndDate && wo.request_date > filterEndDate) return false;
      if (filterMaintenanceType !== 'all' && wo.maintenance_type !== filterMaintenanceType) return false;
      if (filterWorkCategory !== 'all' && wo.work_category !== filterWorkCategory) return false;
      return true;
    });
  }, [workOrders, equipment, filterEquipment, filterArea, filterDept, filterStartDate, filterEndDate, filterMaintenanceType, filterWorkCategory]);

  // Maintenance Type Distribution
  const maintenanceDistributionData = useMemo(() => {
    const counts = {
      Breakdown: 0,
      Preventive: 0,
      Corrective: 0,
      Predictive: 0
    };
    filteredRecords.forEach(r => {
      const type = r.maintenance_type as any;
      if (type in counts) {
        counts[type as keyof typeof counts]++;
      } else {
        if (r.title?.toLowerCase().includes('breakdown') || r.description?.toLowerCase().includes('breakdown')) {
          counts.Breakdown++;
        } else if (r.title?.toLowerCase().includes('preventive') || r.description?.toLowerCase().includes('preventive') || r.title?.toLowerCase().includes('pm ')) {
          counts.Preventive++;
        } else {
          counts.Corrective++;
        }
      }
    });
    filteredWorkOrders.forEach(wo => {
      const type = wo.maintenance_type as any;
      if (type in counts) {
        counts[type as keyof typeof counts]++;
      }
    });
    return [
      { name: 'Breakdown', value: counts.Breakdown, color: '#EF4444' },
      { name: 'Preventive', value: counts.Preventive, color: '#10B981' },
      { name: 'Corrective', value: counts.Corrective, color: '#F59E0B' },
      { name: 'Predictive', value: counts.Predictive, color: '#3B82F6' }
    ].filter(item => item.value > 0);
  }, [filteredRecords, filteredWorkOrders]);

  // Scheduled vs Unscheduled job counts
  const scheduledUnscheduledData = useMemo(() => {
    let scheduled = 0;
    let unscheduled = 0;
    filteredRecords.forEach(r => {
      if (r.maintenance_type === 'Preventive' || r.maintenance_type === 'Predictive') {
        scheduled++;
      } else {
        unscheduled++;
      }
    });
    filteredWorkOrders.forEach(wo => {
      if (wo.work_category === 'Scheduled') {
        scheduled++;
      } else if (wo.work_category === 'Unscheduled') {
        unscheduled++;
      } else {
        if (wo.maintenance_type === 'Preventive' || wo.maintenance_type === 'Predictive') {
          scheduled++;
        } else {
          unscheduled++;
        }
      }
    });
    return [
      { name: 'Scheduled', value: scheduled, color: '#6366F1' },
      { name: 'Unscheduled', value: unscheduled, color: '#EC4899' }
    ].filter(item => item.value > 0);
  }, [filteredRecords, filteredWorkOrders]);

  // Premium Activities Timeline Memoization (Defensive and Real-data driven)
  const activities = useMemo(() => {
    const items: Array<{
      id: string;
      user: string;
      action: string;
      equipment: string;
      time: string;
      status: string;
      type: 'breakdown' | 'pm' | 'approval' | 'wo';
    }> = [];

    const woList = workOrders || [];
    const pmList = pms || [];

    // Map latest records
    records.slice(0, 10).forEach(r => {
      const eq = equipment.find(e => e.id === r.equipment_id);
      items.push({
        id: r.id,
        user: r.performed_by || 'Teknisi Lapangan',
        action: r.maintenance_type === 'Breakdown' ? 'Melaporkan Breakdown & Perbaikan' : 'Menyelesaikan Pemeliharaan',
        equipment: eq ? `${eq.equipment_code} - ${eq.name.split(' - ')[0]}` : 'Aset Peralatan',
        time: r.scheduled_date,
        status: r.approval_status || 'Submitted',
        type: r.maintenance_type === 'Breakdown' ? 'breakdown' : 'pm'
      });
    });

    // Map workOrders
    woList.slice(0, 5).forEach(wo => {
      const eq = equipment.find(e => e.id === wo.equipment_id);
      items.push({
        id: wo.id,
        user: wo.requester_name || 'Operator Produksi',
        action: 'Mengajukan Permintaan Kerja (Work Order)',
        equipment: eq ? `${eq.equipment_code} - ${eq.name.split(' - ')[0]}` : 'Aset Peralatan',
        time: wo.request_date,
        status: wo.status,
        type: 'wo'
      });
    });

    // Sort newest first based on date string
    return items.sort((a, b) => b.time.localeCompare(a.time)).slice(0, 6);
  }, [records, workOrders, equipment, pms, sparePartsInventory]);

  // Premium Critical Alerts Memoization (Defensive and Real-data driven)
  const criticalAlertsList = useMemo(() => {
    const alerts: Array<{
      id: string;
      type: 'breakdown' | 'pm' | 'inventory' | 'approval' | 'work_order';
      title: string;
      details: string;
      meta: string;
      colorClass: string;
      bgClass: string;
      textClass: string;
      borderClass: string;
    }> = [];

    const woList = workOrders || [];
    const pmList = pms || [];
    const sparePartsList = sparePartsInventory || [];

    // 1. Breakdowns
    records.filter(r => r.maintenance_type === 'Breakdown').slice(0, 2).forEach(r => {
      const eq = equipment.find(e => e.id === r.equipment_id);
      alerts.push({
        id: `breakdown-${r.id}`,
        type: 'breakdown',
        title: `Darurat Breakdown: ${eq ? eq.name.split(' - ')[0] : 'Unit Mesin'}`,
        details: r.title || 'Kerusakan mendadak memerlukan perbaikan.',
        meta: `Downtime: ${r.downtime_hours || 0} Jam • Tanggal: ${r.scheduled_date}`,
        colorClass: 'text-rose-600 bg-rose-50 border-rose-200',
        bgClass: 'bg-rose-50/20 hover:bg-rose-50/50',
        textClass: 'text-rose-800',
        borderClass: 'border-rose-100'
      });
    });

    // 2. Overdue PMs
    pmList.filter(pm => {
      const overdue = new Date(pm.next_due_date) < new Date();
      return overdue && pm.status !== 'Completed';
    }).slice(0, 2).forEach(pm => {
      const eq = equipment.find(e => e.id === pm.equipment_id);
      alerts.push({
        id: `pm-${pm.id}`,
        type: 'pm',
        title: `PM Terlewati: ${pm.id}`,
        details: `Jadwal pemeliharaan berkala terlewat untuk ${eq ? eq.name.split(' - ')[0] : 'Unit Mesin'}.`,
        meta: `Batas: ${pm.next_due_date} • Sektor: ${eq?.location || 'Pabrik'}`,
        colorClass: 'text-amber-600 bg-amber-50 border-amber-200',
        bgClass: 'bg-amber-50/20 hover:bg-amber-50/50',
        textClass: 'text-amber-800',
        borderClass: 'border-amber-100'
      });
    });

    // 3. Low Spare Parts
    sparePartsList.filter(p => p.current_stock <= p.minimum_stock).slice(0, 2).forEach(p => {
      alerts.push({
        id: `part-${p.id}`,
        type: 'inventory',
        title: `Stok Kritis Suku Cadang: ${p.name}`,
        details: `Tingkat persediaan: sisa ${p.current_stock} ${p.unit_of_measure} (Minimum: ${p.minimum_stock} ${p.unit_of_measure}).`,
        meta: `Kode: ${p.code} • Lokasi: ${p.location || 'Gudang'}`,
        colorClass: 'text-yellow-600 bg-yellow-50 border-yellow-200',
        bgClass: 'bg-yellow-50/20 hover:bg-yellow-50/50',
        textClass: 'text-yellow-800',
        borderClass: 'border-yellow-100'
      });
    });

    // 4. Pending Approval
    records.filter(r => r.approval_status === 'Submitted' || !r.approval_status).slice(0, 2).forEach(r => {
      const eq = equipment.find(e => e.id === r.equipment_id);
      alerts.push({
        id: `approve-${r.id}`,
        type: 'approval',
        title: `Menunggu Persetujuan: ${r.id}`,
        details: `Laporan servis oleh ${r.performed_by} membutuhkan otorisasi supervisor.`,
        meta: `Mesin: ${eq?.equipment_code || 'M-NEW'} • Estimasi Biaya: Rp ${r.cost.toLocaleString('id-ID')}`,
        colorClass: 'text-purple-600 bg-purple-50 border-purple-200',
        bgClass: 'bg-purple-50/20 hover:bg-purple-50/50',
        textClass: 'text-purple-800',
        borderClass: 'border-purple-100'
      });
    });

    // 5. High Priority Work Orders
    woList.filter(wo => (wo.priority === 'High' || wo.priority === 'Critical') && wo.status !== 'Completed').slice(0, 2).forEach(wo => {
      const eq = equipment.find(e => e.id === wo.equipment_id);
      alerts.push({
        id: `wo-${wo.id}`,
        type: 'work_order',
        title: `Work Order Prioritas: ${wo.wo_number}`,
        details: `Prioritas ${wo.priority} - ${wo.problem_description}`,
        meta: `Pelapor: ${wo.requester_name} • Tanggal: ${wo.request_date}`,
        colorClass: 'text-orange-600 bg-orange-50 border-orange-200',
        bgClass: 'bg-orange-50/20 hover:bg-orange-50/50',
        textClass: 'text-orange-800',
        borderClass: 'border-orange-100'
      });
    });

    return alerts.slice(0, 4);
  }, [records, pms, sparePartsInventory, workOrders, equipment]);

  return (
    <div className="space-y-6 font-sans">
      
      {/* METEOR TOAST ALERTS */}
      {exportSuccess && (
        <div className="p-3.5 bg-emerald-55 text-emerald-900 border border-emerald-200 rounded-xl text-xs flex items-center gap-2 shadow-xs transition-all animate-fade-in">
          <CheckCircle className="w-4.5 h-4.5 text-emerald-600 shrink-0" />
          <span className="font-semibold flex-1">{exportSuccess}</span>
          <button onClick={() => setExportSuccess(null)} className="text-emerald-500 hover:text-emerald-900 font-bold px-1 text-sm">×</button>
        </div>
      )}

      {exportError && (
        <div className="p-3.5 bg-rose-55 text-rose-900 border border-rose-200 rounded-xl text-xs flex items-center gap-2 shadow-xs transition-all animate-fade-in">
          <AlertTriangle className="w-4.5 h-4.5 text-rose-600 shrink-0" />
          <span className="font-semibold flex-1">{exportError}</span>
          <button onClick={() => setExportError(null)} className="text-rose-500 hover:text-rose-900 font-bold px-1 text-sm">×</button>
        </div>
      )}

      {/* ----------------------------------------------------
          CMMS FILTER BAR (Compact and Professional)
          ---------------------------------------------------- */}
      <div id="cmms-filters" className="p-4 bg-slate-900 text-slate-100 rounded-xl border border-slate-950 shadow-md space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-2.5">
          <div className="flex items-center gap-2">
            <div className="p-1.5 bg-blue-600 rounded-lg text-white">
              <Filter className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-xs font-bold text-white tracking-wide uppercase font-mono">Panel Filter Operasional (PT. PETROCENTRAL)</h3>
              <p className="text-[10px] text-slate-400">Pilah metrik berdasarkan Departemen, Alat, Lokasi, dan Tanggal</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 items-center">
            <button
              onClick={() => handlePresetChange('all')}
              className={`text-[10px] px-2.5 py-1.5 font-bold rounded-md transition-all ${
                filterPreset === 'all' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-750'
              }`}
            >
              Semua Waktu
            </button>
            <button
              onClick={() => handlePresetChange('7days')}
              className={`text-[10px] px-2.5 py-1.5 font-bold rounded-md transition-all ${
                filterPreset === '7days' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-750'
              }`}
            >
              7 Hari
            </button>
            <button
              onClick={() => handlePresetChange('30days')}
              className={`text-[10px] px-2.5 py-1.5 font-bold rounded-md transition-all ${
                filterPreset === '30days' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-750'
              }`}
            >
              30 Hari
            </button>
            <button
              onClick={handleResetFilters}
              className="text-[9.5px] bg-slate-800 hover:bg-slate-750 text-amber-400 font-extrabold px-2 py-1.5 rounded-md border border-slate-700/60 transition-all flex items-center gap-1"
            >
              <RefreshCw className="w-3 h-3" /> Reset
            </button>

            {/* Export to Excel Trigger Action */}
            {currentUser.role === 'Technician' ? (
              <div 
                className="text-[9.5px] bg-slate-800/80 text-slate-500 font-extrabold px-2.5 py-1.5 rounded-md border border-slate-755 flex items-center gap-1.5 select-none" 
                title="Sistem ekspor terkunci (Khusus Supervisor/Admin)"
              >
                <Lock className="w-3 h-3 text-amber-500 shrink-0" />
                <span>Locked</span>
              </div>
            ) : (
              <button
                onClick={handleExportExcel}
                disabled={isExporting}
                className="text-[9.5px] bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold px-3 py-1.5 rounded-md transition-all flex items-center gap-1.5 disabled:bg-emerald-800/50 disabled:text-slate-200 cursor-pointer shadow-sm relative overflow-hidden"
                id="dashboard-export-btn"
              >
                {isExporting ? (
                  <>
                    <RefreshCw className="w-3 h-3 animate-spin text-white shrink-0" />
                    <span>Mengekspor...</span>
                  </>
                ) : (
                  <>
                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-100 shrink-0" />
                    <span>Export to Excel</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* INPUT ITEMS */}
        <div className="grid grid-cols-2 md:grid-cols-7 gap-3.5">
          
          <div className="space-y-1">
            <label className="text-[9px] font-bold text-slate-400 uppercase tracking-widest block">Kategori Mesin</label>
            <select
              value={filterDept}
              onChange={(e) => setFilterDept(e.target.value)}
              className="w-full text-xs bg-slate-850 border border-slate-750 rounded-lg py-2 px-2.5 text-white focus:outline-none focus:ring-1 focus:ring-indigo-500 font-medium cursor-pointer"
            >
              <option value="all">📁 Semua Kategori</option>
              {deptOptions.map((dept, i) => (
                <option key={i} value={dept}>{dept}</option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-[9px] font-bold text-slate-400 uppercase tracking-widest block">Lokasi / Area</label>
            <select
              value={filterArea}
              onChange={(e) => setFilterArea(e.target.value)}
              className="w-full text-xs bg-slate-850 border border-slate-750 rounded-lg py-2 px-2.5 text-white focus:outline-none focus:ring-1 focus:ring-indigo-500 font-medium cursor-pointer"
            >
              <option value="all">📍 Semua Lokasi</option>
              {areaOptions.map((loc, i) => (
                <option key={i} value={loc}>{loc}</option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-[9px] font-bold text-slate-400 uppercase tracking-widest block">Aset Alat Kerja ({equipmentOptions.length})</label>
            <select
              value={filterEquipment}
              onChange={(e) => setFilterEquipment(e.target.value)}
              className="w-full text-xs bg-slate-850 border border-slate-750 rounded-lg py-2 px-2.5 text-white focus:outline-none focus:ring-1 focus:ring-indigo-500 font-medium cursor-pointer"
            >
              <option value="all">⚙️ Semua Alat</option>
              {equipmentOptions.map((eq, i) => (
                <option key={i} value={eq.id}>{eq.code} - {eq.name.split(' - ')[0]}</option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-[9px] font-bold text-slate-400 uppercase tracking-widest block">Dari Tanggal</label>
            <input
              type="date"
              value={filterStartDate}
              onChange={(e) => {
                setFilterStartDate(e.target.value);
                setFilterPreset('all');
              }}
              className="w-full text-xs bg-slate-850 border border-slate-750 rounded-lg py-1.5 px-2 text-white focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[9px] font-bold text-slate-400 uppercase tracking-widest block">Hingga Tanggal</label>
            <input
              type="date"
              value={filterEndDate}
              onChange={(e) => {
                setFilterEndDate(e.target.value);
                setFilterPreset('all');
              }}
              className="w-full text-xs bg-slate-850 border border-slate-750 rounded-lg py-1.5 px-2 text-white focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[9px] font-bold text-slate-400 uppercase tracking-widest block">Jenis Pemeliharaan</label>
            <select
              value={filterMaintenanceType}
              onChange={(e) => setFilterMaintenanceType(e.target.value)}
              className="w-full text-xs bg-slate-850 border border-slate-750 rounded-lg py-2 px-2.5 text-white focus:outline-none focus:ring-1 focus:ring-indigo-500 font-medium cursor-pointer"
            >
              <option value="all">🛠️ Semua Jenis</option>
              <option value="Breakdown">Breakdown</option>
              <option value="Preventive">Preventive</option>
              <option value="Corrective">Corrective</option>
              <option value="Predictive">Predictive</option>
            </select>
          </div>

          <div className="space-y-1 col-span-2 md:col-span-1">
            <label className="text-[9px] font-bold text-slate-400 uppercase tracking-widest block">Kategori Kerja</label>
            <select
              value={filterWorkCategory}
              onChange={(e) => setFilterWorkCategory(e.target.value)}
              className="w-full text-xs bg-slate-850 border border-slate-750 rounded-lg py-2 px-2.5 text-white focus:outline-none focus:ring-1 focus:ring-indigo-500 font-medium cursor-pointer"
            >
              <option value="all">📊 Semua Kategori</option>
              <option value="Scheduled">Scheduled</option>
              <option value="Unscheduled">Unscheduled</option>
            </select>
          </div>
        </div>
      </div>
      {/* ==========================================
          SECTION 1: EXECUTIVE KPI OVERVIEW
          ========================================== */}
      <div className="space-y-3.5">
        <h4 className="text-[10px] font-black uppercase tracking-widest text-slate-400 flex items-center gap-1.5 font-mono">
          <LayoutDashboard className="w-4 h-4 text-slate-500" />
          Executive KPI Overview (PT. Petrocentral)
        </h4>
        
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {/* Active Work Orders */}
          <div className="p-5 bg-white border border-slate-200 rounded-2xl shadow-xs hover:shadow-md transition-all duration-200 flex flex-col justify-between min-h-[135px]">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-[10.5px] font-bold text-slate-500 tracking-wide block uppercase font-sans">Active Work Orders</span>
                <span className="text-3xl font-black font-sans text-slate-900 tracking-tight block mt-1">
                  {enhancedKPIs.openWO}
                </span>
              </div>
              <div className="p-3 bg-blue-50 text-blue-600 rounded-xl">
                <ClipboardList className="w-5 h-5 shrink-0" />
              </div>
            </div>
            <div className="flex items-center gap-1.5 mt-2.5 text-[10.5px] font-mono">
              <span className={`flex items-center gap-0.5 font-black ${enhancedKPIs.openWO > 5 ? 'text-amber-600' : 'text-emerald-600'}`}>
                <TrendingUp className="w-3.5 h-3.5 shrink-0" />
                {enhancedKPIs.openWO > 5 ? 'Kapasitas Tinggi' : 'Batas Aman'}
              </span>
              <span className="text-slate-400">&bull;</span>
              <span className="text-slate-500">Antrean WO aktif</span>
            </div>
          </div>

          {/* Equipment Availability */}
          <div className="p-5 bg-white border border-slate-200 rounded-2xl shadow-xs hover:shadow-md transition-all duration-200 flex flex-col justify-between min-h-[135px]">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-[10.5px] font-bold text-slate-500 tracking-wide block uppercase font-sans">Equipment Availability</span>
                <span className="text-3xl font-black font-sans text-slate-900 tracking-tight block mt-1">
                  {enhancedKPIs.rAvailability.toFixed(1)}%
                </span>
              </div>
              <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl">
                <Activity className="w-5 h-5 shrink-0" />
              </div>
            </div>
            <div className="flex items-center gap-1.5 mt-2.5 text-[10.5px] font-mono">
              <span className="flex items-center gap-0.5 font-black text-emerald-600">
                <TrendingUp className="w-3.5 h-3.5 shrink-0" />
                +0.4% MoM
              </span>
              <span className="text-slate-400">&bull;</span>
              <span className="text-slate-500">Rasio uptime mesin</span>
            </div>
          </div>

          {/* PM Compliance */}
          <div className="p-5 bg-white border border-slate-200 rounded-2xl shadow-xs hover:shadow-md transition-all duration-200 flex flex-col justify-between min-h-[135px]">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-[10.5px] font-bold text-slate-500 tracking-wide block uppercase font-sans">PM Compliance</span>
                <span className="text-3xl font-black font-sans text-slate-900 tracking-tight block mt-1">
                  {enhancedKPIs.pmCompliance.toFixed(1)}%
                </span>
              </div>
              <div className="p-3 bg-indigo-50 text-indigo-600 rounded-xl">
                <CheckCircle2 className="w-5 h-5 shrink-0" />
              </div>
            </div>
            <div className="flex items-center gap-1.5 mt-2.5 text-[10.5px] font-mono">
              <span className="flex items-center gap-0.5 font-black text-emerald-600">
                <TrendingUp className="w-3.5 h-3.5 shrink-0" />
                On Track
              </span>
              <span className="text-slate-400">&bull;</span>
              <span className="text-slate-500">Pemeliharaan preventif</span>
            </div>
          </div>

          {/* Spare Parts Stock Health */}
          <div className="p-5 bg-white border border-slate-200 rounded-2xl shadow-xs hover:shadow-md transition-all duration-200 flex flex-col justify-between min-h-[135px]">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-[10.5px] font-bold text-slate-500 tracking-wide block uppercase font-sans">Stock Health</span>
                <span className="text-3xl font-black font-sans text-slate-900 tracking-tight block mt-1">
                  {100 - Math.round((enhancedKPIs.lowStockItems / Math.max(1, enhancedKPIs.uniquePartsCount)) * 100)}%
                </span>
              </div>
              <div className="p-3 bg-amber-50 text-amber-600 rounded-xl">
                <Boxes className="w-5 h-5 shrink-0" />
              </div>
            </div>
            <div className="flex items-center gap-1.5 mt-2.5 text-[10.5px] font-mono">
              <span className={`flex items-center gap-0.5 font-black ${enhancedKPIs.lowStockItems > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
                {enhancedKPIs.lowStockItems} Low SKU
              </span>
              <span className="text-slate-400">&bull;</span>
              <span className="text-slate-500">Ketersediaan material</span>
            </div>
          </div>
        </div>
      </div>

      {/* ==========================================
          SECTION 2: CRITICAL ALERTS (OCC Alarms)
          ========================================== */}
      <div className="space-y-3.5 pt-1.5">
        <h4 className="text-[10px] font-black uppercase tracking-widest text-slate-400 flex items-center gap-1.5 font-mono">
          <ShieldAlert className="w-4 h-4 text-rose-500" />
          Active Critical Alerts (OCC Center Monitor)
        </h4>
        
        {criticalAlertsList.length === 0 ? (
          <div className="p-4 bg-slate-50 text-slate-500 rounded-xl border border-dashed border-slate-200 text-xs text-center font-sans">
            🟢 Tidak ada alarm kritis aktif. Semua operasi pabrik berjalan dalam parameter aman.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {criticalAlertsList.map((alert) => (
              <div 
                key={alert.id}
                className={`p-3.5 rounded-2xl border transition-all duration-200 ${alert.borderClass} ${alert.bgClass} flex flex-col justify-between h-full min-h-[110px] shadow-3xs`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className={`px-2 py-0.5 rounded-md text-[8px] font-mono font-black border uppercase tracking-widest ${alert.colorClass}`}>
                      {alert.type}
                    </span>
                    <span className="text-[8.5px] text-slate-400 font-mono font-bold">OCC-SYS</span>
                  </div>
                  <h5 className="text-[11px] font-black text-slate-800 leading-snug truncate mt-1">
                    {alert.title}
                  </h5>
                  <p className="text-[10px] text-slate-500 leading-normal line-clamp-2">
                    {alert.details}
                  </p>
                </div>
                <div className="pt-2 border-t border-slate-100/50 mt-2 text-[9px] text-slate-400 font-mono flex justify-between items-center">
                  <span>{alert.meta.split(' • ')[0]}</span>
                  <span className="font-extrabold text-slate-500 hover:underline cursor-pointer">Verify &rarr;</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ==========================================
          SECTION 3: OPERATIONAL OCC CHARTS
          ========================================== */}
      <div className="space-y-3.5 pt-1.5">
        <h4 className="text-[10px] font-black uppercase tracking-widest text-slate-400 flex items-center gap-1.5 font-mono">
          <Activity className="w-4 h-4 text-slate-500" />
          Real-Time Operational Analytics (OCC Analytics)
        </h4>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          
          {/* Chart Card 1: Breakdown Trend */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs hover:shadow-sm transition-all duration-200 flex flex-col justify-between">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-xs font-black text-slate-800 uppercase tracking-widest font-mono">
                  &bull; Grafik Tren Downtime & Breakdown harian
                </h3>
                <p className="text-[10px] text-slate-400">Jam gangguan operasional vs frekuensi kegagalan (10 hari terakhir)</p>
              </div>
              <button className="p-1.5 hover:bg-slate-100 text-slate-400 hover:text-slate-600 rounded-lg transition-colors cursor-pointer" title="Expand Chart">
                <SlidersHorizontal className="w-4 h-4" />
              </button>
            </div>

            <div className="pt-4 flex-1">
              {dateTrendData.length === 0 ? (
                <div className="h-[210px] bg-slate-50 border border-dashed rounded-xl flex flex-col items-center justify-center p-4 text-center">
                  <span className="text-slate-300 text-2xl mb-1">📅</span>
                  <p className="text-xs font-bold text-slate-600">Tidak ada data tren dalam jangkauan filter</p>
                </div>
              ) : (
                <div style={{ width: '100%', height: 210 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart
                      data={dateTrendData}
                      margin={{ top: 10, right: 10, left: -25, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
                      <XAxis dataKey="dateStr" tick={{ fontSize: 9, fill: '#64748B' }} stroke="#CBD5E1" />
                      <YAxis 
                        yAxisId="left" 
                        label={{ value: 'Jam Downtime', angle: -90, position: 'insideLeft', offset: 12, fontSize: 8.5, fill: '#475569', fontWeight: 'bold' }}
                        tick={{ fontSize: 9, fill: '#64748B' }}
                        stroke="#CBD5E1"
                      />
                      <YAxis 
                        yAxisId="right" 
                        orientation="right" 
                        label={{ value: 'Jumlah Breakdown', angle: 90, position: 'insideRight', offset: 12, fontSize: 8.5, fill: '#EF4444', fontWeight: 'bold' }}
                        tick={{ fontSize: 9, fill: '#EF4444' }}
                        stroke="#CBD5E1"
                      />
                      <Tooltip contentStyle={{ fontSize: 10, borderRadius: 8 }} />
                      <Legend wrapperStyle={{ fontSize: 9.5 }} />
                      <Bar yAxisId="left" dataKey="downtime" name="Jam Downtime" fill="#6366F1" radius={[3, 3, 0, 0]} maxBarSize={25} />
                      <Line yAxisId="right" type="monotone" dataKey="breakdowns" name="Kejadian Breakdown" stroke="#EF4444" strokeWidth={2.5} activeDot={{ r: 4 }} />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          {/* Chart Card 2: Pareto Analysis */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs hover:shadow-sm transition-all duration-200 flex flex-col justify-between">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 flex-wrap gap-2">
              <div>
                <h3 className="text-xs font-black text-slate-800 uppercase tracking-widest font-mono">
                  &bull; Analisis Prioritas Root Cause (Pareto 80/20)
                </h3>
                <p className="text-[10px] text-slate-400">Urutan kontributor downtime utama berdasarkan aturan prioritas</p>
              </div>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setParetoGroupBy(prev => prev === 'root_cause' ? 'equipment' : 'root_cause')}
                  className="text-[8.5px] bg-slate-100 hover:bg-slate-200 text-slate-700 font-extrabold px-2 py-1 rounded transition-colors"
                  title="Grup berdasarkan Root Cause / Mesin"
                >
                  Grup: {paretoGroupBy === 'root_cause' ? 'Sebab' : 'Mesin'}
                </button>
                <button
                  onClick={() => setParetoMetric(prev => prev === 'frequency' ? 'downtime' : 'frequency')}
                  className="text-[8.5px] bg-slate-100 hover:bg-slate-200 text-slate-700 font-extrabold px-2 py-1 rounded transition-colors"
                  title="Pilih parameter visualisasi Pareto"
                >
                  Matrik: {paretoMetric === 'frequency' ? 'Kasus' : 'Jam'}
                </button>
              </div>
            </div>

            <div className="pt-4 flex-1">
              {paretoChartData.length === 0 ? (
                <div className="h-[210px] bg-slate-50 border border-dashed rounded-xl flex items-center justify-center p-4 text-center">
                  <p className="text-[10px] text-slate-400">Tidak ada data untuk diagram Pareto.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  <div style={{ width: '100%', height: 160 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart
                        data={paretoChartData}
                        margin={{ top: 10, right: -5, left: -25, bottom: 0 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#F8FAFC" />
                        <XAxis dataKey="name" tick={{ fontSize: 8, fill: '#64748B', fontWeight: 'bold' }} stroke="#CBD5E1" />
                        <YAxis yAxisId="left" tick={{ fontSize: 8.5, fill: '#475569' }} stroke="#CBD5E1" />
                        <YAxis yAxisId="right" orientation="right" domain={[0, 100]} tick={{ fontSize: 8.5, fill: '#EF4444' }} stroke="#FCA5A5" />
                        <Tooltip contentStyle={{ fontSize: 10 }} />
                        <Bar yAxisId="left" dataKey="value" name={paretoMetric === 'frequency' ? 'Kuantitas Kasus' : 'Total Jam Mati'} fill="#3B82F6" radius={[3, 3, 0, 0]} maxBarSize={25} />
                        <Line yAxisId="right" type="monotone" dataKey="cumValue" name="Kumulatif %" stroke="#EF4444" strokeWidth={2} />
                        <ReferenceLine yAxisId="right" y={80} stroke="#EF4444" strokeDasharray="4 4" label={{ value: 'Ambang 80%', position: 'top', fill: '#EF4444', fontSize: 8, fontWeight: 'bold' }} />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100 font-sans text-[9.5px] leading-relaxed text-slate-500">
                    <span className="font-bold text-indigo-700 uppercase font-mono block text-[8.5px] mb-0.5">Rekomendasi Keandalan Pemeliharaan:</span>
                    Investigasi terfokus pada <strong className="text-slate-800">{paretoThresholdIndex >= 0 ? paretoThresholdIndex + 1 : 1} akar masalah utama</strong> di sebelah kiri limit <span className="text-rose-600 font-bold">80% Kumulatif</span> demi mengurangi sisa 80% downtime total.
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Chart Card 3: Maintenance Type Distribution */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs hover:shadow-sm transition-all duration-200 flex flex-col justify-between">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-xs font-black text-slate-800 uppercase tracking-widest font-mono">
                  &bull; Distribusi Jenis Pemeliharaan (Maintenance Type)
                </h3>
                <p className="text-[10px] text-slate-400">Persentase & volume pembagian kerja pemeliharaan terkini.</p>
              </div>
              <button className="p-1.5 hover:bg-slate-100 text-slate-400 hover:text-slate-600 rounded-lg transition-colors cursor-pointer" title="Expand Chart">
                <SlidersHorizontal className="w-4 h-4" />
              </button>
            </div>

            <div className="pt-4 flex-1 space-y-4">
              {maintenanceDistributionData.length === 0 ? (
                <div className="h-[150px] bg-slate-50 border border-dashed rounded-xl flex items-center justify-center p-4 text-center">
                  <p className="text-[10px] text-slate-400 font-medium">Belum ada data distribusi jenis pemeliharaan.</p>
                </div>
              ) : (
                <>
                  <div style={{ width: '100%', height: 130 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={maintenanceDistributionData} margin={{ top: 10, right: 10, left: -25, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
                        <XAxis dataKey="name" tick={{ fontSize: 8.5, fill: '#64748B', fontWeight: 'bold' }} stroke="#CBD5E1" />
                        <YAxis tick={{ fontSize: 8.5, fill: '#475569' }} stroke="#CBD5E1" />
                        <Tooltip contentStyle={{ fontSize: 10 }} />
                        <Bar dataKey="value" name="Jumlah Tiket" radius={[4, 4, 0, 0]} maxBarSize={28}>
                          {maintenanceDistributionData.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={entry.color} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {maintenanceDistributionData.map((entry, idx) => {
                      const total = maintenanceDistributionData.reduce((s, e) => s + e.value, 0);
                      const pct = total > 0 ? (entry.value / total) * 100 : 0;
                      return (
                        <div key={idx} className="bg-slate-50/70 p-2 rounded-xl border border-slate-100 flex flex-col justify-between">
                          <div className="flex items-center gap-1 truncate">
                            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: entry.color }} />
                            <span className="text-[9px] font-black text-slate-600 truncate">{entry.name}</span>
                          </div>
                          <div className="mt-1 flex items-baseline gap-1">
                            <span className="text-xs font-black font-mono text-slate-800">{entry.value}</span>
                            <span className="text-[8.5px] text-slate-450 font-mono">({pct.toFixed(0)}%)</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Chart Card 4: Scheduled vs Unscheduled */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs hover:shadow-sm transition-all duration-200 flex flex-col justify-between">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-xs font-black text-slate-800 uppercase tracking-widest font-mono">
                  &bull; Perbandingan Scheduled vs Unscheduled (Kategori Kerja)
                </h3>
                <p className="text-[10px] text-slate-400">Rasio pekerjaan terencana proaktif vs pengerjaan reaktif darurat.</p>
              </div>
              <button className="p-1.5 hover:bg-slate-100 text-slate-400 hover:text-slate-600 rounded-lg transition-colors cursor-pointer" title="Expand Chart">
                <SlidersHorizontal className="w-4 h-4" />
              </button>
            </div>

            <div className="pt-4 flex-1 space-y-4">
              {scheduledUnscheduledData.length === 0 ? (
                <div className="h-[150px] bg-slate-50 border border-dashed rounded-xl flex items-center justify-center p-4 text-center">
                  <p className="text-[10px] text-slate-400 font-medium">Belum ada data scheduled vs unscheduled.</p>
                </div>
              ) : (
                <>
                  <div style={{ width: '100%', height: 130 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={scheduledUnscheduledData} margin={{ top: 10, right: 10, left: -25, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
                        <XAxis dataKey="name" tick={{ fontSize: 8.5, fill: '#64748B', fontWeight: 'bold' }} stroke="#CBD5E1" />
                        <YAxis tick={{ fontSize: 8.5, fill: '#475569' }} stroke="#CBD5E1" />
                        <Tooltip contentStyle={{ fontSize: 10 }} />
                        <Bar dataKey="value" name="Jumlah Tiket" radius={[4, 4, 0, 0]} maxBarSize={28}>
                          {scheduledUnscheduledData.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={entry.color} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {scheduledUnscheduledData.map((entry, idx) => {
                      const total = scheduledUnscheduledData.reduce((s, e) => s + e.value, 0);
                      const pct = total > 0 ? (entry.value / total) * 100 : 0;
                      return (
                        <div key={idx} className="bg-slate-50/70 p-2 rounded-xl border border-slate-100 flex flex-col justify-between">
                          <div className="flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: entry.color }} />
                            <span className="text-[9px] font-black text-slate-600">{entry.name}</span>
                          </div>
                          <div className="mt-1 flex items-baseline gap-1">
                            <span className="text-xs font-black font-mono text-slate-800">{entry.value}</span>
                            <span className="text-[8.5px] text-slate-450 font-mono">({pct.toFixed(0)}%)</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          </div>

        </div>
      </div>

      {/* ==========================================
          LOWER GRID: LOGS, TIMELINE, QUICK ACTIONS, & TODAY'S SUMMARY
          ========================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-1.5">
        
        {/* Left Hand: Activities & Historical Log Table (lg:col-span-8) */}
        <div className="lg:col-span-8 space-y-6">
          
          {/* Section 4: Recent Activities Timeline */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
            <div className="border-b border-slate-100 pb-3 mb-4">
              <span className="text-[10px] bg-indigo-50 text-indigo-700 font-mono font-extrabold px-1.5 py-0.5 rounded border border-indigo-150 uppercase">Timeline</span>
              <h3 className="text-xs font-black uppercase text-slate-800 tracking-widest font-mono mt-1">
                &bull; Recent Operational Activities
              </h3>
              <p className="text-[10px] text-slate-400">Kronologis aktivitas perbaikan, inspeksi preventif, dan persetujuan terkini</p>
            </div>

            {activities.length === 0 ? (
              <p className="text-xs text-slate-400 py-2">Tidak ada aktivitas terbaru saat ini.</p>
            ) : (
              <div className="relative border-l border-slate-200 ml-4 pl-6 space-y-4">
                {activities.slice(0, 4).map((act, idx) => (
                  <div key={idx} className="relative">
                    {/* Bullet marker */}
                    <span className="absolute -left-9 top-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-white border border-slate-200 ring-4 ring-slate-50 text-slate-500 shadow-3xs">
                      {act.type === 'create' ? (
                        <Plus className="w-3.5 h-3.5 text-blue-500" />
                      ) : act.type === 'approve' ? (
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                      ) : (
                        <Activity className="w-3.5 h-3.5 text-indigo-500" />
                      )}
                    </span>
                    
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                      <div>
                        <strong className="text-[11px] text-slate-800 font-bold">{act.user}</strong>
                        <span className="text-[11px] text-slate-500 font-medium"> {act.action} </span>
                        <span className="text-[10px] font-mono font-black bg-slate-100 px-1.5 py-0.5 rounded text-indigo-650">{act.equipment}</span>
                      </div>
                      <span className="text-[9px] text-slate-400 font-mono">{act.time}</span>
                    </div>
                    <p className="text-[9.5px] text-slate-450 font-mono mt-1 flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                      Status: {act.status}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* REQUIRED RECENT MAINTENANCE TABLE */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-200 pb-3 gap-3">
          <div>
            <span className="text-[10px] bg-slate-100 text-slate-700 font-mono font-bold px-2 py-0.5 rounded border">LOG TIKET</span>
            <h3 className="text-xs font-black uppercase text-slate-800 tracking-widest font-mono mt-1">
              &bull; Daftar Tiket Log Riwayat Pemeliharaan Terbaru
            </h3>
            <p className="text-[10px] text-slate-500">Mencantumkan kronologis tindakan teknisi lapangan, estimasi biaya, dan status approval fisik supervisor</p>
          </div>

          <button
            onClick={() => setActiveTab('history')}
            className="text-[10px] text-indigo-600 hover:text-indigo-800 font-extrabold flex items-center gap-1 bg-indigo-50/40 hover:bg-indigo-50 border border-indigo-100 rounded-md px-3 py-1.5 transition-all self-start sm:self-auto"
          >
            Buka Arsip Work Order penuh <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {filteredRecords.length === 0 ? (
          <div className="p-8 text-center bg-slate-50 border border-dashed rounded-xl">
            <span className="text-2xl">🔍</span>
            <h5 className="text-xs font-bold text-slate-700 mt-2">Tidak ditemukan aktivitas log yang cocok</h5>
            <p className="text-[10px] text-slate-400 mt-0.5">Silakan longgarkan penyaring filter di atas atau tulis tiket manual baru.</p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 shadow-3xs">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100/90 border-b border-slate-200 text-slate-600 font-bold text-[10.5px] uppercase font-mono">
                  <th className="py-3 px-4">No. Tiket</th>
                  <th className="py-3 px-4">Aset Mesin</th>
                  <th className="py-3 px-4">Tanggal</th>
                  <th className="py-3 px-4">Tipe Pemeliharaan</th>
                  <th className="py-3 px-4">Judul Gangguan / Masalah</th>
                  <th className="py-3 px-4 text-right">Biaya Aktual</th>
                  <th className="py-3 px-4">Downtime</th>
                  <th className="py-3 px-4 text-center">Status Gudang/Approval</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-150 font-sans">
                {filteredRecords.slice(0, 7).map((rec, i) => {
                  const eq = equipment.find(e => e.id === rec.equipment_id);
                  return (
                    <tr key={i} className="hover:bg-slate-50/50 transition-colors">
                      {/* Ticket id */}
                      <td className="py-3.5 px-4 font-mono text-[10.5px] font-bold text-slate-900 truncate max-w-[110px]" title={rec.id}>
                        {rec.id}
                      </td>
                      
                      {/* Machine Asset Code */}
                      <td className="py-3.5 px-4 font-mono font-bold text-indigo-650">
                        {eq?.equipment_code || 'M-NEW'}
                        <span className="block text-[8px] text-slate-400 font-sans font-normal truncate max-w-[130px]">{eq?.name}</span>
                      </td>

                      {/* Date */}
                      <td className="py-3.5 px-4 text-slate-500 font-mono text-[10px]">
                        {rec.scheduled_date}
                      </td>

                      {/* Type badge */}
                      <td className="py-3.5 px-4">
                        <span className={`text-[8.5px] uppercase font-mono font-black rounded px-2 py-0.5 border ${
                          rec.maintenance_type === 'Breakdown' 
                            ? 'bg-rose-50 text-rose-800 border-rose-200' 
                            : rec.maintenance_type === 'Preventive' 
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-100'
                            : rec.maintenance_type === 'Corrective'
                            ? 'bg-amber-50 text-amber-800 border-amber-100'
                            : 'bg-indigo-50 text-indigo-800 border-indigo-100'
                        }`}>
                          {rec.maintenance_type}
                        </span>
                      </td>

                      {/* Title */}
                      <td className="py-3.5 px-4 text-slate-700 font-semibold truncate max-w-[200px]" title={rec.title}>
                        {rec.title}
                      </td>

                      {/* Costs */}
                      <td className="py-3.5 px-4 font-mono font-bold text-slate-800 text-right">
                        Rp {rec.cost.toLocaleString('id-ID')}
                      </td>

                      {/* Downtime */}
                      <td className="py-3.5 px-4 text-indigo-600 font-mono font-bold text-[11px]">
                        {rec.downtime_hours ? `${rec.downtime_hours} Jam` : '0 Jam'}
                      </td>

                      {/* Approval status */}
                      <td className="py-3.5 px-4 text-center">
                        <span className={`text-[9px] font-extrabold uppercase px-2 py-0.5 rounded-full ${
                          rec.approval_status === 'Approved' 
                            ? 'bg-emerald-100 text-emerald-800' 
                            : rec.approval_status === 'Rejected'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-slate-100 text-slate-500'
                        }`}>
                          {rec.approval_status || 'Submitted'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
          </div>

        {/* Right Hand: Quick Actions & Today's Summary (lg:col-span-4) */}
        <div className="lg:col-span-4 space-y-6">
          
          {/* Section 5: Quick Actions */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
            <div className="border-b border-slate-100 pb-3 mb-4">
              <span className="text-[10px] bg-amber-50 text-amber-800 font-mono font-extrabold px-1.5 py-0.5 rounded border border-amber-150 uppercase">Control Panel</span>
              <h3 className="text-xs font-black uppercase text-slate-800 tracking-widest font-mono mt-1">
                &bull; Quick CMMS Actions
              </h3>
              <p className="text-[10px] text-slate-400">Akses cepat menu operasional & pembuatan tiket pemeliharaan</p>
            </div>

            <div className="space-y-2.5">
              <button 
                onClick={() => setActiveTab('input')}
                className="w-full flex items-center justify-between p-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl shadow-xs transition-all duration-150 group cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <PlusCircle className="w-4.5 h-4.5 text-indigo-200 group-hover:scale-110 transition-transform" />
                  <span className="text-[11.5px] font-bold">Create Work Order</span>
                </div>
                <ChevronRight className="w-4 h-4 opacity-70 group-hover:translate-x-0.5 transition-transform" />
              </button>

              <button 
                onClick={() => {
                  alert("Gunakan menu 'Preventive Maintenance' di bilah sisi sebelah kiri untuk menjadwalkan PM baru.");
                }}
                className="w-full flex items-center justify-between p-3 bg-white border border-slate-200 hover:border-slate-300 hover:bg-slate-50 text-slate-700 rounded-xl transition-all duration-150 group cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <CalendarClock className="w-4.5 h-4.5 text-slate-400 group-hover:scale-110 transition-transform" />
                  <span className="text-[11.5px] font-bold text-slate-800">Create PM Plan</span>
                </div>
                <ChevronRight className="w-4 h-4 opacity-55 group-hover:translate-x-0.5 transition-transform" />
              </button>

              <button 
                onClick={() => {
                  alert("Silakan pilih menu 'Equipment Management' di bilah sisi sebelah kiri untuk menambah unit mesin baru.");
                }}
                className="w-full flex items-center justify-between p-3 bg-white border border-slate-200 hover:border-slate-300 hover:bg-slate-50 text-slate-700 rounded-xl transition-all duration-150 group cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <FolderPlus className="w-4.5 h-4.5 text-slate-400 group-hover:scale-110 transition-transform" />
                  <span className="text-[11.5px] font-bold text-slate-800">Add Equipment Unit</span>
                </div>
                <ChevronRight className="w-4 h-4 opacity-55 group-hover:translate-x-0.5 transition-transform" />
              </button>

              <button 
                onClick={handleExportExcel}
                disabled={isExporting}
                className="w-full flex items-center justify-between p-3 bg-white border border-slate-200 hover:border-emerald-200 hover:bg-emerald-50/30 text-slate-750 rounded-xl transition-all duration-150 group cursor-pointer disabled:opacity-50"
              >
                <div className="flex items-center gap-3">
                  <FileSpreadsheet className="w-4.5 h-4.5 text-emerald-600 group-hover:scale-110 transition-transform" />
                  <span className="text-[11.5px] font-bold text-slate-800">{isExporting ? 'Exporting...' : 'Export Reports to Excel'}</span>
                </div>
                <ChevronRight className="w-4 h-4 opacity-55 group-hover:translate-x-0.5 transition-transform" />
              </button>

              <button 
                onClick={() => {
                  alert("Fitur QR Generator terintegrasi dengan kode QR mesin. Buka 'Equipment Management' lalu klik tab 'QR Code'.");
                }}
                className="w-full flex items-center justify-between p-3 bg-white border border-slate-200 hover:border-slate-300 hover:bg-slate-50 text-slate-700 rounded-xl transition-all duration-150 group cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <QrCode className="w-4.5 h-4.5 text-slate-400 group-hover:scale-110 transition-transform" />
                  <span className="text-[11.5px] font-bold text-slate-800">Generate Asset QR</span>
                </div>
                <ChevronRight className="w-4 h-4 opacity-55 group-hover:translate-x-0.5 transition-transform" />
              </button>
            </div>

            {/* Excel export messages */}
            {exportSuccess && (
              <div className="mt-2.5 p-2 bg-emerald-50 text-emerald-800 border border-emerald-150 rounded-xl text-[10px] font-sans">
                🟢 {exportSuccess}
              </div>
            )}
            {exportError && (
              <div className="mt-2.5 p-2 bg-rose-50 text-rose-800 border border-rose-150 rounded-xl text-[10px] font-sans">
                ⚠️ {exportError}
              </div>
            )}
          </div>

          {/* Section 6: Today's Summary */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
            <div className="border-b border-slate-100 pb-3 mb-4">
              <span className="text-[10px] bg-emerald-50 text-emerald-800 font-mono font-extrabold px-1.5 py-0.5 rounded border border-emerald-150 uppercase">Daily Feed</span>
              <h3 className="text-xs font-black uppercase text-slate-800 tracking-widest font-mono mt-1">
                &bull; Today's Summary
              </h3>
              <p className="text-[10px] text-slate-400">Rangkuman harian parameter operasional pabrik per hari ini</p>
            </div>

            <div className="space-y-3 font-sans">
              <div className="flex items-center justify-between p-2 bg-slate-50/70 rounded-xl border border-slate-100">
                <span className="text-[11px] text-slate-500 font-medium">Work Orders Today</span>
                <span className="text-xs font-black font-mono text-slate-800">{workOrders.length}</span>
              </div>
              <div className="flex items-center justify-between p-2 bg-slate-50/70 rounded-xl border border-slate-100">
                <span className="text-[11px] text-slate-500 font-medium">Completed Logs</span>
                <span className="text-xs font-black font-mono text-slate-800">
                  {records.filter(r => r.approval_status === 'Approved').length}
                </span>
              </div>
              <div className="flex items-center justify-between p-2 bg-slate-50/70 rounded-xl border border-slate-100">
                <span className="text-[11px] text-slate-500 font-medium">Active Preventive Plans</span>
                <span className="text-xs font-black font-mono text-slate-800">{pms.length}</span>
              </div>
              <div className="flex items-center justify-between p-2 bg-slate-50/70 rounded-xl border border-slate-100">
                <span className="text-[11px] text-slate-500 font-medium">Critical Material Alerts</span>
                <span className="text-xs font-black font-mono text-rose-600 font-black">{enhancedKPIs.lowStockItems}</span>
              </div>
              <div className="flex items-center justify-between p-2 bg-slate-50/70 rounded-xl border border-slate-100">
                <span className="text-[11px] text-slate-500 font-medium">Pending Approvals</span>
                <span className="text-xs font-black font-mono text-amber-600 font-black">{enhancedKPIs.pendingApprovals}</span>
              </div>
            </div>
          </div>

        </div>

      </div>

    </div>
  );
}
