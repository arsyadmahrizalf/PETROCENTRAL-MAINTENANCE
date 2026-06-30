/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import { 
  Wrench, 
  Search, 
  Filter, 
  Plus, 
  Edit3, 
  Trash2, 
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Settings,
  Package,
  History,
  X,
  FileCheck,
  TrendingDown,
  Warehouse
} from 'lucide-react';
import { SparePart, StockMovement, MockUser } from '../types';
import { addAuditLog, addNotification } from '../utils/enterpriseHelpers';
import { dispatchSparePartStockAlertNotification } from '../utils/whatsappHelper';

interface SparePartInventoryProps {
  currentUser: MockUser;
  spareParts: SparePart[];
  setSpareParts: React.Dispatch<React.SetStateAction<SparePart[]>>;
  stockMovements: StockMovement[];
  setStockMovements: React.Dispatch<React.SetStateAction<StockMovement[]>>;
  onAddLog: (text: string, type: 'success' | 'warn' | 'info') => void;
  onNavigateToMovements?: () => void;
  users?: MockUser[];
}

export default function SparePartInventory({
  currentUser,
  spareParts,
  setSpareParts,
  stockMovements,
  setStockMovements,
  onAddLog,
  onNavigateToMovements,
  users = []
}: SparePartInventoryProps) {
  // Search & Filters state
  const [searchTerm, setSearchTerm] = useState('');
  const [filterCategory, setFilterCategory] = useState('all');
  const [filterLocation, setFilterLocation] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');

  // Form Modals states
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingPart, setEditingPart] = useState<SparePart | null>(null);
  const [selectedPartForDetail, setSelectedPartForDetail] = useState<SparePart | null>(null);

  // Forms state
  const [formCode, setFormCode] = useState('');
  const [formName, setFormName] = useState('');
  const [formCategory, setFormCategory] = useState('Bearings');
  const [formUom, setFormUom] = useState('pcs');
  const [formCurrentStock, setFormCurrentStock] = useState<number | ''>(1);
  const [formMinStock, setFormMinStock] = useState<number | ''>(1);
  const [formLocation, setFormLocation] = useState('');
  const [formSupplier, setFormSupplier] = useState('');
  const [formUnitCost, setFormUnitCost] = useState<number | ''>(10000);

  // Stock Adjustment Drawer/Popover state
  const [adjustingPartId, setAdjustingPartId] = useState<string | null>(null);
  const [adjustAmount, setAdjustAmount] = useState<number | ''>(1);
  const [adjustDirection, setAdjustDirection] = useState<'In' | 'Out'>('In');
  const [adjustNote, setAdjustNote] = useState('');
  const [adjustType, setAdjustType] = useState<string>('Manual Stock Adjustment');

  // Authority levels
  const isAdmin = currentUser.role === 'Admin';
  const isSupervisor = currentUser.role === 'Supervisor';
  const isTechnician = currentUser.role === 'Technician';
  const canEdit = isAdmin || isSupervisor;
  const canAdjust = isAdmin || isSupervisor;
  const canDelete = isAdmin;
  const canAdd = isAdmin;

  // Filtered manual stock transaction type options by permission level
  const adjustTypesOpts = useMemo(() => {
    if (isAdmin) {
      return [
        'Manual Stock Adjustment',
        'Stock Return',
        'Stock Addition',
        'Stock Correction',
        'Inventory Audit Adjustment',
        'Initial Stock Entry'
      ];
    }
    // Supervisor options only
    return [
      'Manual Stock Adjustment',
      'Stock Return',
      'Stock Addition'
    ];
  }, [isAdmin]);

  // Derived filters lists
  const categoryOptions = useMemo(() => {
    return Array.from(new Set(spareParts.map(p => p.category))).filter(Boolean);
  }, [spareParts]);

  const locationOptions = useMemo(() => {
    return Array.from(new Set(spareParts.map(p => p.location))).filter(Boolean);
  }, [spareParts]);

  // Derived low stock warning banners lists
  const lowStockItems = useMemo(() => {
    return spareParts.filter(p => p.current_stock <= p.minimum_stock);
  }, [spareParts]);

  // Format Currencies helper
  const formatIDRCurrency = (amount: number) => {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0
    }).format(amount);
  };

  // Open modals
  const handleOpenFormModal = (part?: SparePart) => {
    if (part) {
      setEditingPart(part);
      setFormCode(part.code);
      setFormName(part.name);
      setFormCategory(part.category);
      setFormUom(part.unit_of_measure);
      setFormCurrentStock(part.current_stock);
      setFormMinStock(part.minimum_stock);
      setFormLocation(part.location);
      setFormSupplier(part.supplier);
      setFormUnitCost(part.unit_cost);
    } else {
      setEditingPart(null);
      setFormCode(`SP-${Math.random().toString(36).substring(2, 6).toUpperCase()}`);
      setFormName('');
      setFormCategory('Bearings');
      setFormUom('pcs');
      setFormCurrentStock(10);
      setFormMinStock(2);
      setFormLocation('');
      setFormSupplier('');
      setFormUnitCost(50000);
    }
    setIsFormModalOpen(true);
  };

  // Form submits (add/edit)
  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!formCode || !formName || !formCategory || !formLocation) {
      alert('Mohon isi semua kolom wajib!');
      return;
    }

    const currentStockNum = formCurrentStock === '' ? 0 : Number(formCurrentStock);
    const minStockNum = formMinStock === '' ? 0 : Number(formMinStock);
    const unitCostNum = formUnitCost === '' ? 0 : Number(formUnitCost);

    if (editingPart) {
      // Edit
      setSpareParts(prev => {
        const next = prev.map(p => p.id === editingPart.id ? {
          ...p,
          code: formCode,
          name: formName,
          category: formCategory,
          unit_of_measure: formUom,
          current_stock: currentStockNum,
          minimum_stock: minStockNum,
          location: formLocation,
          supplier: formSupplier || 'Generic Supplier',
          unit_cost: unitCostNum,
          status: currentStockNum === 0 ? 'Out of Stock' : currentStockNum <= minStockNum ? 'Low Stock' : 'In Stock'
        } : p);
        localStorage.setItem('cmms_spare_parts_inventory_v1', JSON.stringify(next));
        return next;
      });
      onAddLog(`Onderdil Terpugar: Detail item untuk "${formCode}" diperbarui`, 'success');
    } else {
      // Add
      const isLow = currentStockNum === 0 ? 'Out of Stock' : currentStockNum <= minStockNum ? 'Low Stock' : 'In Stock';
      const newPart: SparePart = {
        id: `sp-gen-${Date.now()}`,
        code: formCode,
        name: formName,
        category: formCategory,
        unit_of_measure: formUom,
        current_stock: currentStockNum,
        minimum_stock: minStockNum,
        location: formLocation,
        supplier: formSupplier || 'Generic Supplier',
        status: isLow as any,
        unit_cost: unitCostNum,
        created_at: new Date().toISOString()
      };

      setSpareParts(prev => {
        const next = [...prev, newPart];
        localStorage.setItem('cmms_spare_parts_inventory_v1', JSON.stringify(next));
        return next;
      });

      // Log an initial stock movement history entry!
      const initialMovement: StockMovement = {
        id: `sm-stock-${Date.now()}`,
        transaction_date: new Date().toISOString(),
        spare_part_id: newPart.id,
        spare_part_name: newPart.name,
        movement_type: 'Initial Stock',
        quantity_in: currentStockNum,
        quantity_out: 0,
        balance: currentStockNum,
        performed_by: currentUser.full_name
      };

      setStockMovements(prev => {
        const next = [initialMovement, ...prev];
        localStorage.setItem('cmms_stock_movements_v1', JSON.stringify(next));
        return next;
      });

      onAddLog(`Suku Cadang Baru Terdaftar: ${formCode} - ${formName} dialokasikan di ${formLocation}`, 'success');
    }

    setIsFormModalOpen(false);
  };

  // Delete part
  const handleDeletePart = (id: string, code: string, name: string) => {
    if (!window.confirm(`Apakah Anda yakin ingin menghapus material part ${code} - ${name}?`)) {
      return;
    }

    setSpareParts(prev => {
      const next = prev.filter(p => p.id !== id);
      localStorage.setItem('cmms_spare_parts_inventory_v1', JSON.stringify(next));
      return next;
    });

    onAddLog(`Onderdil Terhapus: Item ${code} dihapus oleh Administrator`, 'warn');
  };

  // Manual stock adjustment
  const handleStockAdjustment = (e: React.FormEvent, part: SparePart) => {
    e.preventDefault();

    const amountVal = adjustAmount === '' ? 1 : Number(adjustAmount);

    if (amountVal <= 0) {
      alert('Kuantitas penyesuaian harus lebih besar dari 0!');
      return;
    }

    const qtyIn = adjustDirection === 'In' ? amountVal : 0;
    const qtyOut = adjustDirection === 'Out' ? amountVal : 0;
    
    let nextStock = part.current_stock;
    if (adjustDirection === 'In') {
      nextStock += amountVal;
    } else {
      nextStock = Math.max(0, part.current_stock - amountVal);
    }

    const nextStatus = nextStock === 0 ? 'Out of Stock' : nextStock <= part.minimum_stock ? 'Low Stock' : 'In Stock';

    // 1. Update State
    setSpareParts(prev => {
      const next = prev.map(p => p.id === part.id ? {
        ...p,
        current_stock: nextStock,
        status: nextStatus as any
      } : p);
      localStorage.setItem('cmms_spare_parts_inventory_v1', JSON.stringify(next));
      return next;
    });

    // 2. Create Stock Movement immutable entry
    const newMovement: StockMovement = {
      id: `sm-adj-${Date.now()}`,
      transaction_date: new Date().toISOString(),
      spare_part_id: part.id,
      spare_part_name: part.name,
      movement_type: adjustType as any,
      quantity_in: qtyIn,
      quantity_out: qtyOut,
      balance: nextStock,
      performed_by: currentUser.full_name,
      
      // Extended details:
      reference_number: `ADJ-${Date.now().toString().slice(-6)}`,
      unit_of_measure: part.unit_of_measure,
      previous_stock: part.current_stock,
      remaining_stock: nextStock,
      approved_by: currentUser.full_name,
      remarks: adjustNote || `${adjustType} oleh ${currentUser.full_name}`
    };

    setStockMovements(prev => {
      const next = [newMovement, ...prev];
      localStorage.setItem('cmms_stock_movements_v1', JSON.stringify(next));
      return next;
    });

    // Logging & Alert mechanism for manual inventory adjustments
    addAuditLog(
      currentUser.full_name,
      'Spare Part Adjustments',
      part.id,
      `Menyesuaikan stok '${part.code}' (${part.name}) sebesar ${adjustDirection === 'In' ? '+' : '-'}${amountVal} ${part.unit_of_measure}. Sisa stok: ${nextStock}. Alasan: "${adjustNote || 'Penyesuaian manual'}".`
    );

    if (nextStatus === 'Low Stock' || nextStatus === 'Out of Stock') {
      addNotification(
        'Low Spare Part Stock',
        `Stok kritis! Suku cadang '${part.name}' berada dibawah batas aman (Sisa: ${nextStock} ${part.unit_of_measure}).`,
        'low_stock',
        part.id
      );

      // Trigger 5: WhatsApp Critical Spare Part Stock Alert
      if (part.current_stock > part.minimum_stock && nextStock <= part.minimum_stock) {
        dispatchSparePartStockAlertNotification(
          part.name,
          part.code,
          nextStock,
          part.minimum_stock,
          users
        );
      }
    }

    onAddLog(`Stok Disesuaikan Manual: ${part.code} berubah menjadi ${nextStock} ${part.unit_of_measure} (Tindakan oleh ${currentUser.full_name})`, 'info');
    
    // Reset adjust form
    setAdjustingPartId(null);
    setAdjustAmount(1);
    setAdjustNote('');
    setAdjustType('Manual Stock Adjustment');
  };

  // Filter logic
  const filteredParts = useMemo(() => {
    return spareParts.filter(part => {
      const matchesSearch = part.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
                            part.code.toLowerCase().includes(searchTerm.toLowerCase());

      const matchesCat = filterCategory !== 'all' ? part.category === filterCategory : true;
      const matchesLoc = filterLocation !== 'all' ? part.location === filterLocation : true;
      const matchesStatus = filterStatus !== 'all' ? part.status === filterStatus : true;

      return matchesSearch && matchesCat && matchesLoc && matchesStatus;
    });
  }, [spareParts, searchTerm, filterCategory, filterLocation, filterStatus]);

  // Total value in stock calculation
  const totalValue = useMemo(() => {
    return spareParts.reduce((sum, p) => sum + (p.current_stock * p.unit_cost), 0);
  }, [spareParts]);

  return (
    <div className="space-y-6">
      
      {/* HEADER SECTION */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b pb-5">
        <div>
          <h2 className="text-lg font-black text-slate-900 flex items-center gap-2">
            <Package className="w-5 h-5 text-indigo-600" />
            Spare Part Inventory (Katalog Suku Cadang)
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Manajemen persediaan suku cadang PT. PETROCENTRAL. Pantau ketersediaan onderdil krusial, kelola tingkat minimum stok, dan catat penyesuaian pergudangan.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {onNavigateToMovements && (
            <button
              onClick={onNavigateToMovements}
              className="flex items-center justify-center gap-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-2 px-3.5 border border-slate-250 rounded-xl text-xs active:scale-95 transition-all cursor-pointer font-sans"
            >
              <History className="w-4 h-4" />
              <span>Lihat Kartu Stok</span>
            </button>
          )}

          {canAdd && (
            <button
              onClick={() => handleOpenFormModal()}
              className="flex items-center justify-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2 px-4 rounded-xl text-xs shadow-md active:scale-95 transition-all cursor-pointer font-sans"
            >
              <Plus className="w-4 h-4" />
              <span>Registrasi Suku Cadang</span>
            </button>
          )}
        </div>
      </div>

      {/* METRICS & LOW STOCK ALERT STRIPS */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 text-xs font-sans">
        
        {/* Total Spare Parts */}
        <div className="bg-white border rounded-xl p-3.5 space-y-1">
          <span className="text-[10px] uppercase font-bold text-slate-400 block">Total Material Terdaftar</span>
          <p className="text-xl font-black text-slate-800">{spareParts.length} Item</p>
        </div>

        {/* Total Stock Volume */}
        <div className="bg-white border rounded-xl p-3.5 space-y-1">
          <span className="text-[10px] uppercase font-bold text-slate-400 block">Total Kuantitas Fisik</span>
          <p className="text-xl font-black text-slate-800">{spareParts.reduce((sum, p) => sum + p.current_stock, 0)} Unit</p>
        </div>

        {/* Total Valuation */}
        <div className="bg-white border rounded-xl p-3.5 space-y-1">
          <span className="text-[10px] uppercase font-bold text-slate-400 block">Total Valuasi Nilai Persediaan</span>
          <p className="text-xl font-black text-slate-800 text-indigo-700">{formatIDRCurrency(totalValue)}</p>
        </div>

        {/* Critical Alerts Count */}
        <div className="bg-white border rounded-xl p-3.5 space-y-1">
          <span className="text-[10px] uppercase font-bold text-slate-400 block">Critical Low-Stock Items</span>
          <p className="text-xl font-black text-rose-600">
            {lowStockItems.length} Onderdil
          </p>
        </div>

      </div>

      {/* SYSTEMATIC AUTOMATIC LOW STOCK NOTIFICATIONS PLATFORM */}
      {lowStockItems.length > 0 && (isAdmin || isSupervisor) && (
        <div className="bg-rose-50 border border-rose-200 outline-rose-50 rounded-2xl p-4 space-y-2">
          <div className="flex items-center gap-2 text-rose-800">
            <AlertTriangle className="w-4.5 h-4.5 text-rose-600 animate-pulse" />
            <span className="text-xs font-black uppercase tracking-wider font-mono">⚠️ PEMBERITAHUAN MENURUNNYA LIMIT STOCK (Low Stock Alerts)</span>
          </div>
          <p className="text-slate-600 text-xs leading-normal">
            Sistem mendapati persediaan beberapa item penting berada dibawah limit minimum stock. Segera hubungi bagian pengadaan atau supplier.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1">
            {lowStockItems.map((item) => (
              <div key={item.id} className="bg-white border border-rose-100 rounded-lg p-2.5 flex items-center justify-between text-xs font-sans shadow-3xs">
                <div>
                  <span className="font-mono text-[10px] bg-slate-100 px-1.5 py-0.5 rounded text-slate-600 font-bold mr-1.5">{item.code}</span>
                  <span className="font-semibold text-slate-805">{item.name}</span>
                </div>
                <div className="text-right">
                  <span className="text-[10.5px] font-black text-rose-600">Sisa {item.current_stock} {item.unit_of_measure}</span>
                  <span className="text-[9px] block text-slate-400 font-medium">Min: {item.minimum_stock}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* FILTER CONTROLS */}
      <div className="bg-slate-50 border p-4 rounded-2xl grid grid-cols-1 md:grid-cols-4 gap-4 items-end text-xs font-sans">
        
        {/* Search */}
        <div className="space-y-1">
          <label className="text-[10px] font-extrabold uppercase text-slate-500 flex items-center gap-1">
            <Search className="w-3.5 h-3.5 text-slate-400" /> Cari Nama / Code
          </label>
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Cari Code / Model / Nama..."
            className="w-full text-xs px-3 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 text-slate-800"
          />
        </div>

        {/* Category */}
        <div className="space-y-1">
          <label className="text-[10px] font-extrabold uppercase text-slate-500">Kategori Material</label>
          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            className="w-full text-xs px-3 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 text-slate-800"
          >
            <option value="all">Semua Kategori</option>
            {categoryOptions.map((cat, i) => (
              <option key={i} value={cat}>{cat}</option>
            ))}
          </select>
        </div>

        {/* Location */}
        <div className="space-y-1">
          <label className="text-[10px] font-extrabold uppercase text-slate-500 flex items-center gap-1">
            <Warehouse className="w-3.5 h-3.5 text-slate-400" /> Gudang / Lokasi Rak
          </label>
          <select
            value={filterLocation}
            onChange={(e) => setFilterLocation(e.target.value)}
            className="w-full text-xs px-3 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 text-slate-800"
          >
            <option value="all">Semua Lokasi Rak</option>
            {locationOptions.map((loc, i) => (
              <option key={i} value={loc}>{loc}</option>
            ))}
          </select>
        </div>

        {/* Status */}
        <div className="space-y-1">
          <label className="text-[10px] font-extrabold uppercase text-slate-500">Ketersediaan</label>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="w-full text-xs px-3 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 text-slate-800"
          >
            <option value="all">Semua Ketersediaan</option>
            <option value="In Stock">In Stock</option>
            <option value="Low Stock">Low Stock</option>
            <option value="Out of Stock">Out of Stock</option>
          </select>
        </div>

      </div>

      {/* INVENTORY TABLE CARDS */}
      <div className="bg-white border rounded-2xl overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                <th className="py-3 px-4">Code</th>
                <th className="py-3 px-4">Part Name</th>
                <th className="py-3 px-4">Category & Supplier</th>
                <th className="py-3 px-4">Location Bin</th>
                <th className="py-3 px-4 text-right">Unit Price</th>
                <th className="py-3 px-4 text-center">Current Stock</th>
                <th className="py-3 px-4 text-center">Min Stock</th>
                <th className="py-3 px-4">Status</th>
                {canEdit && <th className="py-3 px-4 text-center">Manage</th>}
              </tr>
            </thead>
            <tbody>
              {filteredParts.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-400 border-b">
                    <AlertTriangle className="w-6 h-6 mx-auto text-amber-500 mb-2 animate-bounce" />
                    <p className="font-bold">Spare part tidak terdaftar</p>
                    <p className="text-[11px]">Silakan cari item lain atau tambahkan item baru jika terotorisasi.</p>
                  </td>
                </tr>
              ) : (
                filteredParts.map((part) => {
                  const isLow = part.current_stock <= part.minimum_stock;
                  const isOut = part.current_stock === 0;

                  const statusStyles = 
                    isOut 
                      ? 'bg-rose-50 text-rose-700 border-rose-200' 
                      : isLow
                      ? 'bg-amber-50 text-amber-700 border-amber-200'
                      : 'bg-emerald-50 text-emerald-700 border-emerald-200';

                  const badgeText = isOut ? 'Out of Stock' : isLow ? 'Low Stock' : 'In Stock';

                  return (
                    <React.Fragment key={part.id}>
                      <tr className="border-b border-slate-100 hover:bg-slate-50/50 transition-colors">
                        
                        {/* Code */}
                        <td className="py-3.5 px-4 font-mono font-bold text-indigo-600">{part.code}</td>

                        {/* Name */}
                        <td className="py-3.5 px-4">
                          <span className="font-bold text-slate-900 block">{part.name}</span>
                          <span className="text-[9.5px] text-slate-450 block font-mono">ID: {part.id}</span>
                        </td>

                        {/* Category & Supplier */}
                        <td className="py-3.5 px-4 font-sans text-slate-700">
                          <div className="font-bold">{part.category}</div>
                          <div className="text-[10px] text-slate-500 font-medium">Supplier: {part.supplier}</div>
                        </td>

                        {/* Location */}
                        <td className="py-3.5 px-4 text-slate-650 font-semibold flex items-center gap-1 mt-1.5">
                          <Warehouse className="w-3 h-3 text-slate-400 shrink-0" /> {part.location}
                        </td>

                        {/* Cost */}
                        <td className="py-3.5 px-4 text-right font-mono font-bold text-slate-805">{formatIDRCurrency(part.unit_cost)}</td>

                        {/* Current stock */}
                        <td className="py-3.5 px-4 text-center">
                          <span className={`px-2.5 py-1 rounded-md font-mono font-extrabold text-xs inline-block ${
                            isLow ? 'bg-amber-100 text-amber-900' : 'bg-slate-100 text-slate-800'
                          }`}>
                            {part.current_stock} <span className="text-[10px] font-normal text-slate-500 font-sans">{part.unit_of_measure}</span>
                          </span>
                        </td>

                        {/* Minimum stock */}
                        <td className="py-3.5 px-4 text-center font-mono font-bold text-slate-500">{part.minimum_stock}</td>

                        {/* Status */}
                        <td className="py-3.5 px-4">
                          <span className={`inline-flex px-2 py-0.5 rounded text-[10px] leading-normal font-mono font-extrabold border uppercase ${statusStyles}`}>
                            ● {badgeText}
                          </span>
                        </td>

                        {/* Manage buttons */}
                        {canEdit && (
                          <td className="py-3.5 px-4 text-center">
                            <div className="inline-flex gap-1.5 items-center justify-center">
                              {/* Adjust Stock shortcut */}
                              {canAdjust && (
                                <button
                                  onClick={() => {
                                    if (adjustingPartId === part.id) {
                                      setAdjustingPartId(null);
                                    } else {
                                      setAdjustingPartId(part.id);
                                      setAdjustAmount(1);
                                      setAdjustNote('');
                                      setAdjustType('Manual Stock Adjustment');
                                    }
                                  }}
                                  className={`px-2 py-1 border rounded-lg text-[10px] font-bold font-sans transition-all flex items-center gap-0.5 ${
                                    adjustingPartId === part.id
                                      ? 'bg-slate-800 text-white border-slate-900 shadow-sm'
                                      : 'bg-white text-slate-700 hover:bg-slate-50 border-slate-205'
                                  }`}
                                  title="Adjust Kuantitas Stok Manis"
                                >
                                  Stock ADJ
                                </button>
                              )}

                              {/* Edit */}
                              <button
                                onClick={() => handleOpenFormModal(part)}
                                className="p-1 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 border border-slate-200 hover:border-indigo-200 rounded-lg transition-colors"
                                title="Edit Detail Onderdil"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>

                              {/* Delete */}
                              {canDelete && (
                                <button
                                  onClick={() => handleDeletePart(part.id, part.code, part.name)}
                                  className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 border border-slate-200 hover:border-rose-200 rounded-lg transition-colors"
                                  title="Hapus Suku Cadang"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        )}

                      </tr>

                      {/* SLIDEOUT BOX FOR STOCK ADJUSTMENT */}
                      {adjustingPartId === part.id && (
                        <tr className="bg-slate-50/50">
                          <td colSpan={9} className="p-4 border-b border-indigo-100">
                            <form onSubmit={(e) => handleStockAdjustment(e, part)} className="max-w-2xl mx-auto flex flex-col md:flex-row items-center gap-4 bg-white p-4 rounded-xl border border-indigo-200 shadow-xs animate-fade-in text-xs font-sans">
                              
                              <div className="space-y-1">
                                <span className="font-extrabold text-slate-700 flex items-center gap-1 uppercase tracking-wide text-[9.5px]">
                                  Penyesuaian Stok Cepat - <code className="text-indigo-600 font-mono font-black">{part.code}</code>
                                </span>
                                <p className="text-[10px] text-slate-400 leading-none">Mengubah stock langsung log-kan riwayat Stock Movement.</p>
                              </div>

                              <div className="flex gap-1.5 self-center">
                                <button
                                  type="button"
                                  onClick={() => setAdjustDirection('In')}
                                  className={`px-3 py-1.5 rounded-lg border text-xs font-bold font-sans ${
                                    adjustDirection === 'In'
                                      ? 'bg-emerald-600 text-white border-emerald-700 shadow-3xs'
                                      : 'bg-white text-slate-650 hover:bg-slate-50'
                                  }`}
                                >
                                  Barang Masuk (+)
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setAdjustDirection('Out')}
                                  className={`px-3 py-1.5 rounded-lg border text-xs font-bold font-sans ${
                                    adjustDirection === 'Out'
                                      ? 'bg-rose-600 text-white border-rose-700 shadow-3xs'
                                      : 'bg-white text-slate-650 hover:bg-slate-50'
                                  }`}
                                >
                                  Barang Keluar (-)
                                </button>
                              </div>

                              {/* Transaction Type */}
                              <div className="w-44 shrink-0">
                                <select
                                  value={adjustType}
                                  onChange={(e) => setAdjustType(e.target.value)}
                                  className="w-full text-[11px] py-1.5 px-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 font-black text-slate-700"
                                >
                                  {adjustTypesOpts.map((opt, i) => (
                                    <option key={i} value={opt}>{opt}</option>
                                  ))}
                                </select>
                              </div>

                              {/* Amount Input */}
                              <div className="w-24">
                                <input
                                  type="number"
                                  min={1}
                                  value={adjustAmount}
                                  onChange={(e) => setAdjustAmount(e.target.value === '' ? '' : (parseInt(e.target.value) || 0))}
                                  className="w-full text-xs py-1.5 px-2 bg-slate-50 border rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 font-bold font-mono text-center text-slate-800"
                                />
                              </div>

                              {/* Note Input */}
                              <div className="flex-1 w-full">
                                <input
                                  type="text"
                                  placeholder="Tulis alasan (e.g. Audit Opname Stok, Kerusakan Material)"
                                  value={adjustNote}
                                  onChange={(e) => setAdjustNote(e.target.value)}
                                  className="w-full text-xs py-1.5 px-3 bg-slate-50 border rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 text-slate-700"
                                />
                              </div>

                              {/* Trigger Adjust */}
                              <button
                                type="submit"
                                className="bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold px-4 py-1.5 rounded-lg transition-colors cursor-pointer"
                              >
                                Jalankan ADJ
                              </button>

                            </form>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* FORM MODAL (ADD / EDIT SPARE PART) */}
      {isFormModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-white border rounded-2xl max-w-lg w-full shadow-xl overflow-hidden flex flex-col my-8 max-h-[90vh]">
            
            {/* Header */}
            <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Package className="w-4.5 h-4.5 text-indigo-400" />
                <h3 className="font-bold text-sm tracking-wide uppercase">
                  {editingPart ? 'Sunting Material Suku Cadang' : 'Pendaftaran Item Suku Cadang Baru'}
                </h3>
              </div>
              <button
                onClick={() => setIsFormModalOpen(false)}
                className="p-1 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-white transition-colors"
              >
                <X className="w-4.5 h-4.5" />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleFormSubmit} className="p-5 space-y-4 text-xs overflow-y-auto flex-1">
              <div className="grid grid-cols-2 gap-4">
                
                {/* Code */}
                <div className="space-y-1">
                  <label className="text-[10px] font-extrabold uppercase text-slate-500">P/N Part Code <span className="text-red-500">*</span></label>
                  <input
                    type="text"
                    required
                    value={formCode}
                    onChange={(e) => setFormCode(e.target.value.toUpperCase())}
                    placeholder="e.g. SLD-5021"
                    className="w-full text-xs px-3 py-2 bg-slate-50 border rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 text-slate-800 font-mono font-bold"
                  />
                </div>

                {/* Name */}
                <div className="space-y-1 col-span-2">
                  <label className="text-[10px] font-extrabold uppercase text-slate-500">Spare Part Name <span className="text-red-500">*</span></label>
                  <input
                    type="text"
                    required
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="e.g. O-Ring Gasket 2.5 Inch Nitrile"
                    className="w-full text-xs px-3 py-2 bg-slate-50 border rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 text-slate-800"
                  />
                </div>

                {/* Category */}
                <div className="space-y-1 font-sans">
                  <label className="text-[10px] font-extrabold uppercase text-slate-500">Kategori</label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    className="w-full text-xs px-3 py-2 bg-slate-50 border rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 text-slate-800"
                  >
                    <option value="Bearings">Bearings</option>
                    <option value="Belts & Chains">Belts & Chains</option>
                    <option value="Lubricants & Fluids">Lubricants & Fluids</option>
                    <option value="Filters">Filters</option>
                    <option value="Electrical Components">Electrical Components</option>
                    <option value="Valves & Gaskets">Valves & Gaskets</option>
                    <option value="Pneumatics & Hydraulics">Pneumatics & Hydraulics</option>
                  </select>
                </div>

                {/* Unit of measure */}
                <div className="space-y-1 font-sans">
                  <label className="text-[10px] font-extrabold uppercase text-slate-500">Satuan Ukuran (UoM)</label>
                  <input
                    type="text"
                    value={formUom}
                    onChange={(e) => setFormUom(e.target.value)}
                    placeholder="e.g. pcs, set, canister, box, meter"
                    className="w-full text-xs px-3 py-2 bg-slate-50 border rounded-lg focus:outline-none"
                  />
                </div>

                {/* Current Stock */}
                <div className="space-y-1">
                  <label className="text-[10px] font-extrabold uppercase text-slate-500">Stok Awal</label>
                  <input
                    type="number"
                    min={0}
                    value={formCurrentStock}
                    onChange={(e) => setFormCurrentStock(e.target.value === '' ? '' : (parseInt(e.target.value) || 0))}
                    disabled={!!editingPart} // Disallow editing stock level from edit form directly to enforce ADJUSTMENT
                    className="w-full text-xs px-3 py-2 bg-slate-100 border rounded-lg focus:outline-none disabled:cursor-not-allowed text-slate-500 font-bold"
                  />
                  {editingPart && <p className="text-[8.5px] text-slate-400">Gunakan pintasan tombol "Stock ADJ" di tabel jika ingin merevisi kuantitas stok.</p>}
                </div>

                {/* Min Stock */}
                <div className="space-y-1">
                  <label className="text-[10px] font-extrabold uppercase text-slate-500">Minimum Limit Stock</label>
                  <input
                    type="number"
                    min={0}
                    value={formMinStock}
                    onChange={(e) => setFormMinStock(e.target.value === '' ? '' : (parseInt(e.target.value) || 0))}
                    className="w-full text-xs px-3 py-2 bg-slate-50 border rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 text-slate-800"
                  />
                </div>

                {/* Unit Cost */}
                <div className="space-y-1 col-span-2">
                  <label className="text-[10px] font-extrabold uppercase text-slate-500">Harga Satuan (IDR)</label>
                  <input
                    type="number"
                    min={0}
                    value={formUnitCost}
                    onChange={(e) => setFormUnitCost(e.target.value === '' ? '' : (parseInt(e.target.value) || 0))}
                    placeholder="Rp"
                    className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none text-slate-800 font-mono font-semibold"
                  />
                </div>

                {/* Location */}
                <div className="space-y-1">
                  <label className="text-[10px] font-extrabold uppercase text-slate-500">Rak / Gudang <span className="text-red-500">*</span></label>
                  <input
                    type="text"
                    required
                    value={formLocation}
                    onChange={(e) => setFormLocation(e.target.value)}
                    placeholder="e.g. Shed A - Bin 15"
                    className="w-full text-xs px-3 py-2 bg-slate-50 border rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 text-slate-800"
                  />
                </div>

                {/* Supplier */}
                <div className="space-y-1">
                  <label className="text-[10px] font-extrabold uppercase text-slate-500">Pemasok / Supplier</label>
                  <input
                    type="text"
                    value={formSupplier}
                    onChange={(e) => setFormSupplier(e.target.value)}
                    placeholder="e.g. SKF Bearing Distributor Ltd."
                    className="w-full text-xs px-3 py-2 bg-slate-50 border rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 text-slate-800"
                  />
                </div>

              </div>

              {/* Actions Footer */}
              <div className="flex justify-end gap-2.5 pt-4 border-t mt-4">
                <button
                  type="button"
                  onClick={() => setIsFormModalOpen(false)}
                  className="px-4 py-2 border rounded-xl font-bold hover:bg-slate-50 text-slate-600 transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl shadow-md transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <FileCheck className="w-4 h-4" /> Save catalog
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
