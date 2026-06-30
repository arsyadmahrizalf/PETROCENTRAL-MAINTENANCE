/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from 'react';
import { 
  getAuditLogs, 
  addAuditLog 
} from '../utils/enterpriseHelpers';
import { AuditLog } from '../types';
import { 
  Search, 
  Filter, 
  Calendar, 
  ShieldCheck, 
  RefreshCw,
  LogOut,
  User,
  KeyRound,
  FolderSync,
  Layers,
  FileCheck,
  PackageOpen,
  UsersRound,
  FileText
} from 'lucide-react';

interface AuditTrailProps {
  currentUser: {
    full_name: string;
    role: string;
  };
}

export default function AuditTrail({ currentUser }: AuditTrailProps) {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [activityFilter, setActivityFilter] = useState<string>('All');
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | 'yesterday'>('all');

  // Load audit logs and register custom event listener for real-time reactivity
  const loadLogs = () => {
    setLogs(getAuditLogs());
  };

  useEffect(() => {
    loadLogs();
    
    // Listen to live events
    window.addEventListener('cmms_audit_update', loadLogs);
    return () => {
      window.removeEventListener('cmms_audit_update', loadLogs);
    };
  }, []);

  const activitiesList = [
    'All',
    'Login',
    'Logout',
    'Maintenance Creation',
    'Maintenance Updates',
    'Approvals',
    'Work Order Actions',
    'Spare Part Adjustments',
    'User Management Changes',
    'System'
  ];

  // Map activities to elegant, high-contrast badges and icons
  const getActivityMeta = (activity: AuditLog['activity']) => {
    switch (activity) {
      case 'Login':
        return {
          bg: 'bg-emerald-50 text-emerald-700 border-emerald-200',
          icon: <KeyRound className="w-3.5 h-3.5" />
        };
      case 'Logout':
        return {
          bg: 'bg-rose-50 text-rose-700 border-rose-200',
          icon: <LogOut className="w-3.5 h-3.5" />
        };
      case 'Maintenance Creation':
        return {
          bg: 'bg-blue-50 text-blue-700 border-blue-200',
          icon: <FileText className="w-3.5 h-3.5" />
        };
      case 'Maintenance Updates':
        return {
          bg: 'bg-indigo-50 text-indigo-700 border-indigo-200',
          icon: <FolderSync className="w-3.5 h-3.5" />
        };
      case 'Approvals':
        return {
          bg: 'bg-purple-50 text-purple-700 border-purple-200',
          icon: <FileCheck className="w-3.5 h-3.5" />
        };
      case 'Work Order Actions':
        return {
          bg: 'bg-amber-50 text-amber-700 border-amber-200',
          icon: <Layers className="w-3.5 h-3.5" />
        };
      case 'Spare Part Adjustments':
        return {
          bg: 'bg-cyan-50 text-cyan-700 border-cyan-200',
          icon: <PackageOpen className="w-3.5 h-3.5" />
        };
      case 'User Management Changes':
        return {
          bg: 'bg-teal-50 text-teal-700 border-teal-200',
          icon: <UsersRound className="w-3.5 h-3.5" />
        };
      default:
        return {
          bg: 'bg-slate-100 text-slate-700 border-slate-200',
          icon: <ShieldCheck className="w-3.5 h-3.5" />
        };
    }
  };

  // Filter logs based on search and filters
  const filteredLogs = useMemo(() => {
    return logs.filter(log => {
      // 1. Activity type filter
      if (activityFilter !== 'All' && log.activity !== activityFilter) return false;

      // 2. Search query filter
      const query = searchTerm.toLowerCase();
      const matchSearch = 
        log.username.toLowerCase().includes(query) ||
        log.remarks.toLowerCase().includes(query) ||
        log.reference_number.toLowerCase().includes(query) ||
        log.activity.toLowerCase().includes(query);
      if (!matchSearch) return false;

      // 3. Date filter
      if (dateFilter === 'all') return true;
      const logDate = new Date(log.timestamp);
      const today = new Date();
      
      if (dateFilter === 'today') {
        return logDate.toDateString() === today.toDateString();
      } else if (dateFilter === 'yesterday') {
        const yesterday = new Date();
        yesterday.setDate(today.getDate() - 1);
        return logDate.toDateString() === yesterday.toDateString();
      }

      return true;
    });
  }, [logs, searchTerm, activityFilter, dateFilter]);

  // Handle fake data export to clipboard/CSV
  const handleExportCSV = () => {
    const headers = 'Date and Time,User,Activity,Reference Number,Remarks\n';
    const rows = filteredLogs.map(log => 
      `"${new Date(log.timestamp).toLocaleString('id-ID')}",` +
      `"${log.username}",` +
      `"${log.activity}",` +
      `"${log.reference_number}",` +
      `"${log.remarks.replace(/"/g, '""')}"`
    ).join('\n');
    
    const blob = new Blob([headers + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `CMMS_Audit_Trail_${new Date().toISOString().slice(0,10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    addAuditLog(
      currentUser.full_name,
      'System',
      'CSV-EXP',
      `Exported ${filteredLogs.length} audit records to CSV audit datasheet.`
    );
  };

  return (
    <div className="space-y-6" id="audit-trail-section">
      {/* Module Title Banner & Alert Ticker */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between border-b border-slate-100 pb-5 gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-1 px-2.5 text-[10px] font-mono font-bold uppercase rounded-md bg-slate-900 text-white">
              Secured Log
            </span>
            <span className="text-[10px] uppercase font-mono text-slate-400 font-bold bg-slate-100 px-2 py-0.5 rounded">
              Read-Only Ledger
            </span>
          </div>
          <h2 className="text-xl font-black text-slate-900 tracking-tight mt-1.5 flex items-center gap-2">
            🛡️ Security & Activity Audit Trail
          </h2>
          <p className="text-xs text-slate-500 mt-1 max-w-2xl leading-normal">
            Real-time read-only ledger capturing all user sessions, work order transactions, asset edits, and supervisor approvals to comply with enterprise safety and accountability guidelines.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={loadLogs}
            className="p-2 text-slate-600 hover:text-indigo-600 bg-slate-50 hover:bg-indigo-50 border border-slate-200 rounded-xl transition-all cursor-pointer flex items-center justify-center"
            title="Refresh Ledger"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          
          <button
            onClick={handleExportCSV}
            className="px-4 py-2 bg-slate-950 hover:bg-slate-800 text-white font-bold text-xs rounded-xl shadow-xs hover:shadow-sm transition-all flex items-center gap-2 cursor-pointer"
          >
            <FileText className="w-4 h-4 text-emerald-400" />
            <span>Unduh Laporan Audit (CSV)</span>
          </button>
        </div>
      </div>

      {/* Filter Control Panels */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end bg-slate-50/55 p-4 border border-slate-200 rounded-2xl">
        {/* Search Input */}
        <div className="col-span-1 md:col-span-4 space-y-1.5">
          <label className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">
            Cari Logs (User, Catatan, Ref)
          </label>
          <div className="relative">
            <Search className="absolute inset-y-0 left-0 pl-3.5 w-4 h-4 text-slate-400 my-auto pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Cari user, aktivitas, kode reff..."
              className="w-full text-xs bg-white border border-slate-200 rounded-xl py-2.5 pl-10 pr-4 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-slate-400 focus:border-slate-400 transition-all font-medium"
            />
          </div>
        </div>

        {/* Activity Filter */}
        <div className="col-span-1 md:col-span-4 space-y-1.5">
          <label className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">
            Filter Tipe Aktivitas
          </label>
          <div className="relative">
            <Filter className="absolute inset-y-0 left-0 pl-3.5 w-4 h-4 text-slate-400 my-auto pointer-events-none" />
            <select
              value={activityFilter}
              onChange={(e) => setActivityFilter(e.target.value)}
              className="w-full text-xs bg-white border border-slate-200 rounded-xl py-2.5 pl-10 pr-4 focus:outline-none focus:ring-1 focus:ring-slate-400 focus:border-slate-400 appearance-none font-bold"
            >
              {activitiesList.map(act => (
                <option key={act} value={act}>
                  {act === 'All' ? 'Semua Aktivitas (All)' : act}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Date Filter */}
        <div className="col-span-1 md:col-span-4 space-y-1.5">
          <label className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">
            Filter Waktu
          </label>
          <div className="flex bg-white border border-slate-200 rounded-xl p-1 gap-1">
            <button
              onClick={() => setDateFilter('all')}
              className={`flex-1 text-[11px] font-bold py-1.5 rounded-lg transition-colors ${
                dateFilter === 'all' 
                  ? 'bg-slate-900 text-white' 
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              Semua Waktu
            </button>
            <button
              onClick={() => setDateFilter('today')}
              className={`flex-1 text-[11px] font-bold py-1.5 rounded-lg transition-colors ${
                dateFilter === 'today' 
                  ? 'bg-slate-900 text-white' 
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              Hari Ini
            </button>
            <button
              onClick={() => setDateFilter('yesterday')}
              className={`flex-1 text-[11px] font-bold py-1.5 rounded-lg transition-colors ${
                dateFilter === 'yesterday' 
                  ? 'bg-slate-900 text-white' 
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              Kemarin
            </button>
          </div>
        </div>
      </div>

      {/* Read-Only Table Ledger */}
      <div className="bg-white border border-slate-250 rounded-2xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 text-[10.5px] uppercase font-black tracking-wider text-slate-600 border-b border-slate-200">
                <th className="py-4.5 px-5">Waktu & Tanggal</th>
                <th className="py-4.5 px-5">Oleh Staf / User</th>
                <th className="py-4.5 px-5">Jenis Aktivitas</th>
                <th className="py-4.5 px-5">No. Referensi (Ref)</th>
                <th className="py-4.5 px-5">Catatan Perubahan / Remarks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 px-5 text-center text-slate-400">
                    <div className="max-w-md mx-auto space-y-2">
                      <ShieldCheck className="w-8 h-8 mx-auto text-slate-350" />
                      <p className="text-xs font-bold text-slate-500">Tidak ada arsip aktivitas ditemukan</p>
                      <p className="text-[11px] text-slate-400">Silakan ubah pencarian atau filter untuk meninjau log lainnya.</p>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => {
                  const meta = getActivityMeta(log.activity);
                  return (
                    <tr 
                      key={log.id} 
                      className="hover:bg-slate-50/50 transition-colors group text-xs text-slate-700"
                    >
                      {/* Date & Time */}
                      <td className="py-4.5 px-5 font-mono text-[11px] text-slate-450 font-medium shrink-0 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-slate-400" />
                          <span>{new Date(log.timestamp).toLocaleString('id-ID', {
                            year: 'numeric',
                            month: '2-digit',
                            day: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit',
                            second: '2-digit'
                          })}</span>
                        </div>
                      </td>

                      {/* User */}
                      <td className="py-4.5 px-5 font-bold text-slate-850">
                        <div className="flex items-center gap-1.5">
                          <div className="w-6 h-6 rounded-full bg-slate-105 border border-slate-200 flex items-center justify-center text-[10px] text-slate-550 font-black">
                            {log.username.slice(0, 2).toUpperCase()}
                          </div>
                          <span>{log.username}</span>
                        </div>
                      </td>

                      {/* Activity */}
                      <td className="py-4.5 px-5">
                        <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[10.5px] font-bold border ${meta.bg}`}>
                          {meta.icon}
                          <span>{log.activity}</span>
                        </span>
                      </td>

                      {/* Reference Number */}
                      <td className="py-4.5 px-5 font-mono text-[11px] font-bold text-slate-800">
                        {log.reference_number ? (
                          <span className="bg-slate-75 text-slate-650 px-2 py-1 rounded-sm border border-slate-200">
                            {log.reference_number}
                          </span>
                        ) : (
                          <span className="text-slate-400">&mdash;</span>
                        )}
                      </td>

                      {/* Remarks */}
                      <td className="py-4.5 px-5 font-medium text-slate-650 leading-relaxed font-sans max-w-sm lg:max-w-md">
                        {log.remarks}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Counter Info Bar */}
        <div className="bg-slate-50 px-5 py-3 border-t border-slate-200 flex items-center justify-between text-[11px] font-mono text-slate-450">
          <span>Menampilkan <strong>{filteredLogs.length}</strong> entri dari total <strong>{logs.length}</strong> catatan aktivitas</span>
          <span className="text-[10px] uppercase font-black text-rose-500 animate-pulse flex items-center gap-1">
            <span className="h-1.5 w-1.5 rounded-full bg-rose-500 inline-block"></span>
            Tersegel & Kriptografi Lokal Aktif
          </span>
        </div>
      </div>
    </div>
  );
}
