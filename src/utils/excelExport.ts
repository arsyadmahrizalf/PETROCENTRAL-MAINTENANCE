/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import ExcelJS from 'exceljs';
import { MockMaintenanceRecord, MockEquipment, MockUser, MockSparePartUsed } from '../types';

interface KPIExportSummary {
  totalBreakdown: number;
  totalDowntime: number;
  averageDowntime: number;
  mttr: number;
  mtbf: number;
  breakdownRatio: number;
  availability: number;
}

interface ExportExcelParams {
  records: MockMaintenanceRecord[];
  equipment: MockEquipment[];
  users: MockUser[];
  spareParts: MockSparePartUsed[];
  kpis: KPIExportSummary;
  operatorName: string;
  filtersApplied: Record<string, string>;
}

// Helper to parse complex rich description to separate fields
export function parseDescription(description: string, fallbackDesc: string) {
  let problemDesc = fallbackDesc || 'Tidak ada deskripsi rinci.';
  let correctiveAction = 'Perbaikan dan verifikasi operasional sesuai standar SOP.';
  let recommendation = 'Lakukan inspeksi rutin berkala berikutnya sesuai jadwal preventif.';

  if (!description) {
    return { problemDesc, correctiveAction, recommendation };
  }

  if (description.includes('Deskripsi:') && description.includes('Tindakan:') && description.includes('Rekomendasi:')) {
    try {
      const descIdx = description.indexOf('Deskripsi:');
      const actionIdx = description.indexOf('Tindakan:');
      const recIdx = description.indexOf('Rekomendasi:');

      problemDesc = description.substring(descIdx + 10, actionIdx).trim();
      if (problemDesc.endsWith('.')) problemDesc = problemDesc.slice(0, -1).trim();

      correctiveAction = description.substring(actionIdx + 9, recIdx).trim();
      if (correctiveAction.endsWith('.')) correctiveAction = correctiveAction.slice(0, -1).trim();

      recommendation = description.substring(recIdx + 13).trim();
    } catch (e) {
      // Fallback
    }
  } else {
    problemDesc = description;
  }

  return { problemDesc, correctiveAction, recommendation };
}

// Function to format Date to beautiful Indonesian style
export function formatSystemDateTime(date: Date): string {
  const years = date.getFullYear();
  const months = String(date.getMonth() + 1).padStart(2, '0');
  const days = String(date.getDate()).padStart(2, '0');
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${years}-${months}-${days} ${hours}:${minutes}`;
}

export async function buildExcelWorkbook({
  records,
  equipment,
  users,
  spareParts,
  kpis,
  operatorName,
  filtersApplied
}: ExportExcelParams): Promise<ExcelJS.Workbook> {
  // Initialize workbook
  const workbook = new ExcelJS.Workbook();
  workbook.creator = operatorName;
  workbook.lastModifiedBy = operatorName;
  workbook.created = new Date();
  workbook.modified = new Date();

  const primaryColorHex = '1E3A8A'; // Corporate Dark Blue (PT. PETROCENTRAL)
  const secondaryColorHex = '0F172A'; // Slate-900 (Dark Slate)
  const borderLightHex = 'E2E8F0'; // Slate-200
  const zebraStripHex = 'F8FAFC'; // Slate-50

  // ----------------------------------------------------
  // WORKSHEET 1: EXECUTIVE KPI SUMMARY
  // ----------------------------------------------------
  const kpiSheet = workbook.addWorksheet('Operational KPI Dashboard');
  kpiSheet.views = [{ showGridLines: true }];

  // 1. Corporate Header Design
  kpiSheet.getCell('A1').value = 'PT. PETROCENTRAL';
  kpiSheet.getCell('A1').font = { name: 'Inter', size: 16, bold: true, color: { argb: 'FFFFFFFF' } };
  kpiSheet.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: primaryColorHex } };

  kpiSheet.getCell('A2').value = 'Integrated Maintenance Monitoring and Reliability Management System';
  kpiSheet.getCell('A2').font = { name: 'Inter', size: 10, bold: true, color: { argb: 'FF94A3B8' } };
  kpiSheet.getCell('A2').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: primaryColorHex } };

  kpiSheet.getCell('A3').value = 'PT. PETROCENTRAL HISTORICAL MAINTENANCE REPORT';
  kpiSheet.getCell('A3').font = { name: 'Inter', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
  kpiSheet.getCell('A3').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: secondaryColorHex } };

  kpiSheet.mergeCells('A1:D1');
  kpiSheet.mergeCells('A2:D2');
  kpiSheet.mergeCells('A3:D3');
  kpiSheet.getRow(1).height = 30;
  kpiSheet.getRow(2).height = 18;
  kpiSheet.getRow(3).height = 25;

  // Metadata information block
  kpiSheet.getCell('A5').value = 'Metadata Laporan:';
  kpiSheet.getCell('A5').font = { name: 'Inter', size: 10, bold: true, color: { argb: secondaryColorHex } };
  
  kpiSheet.getCell('A6').value = 'Dibuat Oleh:';
  kpiSheet.getCell('B6').value = operatorName;
  kpiSheet.getCell('A7').value = 'Tanggal Cetak:';
  kpiSheet.getCell('B7').value = formatSystemDateTime(new Date());
  kpiSheet.getCell('A8').value = 'Banyak Data Saring:';
  kpiSheet.getCell('B8').value = `${records.length} Laporan Pemeliharaan`;

  // Apply italic metadata fonts
  ['A6', 'A7', 'A8'].forEach(cellId => {
    kpiSheet.getCell(cellId).font = { name: 'Inter', size: 9, bold: true, color: { argb: 'FF64748B' } };
  });
  ['B6', 'B7', 'B8'].forEach(cellId => {
    kpiSheet.getCell(cellId).font = { name: 'Inter', size: 9, color: { argb: 'FF334155' } };
  });

  // Filter block
  kpiSheet.getCell('D5').value = 'Filter Terpasang:';
  kpiSheet.getCell('D5').font = { name: 'Inter', size: 10, bold: true, color: { argb: secondaryColorHex } };
  let filterRowIndex = 6;
  Object.entries(filtersApplied).forEach(([key, val]) => {
    if (val && val !== 'all') {
      kpiSheet.getCell(`D${filterRowIndex}`).value = `● ${key}: ${val}`;
      kpiSheet.getCell(`D${filterRowIndex}`).font = { name: 'Inter', size: 8.5, color: { argb: 'FF475569' } };
      filterRowIndex++;
    }
  });
  if (filterRowIndex === 6) {
    kpiSheet.getCell('D6').value = '● Menampilkan Semua Catatan Waktu (Tanpa Filter)';
    kpiSheet.getCell('D6').font = { name: 'Inter', size: 8.5, italic: true, color: { argb: 'FF94A3B8' } };
  }

  // Row heights
  kpiSheet.getRow(5).height = 20;

  // 2. Main KPI Grid blocks (Bento layout style!)
  const designKpiBox = (
    startCell: string,
    endCell: string,
    title: string,
    value: string | number,
    uom: string,
    desc: string,
    colorHex: string
  ) => {
    const startCol = startCell.charCodeAt(0) - 65; // 'A' -> 0
    const startRow = parseInt(startCell.slice(1));
    const endCol = endCell.charCodeAt(0) - 65;
    const endRow = parseInt(endCell.slice(1));

    // Fill background border
    for (let r = startRow; r <= endRow; r++) {
      for (let c = startCol; c <= endCol; c++) {
        const colLetter = String.fromCharCode(65 + c);
        const cell = kpiSheet.getCell(`${colLetter}${r}`);
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
        cell.border = {
          top: { style: 'thin', color: { argb: borderLightHex } },
          left: { style: 'thin', color: { argb: borderLightHex } },
          bottom: { style: 'thin', color: { argb: borderLightHex } },
          right: { style: 'thin', color: { argb: borderLightHex } }
        };
      }
    }

    kpiSheet.getCell(startCell).value = title;
    kpiSheet.getCell(startCell).font = { name: 'Inter', size: 9, bold: true, color: { argb: 'FF64748B' } };
    kpiSheet.getCell(startCell).alignment = { horizontal: 'center', vertical: 'middle' };

    const valCellId = `${String.fromCharCode(65 + startCol)}${startRow + 1}`;
    kpiSheet.getCell(valCellId).value = value;
    kpiSheet.getCell(valCellId).font = { name: 'Inter', size: 22, bold: true, color: { argb: colorHex } };
    kpiSheet.getCell(valCellId).alignment = { horizontal: 'center', vertical: 'middle' };

    const uomCellId = `${String.fromCharCode(65 + startCol)}${startRow + 2}`;
    kpiSheet.getCell(uomCellId).value = uom;
    kpiSheet.getCell(uomCellId).font = { name: 'Inter', size: 8.5, bold: true, color: { argb: 'FF94A3B8' } };
    kpiSheet.getCell(uomCellId).alignment = { horizontal: 'center', vertical: 'middle' };

    const descCellId = `${String.fromCharCode(65 + startCol)}${startRow + 3}`;
    kpiSheet.getCell(descCellId).value = desc;
    kpiSheet.getCell(descCellId).font = { name: 'Inter', size: 7.5, italic: true, color: { argb: 'FF475569' } };
    kpiSheet.getCell(descCellId).alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };

    // Merge titles and cells
    kpiSheet.mergeCells(`${String.fromCharCode(65 + startCol)}${startRow}:${String.fromCharCode(65 + endCol)}${startRow}`);
    kpiSheet.mergeCells(`${String.fromCharCode(65 + startCol)}${startRow + 1}:${String.fromCharCode(65 + endCol)}${startRow + 1}`);
    kpiSheet.mergeCells(`${String.fromCharCode(65 + startCol)}${startRow + 2}:${String.fromCharCode(65 + endCol)}${startRow + 2}`);
    kpiSheet.mergeCells(`${String.fromCharCode(65 + startCol)}${startRow + 3}:${String.fromCharCode(65 + endCol)}${endRow}`);
  };

  // KPI Bento grid positioning
  // MTTR, MTBF, Availability, Total Breakdowns, Breakdown Ratio
  designKpiBox('A11', 'B15', 'TOTAL INSIDEN BREAKDOWN', kpis.totalBreakdown, 'KEJADIAN', 'Jumlah kegagalan tidak terjadwal darurat produksi.', 'FFDC2626'); // Red
  designKpiBox('C11', 'D15', 'EQUIPMENT AVAILABILITY', parseFloat(kpis.availability.toFixed(2)), '% PERSENTASE', 'Rasio uptime operasional terhadap durasi target penjadwalan.', 'FF059669'); // Green

  designKpiBox('A17', 'B21', 'MEAN TIME TO REPAIR (MTTR)', parseFloat(kpis.mttr.toFixed(2)), 'JAM OPERASI', 'Rata-rata durasi perbaikan fisik per insiden.', 'FFD97706'); // Orange
  designKpiBox('C17', 'D21', 'MEAN TIME BETWEEN FAILURES (MTBF)', parseFloat(kpis.mtbf.toFixed(2)), 'JAM OPERASI', 'Rata-rata selisih runtime aktif antar kegagalan.', 'FF2563EB'); // Blue

  // Double card for downtime and average cost ratio at the bottom
  designKpiBox('A23', 'B27', 'TOTAL SHIFT DOWNTIME', parseFloat(kpis.totalDowntime.toFixed(2)), 'JAM KERJA', 'Akumulasi hilangnya waktu produktif pabrik untuk perbaikan.', 'FF7C3AED'); // Purple
  designKpiBox('C23', 'D27', 'AVERAGE MAINTENANCE TIME', parseFloat(kpis.averageDowntime.toFixed(2)), 'JAM PER WORK ORDER', 'Rata-rata downtime keseluruhan pemeliharaan.', 'FF4F46E5'); // Indigo

  kpiSheet.getColumn('A').width = 18;
  kpiSheet.getColumn('B').width = 18;
  kpiSheet.getColumn('C').width = 18;
  kpiSheet.getColumn('D').width = 24;


  // ----------------------------------------------------
  // WORKSHEET 2: DETAILED MAINTENANCE LEDGER
  // ----------------------------------------------------
  const dataSheet = workbook.addWorksheet('Maintenance Detailed Ledger');
  
  // Set view properties to freeze the first 6 rows (Title block is 5 rows, row 6 contains headers!)
  dataSheet.views = [
    {
      state: 'frozen',
      xSplit: 0,
      ySplit: 6,
      topLeftCell: 'A7',
      showGridLines: true
    }
  ];

  // 1. Corporate Title block for Data Sheet
  dataSheet.getCell('A1').value = 'PT. PETROCENTRAL';
  dataSheet.getCell('A1').font = { name: 'Inter', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
  dataSheet.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: primaryColorHex } };

  dataSheet.getCell('A2').value = 'Integrated Maintenance Monitoring and Reliability Management System';
  dataSheet.getCell('A2').font = { name: 'Inter', size: 9, bold: true, color: { argb: 'FF94A3B8' } };
  dataSheet.getCell('A2').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: primaryColorHex } };

  dataSheet.getCell('A3').value = 'PT. PETROCENTRAL HISTORICAL MAINTENANCE LEDGER EXTRACTION';
  dataSheet.getCell('A3').font = { name: 'Inter', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
  dataSheet.getCell('A3').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: secondaryColorHex } };

  dataSheet.mergeCells('A1:V1');
  dataSheet.mergeCells('A2:V2');
  dataSheet.mergeCells('A3:V3');
  dataSheet.getRow(1).height = 25;
  dataSheet.getRow(2).height = 15;
  dataSheet.getRow(3).height = 20;

  // Metadata block
  dataSheet.getCell('A5').value = `Dicetak Oleh: ${operatorName}  |  Tanggal Cetak: ${formatSystemDateTime(new Date())}  |  Filter: ${Object.entries(filtersApplied).filter(([_, v]) => v && v !== 'all').map(([k, v]) => `${k}=${v}`).join(', ') || 'Tanpa Filter'}`;
  dataSheet.getCell('A5').font = { name: 'Inter', size: 8.5, italic: true, color: { argb: 'FF475569' } };
  dataSheet.mergeCells('A5:V5');
  dataSheet.getRow(5).height = 18;

  // 2. Define columns structure
  const columnsDefinition = [
    { header: 'Maintenance ID', key: 'id', width: 20 },
    { header: 'Date', key: 'date', width: 14 },
    { header: 'Equipment Code', key: 'equip_code', width: 16 },
    { header: 'Equipment Name', key: 'equip_name', width: 22 },
    { header: 'Area', key: 'area', width: 15 },
    { header: 'Department / Category', key: 'department', width: 22 },
    { header: 'Maintenance Type', key: 'type', width: 16 },
    { header: 'Scheduled/Unscheduled', key: 'category', width: 20 },
    { header: 'Technician Name', key: 'tech_name', width: 18 },
    { header: 'Problem Description', key: 'description', width: 35 },
    { header: 'Root Cause', key: 'root_cause', width: 22 },
    { header: 'Corrective Action', key: 'corrective_action', width: 35 },
    { header: 'Recommendation', key: 'recommendation', width: 35 },
    { header: 'Spare Parts Used', key: 'parts', width: 30 },
    { header: 'Quantity Used', key: 'quantity', width: 12 },
    { header: 'Start Time', key: 'start_time', width: 18 },
    { header: 'Finish Time', key: 'finish_time', width: 18 },
    { header: 'Downtime (Minutes)', key: 'downtime', width: 16 },
    { header: 'Approval Status', key: 'approval_status', width: 15 },
    { header: 'Supervisor Comments', key: 'approval_comment', width: 30 },
    { header: 'Created By', key: 'created_by', width: 18 },
    { header: 'Created Date', key: 'created_at', width: 18 },
  ];

  // Map header row
  const headerRowValues = columnsDefinition.map(col => col.header);
  const headerRow = dataSheet.getRow(6);
  headerRow.values = headerRowValues;
  headerRow.height = 28;

  // Header styles (Deep Navy background, bold white fonts, centered)
  columnsDefinition.forEach((_, colIndex) => {
    const cell = headerRow.getCell(colIndex + 1);
    cell.font = { name: 'Inter', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: secondaryColorHex } };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = {
      top: { style: 'medium', color: { argb: 'FF000000' } },
      bottom: { style: 'medium', color: { argb: 'FF000000' } },
      left: { style: 'thin', color: { argb: borderLightHex } },
      right: { style: 'thin', color: { argb: borderLightHex } }
    };
  });

  // 3. Populating rows
  records.forEach((rec, idx) => {
    const eq = equipment.find(e => e.id === rec.equipment_id);
    const tech = users.find(u => u.id === rec.technician_id);
    const techName = tech ? tech.full_name : 'External Tech';

    const pBrief = parseDescription(rec.description, rec.title);

    // Filter spare parts for this record
    const associatedParts = spareParts.filter(p => p.maintenance_record_id === rec.id);
    const partsText = associatedParts.length > 0 
      ? associatedParts.map(p => p.part_name).join('\n') 
      : 'N/A';
    const quantityText = associatedParts.length > 0 
      ? associatedParts.map(p => p.quantity.toString()).join('\n') 
      : '0';

    // Dates and Times
    const isScheduled = rec.maintenance_type === 'Preventive' || rec.maintenance_type === 'Predictive' ? 'Scheduled' : 'Unscheduled';
    const formattedDate = rec.scheduled_date;

    // Start-Time calculation fallback (2 hours before completion, or default 08:00)
    let startTimeValue = '08:00';
    let finishTimeValue = 'N/A';
    
    if (rec.completion_date) {
      try {
        const finishDateObj = new Date(rec.completion_date);
        finishTimeValue = finishDateObj.toUTCString().slice(17, 22); // e.g. "15:00"
        
        // Approximate start time based on downtime
        const downtimeMs = (rec.downtime_hours || 0) * 60 * 60 * 1000;
        const startDateObj = new Date(finishDateObj.getTime() - downtimeMs);
        startTimeValue = startDateObj.toUTCString().slice(17, 22);
      } catch (_) {
        startTimeValue = '08:00';
        finishTimeValue = 'N/A';
      }
    }

    const downtimeMinutes = Math.round((rec.downtime_hours || 0) * 60);

    const checkApprovalStatus = rec.approval_status || 'Submitted';

    const rowData = {
      id: rec.id,
      date: formattedDate,
      equip_code: eq ? eq.equipment_code : 'N/A',
      equip_name: eq ? eq.name : 'Unknown Equipment',
      area: eq ? eq.location : 'N/A',
      department: eq ? eq.category : 'N/A',
      type: rec.maintenance_type,
      category: isScheduled,
      tech_name: techName,
      description: pBrief.problemDesc,
      root_cause: rec.root_cause || 'N/A',
      corrective_action: pBrief.correctiveAction,
      recommendation: pBrief.recommendation,
      parts: partsText,
      quantity: quantityText,
      start_time: startTimeValue,
      finish_time: finishTimeValue,
      downtime: downtimeMinutes,
      approval_status: checkApprovalStatus,
      approval_comment: rec.approval_comment || 'N/A',
      created_by: techName,
      created_at: rec.created_at ? rec.created_at.slice(0, 10) : rec.scheduled_date
    };

    const addedRow = dataSheet.addRow([
      rowData.id,
      rowData.date,
      rowData.equip_code,
      rowData.equip_name,
      rowData.area,
      rowData.department,
      rowData.type,
      rowData.category,
      rowData.tech_name,
      rowData.description,
      rowData.root_cause,
      rowData.corrective_action,
      rowData.recommendation,
      rowData.parts,
      rowData.quantity,
      rowData.start_time,
      rowData.finish_time,
      rowData.downtime,
      rowData.approval_status,
      rowData.approval_comment,
      rowData.created_by,
      rowData.created_at
    ]);

    // Zebra striping and formatting cells
    const isEven = idx % 2 === 0;
    const rowFillHex = isEven ? 'FFFFFFFF' : zebraStripHex;

    addedRow.height = 24;

    columnsDefinition.forEach((col, colIndex) => {
      const cell = addedRow.getCell(colIndex + 1);
      cell.font = { name: 'Inter', size: 9, color: { argb: 'FF334155' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: rowFillHex } };
      cell.border = {
        top: { style: 'thin', color: { argb: borderLightHex } },
        bottom: { style: 'thin', color: { argb: borderLightHex } },
        left: { style: 'thin', color: { argb: borderLightHex } },
        right: { style: 'thin', color: { argb: borderLightHex } }
      };

      // Alignment settings based on text vs values
      const isMultiLine = col.key === 'parts' || col.key === 'quantity' || col.key === 'description' || col.key === 'corrective_action' || col.key === 'recommendation' || col.key === 'approval_comment';
      if (isMultiLine) {
        cell.alignment = { horizontal: 'left', vertical: 'top', wrapText: true };
      } else if (col.key === 'downtime' || col.key === 'quantity') {
        cell.alignment = { horizontal: 'right', vertical: 'middle' };
      } else {
        cell.alignment = { horizontal: col.key === 'id' || col.key === 'date' || col.key === 'start_time' || col.key === 'finish_time' ? 'center' : 'left', vertical: 'middle' };
      }

      // Add numeric formatting for downtime
      if (col.key === 'downtime') {
        cell.numFmt = '#,##0';
      }

      // Status colorized fonts
      if (col.key === 'approval_status') {
        if (cell.value === 'Approved') {
          cell.font = { name: 'Inter', size: 9, bold: true, color: { argb: 'FF059669' } }; // Green
        } else if (cell.value === 'Rejected') {
          cell.font = { name: 'Inter', size: 9, bold: true, color: { argb: 'FFDC2626' } }; // Red
        } else {
          cell.font = { name: 'Inter', size: 9, bold: true, color: { argb: 'FFD97706' } }; // Yellow/Amber
        }
      }
    });
  });

  // Automatically adjust column widths based on cell lengths
  columnsDefinition.forEach((col, colIndex) => {
    let maxLen = col.header.length;
    dataSheet.getColumn(colIndex + 1).eachCell({ includeEmpty: false }, (cell, rowNum) => {
      if (rowNum > 5) { // Skip corporate headers
        const valStr = cell.value ? String(cell.value) : '';
        // If cell has linebreaks (\n) get the max line length
        const subLines = valStr.split('\n');
        subLines.forEach(l => {
          if (l.length > maxLen) maxLen = l.length;
        });
      }
    });

    // Constrain width
    const calculatedWidth = Math.min(45, Math.max(10, maxLen + 4));
    dataSheet.getColumn(colIndex + 1).width = calculatedWidth;
  });

  return workbook;
}

export async function exportToExcel(params: ExportExcelParams): Promise<string> {
  const workbook = await buildExcelWorkbook(params);
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  
  // Format dynamic filename: PT_PETROCENTRAL_Historical_Maintenance_Report_YYYYMMDD_HHMM.xlsx
  const curDate = new Date();
  const format2 = (val: number) => String(val).padStart(2, '0');
  const fileDateStr = `${curDate.getFullYear()}${format2(curDate.getMonth() + 1)}${format2(curDate.getDate())}_${format2(curDate.getHours())}${format2(curDate.getMinutes())}`;
  const filename = `PT_PETROCENTRAL_Historical_Maintenance_Report_${fileDateStr}.xlsx`;

  // Safe browser download
  const url = window.URL.createObjectURL(blob);
  const downloadLink = document.createElement('a');
  downloadLink.href = url;
  downloadLink.download = filename;
  document.body.appendChild(downloadLink);
  downloadLink.click();
  document.body.removeChild(downloadLink);
  window.URL.revokeObjectURL(url);

  return filename;
}

