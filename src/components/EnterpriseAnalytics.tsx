/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect } from 'react';
import { 
  DollarSign, 
  TrendingUp, 
  BarChart3, 
  PieChart as PieIcon, 
  Calculator, 
  Activity, 
  AlertTriangle, 
  TrendingDown, 
  Cpu, 
  ShieldAlert, 
  FileText,
  Wrench,
  ShieldCheck,
  Flame,
  Settings2,
  BookmarkCheck,
  Zap,
  Clock,
  ArrowRight,
  Info
} from 'lucide-react';
import { 
  AreaChart, 
  Area, 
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

import { 
  MockEquipment, 
  MockMaintenanceRecord, 
  MockUser, 
  PreventiveMaintenance,
  WorkOrder
} from '../types';
import { addAuditLog } from '../utils/enterpriseHelpers';

interface EnterpriseAnalyticsProps {
  currentUser: MockUser;
  records: MockMaintenanceRecord[];
  equipment: any[]; // Supports both Equipment and MockEquipment structures
  users: MockUser[];
  pms: PreventiveMaintenance[];
  workOrders: WorkOrder[];
}

// Default production loss rates mapping (customizable by user)
interface EquipmentProdParams {
  rate: number;       // units per hour
  profit: number;     // profit in IDR per unit
}

export default function EnterpriseAnalytics({
  currentUser,
  records,
  equipment: passedEquipment,
  users,
  pms,
  workOrders
}: EnterpriseAnalyticsProps) {
  // Sub-tabs: 'cost' | 'downtime' | 'health'
  const [activeSubTab, setActiveSubTab] = useState<'cost' | 'downtime' | 'health'>('cost');

  // Interactive configurations for Production Loss Calculator
  const [prodParams, setProdParams] = useState<Record<string, EquipmentProdParams>>(() => {
    const saved = localStorage.getItem('cmms_prod_params_v1');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) {}
    }
    // High-density default fallbacks for standard equipments
    const defaults: Record<string, EquipmentProdParams> = {
      'e1111111-1111-1111-1111-111111111111': { rate: 120, profit: 45000 },  // Haas Machining Spindle VF-2
      'e2222222-2222-2222-2222-222222222222': { rate: 250, profit: 25000 },  // Fanuc Robotic Arm Arc 100
      'e3333333-3333-3333-3333-333333333333': { rate: 80,  profit: 90000 },  // Steam Boiler Miura LX-200
      'e4444444-4444-4444-4444-444444444444': { rate: 150, profit: 35000 },  // Conveyor System Belting
    };
    return defaults;
  });

  // State to support custom calculator sandbox
  const [sandboxRate, setSandboxRate] = useState<number>(150);
  const [sandboxProfit, setSandboxProfit] = useState<number>(35000);
  const [sandboxDowntime, setSandboxDowntime] = useState<number>(8);
  const [selectedEquipForLoss, setSelectedEquipForLoss] = useState<string>('e1111111-1111-1111-1111-111111111111');

  // Synchronise custom parameters in local storage
  const handleSaveProdParams = (equipId: string, rate: number, profit: number) => {
    const updated = {
      ...prodParams,
      [equipId]: { rate, profit }
    };
    setProdParams(updated);
    localStorage.setItem('cmms_prod_params_v1', JSON.stringify(updated));
    addAuditLog(
      currentUser.full_name,
      'Spare Part Adjustments',
      equipId,
      `Memperbarui parameter finansial kegagalan mesin (Rate: ${rate} u/jam, Profit: Rp ${profit.toLocaleString()}/unit).`
    );
  };

  // Harmonise Equipment items
  const mappedEquipment = useMemo(() => {
    return passedEquipment.map(e => ({
      id: e.id,
      equipment_code: e.equipment_code || e.code || 'EQ-N/A',
      name: e.name || 'Mesin Tanpa Nama',
      department: e.department || e.category || 'Machining',
      status: e.status || 'Running',
      area: e.area || e.location || 'Area Utama'
    }));
  }, [passedEquipment]);

  // ==========================================
  // MODULE 5: COST CATEGORIZATION & KPI COMPILER WITH INTEGRATED WORK ORDERS
  // ==========================================
  // Dynamic reporting filters
  const [filterEquipmentId, setFilterEquipmentId] = useState<string>('all');
  const [filterDepartment, setFilterDepartment] = useState<string>('all');
  const [filterArea, setFilterArea] = useState<string>('all');
  const [filterTechnicianId, setFilterTechnicianId] = useState<string>('all');
  const [filterStartDate, setFilterStartDate] = useState<string>('');
  const [filterEndDate, setFilterEndDate] = useState<string>('');

  const filterOptions = useMemo(() => {
    const equipList = mappedEquipment;
    const deptList = Array.from(new Set(mappedEquipment.map(e => e.department).filter(Boolean)));
    const areaList = Array.from(new Set(mappedEquipment.map(e => e.area).filter(Boolean)));
    const techList = users.filter(u => u.role === 'Technician' || u.role === 'Admin' || u.role === 'Supervisor');
    return {
      equipList,
      deptList,
      areaList,
      techList
    };
  }, [mappedEquipment, users]);

  const unifiedCostRecords = useMemo(() => {
    const list: Array<{
      id: string;
      ref: string;
      date: string; // YYYY-MM-DD
      equipmentId: string;
      equipmentName: string;
      department: string;
      area: string;
      technicianId: string;
      technicianName: string;
      sparePartCost: number;
      laborCost: number;
      contractorCost: number;
      miscCost: number;
      totalCost: number;
      type: string; // 'Preventive' | 'Corrective' etc.
    }> = [];

    // 1. Process static/historic maintenance records (with proportional default splits)
    records.forEach(rec => {
      const eq = mappedEquipment.find(e => e.id === rec.equipment_id);
      const recordTotal = rec.cost || 0;
      const spCost = Math.round(recordTotal * 0.35);
      const lbCost = Math.round(recordTotal * 0.30);
      
      const isExternal = rec.maintenance_type === 'Breakdown' || rec.maintenance_type === 'Corrective';
      const cnCost = isExternal ? Math.round(recordTotal * 0.23) : Math.round(recordTotal * 0.15);
      const msCost = recordTotal - (spCost + lbCost + cnCost);

      const techUser = users.find(u => u.full_name === rec.performed_by) || null;

      list.push({
        id: rec.id,
        ref: `REC-${rec.id.substring(0, 4).toUpperCase()}`,
        date: rec.scheduled_date || new Date().toISOString().substring(0, 10),
        equipmentId: rec.equipment_id,
        equipmentName: eq ? eq.name : 'Mesin Tanpa Nama',
        department: eq ? eq.department : 'Other',
        area: eq ? eq.area : 'Area Utama',
        technicianId: techUser ? techUser.id : 'idx-historic',
        technicianName: rec.performed_by || 'Teknisi Senior',
        sparePartCost: spCost,
        laborCost: lbCost,
        contractorCost: cnCost,
        miscCost: msCost,
        totalCost: recordTotal,
        type: rec.maintenance_type
      });
    });

    // 2. Process workOrders (that are 'Closed' or have tracking data, excluding Cancelled)
    workOrders.forEach(wo => {
      if (wo.status !== 'Cancelled' && (wo.status === 'Closed' || wo.status === 'Completed' || (wo.cost !== undefined && wo.cost > 0))) {
        const eq = mappedEquipment.find(e => e.id === wo.equipment_id);
        const recordTotal = wo.cost || 0;
        
        const spCost = wo.spare_part_cost || 0;
        const addCost = wo.additional_cost_total || 0;
        
        // Categorize additional costs if available
        let lbCost = 0;
        let cnCost = 0;
        let msCost = 0;
        
        if (wo.additional_costs) {
          wo.additional_costs.forEach(ac => {
            if (ac.category === 'Labor' || ac.category === 'Overtime') {
              lbCost += ac.amount;
            } else if (ac.category === 'External Contractor') {
              cnCost += ac.amount;
            } else {
              msCost += ac.amount;
            }
          });
        } else {
          // Fallback if no categorized cost but we have additional_cost_total
          lbCost = addCost;
        }

        list.push({
          id: wo.id,
          ref: wo.wo_number,
          date: wo.actual_completion_date || wo.request_date || new Date().toISOString().substring(0, 10),
          equipmentId: wo.equipment_id,
          equipmentName: wo.equipment_name || (eq ? eq.name : 'Mesin Tanpa Nama'),
          department: eq ? eq.department : 'Other',
          area: eq ? eq.area : 'Area Utama',
          technicianId: wo.assigned_technician_id || 'unassigned',
          technicianName: wo.assigned_technician_name || 'Belum Ditugaskan',
          sparePartCost: spCost,
          laborCost: lbCost,
          contractorCost: cnCost,
          miscCost: msCost,
          totalCost: recordTotal,
          type: wo.priority === 'Critical' ? 'Breakdown' : 'Corrective'
        });
      }
    });

    return list;
  }, [records, workOrders, mappedEquipment, users]);

  const filteredCostRecords = useMemo(() => {
    return unifiedCostRecords.filter(item => {
      if (filterEquipmentId !== 'all' && item.equipmentId !== filterEquipmentId) return false;
      if (filterDepartment !== 'all' && item.department !== filterDepartment) return false;
      if (filterArea !== 'all' && item.area !== filterArea) return false;
      if (filterTechnicianId !== 'all' && item.technicianId !== filterTechnicianId) return false;
      if (filterStartDate && item.date < filterStartDate) return false;
      if (filterEndDate && item.date > filterEndDate) return false;
      return true;
    });
  }, [unifiedCostRecords, filterEquipmentId, filterDepartment, filterArea, filterTechnicianId, filterStartDate, filterEndDate]);

  const costKPIStats = useMemo(() => {
    let totalSparePart = 0;
    let totalLabor = 0;
    let totalContractor = 0;
    let totalMisc = 0;

    const monthlyTrendMap: Record<string, { month: string; spare: number; labor: number; contractor: number; misc: number; total: number }> = {};
    const equipCostMap: Record<string, { name: string; code: string; cost: number }> = {};
    const deptCostMap: Record<string, number> = {};
    const typeCostMap: Record<string, number> = {
      'Preventive': 0,
      'Corrective': 0,
      'Breakdown': 0,
      'Predictive': 0
    };

    filteredCostRecords.forEach(item => {
      const recordTotal = item.totalCost;
      totalSparePart += item.sparePartCost;
      totalLabor += item.laborCost;
      totalContractor += item.contractorCost;
      totalMisc += item.miscCost;

      // Group by Month (YYYY-MM)
      const dateVal = new Date(item.date);
      const monthStr = dateVal.toLocaleString('id-ID', { month: 'short', year: 'numeric' });
      if (!monthlyTrendMap[monthStr]) {
        monthlyTrendMap[monthStr] = { month: monthStr, spare: 0, labor: 0, contractor: 0, misc: 0, total: 0 };
      }
      monthlyTrendMap[monthStr].spare += item.sparePartCost;
      monthlyTrendMap[monthStr].labor += item.laborCost;
      monthlyTrendMap[monthStr].contractor += item.contractorCost;
      monthlyTrendMap[monthStr].misc += item.miscCost;
      monthlyTrendMap[monthStr].total += recordTotal;

      // Group by Equipment
      if (!equipCostMap[item.equipmentId]) {
        equipCostMap[item.equipmentId] = { name: item.equipmentName, code: item.ref, cost: 0 };
      }
      equipCostMap[item.equipmentId].cost += recordTotal;

      // Group by Department
      deptCostMap[item.department] = (deptCostMap[item.department] || 0) + recordTotal;

      // Group by Type
      if (typeCostMap[item.type] !== undefined) {
        typeCostMap[item.type] += recordTotal;
      } else {
        typeCostMap['Corrective'] += recordTotal;
      }
    });

    const totalCost = totalSparePart + totalLabor + totalContractor + totalMisc;
    const monthTrendData = Object.values(monthlyTrendMap);
    const equipCostData = Object.values(equipCostMap)
      .sort((a, b) => b.cost - a.cost)
      .slice(0, 5);

    const deptCostData = Object.entries(deptCostMap).map(([name, cost]) => ({ name, value: cost }));
    const typeCostData = Object.entries(typeCostMap).map(([name, cost]) => ({ name, value: cost }));

    return {
      totalCost,
      sparePartCost: totalSparePart,
      laborCost: totalLabor,
      contractorCost: totalContractor,
      miscCost: totalMisc,
      monthTrendData,
      equipCostData,
      deptCostData,
      typeCostData
    };
  }, [filteredCostRecords]);

  // Colors for charts
  const COLORS = ['#818CF8', '#34D399', '#FB7185', '#F59E0B', '#A78BFA'];

  // ==========================================
  // MODULE 6: PRODUCTION LOSS REGIME
  // ==========================================
  const productionLossStats = useMemo(() => {
    let totalDowntimeHours = 0;
    let totalEstimatedLoss = 0;
    const monthlyLossMap: Record<string, { month: string; downtime: number; loss: number }> = {};
    const equipLossMap: Record<string, { name: string; code: string; loss: number; downtime: number }> = {};

    records.forEach(rec => {
      const downtime = rec.downtime_hours || 0;
      totalDowntimeHours += downtime;

      // Extract parameter values or fallback
      const params = prodParams[rec.equipment_id] || { rate: 100, profit: 35000 };
      const computedLoss = downtime * params.rate * params.profit;
      totalEstimatedLoss += computedLoss;

      // Monthly Trend Group
      const date = rec.scheduled_date ? new Date(rec.scheduled_date) : new Date();
      const monthStr = date.toLocaleString('id-ID', { month: 'short', year: 'numeric' });
      if (!monthlyLossMap[monthStr]) {
        monthlyLossMap[monthStr] = { month: monthStr, downtime: 0, loss: 0 };
      }
      monthlyLossMap[monthStr].downtime += downtime;
      monthlyLossMap[monthStr].loss += computedLoss;

      // Equipment Loss List
      const eq = mappedEquipment.find(e => e.id === rec.equipment_id);
      if (eq) {
        if (!equipLossMap[eq.id]) {
          equipLossMap[eq.id] = { name: eq.name, code: eq.equipment_code, loss: 0, downtime: 0 };
        }
        equipLossMap[eq.id].loss += computedLoss;
        equipLossMap[eq.id].downtime += downtime;
      }
    });

    const highestLossEquip = Object.values(equipLossMap)
      .sort((a, b) => b.loss - a.loss)[0] || { name: 'N/A', code: 'N/A', loss: 0 };

    const monthlyLossTrendData = Object.values(monthlyLossMap);

    return {
      totalDowntimeHours,
      totalEstimatedLoss,
      highestLossEquip,
      monthlyLossTrendData,
      equipLossList: Object.values(equipLossMap).sort((a,b) => b.loss - a.loss)
    };
  }, [records, mappedEquipment, prodParams]);

  // Interactive Live Calculation sandbox values
  const sandboxCalculatedLoss = useMemo(() => {
    return sandboxRate * sandboxProfit * sandboxDowntime;
  }, [sandboxRate, sandboxProfit, sandboxDowntime]);

  // Synchronize dropdown selection in sandbox to pre-set parameters
  useEffect(() => {
    const activeParams = prodParams[selectedEquipForLoss];
    if (activeParams) {
      setSandboxRate(activeParams.rate);
      setSandboxProfit(activeParams.profit);
    }
  }, [selectedEquipForLoss, prodParams]);


  // ==========================================
  // MODULE 7: EQUIPMENT HEALTH SCORE INDEX & RANKINGS
  // ==========================================
  const equipmentHealthScores = useMemo(() => {
    const scores = mappedEquipment.map(eq => {
      // 1. Gather all maintenance actions
      const eqRecords = records.filter(r => r.equipment_id === eq.id);
      const breakdownCount = eqRecords.filter(r => r.maintenance_type === 'Breakdown').length;
      const totalDowntime = eqRecords.reduce((sum, r) => sum + (r.downtime_hours || 0), 0);

      // 2. MTBF (Mean Time Between Failures)
      // Assume a standard context of 1440 hours available operational hours in the logging horizon (60 days)
      const operatingHorizon = 1440; 
      const activeRunningHours = operatingHorizon - totalDowntime;
      // MTBF = Operating Hours / Number of Failures
      const mtbf = breakdownCount > 0 ? parseFloat((activeRunningHours / breakdownCount).toFixed(1)) : operatingHorizon;

      // 3. MTTR (Mean Time To Repair)
      // MTTR = Total Breakdown Downtime Hours / Number of Breakdown Failures
      const breakdownRecords = eqRecords.filter(r => r.maintenance_type === 'Breakdown');
      const breakdownDowntime = breakdownRecords.reduce((sum, r) => sum + (r.downtime_hours || 0), 0);
      const mttr = breakdownRecords.length > 0 ? parseFloat((breakdownDowntime / breakdownRecords.length).toFixed(1)) : 0;

      // 4. PM Compliance
      // Percentage of preventive schedules completed for this specific equipment
      const eqPMs = pms.filter(pm => pm.equipment_id === eq.id);
      const completedPMs = eqPMs.filter(pm => pm.status === 'Completed').length;
      const pmCompliance = eqPMs.length > 0 ? Math.round((completedPMs / eqPMs.length) * 100) : 100;

      // 5. Calculate Health Score (%)
      // Standard Formula: Weighted dynamic score subtracting penalties from 100.
      // - Breakdown Penalty: 25 points off per breakdown (Max penalty 50)
      // - Downtime Penalty: Total downtime penalty ratio (downtime hours * 1.5, max penalty 25)
      // - MTTR Penalty: If MTTR > 4.0 Hrs, deduct 3 point per additional hour (max penalty 15)
      // - PM Compliance Penalty: (100 - pmCompliance) * 0.15 (max penalty 15)
      // - Out of service equipment penalty: if status is Retired, automatic zero.
      
      const breakdownPenalty = Math.min(50, breakdownCount * 22);
      const downtimePenalty = Math.min(25, (totalDowntime / 8) * 5); // 5 points per shift (8 hrs) of downtime
      const mttrPenalty = Math.min(15, mttr > 3 ? Math.round((mttr - 3) * 2.5) : 0);
      const pmPenalty = Math.min(15, Math.round((100 - pmCompliance) * 0.2));

      let score = 100 - (breakdownPenalty + downtimePenalty + mttrPenalty + pmPenalty);
      if (eq.status === 'Retired') {
        score = 15; // Machine is retired / scrapped
      } else if (eq.status === 'Standby' && score > 80) {
        score = Math.max(50, score - 15); // Standby machines slightly penalized or capped
      }

      // Constrain score between 5% and 100%
      const healthIndex = Math.max(8, Math.min(100, score));

      // Map status
      let healthStatus: 'Excellent' | 'Good' | 'Warning' | 'Critical' = 'Excellent';
      if (healthIndex < 45) {
        healthStatus = 'Critical';
      } else if (healthIndex < 72) {
        healthStatus = 'Warning';
      } else if (healthIndex < 88) {
        healthStatus = 'Good';
      }

      return {
        ...eq,
        breakdownCount,
        totalDowntime,
        mtbf,
        mttr,
        pmCompliance,
        healthIndex,
        healthStatus
      };
    });

    // Ranking Top 10 Critical Equipment (lowest health score first, sorting prioritizes breakdowns)
    const topCriticalRanking = [...scores]
      .sort((a, b) => {
        if (a.healthIndex !== b.healthIndex) {
          return a.healthIndex - b.healthIndex;
        }
        return b.breakdownCount - a.breakdownCount; // Ties broken by highest breakdown count
      })
      .slice(0, 10);

    return {
      allScores: scores,
      topCriticalRanking
    };
  }, [mappedEquipment, records, pms]);

  return (
    <div className="space-y-6" id="enterprise-analytics-engine">
      
      {/* Dynamic Master Banner */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between border-b border-slate-100 pb-5 gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-1 px-2.5 text-[10px] font-mono font-bold uppercase rounded-md bg-indigo-900 text-white">
              Executive View
            </span>
            <span className="text-[10px] uppercase font-mono text-indigo-500 font-black bg-indigo-55/80 px-2 py-0.5 rounded">
              Pristine BI Core
            </span>
          </div>
          <h2 className="text-xl font-black text-slate-900 tracking-tight mt-1.5 flex items-center gap-2">
            📊 Biaya, Keandalan & Kalkulator Loss Produksi
          </h2>
          <p className="text-xs text-slate-500 mt-1 max-w-2xl leading-normal">
            Pantau performa anggaran pemeliharaan, taksir kerugian finansial downtime secara instan, serta audit indeks keandalan mesin dengan parameter modular.
          </p>
        </div>

        {/* Navigation Selector */}
        <div className="flex bg-slate-100 p-1 rounded-xl border border-slate-200">
          <button
            onClick={() => setActiveSubTab('cost')}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-black transition-all cursor-pointer ${
              activeSubTab === 'cost'
                ? 'bg-white text-indigo-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <DollarSign className="w-3.5 h-3.5" />
            <span>Dashboard Biaya</span>
          </button>
          
          <button
            onClick={() => setActiveSubTab('downtime')}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-black transition-all cursor-pointer ${
              activeSubTab === 'downtime'
                ? 'bg-white text-indigo-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Calculator className="w-3.5 h-3.5" />
            <span>Kalkulator Loss</span>
          </button>

          <button
            onClick={() => setActiveSubTab('health')}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-black transition-all cursor-pointer ${
              activeSubTab === 'health'
                ? 'bg-white text-indigo-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span>Indeks Sehat Mesin</span>
          </button>
        </div>
      </div>

      {/* ==========================================
          SUB-TAB 5: MAINTENANCE COST DASHBOARD
          ========================================== */}
      {activeSubTab === 'cost' && (
        <div className="space-y-6 animate-in fade-in duration-200">
          
          {/* MULTI-CRITERIA REPORT FILTERS */}
          <div className="bg-slate-50 border p-4.5 rounded-2xl space-y-3 font-sans">
            <div className="flex items-center justify-between border-b pb-2.5">
              <span className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                <Settings2 className="w-4 h-4 text-indigo-600" />
                Filter Anggaran Kontrol (Reporting Filters)
              </span>
              {(filterEquipmentId !== 'all' || filterDepartment !== 'all' || filterArea !== 'all' || filterTechnicianId !== 'all' || filterStartDate || filterEndDate) && (
                <button
                  onClick={() => {
                    setFilterEquipmentId('all');
                    setFilterDepartment('all');
                    setFilterArea('all');
                    setFilterTechnicianId('all');
                    setFilterStartDate('');
                    setFilterEndDate('');
                  }}
                  className="text-[10px] bg-rose-50 hover:bg-rose-100 text-rose-700 font-extrabold px-2.5 py-1 rounded-md cursor-pointer transition-all border border-rose-150 animate-pulse"
                >
                  Reset Filter ×
                </button>
              )}
            </div>
            
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs">
              {/* Equipment */}
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Mesin / Alat</label>
                <select
                  value={filterEquipmentId}
                  onChange={(e) => setFilterEquipmentId(e.target.value)}
                  className="w-full text-xs p-1.5 border border-slate-200 bg-white rounded-lg focus:ring-1 focus:ring-indigo-500 font-medium"
                >
                  <option value="all">Semua Peralatan</option>
                  {filterOptions.equipList.map(eq => (
                    <option key={eq.id} value={eq.id}>{eq.name}</option>
                  ))}
                </select>
              </div>

              {/* Department */}
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Departemen</label>
                <select
                  value={filterDepartment}
                  onChange={(e) => setFilterDepartment(e.target.value)}
                  className="w-full text-xs p-1.5 border border-slate-200 bg-white rounded-lg focus:ring-1 focus:ring-indigo-500 font-medium"
                >
                  <option value="all">Semua Departemen</option>
                  {filterOptions.deptList.map(dept => (
                    <option key={dept} value={dept}>{dept}</option>
                  ))}
                </select>
              </div>

              {/* Area */}
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Area Kerja</label>
                <select
                  value={filterArea}
                  onChange={(e) => setFilterArea(e.target.value)}
                  className="w-full text-xs p-1.5 border border-slate-200 bg-white rounded-lg focus:ring-1 focus:ring-indigo-500 font-medium"
                >
                  <option value="all">Semua Area</option>
                  {filterOptions.areaList.map(area => (
                    <option key={area} value={area}>{area}</option>
                  ))}
                </select>
              </div>

              {/* Technician */}
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Teknisi</label>
                <select
                  value={filterTechnicianId}
                  onChange={(e) => setFilterTechnicianId(e.target.value)}
                  className="w-full text-xs p-1.5 border border-slate-200 bg-white rounded-lg focus:ring-1 focus:ring-indigo-500 font-medium"
                >
                  <option value="all">Semua Personel</option>
                  {filterOptions.techList.map(u => (
                    <option key={u.id} value={u.id}>{u.full_name}</option>
                  ))}
                </select>
              </div>

              {/* Start Date */}
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Dari Tanggal</label>
                <input
                  type="date"
                  value={filterStartDate}
                  onChange={(e) => setFilterStartDate(e.target.value)}
                  className="w-full text-xs p-1.5 border border-slate-200 bg-white rounded-lg focus:ring-1 focus:ring-indigo-500 font-mono"
                />
              </div>

              {/* End Date */}
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Sampai Tanggal</label>
                <input
                  type="date"
                  value={filterEndDate}
                  onChange={(e) => setFilterEndDate(e.target.value)}
                  className="w-full text-xs p-1.5 border border-slate-200 bg-white rounded-lg focus:ring-1 focus:ring-indigo-500 font-mono"
                />
              </div>
            </div>
          </div>
          
          {/* Cost KPIs Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            
            <div className="bg-gradient-to-br from-indigo-900 to-slate-950 p-4.5 rounded-2xl text-white shadow-md border border-indigo-950 col-span-1 sm:col-span-2 flex flex-col justify-between">
              <div>
                <span className="text-[9px] uppercase font-mono text-indigo-200 block font-bold tracking-wider">
                  Total Pengeluaran Pemeliharaan
                </span>
                <h3 className="text-2xl font-black mt-2 tracking-tight">
                  Rp {costKPIStats.totalCost.toLocaleString('id-ID')}
                </h3>
              </div>
              <div className="mt-4 pt-4 border-t border-indigo-850/55 flex items-center justify-between text-[11px] text-indigo-200">
                <span>Alokasi Gabungan (BI Ledger)</span>
                <TrendingUp className="w-4 h-4 text-emerald-400" />
              </div>
            </div>

            <div className="bg-white p-4 pb-3 rounded-2xl border border-slate-200 shadow-3xs flex flex-col justify-between">
              <div>
                <span className="text-[9.5px] uppercase font-mono text-slate-400 font-bold tracking-wider block">
                  Suku Cadang (Parts)
                </span>
                <span className="text-lg font-black text-slate-900 block mt-1.5">
                  Rp {costKPIStats.sparePartCost.toLocaleString('id-ID')}
                </span>
              </div>
              <div className="mt-3 text-[10px] text-indigo-500 font-mono font-bold flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-indigo-500"></span>
                <span>Porsi 35% Anggaran</span>
              </div>
            </div>

            <div className="bg-white p-4 pb-3 rounded-2xl border border-slate-200 shadow-3xs flex flex-col justify-between">
              <div>
                <span className="text-[9.5px] uppercase font-mono text-slate-400 font-bold tracking-wider block">
                  Upah Kerja (Labor)
                </span>
                <span className="text-lg font-black text-slate-900 block mt-1.5">
                  Rp {costKPIStats.laborCost.toLocaleString('id-ID')}
                </span>
              </div>
              <div className="mt-3 text-[10px] text-emerald-500 font-mono font-bold flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500"></span>
                <span>Porsi 30% Anggaran</span>
              </div>
            </div>

            <div className="bg-white p-4 pb-3 rounded-2xl border border-slate-200 shadow-3xs flex flex-col justify-between">
              <div>
                <span className="text-[9.5px] uppercase font-mono text-slate-400 font-bold tracking-wider block">
                  Kontraktor Eksternal
                </span>
                <span className="text-lg font-black text-slate-900 block mt-1.5">
                  Rp {costKPIStats.contractorCost.toLocaleString('id-ID')}
                </span>
              </div>
              <div className="mt-3 text-[10px] text-purple-500 font-mono font-bold flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-purple-500"></span>
                <span>Porsi 20% Anggaran</span>
              </div>
            </div>

          </div>

          {/* Cost Charts Section */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            
            {/* Monthly Trend AreaChart */}
            <div className="lg:col-span-8 bg-white p-5 border border-slate-200 rounded-2xl shadow-3xs space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-black uppercase text-slate-800 tracking-wide">
                    Tren Pengeluaran Bulanan (Monthly Cost Trend)
                  </h4>
                  <p className="text-[10px] text-slate-400 mt-0.5">Agregasi bulanan berdasarkan target waktu penanganan</p>
                </div>
                <TrendingUp className="w-4 h-4 text-indigo-500" />
              </div>

              <div className="h-72 w-full text-xs">
                {costKPIStats.monthTrendData.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-slate-400 font-mono text-xs">
                    Tidak ada data rincian pengeluaran untuk jangka waktu ini.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={costKPIStats.monthTrendData}>
                      <defs>
                        <linearGradient id="colorTotal" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#6366F1" stopOpacity={0.2}/>
                          <stop offset="95%" stopColor="#6366F1" stopOpacity={0}/>
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                      <XAxis dataKey="month" stroke="#94A3B8" fontSize={10} tickLine={false} />
                      <YAxis 
                        stroke="#94A3B8" 
                        fontSize={10} 
                        tickLine={false} 
                        tickFormatter={(v) => `Rp ${(v / 1000000).toFixed(1)}M`}
                      />
                      <Tooltip 
                        formatter={(val: any) => [`Rp ${parseFloat(val).toLocaleString()}`, 'Total Biaya']}
                        contentStyle={{ borderRadius: '12px', border: '1px solid #E2E8F0', fontSize: '11px', fontWeight: 'bold' }}
                      />
                      <Area type="monotone" dataKey="total" stroke="#6366F1" strokeWidth={2.5} fillOpacity={1} fill="url(#colorTotal)" />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            {/* Department Breakdown / Donut Chart */}
            <div className="lg:col-span-4 bg-white p-5 border border-slate-200 rounded-2xl shadow-3xs flex flex-col justify-between">
              <div className="space-y-4">
                <div>
                  <h4 className="text-xs font-black uppercase text-slate-800 tracking-wide">
                    Biaya Per Departemen
                  </h4>
                  <p className="text-[10px] text-slate-400 mt-0.5">Persentase pengeluaran suku cadang & servis per divisi</p>
                </div>

                <div className="h-48 w-full flex items-center justify-center">
                  {costKPIStats.deptCostData.length === 0 ? (
                    <span className="text-slate-400 font-mono text-[11px]">N/A</span>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={costKPIStats.deptCostData}
                          innerRadius={50}
                          outerRadius={75}
                          paddingAngle={3}
                          dataKey="value"
                        >
                          {costKPIStats.deptCostData.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip 
                          formatter={(val: any) => `Rp ${parseFloat(val).toLocaleString()}`}
                          contentStyle={{ borderRadius: '8px', fontSize: '10px' }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>

              {/* Pie Legends */}
              <div className="space-y-1.5 pt-3 border-t border-slate-100">
                {costKPIStats.deptCostData.map((d, index) => {
                  const total = costKPIStats.totalCost || 1;
                  const pct = ((d.value / total) * 100).toFixed(1);
                  return (
                    <div key={d.name} className="flex items-center justify-between text-[11px]">
                      <div className="flex items-center gap-1.5 text-slate-600 font-semibold">
                        <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: COLORS[index % COLORS.length] }}></span>
                        <span className="truncate max-w-[120px]">{d.name}</span>
                      </div>
                      <span className="font-mono text-slate-450 font-bold">{pct}% ({Math.round(d.value / 1000).toLocaleString()}K)</span>
                    </div>
                  );
                })}
              </div>

            </div>

          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            
            {/* Cost by Machine Type */}
            <div className="bg-white p-5 border border-slate-200 rounded-2xl shadow-3xs space-y-4">
              <div>
                <h4 className="text-xs font-black uppercase text-slate-800 tracking-wide">
                  Anggaran berdasarkan Tipe Tindakan
                </h4>
                <p className="text-[10px] text-slate-400 mt-0.5">Analisis preventif berencana vs kerusakan mendadak (Corrective/Breakdown)</p>
              </div>

              <div className="h-60 w-full text-xs">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={costKPIStats.typeCostData} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#E2E8F0" />
                    <XAxis type="number" stroke="#94A3B8" fontSize={9} tickFormatter={(v) => `Rp ${(v / 1000000).toFixed(1)}M`} />
                    <YAxis dataKey="name" type="category" stroke="#94A3B8" fontSize={9} width={80} tickLine={false} />
                    <Tooltip 
                      formatter={(val: any) => `Rp ${parseFloat(val).toLocaleString()}`}
                      contentStyle={{ borderRadius: '8px', fontSize: '10px' }}
                    />
                    <Bar dataKey="value" fill="#818CF8" radius={[0, 4, 4, 0]}>
                      {costKPIStats.typeCostData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Cost by Premium Equipment (Top 5 Expends) */}
            <div className="bg-white p-5 border border-slate-200 rounded-2xl shadow-3xs space-y-4">
              <div>
                <h4 className="text-xs font-black uppercase text-slate-800 tracking-wide">
                  Top 5 Aset dengan Biaya Tertinggi (Cost by Equipment)
                </h4>
                <p className="text-[10px] text-slate-400 mt-0.5">Dikoordinasikan kpd manajer aset untuk rencana peremajaan</p>
              </div>

              <div className="space-y-3">
                {costKPIStats.equipCostData.length === 0 ? (
                  <div className="py-12 text-center text-slate-400">Tidak ada pengeluaran pemeliharaan terekam</div>
                ) : (
                  costKPIStats.equipCostData.map((item, index) => {
                    const totalCost = costKPIStats.totalCost || 1;
                    const pct = ((item.cost / totalCost) * 100).toFixed(1);
                    return (
                      <div key={item.code} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <div className="flex items-center gap-1.5 font-bold text-slate-700">
                            <span className="w-5 h-5 rounded-md bg-slate-900 text-white font-mono flex items-center justify-center text-[9px] font-black">
                              {index + 1}
                            </span>
                            <span>{item.name}</span>
                            <span className="text-[10px] font-mono text-slate-400">({item.code})</span>
                          </div>
                          <span className="font-mono text-indigo-600 font-bold">
                            Rp {item.cost.toLocaleString('id-ID')}
                          </span>
                        </div>
                        {/* Progress line */}
                        <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                          <div 
                            className="bg-indigo-500 h-full rounded-full transition-all duration-500" 
                            style={{ width: `${pct}%` }}
                          ></div>
                        </div>
                        <div className="text-[10px] text-right text-slate-400 tracking-wider">
                          Porsi {pct}% dari total investasi operasional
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

      {/* ==========================================
          SUB-TAB 6: PRODUCTION LOSS CALCULATOR
          ========================================== */}
      {activeSubTab === 'downtime' && (
        <div className="space-y-6 animate-in fade-in duration-200">
          
          {/* Production Loss KPI Banner */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            
            <div className="bg-white p-5 rounded-2xl border border-rose-200 shadow-3xs flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-1.5 text-rose-600 font-bold text-[10px] uppercase tracking-wider">
                  <TrendingDown className="w-4 h-4 text-rose-500 shrink-0" />
                  <span>Kerugian Finansial Akibat Downtime</span>
                </div>
                <h3 className="text-xl font-black text-rose-600 mt-2">
                  Rp {productionLossStats.totalEstimatedLoss.toLocaleString('id-ID')}
                </h3>
                <p className="text-[10.5px] text-slate-400 mt-1">Est. kerugian bersih dari {productionLossStats.totalDowntimeHours} jam total kerusakan mesin</p>
              </div>
              <div className="pt-3.5 border-t border-slate-100 text-[10px] font-mono font-bold text-rose-500/80 mt-4">
                Production Rate × Unit Profit × Downtime
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-3xs flex flex-col justify-between">
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400 block tracking-wider font-mono">
                  Aset Kerugian Tertinggi
                </span>
                <span className="text-sm font-black text-slate-900 block mt-2.5 max-w-[200px] truncate">
                  {productionLossStats.highestLossEquip.name}
                </span>
                <span className="text-xs font-mono text-slate-450 block mt-0.5">
                  ID: {productionLossStats.highestLossEquip.code}
                </span>
              </div>
              <div className="pt-3.5 border-t border-slate-100 text-[11px] text-rose-600 font-bold flex items-center justify-between mt-4">
                <span>Total Impak:</span>
                <span className="font-mono">Rp {productionLossStats.highestLossEquip.loss.toLocaleString()}</span>
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-3xs flex flex-col justify-between">
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400 block tracking-wider font-mono">
                  Tren Downtime VS Loss
                </span>
                <div className="mt-2.5 flex items-end gap-1 font-mono text-slate-800">
                  <span className="text-lg font-black text-indigo-600">{productionLossStats.totalDowntimeHours} Jam</span>
                  <span className="text-[10px] text-slate-400 mb-0.5">Waktu Mati Terakumulasi</span>
                </div>
              </div>
              <div className="pt-3.5 border-t border-slate-100 text-[11px] text-indigo-500 font-bold flex items-center gap-1 mt-4">
                <span className="h-2 w-2 rounded-full bg-indigo-500 animate-ping"></span>
                <span>Termasuk Breakdown & Corrective</span>
              </div>
            </div>

          </div>

          {/* Sandbox interactive sandbox and Monthly Loss Trend */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            
            {/* Interactive Calculator Sandbox Form */}
            <div className="lg:col-span-5 bg-slate-950 p-5 rounded-2xl text-white shadow-lg space-y-4 flex flex-col justify-between">
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-rose-400 font-bold text-[10px] uppercase tracking-wider">
                  <Calculator className="w-4 h-4 shrink-0" />
                  <span>Simulator Simulasi Loss Lapangan</span>
                </div>
                <h4 className="text-xs font-black text-slate-100 uppercase tracking-wide">
                  Ubah Parameter & Taksir Instan
                </h4>
                <p className="text-[10px] text-slate-300">
                  Pilih aset industri atau tentukan kapasitas simulasi untuk mengestimasikan margin opportunity loss per shift kerja.
                </p>
              </div>

              {/* Form entries */}
              <div className="space-y-3.5">
                
                {/* Select Equipment dropdown to load defaults */}
                <div className="space-y-1.5">
                  <label className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                    Beban Berdasarkan Mesin Aktual
                  </label>
                  <select
                    value={selectedEquipForLoss}
                    onChange={(e) => setSelectedEquipForLoss(e.target.value)}
                    className="w-full text-xs bg-slate-900 border border-slate-800 rounded-xl py-2 px-3 text-slate-200 outline-none font-bold"
                  >
                    {mappedEquipment.map(e => (
                      <option key={e.id} value={e.id}>
                        {e.name} ({e.equipment_code})
                      </option>
                    ))}
                  </select>
                </div>

                {/* Production Rate */}
                <div className="space-y-1.5">
                  <div className="flex justify-between text-[9px] font-bold uppercase tracking-wider text-slate-400">
                    <span>Laju Produksi (Production Rate)</span>
                    <span className="text-indigo-400 font-mono">{sandboxRate} Unit/Jam</span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={500}
                    step={10}
                    value={sandboxRate}
                    onChange={(e) => {
                      const val = parseInt(e.target.value);
                      setSandboxRate(val);
                      handleSaveProdParams(selectedEquipForLoss, val, sandboxProfit);
                    }}
                    className="w-full accent-rose-500 bg-slate-900"
                  />
                </div>

                {/* Profit Margin Unit */}
                <div className="space-y-1.5">
                  <div className="flex justify-between text-[9px] font-bold uppercase tracking-wider text-slate-400">
                    <span>Margin Keuntungan per Unit</span>
                    <span className="text-emerald-400 font-mono">Rp {sandboxProfit.toLocaleString()}/Unit</span>
                  </div>
                  <input
                    type="range"
                    min={5000}
                    max={250000}
                    step={5000}
                    value={sandboxProfit}
                    onChange={(e) => {
                      const val = parseInt(e.target.value);
                      setSandboxProfit(val);
                      handleSaveProdParams(selectedEquipForLoss, sandboxRate, val);
                    }}
                    className="w-full accent-rose-500 bg-slate-900"
                  />
                </div>

                {/* Downtime Hours */}
                <div className="space-y-1.5">
                  <div className="flex justify-between text-[9px] font-bold uppercase tracking-wider text-slate-400">
                    <span>Durasi Menit / Jam Mati (Downtime)</span>
                    <span className="text-rose-400 font-mono">{sandboxDowntime} Jam</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={48}
                    step={1}
                    value={sandboxDowntime}
                    onChange={(e) => setSandboxDowntime(parseInt(e.target.value))}
                    className="w-full accent-rose-500 bg-slate-900"
                  />
                </div>

              </div>

              {/* Live result output */}
              <div className="bg-slate-900 p-3.5 rounded-xl border border-slate-800 space-y-1 mt-2">
                <span className="text-[9px] font-mono uppercase tracking-wider font-bold text-slate-450 block">Rangkuman Estimasi Kerugian:</span>
                <span className="text-lg font-black text-rose-500 font-mono block">
                  Rp {sandboxCalculatedLoss.toLocaleString('id-ID')}
                </span>
                <span className="text-[9px] text-slate-400 block font-normal leading-relaxed">
                  Formula: {sandboxRate} pcs × Rp {sandboxProfit.toLocaleString()} × {sandboxDowntime} Jam Downtime.
                </span>
              </div>

            </div>

            {/* Monthly Loss Trend AreaChart */}
            <div className="lg:col-span-7 bg-white p-5 border border-slate-200 rounded-2xl shadow-3xs space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-black uppercase text-slate-800 tracking-wide">
                    Tren Bulanan Kerugian Downtime
                  </h4>
                  <p className="text-[10px] text-slate-400 mt-0.5">Biaya kegagalan rill berdasarkan catatan perbaikan mesin</p>
                </div>
                <TrendingDown className="w-4 h-4 text-rose-500" />
              </div>

              <div className="h-68 w-full text-xs">
                {productionLossStats.monthlyLossTrendData.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-slate-400">
                    Belum terdapat log downtime yang memicu kerugian finansial saat ini.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={productionLossStats.monthlyLossTrendData}>
                      <defs>
                        <linearGradient id="colorLoss" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#F43F5E" stopOpacity={0.2}/>
                          <stop offset="95%" stopColor="#F43F5E" stopOpacity={0}/>
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                      <XAxis dataKey="month" stroke="#94A3B8" fontSize={10} tickLine={false} />
                      <YAxis 
                        stroke="#94A3B8" 
                        fontSize={10} 
                        tickLine={false} 
                        tickFormatter={(v) => `Rp ${(v / 1000000).toFixed(1)}M`}
                      />
                      <Tooltip 
                        formatter={(val: any) => [`Rp ${parseFloat(val).toLocaleString()}`, 'Kerugian Finansial']}
                        contentStyle={{ borderRadius: '12px', border: '1px solid #E2E8F0', fontSize: '11px', fontWeight: 'bold' }}
                      />
                      <Area type="monotone" dataKey="loss" stroke="#F43F5E" strokeWidth={2.5} fillOpacity={1} fill="url(#colorLoss)" />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

          </div>

          {/* All equipment production params config table */}
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-3xs">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h4 className="text-xs font-black uppercase text-slate-800 tracking-wide">
                  Konfigurasi Parameter Finansial per Aset
                </h4>
                <p className="text-[10px] text-slate-400 mt-0.5 font-medium">Ubah laju produksi dan margin keuntungan masing-masing mesin secara berlanjut</p>
              </div>
              <Settings2 className="w-4 h-4 text-slate-400" />
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="bg-slate-50 text-[10px] uppercase font-black tracking-wider text-slate-600 border-b border-slate-200">
                    <th className="py-3 px-5">Kode / Nama Mesin</th>
                    <th className="py-3 px-5">Laju Produksi (Unit/Jam)</th>
                    <th className="py-3 px-5">Profit Margin per Unit</th>
                    <th className="py-3 px-5">Total Est. Downtime</th>
                    <th className="py-3 px-5 text-right">Rincian Kumulatif Loss</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {mappedEquipment.map(eq => {
                    const params = prodParams[eq.id] || { rate: 100, profit: 35000 };
                    
                    // Match logged items
                    const trackedLoss = productionLossStats.equipLossList.find(e => e.code === eq.equipment_code) || { downtime: 0, loss: 0 };
                    
                    return (
                      <tr key={eq.id} className="hover:bg-slate-50/50 transition-colors">
                        <td className="py-3.5 px-5 font-sans">
                          <div className="font-bold text-slate-800">{eq.name}</div>
                          <div className="text-[10px] text-slate-400 font-mono font-medium">{eq.equipment_code} • {eq.department}</div>
                        </td>

                        <td className="py-3.5 px-5 font-sans">
                          <div className="flex items-center gap-2">
                            <input
                              type="number"
                              value={params.rate}
                              onChange={(e) => {
                                const val = parseInt(e.target.value) || 0;
                                handleSaveProdParams(eq.id, val, params.profit);
                              }}
                              className="w-18 bg-slate-50 border border-slate-200 font-bold font-mono text-center rounded py-1 px-1.5 focus:outline-indigo-500"
                            />
                            <span className="text-[10px] text-slate-400">u/jam</span>
                          </div>
                        </td>

                        <td className="py-3.5 px-5 font-sans">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[10px] text-slate-400">Rp</span>
                            <input
                              type="number"
                              value={params.profit}
                              onChange={(e) => {
                                const val = parseInt(e.target.value) || 0;
                                handleSaveProdParams(eq.id, params.rate, val);
                              }}
                              className="w-24 bg-slate-50 border border-slate-200 font-bold font-mono text-center rounded py-1 px-1.5 focus:outline-indigo-500"
                            />
                            <span className="text-[10px] text-slate-400">/unit</span>
                          </div>
                        </td>

                        <td className="py-3.5 px-5 font-mono text-slate-500 font-bold">
                          {trackedLoss.downtime} Jam
                        </td>

                        <td className="py-3.5 px-5 text-right font-mono font-black text-rose-600">
                          Rp {trackedLoss.loss.toLocaleString()}
                        </td>

                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

        </div>
      )}

      {/* ==========================================
          SUB-TAB 7: EQUIPMENT HEALTH SCORE INDEX
          ========================================== */}
      {activeSubTab === 'health' && (
        <div className="space-y-6 animate-in fade-in duration-200">
          
          {/* Health Index KPI Header Card */}
          <div className="bg-slate-50 border border-slate-200 p-5 rounded-2xl flex flex-col md:flex-row items-start md:items-center justify-between gap-5">
            <div className="space-y-2">
              <div className="flex items-center gap-1 text-slate-500 font-bold text-[10px] uppercase tracking-wider">
                <Info className="w-4 h-4 text-slate-400 shrink-0" />
                <span>Metodologi Indeks Kesehatan CMMS</span>
              </div>
              <h4 className="text-xs font-black uppercase text-slate-800 tracking-wide">
                Indeks Kesehatan Dinamis Mesin (Equipment Health Index)
              </h4>
              <p className="text-[11px] leading-relaxed text-slate-500 max-w-xl">
                Dihitung secara algoritmik dari **Frekuensi Breakdown** (-22% per kegagalan), **Downtime Hours** (-5% per shift kerja mati), **PM Compliance** (-2% per defisit jadwal berencana), serta efektivitas perbaikan lapangan (MTTR/MTBF).
              </p>
            </div>

            <div className="flex flex-wrap gap-2 shrink-0">
              <span className="inline-flex flex-col items-center p-2.5 px-3.5 bg-white border border-emerald-250 rounded-xl">
                <span className="text-[9px] uppercase tracking-wider font-bold text-slate-450 block font-mono">Excellent Range</span>
                <span className="text-xs font-black text-emerald-600 mt-1">88% - 100%</span>
              </span>
              <span className="inline-flex flex-col items-center p-2.5 px-4 bg-white border border-rose-250 rounded-xl">
                <span className="text-[9px] uppercase tracking-wider font-bold text-slate-450 block font-mono">Critical Range</span>
                <span className="text-xs font-black text-rose-600 mt-1">&lt; 45%</span>
              </span>
            </div>
          </div>

          {/* Ranking Top 10 Critical Equipment */}
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-3xs">
            
            <div className="px-5 py-4.5 border-b border-slate-100 flex items-center justify-between bg-white">
              <div className="flex items-center gap-2">
                <Flame className="w-4.5 h-4.5 text-rose-500 shrink-0 animate-pulse" />
                <div>
                  <h4 className="text-xs font-black uppercase text-slate-900 tracking-wide">
                    Urutan 10 Alat Paling Kritis (Top 10 Critical Equipment)
                  </h4>
                  <p className="text-[10px] text-rose-550 font-medium">Diurutkan berdasarkan indeks kesehatan terendah untuk prioritas pemeliharaan preventif</p>
                </div>
              </div>
              
              <span className="bg-rose-50 text-rose-700 text-[10px] font-bold px-2 py-1 rounded border border-rose-200">
                Lansiran Risiko Kegagalan Utama
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="bg-slate-50 text-[10px] uppercase font-black tracking-wider text-slate-600 border-b border-slate-200">
                    <th className="py-3 px-5">Peringkat & Kode</th>
                    <th className="py-3 px-5">Nama / Divisi Mesin</th>
                    <th className="py-3 px-5 text-center">Score Kesehatan (%)</th>
                    <th className="py-3 px-5">Status Kritis</th>
                    <th className="py-3 px-5 text-center">Breakdowns</th>
                    <th className="py-3 px-5 text-center">Downtime</th>
                    <th className="py-3 px-5 text-center">PM Compliance</th>
                    <th className="py-3 px-5 text-right">MTBF / MTTR</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {equipmentHealthScores.topCriticalRanking.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-400 font-mono">
                        Tidak ada peringkat terekspos karena minimnya instrumen database operasional.
                      </td>
                    </tr>
                  ) : (
                    equipmentHealthScores.topCriticalRanking.map((item, index) => {
                      
                      // Map visual health status
                      let badgeColor = 'bg-emerald-50 text-emerald-700 border-emerald-250';
                      let barColor = 'bg-emerald-500';
                      if (item.healthStatus === 'Critical') {
                        badgeColor = 'bg-rose-50 text-rose-700 border-rose-250';
                        barColor = 'bg-rose-500';
                      } else if (item.healthStatus === 'Warning') {
                        badgeColor = 'bg-amber-50 text-amber-700 border-amber-250';
                        barColor = 'bg-amber-500';
                      } else if (item.healthStatus === 'Good') {
                        badgeColor = 'bg-blue-50 text-blue-700 border-blue-200';
                        barColor = 'bg-indigo-500';
                      }

                      return (
                        <tr key={item.id} className="hover:bg-slate-50/50 transition-colors">
                          
                          {/* Rank & Code */}
                          <td className="py-3.5 px-5 font-mono text-slate-450">
                            <div className="flex items-center gap-1.5">
                              <span className={`w-5 h-5 rounded-full flex items-center justify-center font-black text-[9px] ${
                                index === 0 
                                  ? 'bg-rose-600 text-white' 
                                  : index === 1 
                                    ? 'bg-rose-500 text-white' 
                                    : index === 2 
                                      ? 'bg-amber-500 text-slate-950' 
                                      : 'bg-slate-100 text-slate-500'
                              }`}>
                                {index + 1}
                              </span>
                              <span className="font-bold">{item.equipment_code}</span>
                            </div>
                          </td>

                          {/* Machine name */}
                          <td className="py-3.5 px-5">
                            <div className="font-bold text-slate-900 leading-normal">{item.name}</div>
                            <div className="text-[10px] text-slate-400 font-semibold">{item.department} • {item.area}</div>
                          </td>

                          {/* Health Score Progress Indicator */}
                          <td className="py-3.5 px-5">
                            <div className="space-y-1.5 w-32 mx-auto justify-center">
                              <div className="flex justify-between text-[11px] font-mono font-bold">
                                <span>{item.healthIndex}%</span>
                              </div>
                              <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden border border-slate-200">
                                <div 
                                  className={`${barColor} h-full rounded-full transition-all`} 
                                  style={{ width: `${item.healthIndex}%` }}
                                ></div>
                              </div>
                            </div>
                          </td>

                          {/* Status Badge */}
                          <td className="py-3.5 px-5">
                            <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-black tracking-wide border uppercase ${badgeColor}`}>
                              {item.healthStatus}
                            </span>
                          </td>

                          {/* Breakdown factor */}
                          <td className="py-3.5 px-5 text-center font-mono font-bold">
                            <span className={item.breakdownCount > 0 ? 'text-rose-600 bg-rose-50 px-1.5 py-0.5 rounded' : 'text-slate-500'}>
                              {item.breakdownCount}x
                            </span>
                          </td>

                          {/* Downtime Hours */}
                          <td className="py-3.5 px-5 text-center font-mono font-bold text-slate-650">
                            {item.totalDowntime} Jam
                          </td>

                          {/* PM Compliance */}
                          <td className="py-3.5 px-5 text-center font-mono text-slate-700">
                            <span className={`font-bold ${item.pmCompliance < 80 ? 'text-amber-600' : 'text-emerald-600'}`}>
                              {item.pmCompliance}%
                            </span>
                          </td>

                          {/* MTBF / MTTR ratio */}
                          <td className="py-3.5 px-5 text-right font-mono">
                            <div className="text-slate-700 font-bold">MTBF: {item.mtbf}h</div>
                            <div className="text-[10px] text-slate-400">MTTR: {item.mttr}h</div>
                          </td>

                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination / Total info */}
            <div className="px-5 py-3 border-t border-slate-150 bg-slate-50 text-[10px] text-slate-450 font-mono">
              Tertera total {equipmentHealthScores.allScores.length} aset dengan score keandalan aktif.
            </div>

          </div>

        </div>
      )}

    </div>
  );
}
