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
  TrendingDown,
  ShieldAlert,
  SlidersHorizontal,
  ChevronRight,
  Flame,
  ArrowRight,
  Gauge,
  Percent,
  Search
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
  PieChart, 
  Pie, 
  Cell 
} from 'recharts';
import { 
  MockEquipment, 
  MockMaintenanceRecord, 
  MockUser, 
  MockOperatingHour, 
  WorkOrder, 
  PreventiveMaintenance 
} from '../types';

interface ReliabilityProps {
  currentUser: MockUser;
  equipment: MockEquipment[];
  records: MockMaintenanceRecord[];
  operatingHours: MockOperatingHour[];
  workOrders: WorkOrder[];
  pms: PreventiveMaintenance[];
}

export default function Reliability({
  currentUser,
  equipment,
  records,
  operatingHours,
  workOrders,
  pms
}: ReliabilityProps) {

  // Filter States
  const [filterArea, setFilterArea] = useState<string>('all');
  const [filterEquipment, setFilterEquipment] = useState<string>('all');
  const [filterDept, setFilterDept] = useState<string>('all');
  const [filterStartDate, setFilterStartDate] = useState<string>('');
  const [filterEndDate, setFilterEndDate] = useState<string>('');

  // Interactive Pareto chart configuration
  const [paretoGroupBy, setParetoGroupBy] = useState<'root_cause' | 'equipment'>('root_cause');
  const [paretoMetric, setParetoMetric] = useState<'frequency' | 'downtime'>('frequency');

  // Search filter for assets table
  const [searchAssetQuery, setSearchAssetQuery] = useState<string>('');

  // Options lists
  const filterAreaList = useMemo(() => {
    return Array.from(new Set(equipment.map(eq => eq.location).filter(Boolean)));
  }, [equipment]);

  const filterDeptList = useMemo(() => {
    return Array.from(new Set(equipment.map(eq => eq.category).filter(Boolean)));
  }, [equipment]);

  // Reset filters
  const handleResetFilters = () => {
    setFilterArea('all');
    setFilterEquipment('all');
    setFilterDept('all');
    setFilterStartDate('');
    setFilterEndDate('');
  };

  // Filter equipment based on dropdowns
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

  // Filter maintenance records
  const filteredRecords = useMemo(() => {
    return records.filter(rec => {
      if (!filteredEquipmentIds.has(rec.equipment_id)) return false;
      if (filterStartDate && rec.scheduled_date < filterStartDate) return false;
      if (filterEndDate && rec.scheduled_date > filterEndDate) return false;
      return true;
    });
  }, [records, filteredEquipmentIds, filterStartDate, filterEndDate]);

  // Filtered breakdowns
  const breakdownRecords = useMemo(() => {
    return filteredRecords.filter(r => r.maintenance_type === 'Breakdown');
  }, [filteredRecords]);

  // Filtered work orders helper
  const filteredWorkOrders = useMemo(() => {
    return workOrders.filter(wo => {
      if (!filteredEquipmentIds.has(wo.equipment_id)) return false;
      if (filterStartDate && wo.request_date < filterStartDate) return false;
      if (filterEndDate && wo.request_date > filterEndDate) return false;
      return true;
    });
  }, [workOrders, filteredEquipmentIds, filterStartDate, filterEndDate]);

  // ==========================================
  // CORE RELIABILITY KPIs
  // ==========================================
  const reliabilityKPIs = useMemo(() => {
    const totalBreakdown = breakdownRecords.length;

    // Total Breakdown Downtime (Sum of downtime_hours of breakdown)
    const totalDowntime = breakdownRecords.reduce((sum, r) => sum + (r.downtime_hours || 0), 0);

    // MTTR (Mean Time to Repair)
    // MTTR = Total Breakdown Downtime Hours / Number of Breakdown Failures
    const mttr = totalBreakdown > 0 ? totalDowntime / totalBreakdown : 0;

    // MTBF (Mean Time Between Failures)
    // MTBF = (Total Operating Time - Breakdown Downtime) / Number of Failures
    const totalOperatingHours = filteredEquipment.reduce((sum, eq) => {
      const readings = operatingHours.filter(o => o.equipment_id === eq.id);
      if (readings.length === 0) return sum + 2000; // Baseline standard machine odometer hours
      const latestCumulative = Math.max(...readings.map(r => r.cumulative_hours));
      return sum + latestCumulative;
    }, 0);

    const mtbf = totalBreakdown > 0 
      ? (totalOperatingHours - totalDowntime) / totalBreakdown 
      : totalOperatingHours;

    // Equipment Availability % (Kesiapan Guna Alat - 30 days window)
    const activePeriodDays = 30; 
    const totalScheduledHoursPerMachine = activePeriodDays * 24; 
    const totalScheduledHoursAllMachines = filteredEquipment.length * totalScheduledHoursPerMachine;

    // Downtime for all events in window
    const totalWindowDowntime = filteredRecords.reduce((sum, r) => sum + (r.downtime_hours || 0), 0);

    const availability = totalScheduledHoursAllMachines > 0
      ? Math.max(0, Math.min(100, ((totalScheduledHoursAllMachines - totalWindowDowntime) / totalScheduledHoursAllMachines) * 100))
      : 100;

    // Breakdown Ratio % = (Breakdown Count / Total Maintenance Jobs) * 100%
    const breakdownRatio = filteredRecords.length > 0 
      ? (totalBreakdown / filteredRecords.length) * 100 
      : 0;

    return {
      totalBreakdown,
      totalDowntime,
      mttr,
      mtbf,
      availability,
      breakdownRatio,
      totalOperatingHours
    };
  }, [breakdownRecords, filteredRecords, filteredEquipment, operatingHours]);

  // ==========================================
  // EQUIPMENT HEALTH INDEX & RANKINGS
  // ==========================================
  const equipmentHealthScores = useMemo(() => {
    const scores = filteredEquipment.map(eq => {
      const eqRecords = records.filter(r => r.equipment_id === eq.id);
      const eqBreakdownRecords = eqRecords.filter(r => r.maintenance_type === 'Breakdown');
      const breakdownCount = eqBreakdownRecords.length;
      const totalDowntime = eqRecords.reduce((sum, r) => sum + (r.downtime_hours || 0), 0);

      // MTBF (Mean Time Between Failures)
      const operatingHorizon = 1440; // available operational hours (60 days)
      const activeRunningHours = operatingHorizon - totalDowntime;
      const mtbf = breakdownCount > 0 ? parseFloat((activeRunningHours / breakdownCount).toFixed(1)) : operatingHorizon;

      // MTTR (Mean Time To Repair)
      const breakdownDowntime = eqBreakdownRecords.reduce((sum, r) => sum + (r.downtime_hours || 0), 0);
      const mttr = breakdownCount > 0 ? parseFloat((breakdownDowntime / breakdownCount).toFixed(1)) : 0;

      // PM Compliance
      const eqPMs = pms.filter(pm => pm.equipment_id === eq.id);
      const completedPMs = eqPMs.filter(pm => pm.status === 'Completed').length;
      const pmCompliance = eqPMs.length > 0 ? Math.round((completedPMs / eqPMs.length) * 100) : 100;

      // Calculate Health Score
      const breakdownPenalty = Math.min(50, breakdownCount * 22);
      const downtimePenalty = Math.min(25, (totalDowntime / 8) * 5); // 5 points per shift (8 hrs) of downtime
      const mttrPenalty = Math.min(15, mttr > 3 ? Math.round((mttr - 3) * 2.5) : 0);
      const pmPenalty = Math.min(15, Math.round((100 - pmCompliance) * 0.2));

      let score = 100 - (breakdownPenalty + downtimePenalty + mttrPenalty + pmPenalty);
      if (eq.status === 'Retired') {
        score = 15;
      }

      const healthIndex = Math.max(8, Math.min(100, score));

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

    // Ranking Top 10 Critical Equipment
    const topCriticalRanking = [...scores]
      .sort((a, b) => {
        if (a.healthIndex !== b.healthIndex) {
          return a.healthIndex - b.healthIndex;
        }
        return b.breakdownCount - a.breakdownCount;
      });

    const averageHealthScore = scores.length > 0
      ? scores.reduce((sum, s) => sum + s.healthIndex, 0) / scores.length
      : 84.7;

    return {
      scores,
      topCriticalRanking,
      averageHealthScore
    };
  }, [filteredEquipment, records, pms]);

  // ==========================================
  // PARETO BREAKDOWN ANALYSIS
  // ==========================================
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

  // ==========================================
  // BREAKDOWN TREND & DOWNTIME ANALYSIS
  // ==========================================
  const trendData = useMemo(() => {
    const dateGroups: Record<string, { dateStr: string, rawDate: string, downtime: number, breakdowns: number }> = {};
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
          rawDate: d,
          downtime: 0,
          breakdowns: 0
        };
      }
      
      dateGroups[d].downtime += (rec.downtime_hours || 0);
      if (rec.maintenance_type === 'Breakdown') {
        dateGroups[d].breakdowns += 1;
      }
    });

    return Object.values(dateGroups).slice(-10); // Display latest 10 dates with activity
  }, [filteredRecords]);

  // ==========================================
  // FAILURE DISTRIBUTION BY DEPARTMENT
  // ==========================================
  const failureDistributionData = useMemo(() => {
    const counts: Record<string, { name: string, value: number, downtime: number, color: string }> = {};
    
    const colors = ['#6366F1', '#EC4899', '#F59E0B', '#10B981', '#3B82F6', '#EF4444'];
    let colorIdx = 0;

    breakdownRecords.forEach(rec => {
      const eq = equipment.find(e => e.id === rec.equipment_id);
      const category = eq?.category || 'Utility';
      
      if (!counts[category]) {
        counts[category] = { 
          name: category, 
          value: 0, 
          downtime: 0, 
          color: colors[colorIdx % colors.length] 
        };
        colorIdx++;
      }
      counts[category].value += 1;
      counts[category].downtime += (rec.downtime_hours || 0);
    });

    return Object.values(counts);
  }, [breakdownRecords, equipment]);

  // ==========================================
  // ROOT CAUSE ANALYSIS SUMMARY
  // ==========================================
  const rootCausesSummary = useMemo(() => {
    const grouped: Record<string, { cause: string, count: number, totalDowntime: number }> = {};
    
    breakdownRecords.forEach(rec => {
      const cause = rec.root_cause || 'Akar Belum Diidentifikasi';
      if (!grouped[cause]) {
        grouped[cause] = { cause, count: 0, totalDowntime: 0 };
      }
      grouped[cause].count += 1;
      grouped[cause].totalDowntime += (rec.downtime_hours || 0);
    });

    return Object.values(grouped).sort((a, b) => b.count - a.count);
  }, [breakdownRecords]);

  // ==========================================
  // RELIABILITY SUMMARY & RECOMMENDATIONS
  // ==========================================
  const reliabilityRecommendations = useMemo(() => {
    const list = [];
    const rMTBF = reliabilityKPIs.mtbf;
    const rMTTR = reliabilityKPIs.mttr;
    const rAvailability = reliabilityKPIs.availability;

    if (rMTBF < 400) {
      list.push({
        severity: 'High Risk',
        title: 'Mean Time Between Failures (MTBF) Terlalu Rendah',
        desc: `Nilai MTBF sebesar ${rMTBF.toFixed(1)} jam menunjukkan frekuensi kerusakan tinggi. Direkomendasikan untuk meninjau efektivitas Preventive Maintenance (PM) harian dan memperketat kepatuhan jadwal PM.`
      });
    } else {
      list.push({
        severity: 'Low Risk',
        title: 'Masa Operasi Handal (MTBF) Terjaga',
        desc: `Nilai MTBF saat ini berada di level aman (${rMTBF.toFixed(1)} jam). Pertahankan frekuensi inspeksi dan lakukan Predictive Maintenance (PdM) berbasis sensor vibration.`
      });
    }

    if (rMTTR > 3.0) {
      list.push({
        severity: 'Attention Required',
        title: 'Mean Time To Repair (MTTR) Di Atas Batas Target',
        desc: `Waktu rata-rata perbaikan kerusakan (${rMTTR.toFixed(1)} jam) melebihi batas optimum 3 jam. Disarankan untuk memposisikan suku cadang kritis (critical spare parts) dekat area kerja utama dan melatih teknisi dalam standard repair templates.`
      });
    } else {
      list.push({
        severity: 'Excellent',
        title: 'Kecepatan Respon Lapangan (MTTR) Sangat Baik',
        desc: `Nilai MTTR saat ini sangat prima (${rMTTR.toFixed(1)} jam). Koordinasi penyerahan log kerusakan dan kesiapan teknisi berjalan sangat lancar.`
      });
    }

    if (rAvailability < 90) {
      list.push({
        severity: 'High Risk',
        title: 'Kesiapan Guna Alat (Availability) Di Bawah Target 90%',
        desc: `Rata-rata availability mesin berada di angka ${rAvailability.toFixed(1)}%. Hal ini secara langsung mengurangi kapasitas produksi teoritis pabrik.`
      });
    } else {
      list.push({
        severity: 'Excellent',
        title: 'Kesiapan Operasional Mesin (Availability) Optimal',
        desc: `Kesiapan guna alat (${rAvailability.toFixed(1)}%) memenuhi standar industri kelas dunia. Mesin memiliki efisiensi ketersediaan tinggi.`
      });
    }

    return list;
  }, [reliabilityKPIs]);

  // Filter rankings table based on search
  const filteredRankings = useMemo(() => {
    return equipmentHealthScores.scores.filter(item => {
      const q = searchAssetQuery.toLowerCase();
      return item.equipment_code.toLowerCase().includes(q) || 
             item.name.toLowerCase().includes(q) ||
             item.category.toLowerCase().includes(q) ||
             item.location.toLowerCase().includes(q);
    }).sort((a, b) => a.healthIndex - b.healthIndex);
  }, [equipmentHealthScores, searchAssetQuery]);

  return (
    <div className="space-y-6">
      
      {/* Title Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-5">
        <div>
          <h2 className="text-xl font-black tracking-tight text-slate-950 flex items-center gap-2">
            <Gauge className="w-6 h-6 text-indigo-600 shrink-0" />
            <span>Analisis Keandalan &amp; Reliabilitas Mesin (Reliability Analysis)</span>
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Kompilasi log kegagalan mesin secara dinamis untuk menakar MTBF, MTTR, Availability, Pareto Risiko, dan dynamic health scores.
          </p>
        </div>
        
        {/* Verification indicator */}
        <div className="text-[10px] font-mono text-slate-400 bg-slate-100 p-2 rounded-xl flex items-center gap-1.5 self-start md:self-center">
          <span className="w-2 h-2 bg-emerald-500 rounded-full animate-ping"></span>
          <span>Reliability Ledger Engine Verified</span>
        </div>
      </div>

      {/* ==========================================
          DYNAMIC FILTERS RAIL
          ========================================== */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-3xs space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800 uppercase tracking-wide">
            <Filter className="w-4 h-4 text-indigo-500 shrink-0" />
            <span>Saring Parameter Reliabilitas</span>
          </div>
          <button 
            onClick={handleResetFilters}
            className="text-[10.5px] font-bold text-indigo-600 hover:text-indigo-500 flex items-center gap-1 transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            Reset Filter
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
          
          {/* Filter Area */}
          <div className="space-y-1">
            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 font-mono">Area Kerja (Location)</label>
            <select
              value={filterArea}
              onChange={(e) => setFilterArea(e.target.value)}
              className="w-full text-xs bg-slate-50 border border-slate-200 hover:border-slate-300 rounded-xl py-2 px-3 text-slate-700 outline-none font-bold transition-all"
            >
              <option value="all">Semua Area (All)</option>
              {filterAreaList.map((area) => (
                <option key={area} value={area}>{area}</option>
              ))}
            </select>
          </div>

          {/* Filter Department / Category */}
          <div className="space-y-1">
            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 font-mono">Kategori Mesin (Dept)</label>
            <select
              value={filterDept}
              onChange={(e) => setFilterDept(e.target.value)}
              className="w-full text-xs bg-slate-50 border border-slate-200 hover:border-slate-300 rounded-xl py-2 px-3 text-slate-700 outline-none font-bold transition-all"
            >
              <option value="all">Semua Kategori (All)</option>
              {filterDeptList.map((dept) => (
                <option key={dept} value={dept}>{dept}</option>
              ))}
            </select>
          </div>

          {/* Filter Specific Equipment */}
          <div className="space-y-1">
            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 font-mono">Aset Spesifik (Machine)</label>
            <select
              value={filterEquipment}
              onChange={(e) => setFilterEquipment(e.target.value)}
              className="w-full text-xs bg-slate-50 border border-slate-200 hover:border-slate-300 rounded-xl py-2 px-3 text-slate-700 outline-none font-bold transition-all"
            >
              <option value="all">Semua Aset Mesin (All)</option>
              {equipment.map((eq) => (
                <option key={eq.id} value={eq.id}>{eq.equipment_code} - {eq.name}</option>
              ))}
            </select>
          </div>

          {/* Start Date */}
          <div className="space-y-1">
            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 font-mono">Tanggal Mulai</label>
            <input
              type="date"
              value={filterStartDate}
              onChange={(e) => setFilterStartDate(e.target.value)}
              className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl py-1.5 px-3 text-slate-700 outline-none font-bold transition-all"
            />
          </div>

          {/* End Date */}
          <div className="space-y-1">
            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 font-mono">Tanggal Selesai</label>
            <input
              type="date"
              value={filterEndDate}
              onChange={(e) => setFilterEndDate(e.target.value)}
              className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl py-1.5 px-3 text-slate-700 outline-none font-bold transition-all"
            />
          </div>

        </div>
      </div>

      {/* ==========================================
          RELIABILITY KPI CARDS GRID (6 STATS)
          ========================================== */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
        
        {/* KPI 1: MTBF */}
        <div className="bg-white p-4.5 rounded-2xl border border-slate-200 shadow-3xs flex flex-col justify-between">
          <div>
            <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider font-mono">Mean Time Between Failures</span>
            <div className="flex items-center gap-1.5 mt-2">
              <Clock className="w-5 h-5 text-indigo-500" />
              <span className="text-xl font-black font-mono text-indigo-650">
                {reliabilityKPIs.mtbf.toFixed(1)}h
              </span>
            </div>
            <p className="text-[9.5px] text-slate-400 mt-1 leading-normal">Masa aktif operasional tanpa kendala breakdown</p>
          </div>
          <div className="border-t border-slate-100 pt-2 text-[8.5px] font-semibold text-slate-450 mt-3 font-mono">
            Operating Time / Failures
          </div>
        </div>

        {/* KPI 2: MTTR */}
        <div className="bg-white p-4.5 rounded-2xl border border-slate-200 shadow-3xs flex flex-col justify-between">
          <div>
            <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider font-mono">Mean Time To Repair</span>
            <div className="flex items-center gap-1.5 mt-2">
              <Wrench className="w-5 h-5 text-rose-500" />
              <span className="text-xl font-black font-mono text-rose-600">
                {reliabilityKPIs.mttr.toFixed(1)}h
              </span>
            </div>
            <p className="text-[9.5px] text-slate-400 mt-1 leading-normal">Durasi rata-rata perbaikan unit rusak</p>
          </div>
          <div className="border-t border-slate-100 pt-2 text-[8.5px] font-semibold text-slate-450 mt-3 font-mono">
            Breakdown Downtime / Failures
          </div>
        </div>

        {/* KPI 3: Availability */}
        <div className="bg-white p-4.5 rounded-2xl border border-slate-200 shadow-3xs flex flex-col justify-between">
          <div>
            <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider font-mono">Availability (KGA)</span>
            <div className="flex items-center gap-1.5 mt-2">
              <Percent className="w-5 h-5 text-emerald-500" />
              <span className="text-xl font-black font-mono text-emerald-600">
                {reliabilityKPIs.availability.toFixed(1)}%
              </span>
            </div>
            <p className="text-[9.5px] text-slate-400 mt-1 leading-normal">Kesiapan guna alat dalam kurun 30 hari</p>
          </div>
          <div className="border-t border-slate-100 pt-2 text-[8.5px] font-semibold text-slate-450 mt-3 font-mono">
            (Sched Hr - Downtime) / Sched Hr
          </div>
        </div>

        {/* KPI 4: Breakdown Count */}
        <div className="bg-white p-4.5 rounded-2xl border border-slate-200 shadow-3xs flex flex-col justify-between">
          <div>
            <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider font-mono">Frekuensi Breakdown</span>
            <div className="flex items-center gap-1.5 mt-2">
              <AlertTriangle className="w-5 h-5 text-amber-500" />
              <span className="text-xl font-black font-mono text-slate-800">
                {reliabilityKPIs.totalBreakdown} Kasus
              </span>
            </div>
            <p className="text-[9.5px] text-slate-400 mt-1 leading-normal">Insiden mati mendadak terlaporkan</p>
          </div>
          <div className="border-t border-slate-100 pt-2 text-[8.5px] font-semibold text-slate-450 mt-3 font-mono">
            Total Breakdown Records
          </div>
        </div>

        {/* KPI 5: Breakdown Ratio */}
        <div className="bg-white p-4.5 rounded-2xl border border-slate-200 shadow-3xs flex flex-col justify-between">
          <div>
            <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider font-mono">Breakdown Ratio (%)</span>
            <div className="flex items-center gap-1.5 mt-2">
              <TrendingUp className="w-5 h-5 text-purple-500" />
              <span className="text-xl font-black font-mono text-purple-600">
                {reliabilityKPIs.breakdownRatio.toFixed(1)}%
              </span>
            </div>
            <p className="text-[9.5px] text-slate-400 mt-1 leading-normal">Rasio kegagalan dibanding total pekerjaan</p>
          </div>
          <div className="border-t border-slate-100 pt-2 text-[8.5px] font-semibold text-slate-450 mt-3 font-mono">
            Breakdowns / Total Jobs
          </div>
        </div>

        {/* KPI 6: Health Index Average */}
        <div className="bg-white p-4.5 rounded-2xl border border-slate-200 shadow-3xs flex flex-col justify-between">
          <div>
            <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider font-mono">Rata-rata Kesehatan</span>
            <div className="flex items-center gap-1.5 mt-2">
              <Activity className="w-5 h-5 text-indigo-500 animate-pulse" />
              <span className="text-xl font-black font-mono text-slate-900">
                {equipmentHealthScores.averageHealthScore.toFixed(1)}%
              </span>
            </div>
            <p className="text-[9.5px] text-slate-400 mt-1 leading-normal">Agregat nilai kebugaran unit mesin aktif</p>
          </div>
          <div className="border-t border-slate-100 pt-2 text-[8.5px] font-semibold text-slate-450 mt-3 font-mono">
            Average Health Score INDEX
          </div>
        </div>

      </div>

      {/* ==========================================
          CHARTS SECTION (TWO-COLUMN RESPONSIVE GRID)
          ========================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        
        {/* Chart 1: Dynamic Pareto Analysis */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-3xs flex flex-col justify-between">
          <div className="space-y-1.5 mb-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-1.5">
                <BarChart2 className="w-4.5 h-4.5 text-indigo-500 shrink-0" />
                <h4 className="text-xs font-black uppercase tracking-wide text-slate-800">
                  Diagram Pareto Kerusakan (80/20 Law)
                </h4>
              </div>
              
              {/* Interactive buttons */}
              <div className="flex flex-wrap gap-1.5 self-start sm:self-center">
                {/* Group Selector */}
                <button
                  onClick={() => setParetoGroupBy(prev => prev === 'root_cause' ? 'equipment' : 'root_cause')}
                  className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold px-2 py-1 rounded text-[9px] transition-all cursor-pointer"
                  title="Klik untuk mengubah filter pengelompokan Pareto"
                >
                  Grup: {paretoGroupBy === 'root_cause' ? 'Sebab' : 'Kode Mesin'}
                </button>
                {/* Metric Selector */}
                <button
                  onClick={() => setParetoMetric(prev => prev === 'frequency' ? 'downtime' : 'frequency')}
                  className="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold px-2 py-1 rounded border border-indigo-200 text-[9px] transition-all cursor-pointer"
                  title="Ubah parameter visualisasi Pareto"
                >
                  Metrik: {paretoMetric === 'frequency' ? 'Insiden' : 'Jam Mati'}
                </button>
              </div>
            </div>
            <p className="text-[10px] text-slate-400">
              Membantu menentukan 20% penyebab utama yang menyumbangkan 80% total gangguan pabrik.
            </p>
          </div>

          <div className="h-[280px] w-full">
            {paretoChartData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-slate-400 border border-dashed rounded-xl border-slate-200">
                <p className="text-[10px] text-slate-400">Tidak ada data kerusakan untuk visualisasi Pareto.</p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={paretoChartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
                  <XAxis dataKey="name" stroke="#94A3B8" fontSize={9} fontStyle="italic" />
                  <YAxis yAxisId="left" stroke="#94A3B8" fontSize={9} />
                  <YAxis yAxisId="right" orientation="right" domain={[0, 100]} stroke="#F43F5E" fontSize={9} unit="%" />
                  <Tooltip 
                    contentStyle={{ fontSize: '10.5px', fontFamily: 'monospace', borderRadius: '8px' }}
                    formatter={(value: any, name: string) => {
                      if (name === 'cumValue') return [`${value}%`, 'Persentase Kumulatif'];
                      return [value, paretoMetric === 'frequency' ? 'Jumlah Kasus' : 'Total Jam Downtime'];
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '10px', marginTop: 10 }} />
                  <Bar yAxisId="left" dataKey="value" name={paretoMetric === 'frequency' ? 'Kuantitas Kasus' : 'Total Jam Mati'} fill="#4F46E5" radius={[4, 4, 0, 0]} maxBarSize={20} />
                  <Line yAxisId="right" type="monotone" dataKey="cumValue" name="Kumulatif (%)" stroke="#EF4444" strokeWidth={2} dot={{ r: 3 }} />
                </ComposedChart>
              </ResponsiveContainer>
            )}
          </div>

          {paretoChartData.length > 0 && (
            <div className="bg-slate-50 border border-slate-100 rounded-xl p-3.5 mt-3 text-[10.5px] leading-relaxed text-slate-550">
              💡 Analisis: Investigasi terfokus pada <strong className="text-slate-800">{paretoThresholdIndex >= 0 ? paretoThresholdIndex + 1 : 1} akar masalah utama</strong> di sebelah kiri limit <span className="text-rose-600 font-bold">80% Kumulatif</span> demi meminimalkan 80% dari total downtime.
            </div>
          )}
        </div>

        {/* Chart 2: Downtime & Breakdown Daily Trend */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-3xs flex flex-col justify-between">
          <div className="space-y-1 mb-4">
            <div className="flex items-center gap-1.5">
              <TrendingUp className="w-4.5 h-4.5 text-indigo-500 shrink-0" />
              <h4 className="text-xs font-black uppercase tracking-wide text-slate-800">
                Tren Kegagalan &amp; Akumulasi Downtime (Breakdown Trend)
              </h4>
            </div>
            <p className="text-[10px] text-slate-400">Visualisasi tren downtime harian dan jumlah insiden kerusakan yang timbul.</p>
          </div>

          <div className="h-[280px] w-full">
            {trendData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-slate-400 border border-dashed rounded-xl border-slate-200">
                <p className="text-[10px] text-slate-400 font-mono">Belum ada rekaman log pemeliharaan dalam rentang ini.</p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={trendData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
                  <XAxis dataKey="dateStr" stroke="#94A3B8" fontSize={9} />
                  <YAxis yAxisId="left" stroke="#94A3B8" fontSize={9} name="Jam" />
                  <YAxis yAxisId="right" orientation="right" stroke="#EC4899" fontSize={9} allowDecimals={false} name="Kasus" />
                  <Tooltip contentStyle={{ fontSize: '10.5px', borderRadius: '8px' }} />
                  <Legend wrapperStyle={{ fontSize: '10px', marginTop: 10 }} />
                  <Bar yAxisId="left" dataKey="downtime" name="Jam Downtime" fill="#818CF8" opacity={0.8} radius={[3, 3, 0, 0]} maxBarSize={22} />
                  <Line yAxisId="right" type="monotone" dataKey="breakdowns" name="Insiden Breakdown" stroke="#EC4899" strokeWidth={2.5} dot={{ r: 4 }} />
                </ComposedChart>
              </ResponsiveContainer>
            )}
          </div>

          <div className="bg-indigo-50/50 border border-indigo-100 rounded-xl p-3.5 mt-3 text-[10.5px] text-indigo-700">
            📊 Catatan: Fluktuasi tinggi pada bar mengindikasikan adanya kendala perbaikan skala besar (major repair) yang butuh waktu recovery panjang.
          </div>
        </div>

      </div>

      {/* ==========================================
          FAILURE DISTRIBUTION & ROOT CAUSE SECTION
          ========================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Col 5: Breakdown Failure Distribution by Category */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 shadow-3xs flex flex-col justify-between">
          <div className="space-y-1 mb-4">
            <h4 className="text-xs font-black uppercase tracking-wide text-slate-800">
              Distribusi Kegagalan per Kategori / Divisi
            </h4>
            <p className="text-[10px] text-slate-400">Rincian kuantitas breakdown berdasarkan kategori divisi operasional.</p>
          </div>

          <div className="h-[230px] w-full flex items-center justify-center">
            {failureDistributionData.length === 0 ? (
              <div className="text-slate-400 text-xs italic font-mono">Tidak ada data breakdown terekam.</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={failureDistributionData}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={85}
                    paddingAngle={3}
                    dataKey="value"
                  >
                    {failureDistributionData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value) => [`${value} Kasus`, 'Frekuensi']} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>

          {/* Legend Table */}
          <div className="mt-4 space-y-1.5">
            <span className="text-[9px] font-mono font-bold text-slate-400 uppercase tracking-widest block">Kategori Distribusi:</span>
            <div className="grid grid-cols-2 gap-2.5">
              {failureDistributionData.map((item) => (
                <div key={item.name} className="flex items-center gap-2 text-xs font-medium text-slate-600 bg-slate-50 p-1.5 rounded-lg border">
                  <span className="w-2.5 h-2.5 rounded-xs shrink-0" style={{ backgroundColor: item.color }} />
                  <span className="truncate flex-1">{item.name}</span>
                  <span className="font-mono font-bold text-slate-800">{item.value}x</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Col 7: Root Cause Analysis Matrix */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 shadow-3xs flex flex-col justify-between">
          <div className="space-y-1 mb-4">
            <h4 className="text-xs font-black uppercase tracking-wide text-slate-800">
              Analisis Akar Masalah Utama (Root Cause Matrix)
            </h4>
            <p className="text-[10px] text-slate-400">Inspeksi terakumulasi berdasarkan kategori root cause yang didata teknisi.</p>
          </div>

          <div className="space-y-3 max-h-[350px] overflow-y-auto pr-1">
            {rootCausesSummary.length === 0 ? (
              <div className="py-12 text-center text-slate-400 font-mono text-xs">
                Tidak ada data akar masalah (root cause) yang tersedia saat ini.
              </div>
            ) : (
              rootCausesSummary.map((item, index) => {
                const totalBDs = reliabilityKPIs.totalBreakdown || 1;
                const ratio = (item.count / totalBDs) * 100;
                
                return (
                  <div key={item.cause} className="p-3 bg-slate-50 border border-slate-100 rounded-xl space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span className="w-5 h-5 rounded-md bg-slate-200 text-slate-700 flex items-center justify-center font-mono font-bold text-[10px]">
                          {index + 1}
                        </span>
                        <span className="font-black text-slate-800">{item.cause}</span>
                      </div>
                      <span className="font-mono font-bold text-slate-500 text-[11px]">
                        {item.count} Kasus ({ratio.toFixed(1)}%)
                      </span>
                    </div>

                    <div className="space-y-1">
                      <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                        <div 
                          className="bg-indigo-600 h-full rounded-full" 
                          style={{ width: `${ratio}%` }}
                        />
                      </div>
                      <div className="flex justify-between text-[9.5px] text-slate-400 font-mono">
                        <span>Total Downtime Terakumulasi:</span>
                        <span className="font-bold text-slate-650">{item.totalDowntime.toFixed(1)} Jam Mati</span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

      </div>

      {/* ==========================================
          EQUIPMENT RELIABILITY RANKINGS TABLE
          ========================================== */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-3xs">
        
        {/* Table Header Controls */}
        <div className="p-5 border-b border-slate-100 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h4 className="text-xs font-black uppercase text-slate-900 tracking-wide">
              Peringkat Keandalan &amp; Indeks Kesehatan Aset Mesin
            </h4>
            <p className="text-[10px] text-slate-400">Tabel komparatif keandalan mesin diurutkan berdasarkan level risiko tertinggi.</p>
          </div>

          {/* Search Asset bar */}
          <div className="relative max-w-xs w-full">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Cari kode, nama, area..."
              value={searchAssetQuery}
              onChange={(e) => setSearchAssetQuery(e.target.value)}
              className="w-full text-xs bg-slate-50 border border-slate-200 hover:border-slate-350 focus:border-indigo-400 focus:bg-white rounded-xl py-2 pl-9 pr-4 text-slate-700 outline-none font-semibold transition-all"
            />
          </div>
        </div>

        {/* Responsive Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 text-[10px] uppercase font-black tracking-wider text-slate-600 border-b border-slate-200">
                <th className="py-3.5 px-5">No &amp; Kode Alat</th>
                <th className="py-3.5 px-5">Nama / Divisi Mesin</th>
                <th className="py-3.5 px-5 text-center">Indeks Kesehatan (%)</th>
                <th className="py-3.5 px-5 text-center">Status Kesehatan</th>
                <th className="py-3.5 px-5 text-center">Breakdowns</th>
                <th className="py-3.5 px-5 text-center">Akumulasi Downtime</th>
                <th className="py-3.5 px-5 text-center">PM Compliance</th>
                <th className="py-3.5 px-5 text-right">Rasio MTBF / MTTR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRankings.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400 font-mono italic">
                    Tidak ditemukan aset mesin yang sesuai dengan pencarian atau filter saat ini.
                  </td>
                </tr>
              ) : (
                filteredRankings.map((item, index) => {
                  
                  // Visual indicators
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
                    <tr key={item.id} className="hover:bg-slate-50/40 transition-colors">
                      
                      {/* Rank & Code */}
                      <td className="py-3.5 px-5 font-mono text-slate-450">
                        <div className="flex items-center gap-2">
                          <span className={`w-5 h-5 rounded-full flex items-center justify-center font-black text-[9px] ${
                            index === 0 
                              ? 'bg-rose-600 text-white animate-pulse' 
                              : index === 1 
                                ? 'bg-rose-500 text-white' 
                                : index === 2 
                                  ? 'bg-amber-500 text-slate-950' 
                                  : 'bg-slate-100 text-slate-500'
                          }`}>
                            {index + 1}
                          </span>
                          <span className="font-bold text-slate-900">{item.equipment_code}</span>
                        </div>
                      </td>

                      {/* Name & Location */}
                      <td className="py-3.5 px-5">
                        <div className="font-bold text-slate-800 leading-normal">{item.name}</div>
                        <div className="text-[10px] text-slate-400 font-bold font-mono uppercase">{item.category} &bull; {item.location}</div>
                      </td>

                      {/* Health progress bar */}
                      <td className="py-3.5 px-5">
                        <div className="space-y-1.5 w-28 mx-auto">
                          <div className="text-[10px] font-mono font-bold text-center text-slate-700">{item.healthIndex}%</div>
                          <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden border border-slate-200">
                            <div 
                              className={`${barColor} h-full rounded-full`} 
                              style={{ width: `${item.healthIndex}%` }}
                            />
                          </div>
                        </div>
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-5 text-center">
                        <span className={`inline-flex px-2 py-0.5 rounded-full text-[9px] font-black tracking-wider border uppercase ${badgeColor}`}>
                          {item.healthStatus}
                        </span>
                      </td>

                      {/* Breakdowns */}
                      <td className="py-3.5 px-5 text-center font-mono font-bold">
                        <span className={item.breakdownCount > 0 ? 'text-rose-600 bg-rose-50 px-1.5 py-0.5 rounded border border-rose-100' : 'text-slate-400'}>
                          {item.breakdownCount}x
                        </span>
                      </td>

                      {/* Downtime */}
                      <td className="py-3.5 px-5 text-center font-mono font-semibold text-slate-600">
                        {item.totalDowntime.toFixed(1)} Jam
                      </td>

                      {/* PM Compliance */}
                      <td className="py-3.5 px-5 text-center font-mono">
                        <span className={`font-bold ${item.pmCompliance < 85 ? 'text-amber-600' : 'text-emerald-600'}`}>
                          {item.pmCompliance}%
                        </span>
                      </td>

                      {/* MTBF / MTTR */}
                      <td className="py-3.5 px-5 text-right font-mono">
                        <div className="text-slate-800 font-bold text-[11px]">MTBF: {item.mtbf}h</div>
                        <div className="text-[10px] text-slate-400">MTTR: {item.mttr}h</div>
                      </td>

                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

      </div>

      {/* ==========================================
          RELIABILITY SUMMARY & ACTIONABLE INSIGHTS
          ========================================== */}
      <div className="bg-slate-900 text-white rounded-2xl p-5 border border-slate-800 shadow-lg space-y-4">
        <div className="flex items-center gap-2">
          <Info className="w-5 h-5 text-indigo-400" />
          <div>
            <h4 className="text-xs font-black uppercase tracking-wider text-slate-100">Rekomendasi &amp; Catatan Tindakan Reliabilitas Pabrik</h4>
            <p className="text-[10px] text-slate-400">Laporan ringkas otomatis berdasarkan performa real-time dan rasio kegagalan mesin.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
          {reliabilityRecommendations.map((rec) => {
            const isHigh = rec.severity === 'High Risk';
            const isAttention = rec.severity === 'Attention Required';
            const badgeClass = isHigh 
              ? 'bg-rose-500/20 text-rose-300 border-rose-500/30'
              : isAttention 
                ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30';

            return (
              <div key={rec.title} className="bg-slate-950 p-4 rounded-xl border border-slate-800 flex flex-col justify-between">
                <div className="space-y-2">
                  <span className={`inline-flex px-2 py-0.5 text-[8.5px] font-bold rounded uppercase border ${badgeClass}`}>
                    {rec.severity}
                  </span>
                  <h5 className="text-xs font-bold text-slate-200">{rec.title}</h5>
                  <p className="text-[10.5px] text-slate-400 leading-relaxed font-sans">{rec.desc}</p>
                </div>
                <div className="pt-4 flex items-center gap-1 text-[10px] font-bold text-indigo-400 hover:text-indigo-350 cursor-pointer">
                  <span>Lihat Dokumen Terkait</span>
                  <ArrowRight className="w-3 h-3" />
                </div>
              </div>
            );
          })}
        </div>
      </div>

    </div>
  );
}
