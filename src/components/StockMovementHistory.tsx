/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import { 
  History, 
  Search, 
  Filter, 
  ArrowUpRight, 
  ArrowDownLeft, 
  TrendingUp, 
  Calendar, 
  FileText, 
  User, 
  Info,
  Layers,
  Wrench,
  Download
} from 'lucide-react';
import { StockMovement } from '../types';

interface StockMovementHistoryProps {
  stockMovements: StockMovement[];
}

export default function StockMovementHistory({ stockMovements }: StockMovementHistoryProps) {
  // Search & Filters state
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState('all');
  const [filterDate, setFilterDate] = useState('');

  // Filtering calculation
  const filteredMovements = useMemo(() => {
    return stockMovements.filter(mov => {
      const matchesSearch = mov.spare_part_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                            mov.spare_part_id.toLowerCase().includes(searchTerm.toLowerCase()) ||
                            (mov.maintenance_id ? mov.maintenance_id.toLowerCase().includes(searchTerm.toLowerCase()) : false) ||
                            mov.performed_by.toLowerCase().includes(searchTerm.toLowerCase());

      const matchesType = filterType !== 'all' ? mov.movement_type === filterType : true;
      
      const matchesDate = filterDate ? mov.transaction_date.startsWith(filterDate) : true;

      return matchesSearch && matchesType && matchesDate;
    });
  }, [stockMovements, searchTerm, filterType, filterDate]);

  return (
    <div className="space-y-6">
      
      {/* HEADER SECTION */}
      <div className="border-b pb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-lg font-black text-slate-900 flex items-center gap-2">
            <History className="w-5 h-5 text-indigo-600 animate-spin" style={{ animationDuration: '6s' }} />
            Stock Movement History (Kartu Stok & Audit Ledger)
          </h2>
          <p className="text-xs text-slate-500">
            Jejak transaksi penyesuaian inventori suku cadang PT. PETROCENTRAL. Log mutasi bersifat absolut, runtut waktu, dan steril dari manipulasi hapus sepihak.
          </p>
        </div>

        <div className="bg-slate-50 border px-3 py-1.5 rounded-xl font-mono text-slate-600 text-xs shrink-0 self-start">
          Total Historis Terpelihara: <strong>{stockMovements.length} Transaksi</strong>
        </div>
      </div>

      {/* FILTER CONTROL PANEL */}
      <div className="bg-slate-50 border p-4 rounded-2xl grid grid-cols-1 md:grid-cols-3 gap-4 items-end text-xs font-sans">
        
        {/* Search */}
        <div className="space-y-1">
          <label className="text-[10px] font-extrabold uppercase text-slate-500">Kata Kunci Mutasi</label>
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Cari Alat/Pemeriksa/ID Pemeliharaan..."
            className="w-full text-xs px-3 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 text-slate-800"
          />
        </div>

        {/* Movement Type */}
        <div className="space-y-1">
          <label className="text-[10px] font-extrabold uppercase text-slate-500">Tipe Pergerakan / Transaksi</label>
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="w-full text-xs px-3 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 text-slate-800"
          >
            <option value="all">Semua Tipe Transaksi</option>
            <option value="Initial Stock">Initial Stock (Stok Awal)</option>
            <option value="Maintenance Usage">Maintenance Usage (Pemakaian Maintenance)</option>
            <option value="Stock Adjustment">Stock Adjustment (Koreksi / Opname)</option>
          </select>
        </div>

        {/* Trigger Date */}
        <div className="space-y-1">
          <label className="text-[10px] font-extrabold uppercase text-slate-500">Tanggal Pencatatan</label>
          <input
            type="date"
            value={filterDate}
            onChange={(e) => setFilterDate(e.target.value)}
            className="w-full text-xs px-3 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 text-slate-800"
          />
        </div>

      </div>

      {/* RENDER CHRONOLOGY OR TABLE LEDGER */}
      <div className="bg-white border rounded-2xl overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                <th className="py-3 px-4">Tanggal Transaksi</th>
                <th className="py-3 px-4">Nomor Work Order</th>
                <th className="py-3 px-4">Suku Cadang</th>
                <th className="py-3 px-4 text-center">Jumlah Keluar (-)</th>
                <th className="py-3 px-4 text-center">Stok Sebelumnya</th>
                <th className="py-3 px-4 text-center">Stok Tersisa</th>
                <th className="py-3 px-4">Disetujui Oleh</th>
              </tr>
            </thead>
            <tbody>
              {filteredMovements.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-14 text-center text-slate-405 italic border-b">
                     <Info className="w-6 h-6 mx-auto text-indigo-500 mb-2" />
                     Tidak dapati pencatatan mutasi suku cadang yang bersesuaian dengan saringan.
                  </td>
                </tr>
              ) : (
                filteredMovements.map((mov) => {
                  const previousStock = mov.balance + (mov.quantity_out || 0) - (mov.quantity_in || 0);
                  
                  return (
                    <tr key={mov.id} className="border-b border-slate-100 hover:bg-slate-50/50 transition-colors">
                      {/* Transaction Date */}
                      <td className="py-3.5 px-4 font-mono font-medium text-slate-600">
                        {new Date(mov.transaction_date).toLocaleString('id-ID', { dateStyle: 'medium' })}
                      </td>

                      {/* Work Order Number */}
                      <td className="py-3.5 px-4 font-mono font-bold text-slate-900">
                        {mov.maintenance_id ? (
                          <span className="text-indigo-600 font-bold bg-indigo-50 px-2 py-0.5 rounded border border-indigo-100">
                            {mov.maintenance_id}
                          </span>
                        ) : (
                          <span className="text-slate-400 italic bg-slate-50 px-2 py-0.5 rounded border border-slate-100 text-[10px]">
                            {mov.movement_type}
                          </span>
                        )}
                      </td>

                      {/* Spare Part */}
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-slate-800">{mov.spare_part_name}</div>
                        <div className="text-[10px] text-slate-400 font-mono">ID: {mov.spare_part_id}</div>
                      </td>

                      {/* Quantity Out */}
                      <td className="py-3.5 px-4 text-center font-mono font-bold text-rose-600">
                        {mov.quantity_out > 0 ? `-${mov.quantity_out}` : '-'}
                      </td>

                      {/* Previous Stock */}
                      <td className="py-3.5 px-4 text-center font-mono text-slate-600 font-semibold">
                        {previousStock}
                      </td>

                      {/* Remaining Stock */}
                      <td className="py-3.5 px-4 text-center">
                        <span className="bg-slate-900 text-yellow-400 font-mono font-black text-xs px-2 py-0.5 rounded-md">
                          {mov.balance}
                        </span>
                      </td>

                      {/* Approved By */}
                      <td className="py-3.5 px-4 font-bold text-slate-700">
                        <div className="flex items-center gap-1.5">
                          <div className="w-5 h-5 rounded-full bg-slate-200 text-slate-700 text-[10px] font-black flex items-center justify-center">
                            {mov.performed_by.charAt(0)}
                          </div>
                          <span>{mov.performed_by}</span>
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

    </div>
  );
}
