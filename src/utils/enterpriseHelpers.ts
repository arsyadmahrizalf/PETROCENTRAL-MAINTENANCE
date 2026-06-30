/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { AuditLog, InAppNotification, SparePart, PreventiveMaintenance, MockMaintenanceRecord, WorkOrder } from '../types';

// Constants for local storage keys
const AUDIT_STORAGE_KEY = 'cmms_audit_logs_v1';
const NOTIFICATION_STORAGE_KEY = 'cmms_notifications_v1';

// Seed initial values for Audit Trail if empty
const INITIAL_AUDITS: AuditLog[] = [
  {
    id: 'aud-seed-1',
    timestamp: '2026-06-13T08:30:15Z',
    username: 'System Automated Scheduler',
    activity: 'System',
    reference_number: 'SYS-INIT-01',
    remarks: 'CMMS database verification complete. All 10 high-demand critical equipment mapped.'
  },
  {
    id: 'aud-seed-2',
    timestamp: '2026-06-13T09:12:44Z',
    username: 'Hendra Wijaya (Admin)',
    activity: 'User Management Changes',
    reference_number: 'u1111111-1111-1111-1111-111111111111',
    remarks: 'Verified credentials and active directory status of Agus Setiawan (Technician).'
  },
  {
    id: 'aud-seed-3',
    timestamp: '2026-06-13T14:22:10Z',
    username: 'Citra Lestari (Supervisor)',
    activity: 'Approvals',
    reference_number: 'REC-5282-MNT',
    remarks: 'Approved corrective overhaul log for Compressor P-302. System uptime target cleared.'
  },
  {
    id: 'aud-seed-4',
    timestamp: '2026-06-14T08:00:05Z',
    username: 'Arsyad Mahrizal (Admin)',
    activity: 'Login',
    reference_number: 'Session-9418',
    remarks: 'Signed in with primary administrator clearance from secure desktop environment.'
  }
];

// Helper to trigger custom window event for reactive updates in React
const notifyUpdate = (eventName: string) => {
  window.dispatchEvent(new CustomEvent(eventName));
};

// ==========================================
// AUDIT LOG HELPERS
// ==========================================

export function getAuditLogs(): AuditLog[] {
  const saved = localStorage.getItem(AUDIT_STORAGE_KEY);
  if (!saved) {
    localStorage.setItem(AUDIT_STORAGE_KEY, JSON.stringify(INITIAL_AUDITS));
    return INITIAL_AUDITS;
  }
  try {
    return JSON.parse(saved);
  } catch (e) {
    console.error('Failed to parse audit logs', e);
    return INITIAL_AUDITS;
  }
}

export function addAuditLog(
  username: string,
  activity: AuditLog['activity'],
  reference_number: string,
  remarks: string
): void {
  const logs = getAuditLogs();
  const newLog: AuditLog = {
    id: `aud-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
    timestamp: new Date().toISOString(),
    username,
    activity,
    reference_number,
    remarks
  };
  const updated = [newLog, ...logs];
  localStorage.setItem(AUDIT_STORAGE_KEY, JSON.stringify(updated));
  notifyUpdate('cmms_audit_update');
}

// ==========================================
// NOTIFICATION LOG HELPERS
// ==========================================

export function getNotifications(): InAppNotification[] {
  const saved = localStorage.getItem(NOTIFICATION_STORAGE_KEY);
  if (!saved) {
    return [];
  }
  try {
    return JSON.parse(saved);
  } catch (e) {
    console.error('Failed to parse notifications', e);
    return [];
  }
}

export function saveNotifications(notifications: InAppNotification[]): void {
  localStorage.setItem(NOTIFICATION_STORAGE_KEY, JSON.stringify(notifications));
  notifyUpdate('cmms_notification_update');
}

export function addNotification(
  title: string,
  message: string,
  type: InAppNotification['type'],
  referenceNumber?: string
): void {
  const notifications = getNotifications();
  
  // To avoid spamming, look for very similar active unread notification
  const isDuplicate = notifications.some(
    n => n.type === type && n.referenceNumber === referenceNumber && !n.isRead
  );
  if (isDuplicate) return;

  const newNotification: InAppNotification = {
    id: `notif-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
    title,
    message,
    timestamp: new Date().toISOString(),
    type,
    isRead: false,
    referenceNumber
  };

  const updated = [newNotification, ...notifications];
  saveNotifications(updated);
}

export function markNotificationAsRead(id: string): void {
  const list = getNotifications();
  const updated = list.map(n => n.id === id ? { ...n, isRead: true } : n);
  saveNotifications(updated);
}

export function markAllNotificationsAsRead(): void {
  const list = getNotifications();
  const updated = list.map(n => ({ ...n, isRead: true }));
  saveNotifications(updated);
}

export function clearAllNotifications(): void {
  saveNotifications([]);
}

/**
 * Sweeper/sync engine to check state of entities and automatically dispatch real-time warning notifications
 */
export function syncStaticStatusAlerts(
  parts: SparePart[],
  pms: PreventiveMaintenance[],
  records: MockMaintenanceRecord[],
  workOrders: WorkOrder[]
): void {
  // 1. Check Low Stock Part alerts (current_stock <= minimum_stock)
  parts.forEach(p => {
    if (p.current_stock <= p.minimum_stock) {
      addNotification(
        'Suku Cadang Menipis',
        `Ketersediaan '${p.name}' (${p.code}) tinggal ${p.current_stock} unit (Batas minimum: ${p.minimum_stock}).`,
        'low_stock',
        p.id
      );
    }
  });

  // 2. Check PM Due Soon & Overdue
  const now = new Date();
  const threeDaysFromNow = new Date();
  threeDaysFromNow.setDate(now.getDate() + 3);

  pms.forEach(pm => {
    if (pm.status === 'Completed' || !pm.next_due_date) return;
    const dueDate = new Date(pm.next_due_date);

    if (dueDate < now) {
      addNotification(
        'Jadwal PM Terlambat (Overdue)',
        `PM '${pm.activity_name}' untuk alat ${pm.equipment_name} sudah melampaui batas waktu (${pm.next_due_date}).`,
        'pm_overdue',
        pm.id
      );
    } else if (dueDate <= threeDaysFromNow) {
      addNotification(
        'Jadwal PM Mendekati Batas (Due Soon)',
        `PM '${pm.activity_name}' (${pm.equipment_name}) dijadwalkan pada ${pm.next_due_date}.`,
        'pm_soon',
        pm.id
      );
    }
  });

  // 3. Check Pending Approvals
  records.forEach(r => {
    if (r.approval_status === 'Submitted' || !r.approval_status) {
      addNotification(
        'Persetujuan Tertunda (Pending)',
        `Laporan PM '${r.title}' membutuhkan review dan keputusan persetujuan supervisor.`,
        'pending_approval',
        r.id
      );
    }
  });

  // 4. Critical Work Orders
  workOrders.forEach(wo => {
    if (wo.priority === 'Critical' && wo.status !== 'Completed' && wo.status !== 'Closed' && wo.status !== 'Cancelled') {
      addNotification(
        'Work Order Kritis (Critical)',
        `Instruksi Kerja Kritis '${wo.wo_number}' (${wo.problem_description}) membutuhkan tindakan segera!`,
        'critical_wo',
        wo.id
      );
    }
  });
}
