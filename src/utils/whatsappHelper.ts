import { MockUser, WorkOrder } from '../types';

/**
 * Validates Indonesian phone number format
 * Accepts +628..., 628..., or 08... followed by 9-13 digits
 */
export function validateIndonesianPhoneNumber(phone: string): boolean {
  if (!phone) return false;
  const sanitized = phone.replace(/[\s\-\(\)]/g, '');
  return /^(?:\+62|62|0)8[1-9][0-9]{7,11}$/.test(sanitized);
}

/**
 * Normalizes Indonesian phone number to standard format (e.g. 628...) for WhatsApp delivery
 */
export function normalizeIndonesianPhoneNumber(phone: string): string {
  if (!phone) return '';
  const sanitized = phone.replace(/[\s\-\(\)]/g, '');
  if (sanitized.startsWith('+')) {
    return sanitized.substring(1);
  }
  if (sanitized.startsWith('0')) {
    return '62' + sanitized.substring(1);
  }
  return sanitized;
}

/**
 * Sends a WhatsApp notification via the backend endpoint /api/whatsapp/send.
 */
export async function sendWhatsappNotification(payload: {
  trigger: string;
  message: string;
  targetNumbers: string;
  recipientNames?: string;
}) {
  try {
    const res = await fetch('/api/whatsapp/send', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });
    return await res.json();
  } catch (err) {
    console.error('Error sending WhatsApp notification helper:', err);
    return { success: false, error: err };
  }
}

/**
 * Helper to get active supervisor and admin phone numbers and names
 */
export function getAdminAndSupervisorRecipients(users: MockUser[]) {
  const supervisors = users.filter(u => u.role === 'Supervisor' && u.status === 'Active');
  const admins = users.filter(u => u.role === 'Admin' && u.status === 'Active');

  const supervisorNumbers = supervisors.map(u => u.whatsapp_number).filter(Boolean) as string[];
  const supervisorNames = supervisors.map(u => `${u.full_name} (Supervisor)`).join(', ');

  const adminNumbers = admins.map(u => u.whatsapp_number).filter(Boolean) as string[];
  const adminNames = admins.map(u => `${u.full_name} (Admin)`).join(', ');

  return {
    supervisors,
    admins,
    supervisorNumbers,
    supervisorNames,
    adminNumbers,
    adminNames
  };
}

/**
 * Trigger 1, 2, 3: Work Order Notification Dispatcher
 */
export async function dispatchWorkOrderNotification(
  wo: WorkOrder,
  users: MockUser[],
  selectedTechnicians: MockUser[],
  assignedBy: string
) {
  const { supervisorNumbers, supervisorNames } = getAdminAndSupervisorRecipients(users);
  
  // Collect technician numbers and names
  const techNumbers = selectedTechnicians.map(t => t.whatsapp_number).filter(Boolean) as string[];
  const techNames = selectedTechnicians.map(t => `${t.full_name} (Technician)`).join(', ');

  // Targets
  const allTargets = [...new Set([...supervisorNumbers, ...techNumbers])].join(',');
  const allNames = [supervisorNames, techNames].filter(Boolean).join(', ');

  if (!allTargets) return;

  const dateStr = wo.request_date || new Date().toISOString().substring(0, 10);
  const assignDateStr = wo.assignment_date || new Date().toLocaleString('id-ID');

  let triggerName = 'New Work Order';
  let message = '';

  if (wo.priority === 'Critical') {
    // Emergency Breakdown Alert
    triggerName = 'Emergency Breakdown';
    message = `🚨 *EMERGENCY BREAKDOWN ALERT*

*CRITICAL EMERGENCY!*
Production line downtime detected. Immediate deployment required.

*Details:*
- WO Number: ${wo.wo_number}
- Equipment: ${wo.equipment_name} - ${wo.equipment_code}
- Priority: *CRITICAL EMERGENCY*
- Reporter: ${wo.requester_name}
- Description: ${wo.problem_description}

*Assigned Team:*
- Technician: ${wo.assigned_technician_name}
- Status: *EMERGENCY ASSIGNED*

Go directly to the asset location.
PT. PETROCENTRAL CMMS`;
  } else if (wo.priority === 'High') {
    // High Priority Message
    triggerName = 'High Priority Work Order';
    message = `⚠️ *HIGH PRIORITY WORK ORDER*

*ATTENTION!*
A high-priority work order requires immediate action.

*Details:*
- WO Number: ${wo.wo_number}
- Equipment: ${wo.equipment_name} - ${wo.equipment_code}
- Priority: *HIGH*
- Reporter: ${wo.requester_name}
- Description: ${wo.problem_description}

*Assigned Team:*
- Technician: ${wo.assigned_technician_name}
- Assigned By: ${assignedBy}

Please prioritize this work order.
PT. PETROCENTRAL CMMS`;
  } else {
    // New Work Order Message (Low/Medium)
    triggerName = 'New Work Order Submitted';
    message = `🔧 *NEW WORK ORDER ASSIGNMENT*

Dear Supervisor & Technician,
A new work order has been submitted.

*Details:*
- WO Number: ${wo.wo_number}
- Equipment: ${wo.equipment_name} - ${wo.equipment_code}
- Priority: ${wo.priority}
- Reporter: ${wo.requester_name}
- Date: ${dateStr}
- Description: ${wo.problem_description}

*Assigned Team:*
- Technician: ${wo.assigned_technician_name}
- Assigned By: ${assignedBy}
- Assignment Date: ${assignDateStr}

Please inspect and perform necessary actions.
PT. PETROCENTRAL CMMS`;
  }

  await sendWhatsappNotification({
    trigger: triggerName,
    message,
    targetNumbers: allTargets,
    recipientNames: allNames
  });
}

/**
 * Trigger 4: PM Schedule Overdue
 */
export async function dispatchPMOverdueNotification(
  pmTitle: string,
  equipmentName: string,
  equipmentCode: string,
  dueDate: string,
  users: MockUser[]
) {
  const { supervisorNumbers, supervisorNames } = getAdminAndSupervisorRecipients(users);
  const targets = supervisorNumbers.join(',');
  if (!targets) return;

  const message = `🔴 *PM SCHEDULE OVERDUE WARNING*

Attention Supervisor,
A preventive maintenance schedule is overdue.

*Details:*
- PM Task: ${pmTitle}
- Equipment: ${equipmentName} - ${equipmentCode}
- Due Date: ${dueDate}
- Status: OVERDUE

PT. PETROCENTRAL CMMS`;

  await sendWhatsappNotification({
    trigger: 'PM Schedule Overdue',
    message,
    targetNumbers: targets,
    recipientNames: supervisorNames
  });
}

/**
 * Trigger 5: Critical Spare Part Stock Alert
 */
export async function dispatchSparePartStockAlertNotification(
  partName: string,
  partCode: string,
  currentStock: number,
  safetyStock: number,
  users: MockUser[]
) {
  const { supervisorNumbers, supervisorNames, adminNumbers, adminNames } = getAdminAndSupervisorRecipients(users);
  
  const allTargets = [...new Set([...supervisorNumbers, ...adminNumbers])].join(',');
  const allNames = [supervisorNames, adminNames].filter(Boolean).join(', ');

  if (!allTargets) return;

  const message = `📦 *CRITICAL SPARE PART STOCK ALERT*

Attention Supervisor & Admin,
A spare part has dropped below the minimum safety stock limit.

*Details:*
- Part Name: ${partName}
- Part Code: ${partCode}
- Current Stock: ${currentStock} Unit
- Safety Min: ${safetyStock} Unit

Please procure immediately.
PT. PETROCENTRAL CMMS`;

  await sendWhatsappNotification({
    trigger: 'Critical Spare Part Stock Alert',
    message,
    targetNumbers: allTargets,
    recipientNames: allNames
  });
}

/**
 * Trigger 6: Technician Created Work Order Notification for Supervisor
 */
export async function dispatchTechnicianWorkOrderNotification(
  wo: WorkOrder,
  supervisor: MockUser,
  creatorName: string
) {
  if (!supervisor.whatsapp_number) return;
  
  const dateStr = wo.request_date || new Date().toISOString().substring(0, 10);

  const message = `🔧 *NEW TECHNICIAN WORK ORDER*

Dear ${supervisor.full_name},
A new Work Order has been submitted by a Technician and is pending your supervisor review.

*Details:*
- WO Number: ${wo.wo_number}
- Equipment: ${wo.equipment_name} - ${wo.equipment_code}
- Priority: ${wo.priority}
- Reporter: ${wo.requester_name}
- Created By: Technician (${creatorName})
- Date: ${dateStr}
- Description: ${wo.problem_description}
- Breakdown Category: ${wo.breakdown_category || '-'}
- Suggested Spare Part: ${wo.suggested_spare_part || '-'}
- Suggested Action: ${wo.suggested_action || '-'}

Please review and assign a technician to begin work.
PT. PETROCENTRAL CMMS`;

  await sendWhatsappNotification({
    trigger: 'Technician Work Order Created',
    message,
    targetNumbers: supervisor.whatsapp_number,
    recipientNames: `${supervisor.full_name} (Supervisor)`
  });
}

