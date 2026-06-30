import React, { useState, useMemo } from 'react';
import { 
  Calendar, 
  Settings, 
  CheckSquare, 
  Plus, 
  User, 
  Clock, 
  AlertTriangle, 
  CheckCircle2, 
  TrendingUp, 
  Layers,
  Sparkles,
  ChevronRight,
  ClipboardList,
  X,
  RefreshCw,
  Search
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { PreventiveMaintenance, MockUser, Equipment, PMChecklistItem } from '../types';

interface PMSchedulerProps {
  currentUser: MockUser;
  equipment: Equipment[];
  users: MockUser[];
  pms: PreventiveMaintenance[];
  setPms: React.Dispatch<React.SetStateAction<PreventiveMaintenance[]>>;
  onAddLog: (text: string, type: 'success' | 'warn' | 'info') => void;
  onAddHistoricalRecord: (record: {
    equipment_id: string;
    technician_id: string;
    maintenance_type: 'Preventive' | 'Corrective' | 'Breakdown' | 'Predictive';
    title: string;
    description: string;
    scheduled_date: string;
    completion_date: string;
    cost: number;
    downtime_hours: number;
  }) => void;
}

export default function PMScheduler({
  currentUser,
  equipment,
  users,
  pms,
  setPms,
  onAddLog,
  onAddHistoricalRecord
}: PMSchedulerProps) {
  // Navigation tabs: 'list' (Planning Guide) or 'calendar' (Timeline Grid)
  const [activeSubTab, setActiveSubTab] = useState<'list' | 'calendar'>('list');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedPMId, setSelectedPMId] = useState<string | null>(null);

  // Completed PM History tracker for Compliance Calculation
  const [pmLogs, setPmLogs] = useState<{ id: string; pmId: string; activity: string; date: string; onTime: boolean }[]>(() => {
    const saved = localStorage.getItem('cmms_pm_completions_log_v1');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) {}
    }
    // Pre-populate mock completions to establish some realistic PM compliance history!
    return [
      { id: 'pml-1', pmId: 'pm-1', activity: 'Inspeksi & Kalibrasi Boiler Bulanan', date: '2026-06-01', onTime: true },
      { id: 'pml-2', pmId: 'pm-2', activity: 'Ganti Pelumas Spindle CNC Haas', date: '2026-06-05', onTime: true },
      { id: 'pml-3', pmId: 'pm-3', activity: 'Sanitasi & Pembersihan Belt Konveyor', date: '2026-06-10', onTime: false }
    ];
  });

  // Schedule Creator state
  const [isNewPMModalOpen, setIsNewPMModalOpen] = useState(false);
  const [newEquipId, setNewEquipId] = useState('');
  const [newActivity, setNewActivity] = useState('');
  const [newFrequency, setNewFrequency] = useState<'Daily' | 'Weekly' | 'Monthly' | 'Quarterly' | 'Yearly' | 'Operating Hours'>('Monthly');
  const [newNextDue, setNewNextDue] = useState('');
  const [newAssignedTechId, setNewAssignedTechId] = useState('');
  const [newDuration, setNewDuration] = useState('2');
  const [newChecklistText, setNewChecklistText] = useState('- Periksa level oli / minyak pelumas\n- Amati vibrasi / kebisingan rotor\n- Bersihkan debris logam di sekitar spindle\n- Verifikasi tombol Emergency Stop berfungsi');

  // Interactive Checklist execution drawer
  const [executionPMId, setExecutionPMId] = useState<string | null>(null);
  const [execChecklist, setExecChecklist] = useState<PMChecklistItem[]>([]);
  const [execNotes, setExecNotes] = useState('');
  const [execDowntime, setExecDowntime] = useState('1.5');
  const [execCost, setExecCost] = useState('450000');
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

  // Filter tech of system
  const techniciansList = useMemo(() => {
    return users.filter(u => u.role === 'Technician' || u.role === 'Admin');
  }, [users]);

  // PM Stats Calculation
  const stats = useMemo(() => {
    const today = new Date();
    today.setHours(0,0,0,0);

    const sevenDaysLater = new Date();
    sevenDaysLater.setDate(today.getDate() + 7);

    // PM Due This Week
    const dueThisWeek = pms.filter(pm => {
      if (pm.status === 'Completed') return false;
      const due = new Date(pm.next_due_date);
      return due >= today && due <= sevenDaysLater;
    }).length;

    // PM Overdue
    const overdue = pms.filter(pm => {
      if (pm.status === 'Completed') return false;
      const due = new Date(pm.next_due_date);
      return due < today;
    }).length;

    // PM Completed total logs
    const completedTotal = pmLogs.length;

    // PM Compliance Ratio
    // Formula: On-time completed PMs / Total Completed PMs * 100
    const onTimeTotal = pmLogs.filter(log => log.onTime).length;
    const totalRuns = pmLogs.length;
    const complianceRate = totalRuns > 0 ? Math.round((onTimeTotal / totalRuns) * 100) : 100;

    return {
      dueThisWeek,
      overdue,
      completedTotal,
      complianceRate
    };
  }, [pms, pmLogs]);

  // Filtered PM tasks
  const filteredPMs = useMemo(() => {
    return pms.filter(pm => {
      const matchSearch = 
        pm.activity_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        pm.equipment_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (pm.assigned_technician_name || '').toLowerCase().includes(searchTerm.toLowerCase());

      return matchSearch;
    });
  }, [pms, searchTerm]);

  // Calendar Grid Data Generator (Simulate current month planner)
  const calendarDays = useMemo(() => {
    const dates = [];
    const today = new Date();
    // Generate 35 days starting from Mon 1 of current month
    const year = today.getFullYear();
    const month = today.getMonth();

    const firstDay = new Date(year, month, 1);
    const startOffset = firstDay.getDay() === 0 ? 6 : firstDay.getDay() - 1; // Mon offset

    const startPlannerDate = new Date(year, month, 1 - startOffset);

    for (let i = 0; i < 35; i++) {
      const d = new Date(startPlannerDate);
      d.setDate(startPlannerDate.getDate() + i);
      const dateStr = d.toISOString().substring(0, 10);

      // Find any PM next due matching this date
      const pmsOnDay = pms.filter(pm => pm.next_due_date === dateStr);

      dates.push({
        date: d,
        dateStr,
        isCurrentMonth: d.getMonth() === month,
        isToday: d.toDateString() === today.toDateString(),
        pms: pmsOnDay
      });
    }
    return dates;
  }, [pms]);

  // Handle addition of new PM schedule
  const handleCreatePM = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEquipId) {
      alert('Silakan pilih unit mesin pabrik.');
      return;
    }
    if (!newActivity.trim()) {
      alert('Silahkan tulis nama aktivitas preventative.');
      return;
    }
    if (!newNextDue) {
      alert('Pilih tanggal jatuh tempo pemeliharaan pertama.');
      return;
    }

    const equip = equipment.find(eq => eq.id === newEquipId);
    const equipName = equip ? equip.name : 'Unknown';

    const tech = users.find(u => u.id === newAssignedTechId);
    const techName = tech ? tech.full_name : 'Belum Ditunjuk';

    // Parse checklist lines
    const parsedChecklist: PMChecklistItem[] = newChecklistText
      .split('\n')
      .filter(line => line.trim().startsWith('-') || line.trim().length > 0)
      .map((line, idx) => {
        let task = line.trim();
        if (task.startsWith('-')) task = task.substring(1).trim();
        return {
          id: `cli-${Date.now()}-${idx}`,
          task,
          done: false
        };
      });

    const newPM: PreventiveMaintenance = {
      id: `pm-gen-${Date.now()}`,
      equipment_id: newEquipId,
      equipment_name: equipName,
      activity_name: newActivity,
      frequency: newFrequency,
      next_due_date: newNextDue,
      assigned_technician_id: newAssignedTechId || undefined,
      assigned_technician_name: techName,
      estimated_duration_hours: parseFloat(newDuration) || 2,
      status: 'Upcoming',
      checklist: parsedChecklist,
      created_at: new Date().toISOString()
    };

    const nextPMs = [...pms, newPM];
    setPms(nextPMs);
    localStorage.setItem('cmms_preventive_schedules_v1', JSON.stringify(nextPMs));
    
    onAddLog(`Jadwal Preventive Maintenance baru ditambahkan untuk ${equipName}: ${newActivity}`, 'success');

    // Reset Form
    setNewEquipId('');
    setNewActivity('');
    setNewNextDue('');
    setIsNewPMModalOpen(false);
  };

  // Populate Checklist execution panel
  const handleOpenExecution = (pm: PreventiveMaintenance) => {
    setExecutionPMId(pm.id);
    setExecChecklist(pm.checklist.map(item => ({ ...item, done: false })));
    setExecNotes(`Hasil pemeriksaan: Semua komponen berfungsi baik setelah diuji ulang.`);
  };

  // Toggle single task in active checklist
  const toggleCheckItem = (id: string) => {
    setExecChecklist(prev => prev.map(item => item.id === id ? { ...item, done: !item.done } : item));
  };

  // Submit PM Completion
  const handleSubmitCompletion = () => {
    if (!executionPMId) return;
    const pm = pms.find(p => p.id === executionPMId);
    if (!pm) return;

    // Validate that all checklist items are ticked off (Industrial safety standard)
    const pendingCount = execChecklist.filter(item => !item.done).length;
    if (pendingCount > 0) {
      if (!confirm(`Ada ${pendingCount} bagian dari checklist inspeksi pabrik yang belum selesai diperiksa. Apakah Anda yakin ingin mematangkan status penyelesaian ini?`)) {
        return;
      }
    }

    // Determine if completed on time
    const todayStr = new Date().toISOString().substring(0, 10);
    const onTime = new Date(todayStr) <= new Date(pm.next_due_date);

    // Update PM completed stats log
    const newLogItem = {
      id: `pml-${Date.now()}`,
      pmId: pm.id,
      activity: pm.activity_name,
      date: todayStr,
      onTime
    };

    const nextLogs = [newLogItem, ...pmLogs];
    setPmLogs(nextLogs);
    localStorage.setItem('cmms_pm_completions_log_v1', JSON.stringify(nextLogs));

    // Calculate next due date automatically based on Frequency
    const nextDue = new Date();
    if (pm.frequency === 'Daily') nextDue.setDate(nextDue.getDate() + 1);
    else if (pm.frequency === 'Weekly') nextDue.setDate(nextDue.getDate() + 7);
    else if (pm.frequency === 'Monthly') nextDue.setMonth(nextDue.getMonth() + 1);
    else if (pm.frequency === 'Quarterly') nextDue.setMonth(nextDue.getMonth() + 3);
    else if (pm.frequency === 'Yearly') nextDue.setFullYear(nextDue.getFullYear() + 1);
    else nextDue.setDate(nextDue.getDate() + 3); // Default Operating hours guess (3 days)

    const nextDueDateStr = nextDue.toISOString().substring(0, 10);

    // Mutate state of PM list
    const nextPMList = pms.map(p => {
      if (p.id === pm.id) {
        return {
          ...p,
          last_pm_date: todayStr,
          next_due_date: nextDueDateStr,
          status: 'Upcoming' as const,
          evidence_photo_url: evidencePhoto || undefined
        };
      }
      return p;
    });

    setPms(nextPMList);
    localStorage.setItem('cmms_preventive_schedules_v1', JSON.stringify(nextPMList));

    // Append to central maintenance report history list
    onAddHistoricalRecord({
      equipment_id: pm.equipment_id,
      technician_id: currentUser.id,
      maintenance_type: 'Preventive',
      title: `Preventive: ${pm.activity_name}`,
      description: `${execNotes}\n\nChecklist Inspeksi Aman Tuntas:\n${execChecklist.map(c => `[${c.done ? '✓' : '✗'}] ${c.task}`).join('\n')}${evidencePhoto ? '\n\n[Bukti Foto Terlampir]' : ''}`,
      scheduled_date: pm.next_due_date,
      completion_date: todayStr,
      cost: parseFloat(execCost) || 0,
      downtime_hours: parseFloat(execDowntime) || 0
    });

    onAddLog(`PM Selesai Sukses: ${pm.activity_name}. Tanggal jatuh tempo berikutnya dijadwalkan otomatis pada ${nextDueDateStr}.`, 'success');
    
    // Close Drawer
    setExecutionPMId(null);
    setEvidencePhoto(null);
  };

  // Color mappings
  const getFrequencyColor = (freq: string) => {
    switch (freq) {
      case 'Daily': return 'bg-rose-50 text-rose-700 border-rose-250';
      case 'Weekly': return 'bg-amber-50 text-amber-700 border-amber-250';
      case 'Monthly': return 'bg-indigo-50 text-indigo-700 border-indigo-250';
      case 'Quarterly': return 'bg-purple-50 text-purple-700 border-purple-250';
      default: return 'bg-teal-50 text-teal-700 border-teal-250';
    }
  };

  return (
    <div className="space-y-6" id="cmms_pm_scheduler_module">
      
      {/* 1. COMPREHENSIVE PM KPIS */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        
        <div className="bg-white border p-4.5 rounded-2xl shadow-3xs flex items-center gap-4">
          <div className="p-3 bg-amber-50 text-amber-600 rounded-xl">
            <Calendar className="w-6 h-6 animate-pulse" />
          </div>
          <div>
            <span className="text-[10.5px] uppercase font-bold tracking-wider text-slate-400 block leading-none">PM Due This Week</span>
            <span className="text-2xl font-black text-slate-800 mt-1 block leading-none">{stats.dueThisWeek} Tasks</span>
          </div>
        </div>

        <div className="bg-white border p-4.5 rounded-2xl shadow-3xs flex items-center gap-4">
          <div className="p-3 bg-red-50 text-red-600 rounded-xl">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div>
            <span className="text-[10.5px] uppercase font-bold tracking-wider text-slate-400 block leading-none">PM Schedule Overdue</span>
            <span className="text-2xl font-black text-rose-650 mt-1 block leading-none">{stats.overdue} Backlog</span>
          </div>
        </div>

        <div className="bg-white border p-4.5 rounded-2xl shadow-3xs flex items-center gap-4">
          <div className="p-3 bg-green-50 text-green-600 rounded-xl">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div>
            <span className="text-[10.5px] uppercase font-bold tracking-wider text-slate-400 block leading-none">Total PM Completed</span>
            <span className="text-2xl font-black text-slate-800 mt-1 block leading-none">{stats.completedTotal} Runs</span>
          </div>
        </div>

        <div className="bg-white border p-4.5 rounded-2xl shadow-3xs flex items-center gap-4">
          <div className="p-3 bg-indigo-50 text-indigo-650 rounded-xl">
            <TrendingUp className="w-6 h-6" />
          </div>
          <div>
            <span className="text-[10.5px] uppercase font-bold tracking-wider text-slate-400 block leading-none">SLA PM Compliance %</span>
            <span className="text-2xl font-black text-indigo-650 mt-1 block leading-none">{stats.complianceRate}% Rate</span>
          </div>
        </div>

      </div>

      {/* 2. SUB-NAVIGATION AND CONTROLS */}
      <div className="bg-white border rounded-2xl p-4 shadow-3xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        
        {/* Toggle Mode list vs calendar */}
        <div className="flex gap-1.5 bg-slate-100 p-1 rounded-xl w-fit">
          <button
            onClick={() => { setActiveSubTab('list'); setSelectedPMId(null); }}
            className={`text-xs font-bold px-4 py-2.5 rounded-lg transition-all ${
              activeSubTab === 'list'
                ? 'bg-white text-indigo-600 shadow-3xs'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            📋 Jadwal Preventatif ({pms.length})
          </button>
          <button
            onClick={() => { setActiveSubTab('calendar'); setSelectedPMId(null); }}
            className={`text-xs font-bold px-4 py-2.5 rounded-lg transition-all ${
              activeSubTab === 'calendar'
                ? 'bg-white text-indigo-600 shadow-3xs'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            📅 PM Kalender Bulan Ini
          </button>
        </div>

        {/* Search Input bar */}
        {activeSubTab === 'list' && (
          <div className="relative max-w-sm flex-1">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              placeholder="Cari aktivitas, nama mesin..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-8.5 pr-4 py-1.5 w-full text-xs border border-slate-200 rounded-xl focus:ring-1 focus:ring-indigo-600 focus:outline-hidden"
            />
          </div>
        )}

        {/* Actions */}
        <button
          onClick={() => setIsNewPMModalOpen(true)}
          className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 rounded-xl text-xs font-bold transition-all shadow-3xs"
        >
          <Plus className="w-4 h-4" />
          <span>Buat Rutinitas PM Baru</span>
        </button>

      </div>

      {/* 3. SUB-VIEW: LIST VIEW */}
      {activeSubTab === 'list' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          
          {/* PM Grid Schedule Cards */}
          <div className="lg:col-span-8 bg-white border rounded-2xl shadow-3xs overflow-hidden">
            <div className="p-4 border-b bg-slate-50/50 flex items-center justify-between">
              <span className="text-xs font-black uppercase text-slate-500 tracking-wider">Metrik Rencana Preventif Terdaftar</span>
            </div>

            {filteredPMs.length === 0 ? (
              <div className="p-12 text-center text-slate-400 space-y-2">
                <ClipboardList className="w-12 h-12 mx-auto text-slate-300 animate-bounce" />
                <p className="text-xs font-bold">Belum ada rencana PM tervalidasi atau tidak sesuai kata kunci.</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {filteredPMs.map((pm) => {
                  const isSelected = selectedPMId === pm.id;
                  
                  // Check status (if next_due_date represents past, label as Overdue)
                  const isOverdue = new Date(pm.next_due_date) < new Date();
                  const badgeStatus = isOverdue ? 'Overdue' : 'Scheduled';

                  return (
                    <div 
                      key={pm.id}
                      onClick={() => setSelectedPMId(pm.id)}
                      className={`p-4 hover:bg-slate-50/50 cursor-pointer flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 transition-all ${
                        isSelected ? 'bg-indigo-50/30' : ''
                      }`}
                    >
                      <div className="space-y-1 max-w-lg">
                        <div className="flex flex-wrap items-center gap-2">
                          <strong className="text-sm text-slate-805 line-clamp-1">{pm.activity_name}</strong>
                          <span className={`px-1.5 py-0.5 rounded-md text-[9px] font-black uppercase border tracking-wider shrink-0 ${getFrequencyColor(pm.frequency)}`}>
                            {pm.frequency}
                          </span>
                        </div>
                        
                        <p className="text-xs text-slate-505 font-bold">
                          Mesin: <span className="text-slate-800 font-extrabold">{pm.equipment_name}</span>
                        </p>

                        <div className="flex gap-4 text-[11px] text-slate-400 pt-1">
                          <span className="flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5 text-slate-400" />
                            Est: {pm.estimated_duration_hours} Jam
                          </span>
                          <span className="flex items-center gap-1 font-semibold">
                            <User className="w-3.5 h-3.5 text-indigo-500" />
                            PJ: {pm.assigned_technician_name}
                          </span>
                        </div>
                      </div>

                      <div className="flex sm:flex-col items-start sm:items-end justify-between w-full sm:w-auto gap-2 border-t sm:border-t-0 pt-2 sm:pt-0">
                        <div className="text-left sm:text-right leading-tight">
                          <span className="text-[10px] text-slate-400 font-bold uppercase block">Jatuh Tempo:</span>
                          <strong className={`font-mono text-xs block mt-0.5 ${isOverdue ? 'text-red-600 font-black animate-pulse' : 'text-slate-705'}`}>
                            {pm.next_due_date}
                          </strong>
                        </div>

                        <div className="flex items-center gap-2 mt-1">
                          {isOverdue && (
                            <span className="bg-red-50 text-red-700 border border-red-200 uppercase px-1.5 py-0.5 rounded-sm font-black text-[8.5px] leading-none shrink-0">
                              OVERDUE
                            </span>
                          )}
                          <div className="bg-slate-100 hover:bg-indigo-600 hover:text-white p-1 rounded-md transition-all text-slate-500">
                            <ChevronRight className="w-4 h-4" />
                          </div>
                        </div>
                      </div>

                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Side Inspection Pane / Action Exec */}
          <div className="lg:col-span-4 space-y-4">
            {selectedPMId ? (
              (() => {
                const pm = pms.find(p => p.id === selectedPMId);
                if (!pm) return null;
                const isOverdue = new Date(pm.next_due_date) < new Date();
                return (
                  <div className="bg-white border rounded-2xl shadow-3xs p-4.5 space-y-4 leading-normal">
                    <div className="flex items-center justify-between border-b pb-3">
                      <div>
                        <span className="text-[10px] uppercase font-bold text-slate-400 block font-mono">Routine Detail</span>
                        <h4 className="text-sm font-black text-slate-800 mt-1">{pm.activity_name}</h4>
                      </div>
                      <button onClick={() => setSelectedPMId(null)} className="p-1 hover:bg-slate-100 text-slate-400 rounded-md">
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="space-y-2 text-xs">
                      <div className="flex justify-between">
                        <span className="text-slate-405 font-bold">Mesin Produksi:</span>
                        <strong className="text-slate-800 font-black">{pm.equipment_name}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-405 font-bold">Frekuensi PM:</span>
                        <span className="font-bold">{pm.frequency}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-405 font-bold">Terakhir Dikompres:</span>
                        <span className="font-mono">{pm.last_pm_date || <span className="italic text-slate-400">Belum pernah</span>}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-405 font-bold">Jadwal Selanjutnya:</span>
                        <span className={`font-mono font-bold ${isOverdue ? 'text-red-500 font-extrabold' : ''}`}>{pm.next_due_date}</span>
                      </div>
                    </div>

                    <div className="border-t pt-3.5 space-y-2">
                      <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider">Lembar Checklist Standard:</span>
                      <ul className="text-xs text-slate-700 space-y-1.5 bg-slate-50 p-3 rounded-xl border border-slate-100 leading-normal">
                        {pm.checklist.map((item, idx) => (
                          <li key={item.id || idx} className="flex gap-2 items-start">
                            <span className="text-indigo-600 font-bold shrink-0">•</span>
                            <span>{item.task}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      onClick={() => handleOpenExecution(pm)}
                      className="w-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold py-2.5 rounded-xl cursor-pointer transition-all shadow-3xs flex justify-center items-center gap-1.5"
                    >
                      <CheckSquare className="w-4 h-4" />
                      Laksanakan Tindakan PM (Eksekusi)
                    </button>

                  </div>
                );
              })()
            ) : (
              <div className="bg-white border rounded-2xl shadow-3xs p-6 text-center text-slate-400 space-y-2">
                <ClipboardList className="w-10 h-10 mx-auto text-slate-300" />
                <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">Pilih Rencana PM</h4>
                <p className="text-[11px]">
                  Klik salah satu baris rencana preventive di sebelah kiri untuk meninjau prasyarat inspeksi aman tuntas, lalu eksekusi lembar checklist kehandalan mesin.
                </p>
              </div>
            )}
          </div>

        </div>
      )}

      {/* 4. SUB-VIEW: CALENDAR TIME MAP */}
      {activeSubTab === 'calendar' && (
        <div className="bg-white border rounded-2xl shadow-3xs p-4 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-black uppercase text-slate-500 tracking-wider">
              Timeline Rencana Kerja PM ({new Date().toLocaleString('default', { month: 'long', year: 'numeric' })})
            </h3>
            <div className="flex items-center gap-1 text-[10px] text-slate-400 font-medium">
              <span className="inline-block w-2.5 h-2.5 bg-indigo-500 rounded-sm"></span> Scheduled PM
            </div>
          </div>

          <div className="grid grid-cols-7 gap-2 text-center text-[11px] font-black uppercase tracking-wider text-slate-400 border-b pb-2">
            <div>Mon</div>
            <div>Tue</div>
            <div>Wed</div>
            <div>Thu</div>
            <div>Fri</div>
            <div>Sat</div>
            <div>Sun</div>
          </div>

          <div className="grid grid-cols-7 gap-2">
            {calendarDays.map((day, idx) => {
              return (
                <div 
                  key={idx}
                  className={`min-h-[100px] border rounded-xl p-1.5 flex flex-col justify-between text-left transition-all ${
                    day.isCurrentMonth ? 'bg-white border-slate-100' : 'bg-slate-50/40 border-slate-100 text-slate-300'
                  } ${day.isToday ? 'outline-2 outline-indigo-600 outline-offset-1 shadow-2xs' : ''}`}
                >
                  <div className="flex justify-between items-center text-[10px] font-black">
                    <span className={`${day.isToday ? 'bg-indigo-600 text-white px-1.5 py-0.5 rounded-md' : 'text-slate-450'}`}>
                      {day.date.getDate()}
                    </span>
                  </div>

                  {/* PM Indicator badges inside day */}
                  <div className="mt-1 space-y-1 overflow-hidden flex-1 flex flex-col justify-end">
                    {day.pms.map(item => (
                      <div 
                        key={item.id}
                        title={`${item.activity_name} (${item.equipment_name})`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedPMId(item.id);
                          setActiveSubTab('list');
                        }}
                        className="bg-indigo-50 hover:bg-indigo-100 border border-indigo-150 text-indigo-750 p-1 rounded-lg text-[9px] font-bold line-clamp-2 cursor-pointer truncate leading-tight select-none"
                      >
                        {item.activity_name}
                      </div>
                    ))}
                  </div>

                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 5. PM SCHEDULE CREATOR MODAL */}
      <AnimatePresence>
        {isNewPMModalOpen && (
          <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4 backdrop-blur-2xs">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-3xl w-full max-w-xl shadow-xl overflow-hidden"
            >
              <div className="p-4 border-b bg-slate-50 flex items-center justify-between">
                <div className="flex items-center gap-2 text-indigo-600">
                  <Calendar className="w-5 h-5 animate-pulse" />
                  <span className="text-xs font-black uppercase tracking-wider">Konfigurasi Jadwal Rutinitas PM</span>
                </div>
                <button onClick={() => setIsNewPMModalOpen(false)} className="p-1 hover:bg-slate-200 text-slate-400 rounded-md">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleCreatePM} className="p-5 space-y-4 text-xs">
                
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Pilih Unit Mesin Pabrik *</label>
                    <select
                      value={newEquipId}
                      onChange={(e) => setNewEquipId(e.target.value)}
                      className="w-full text-xs border border-slate-200 rounded-lg p-2 bg-white"
                      required
                    >
                      <option value="">-- Pilih Mesin --</option>
                      {equipment.map(e => (
                        <option key={e.id} value={e.id}>
                          [{e.equipment_code}] {e.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Nama Aktivitas / Rutinitas PM *</label>
                    <input
                      type="text"
                      placeholder="Contoh: Kalibrasi & Grease Valve Assembly"
                      value={newActivity}
                      onChange={(e) => setNewActivity(e.target.value)}
                      className="w-full text-xs border border-slate-200 rounded-lg p-2"
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Frekuensi Pengulangan *</label>
                    <select
                      value={newFrequency}
                      onChange={(e) => setNewFrequency(e.target.value as any)}
                      className="w-full text-xs border border-slate-200 rounded-lg p-2 bg-white"
                    >
                      <option value="Daily">Setiap Hari (Daily)</option>
                      <option value="Weekly">Setiap Minggu (Weekly)</option>
                      <option value="Monthly">Setiap Bulan (Monthly)</option>
                      <option value="Quarterly">Setiap Triwulan (Quarterly)</option>
                      <option value="Yearly">Setiap Tahun (Yearly)</option>
                      <option value="Operating Hours">Berdasarkan Jam Operasional</option>
                    </select>
                  </div>

                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Durasi Kerja (Jam) *</label>
                    <input
                      type="number"
                      step="0.5"
                      value={newDuration}
                      onChange={(e) => setNewDuration(e.target.value)}
                      className="w-full text-xs border border-slate-200 rounded-lg p-2"
                      required
                    />
                  </div>

                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Kalibrasi Tanggal Jatuh Tempo Pertama *</label>
                    <input
                      type="date"
                      value={newNextDue}
                      onChange={(e) => setNewNextDue(e.target.value)}
                      className="w-full text-xs border border-slate-200 rounded-lg p-2 font-mono"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Teknisi Penanggung Jawab default</label>
                  <select
                    value={newAssignedTechId}
                    onChange={(e) => setNewAssignedTechId(e.target.value)}
                    className="w-full text-xs border border-slate-200 rounded-lg p-2 bg-white"
                  >
                    <option value="">-- Pilih default PJ Teknisi --</option>
                    {techniciansList.map(t => (
                      <option key={t.id} value={t.id}>{t.full_name} ({t.role})</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Checklist Tugas Inspeksi Kehandalan Pabrik (Pisahkan dgn Baris Baru)</label>
                  <textarea
                    rows={4}
                    value={newChecklistText}
                    onChange={(e) => setNewChecklistText(e.target.value)}
                    className="w-full text-xs border border-slate-200 rounded-lg p-2.5 font-sans leading-relaxed"
                  />
                </div>

                <div className="flex justify-end gap-2.5 border-t pt-4">
                  <button
                    type="button"
                    onClick={() => setIsNewPMModalOpen(false)}
                    className="px-4 py-2 border rounded-lg text-slate-500 font-bold"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-lg"
                  >
                    Resmikan Jadwal PM
                  </button>
                </div>

              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* 6. PM EXECUTION CHECKLIST SIDE DRAWER / MODAL POPOVER */}
      <AnimatePresence>
        {executionPMId && (
          <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-end p-0 backdrop-blur-2xs">
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 220 }}
              className="bg-white h-full w-full max-w-md shadow-2xl overflow-y-auto border-l flex flex-col"
            >
              {/* Drawer Header */}
              <div className="p-4.5 border-b bg-slate-50/80 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2 text-emerald-600">
                  <Sparkles className="w-5 h-5 animate-spin text-amber-500" />
                  <span className="text-xs font-black uppercase tracking-wider">Lembar Pelaksanaan Preventive</span>
                </div>
                <button onClick={() => setExecutionPMId(null)} className="p-1.5 hover:bg-slate-200 text-slate-400 rounded-md">
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Drawer Scroll Body */}
              <div className="p-5 flex-1 overflow-y-auto space-y-5 text-xs text-slate-700 leading-normal">
                
                <div className="space-y-1">
                  <span className="text-[10px] text-slate-400 font-black block uppercase">Aktivitas PM Pabrik</span>
                  <strong className="text-sm font-black text-slate-800">
                    {pms.find(p => p.id === executionPMId)?.activity_name}
                  </strong>
                  <span className="text-[11px] text-indigo-600 block font-semibold mt-1">
                    Mesin sasaran: {pms.find(p => p.id === executionPMId)?.equipment_name}
                  </span>
                </div>

                {/* Checklist Tick box area */}
                <div className="space-y-3 bg-indigo-50/30 p-3 rounded-2xl border border-indigo-100">
                  <div className="flex justify-between items-center mb-1">
                    <span className="text-[10.5px] font-black uppercase text-slate-500 tracking-wider flex items-center gap-1.5">
                      <CheckSquare className="w-4 h-4 text-indigo-600 animate-bounce" />
                      Checklist Inspeksi Aman Tuntas
                    </span>
                    <span className="font-bold text-[10px] bg-indigo-100 text-indigo-800 px-1.5 py-0.5 rounded-md leading-none">
                      {execChecklist.filter(c => c.done).length} / {execChecklist.length} Selesai
                    </span>
                  </div>

                  <p className="text-[10.5px] text-slate-500">
                    Sesuai Standar Operasional Industri Pabrik PT. PETROCENTRAL, teknisi diwajibkan memeriksa dan mencentang seluruh verifikasi di bawah ini secara nyata.
                  </p>

                  <div className="space-y-2 pt-2">
                    {execChecklist.map((item) => (
                      <label 
                        key={item.id}
                        className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer select-none transition-all ${
                          item.done 
                            ? 'bg-white border-green-200 text-slate-800 shadow-3xs' 
                            : 'bg-white border-slate-100 text-slate-650 hover:bg-slate-50/80'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={item.done}
                          onChange={() => toggleCheckItem(item.id)}
                          className="mt-0.5 h-4 w-4 text-indigo-600 rounded-md border-slate-300 focus:ring-indigo-500 cursor-pointer"
                        />
                        <span className={`text-[11.5px] leading-relaxed font-bold ${item.done ? 'line-through text-slate-400' : ''}`}>
                          {item.task}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>

                {/* Additional logs */}
                <div className="space-y-3">
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Catatan Kehandalan & Diagnosa Mesin *</label>
                    <textarea
                      rows={3}
                      value={execNotes}
                      onChange={(e) => setExecNotes(e.target.value)}
                      className="w-full text-xs p-2.5 border border-slate-200 rounded-xl"
                      placeholder="Laporkan temuan penting pada inspeksi ini..."
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Waktu Henti (Downtime Jam) *</label>
                      <input
                        type="number"
                        step="0.1"
                        value={execDowntime}
                        onChange={(e) => setExecDowntime(e.target.value)}
                        className="w-full text-xs border border-slate-200 rounded-lg p-2 font-mono"
                        required
                      />
                    </div>

                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Biaya Overhead Pemeliharaan (Rp) *</label>
                      <input
                        type="number"
                        value={execCost}
                        onChange={(e) => setExecCost(e.target.value)}
                        className="w-full text-xs border border-slate-200 rounded-lg p-2 font-mono"
                        required
                      />
                    </div>
                  </div>

                  {/* Photo Evidence Section */}
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                    <span className="text-[10px] font-bold text-slate-500 uppercase block leading-none">Unggah Bukti Lapangan / Evidence Photo *</span>
                    {evidencePhoto ? (
                      <div className="relative rounded-lg border overflow-hidden bg-slate-100 max-h-32 mb-1 w-full">
                        <img src={evidencePhoto} alt="PM Evidence Preview" className="w-full h-24 object-cover" />
                        <button
                          type="button"
                          onClick={() => setEvidencePhoto(null)}
                          className="absolute top-1.5 right-1.5 bg-red-600 hover:bg-red-700 text-white rounded-full p-1 shadow-md cursor-pointer text-[10px] leading-none font-bold w-5 h-5 flex items-center justify-center font-sans"
                        >
                          ×
                        </button>
                      </div>
                    ) : (
                      <div className="flex gap-2">
                        <label className="flex-1 flex flex-col items-center justify-center py-2.5 border border-dashed border-slate-300 rounded-lg cursor-pointer bg-white hover:bg-slate-50 text-slate-500 text-[10.5px]">
                          <Plus className="w-4 h-4 mb-1 text-slate-400" />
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
                            setEvidencePhoto("https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?auto=format&fit=crop&w=600&q=80");
                            onAddLog("Menggunakan simulasi foto kamera lapangan: Pump Valve Check", "info");
                          }}
                          className="bg-white border rounded-lg px-2.5 text-[10.5px] hover:bg-slate-100 text-slate-650 font-medium cursor-pointer"
                          title="Simulasi foto kamera instan"
                        >
                          Simulasi Jepret
                        </button>
                      </div>
                    )}
                  </div>
                </div>

              </div>

              {/* Drawer Footer Buttons */}
              <div className="p-4 border-t bg-slate-50 shrink-0 flex gap-2.5">
                <button
                  type="button"
                  onClick={() => setExecutionPMId(null)}
                  className="flex-1 px-4 py-2 border rounded-xl text-slate-500 font-bold hover:bg-slate-100 transition-all cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleSubmitCompletion}
                  className="flex-1 px-4 py-2 bg-green-600 hover:bg-green-700 text-white font-bold rounded-xl transition-all cursor-pointer shadow-3xs hover:shadow-2xs text-center"
                >
                  Selesaikan PM (Submit)
                </button>
              </div>

            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}
