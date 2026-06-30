/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface DBColumn {
  name: string;
  type: string;
  isNullable: boolean;
  isPrimaryKey: boolean;
  isForeignKey: boolean;
  foreignKeyTarget?: string; // e.g. "equipment.id"
  description: string;
  simpleExplanation: string;
}

export interface DBTable {
  name: string;
  description: string;
  simpleIntro: string;
  columns: DBColumn[];
}

export interface RelationLink {
  fromTable: string;
  fromCol: string;
  toTable: string;
  toCol: string;
  description: string;
}

// Mock structures to simulate the data
export interface MockUser {
  id: string;
  full_name: string;
  username?: string;
  email: string;
  role: 'Technician' | 'Supervisor' | 'Admin';
  department?: string;
  position?: string;
  status?: 'Active' | 'Inactive' | 'Disabled' | 'Suspended';
  password?: string;
  created_at: string;
  last_login?: string | null;
  whatsapp_number?: string;
  notification_preferences?: {
    workOrder: boolean;
    stockAlert: boolean;
    pmReminder: boolean;
  };
}

export interface MockEquipment {
  id: string;
  equipment_code: string;
  name: string;
  category: 'Machining' | 'Assembly' | 'Utility' | 'Packaging';
  location: string;
  status: 'Operational' | 'Under Maintenance' | 'Breakdown';
  purchase_date: string;
  created_at: string;
}

export interface MockMaintenanceRecord {
  id: string;
  equipment_id: string;
  technician_id: string;
  maintenance_type: 'Preventive' | 'Corrective' | 'Breakdown' | 'Predictive';
  title: string;
  description: string;
  scheduled_date: string;
  completion_date: string;
  cost: number;
  created_at: string;
  downtime_hours?: number;
  root_cause?: string;
  approval_status?: 'Submitted' | 'Approved' | 'Rejected';
  approval_comment?: string;
  performed_by?: string;
}

export interface MockApprovalLog {
  id: string;
  maintenance_record_id: string;
  maintenance_title: string;
  actor_id: string;
  actor_name: string;
  actor_role: 'Supervisor' | 'Admin';
  action: 'Approve' | 'Reject';
  comment: string;
  timestamp: string;
}

export interface MockSparePartUsed {
  id: string;
  maintenance_record_id: string;
  part_name: string;
  part_number: string;
  quantity: number;
  unit_cost: number;
  created_at: string;
}

export interface MockOperatingHour {
  id: string;
  equipment_id: string;
  reading_date: string;
  cumulative_hours: number;
  daily_runtime: number;
  recorded_by: string;
  created_at: string;
}

// RESTORED & IMPROVED CMMS DB TABLES
export interface Equipment {
  id: string;
  equipment_code: string;
  name: string;
  area: string;
  department: string;
  machine_type: string;
  manufacturer: string;
  model: string;
  installation_date: string;
  status: 'Running' | 'Standby' | 'Retired';
  created_at?: string;
}

export interface SparePart {
  id: string;
  code: string;
  name: string;
  category: string;
  unit_of_measure: string;
  current_stock: number;
  minimum_stock: number;
  location: string;
  supplier: string;
  status: 'In Stock' | 'Low Stock' | 'Out of Stock';
  unit_cost: number;
  created_at?: string;
}

export interface MaintenanceSparePart {
  id: string;
  maintenance_record_id: string;
  spare_part_id: string;
  quantity_used: number;
}

export interface StockMovement {
  id: string;
  transaction_date: string;
  spare_part_id: string;
  spare_part_name: string;
  movement_type: 'Initial Stock' | 'Maintenance Usage' | 'Stock Adjustment' | 'Work Order Usage' | 'Manual Stock Adjustment' | 'Initial Stock Entry' | 'Stock Correction' | 'Stock Return' | 'Stock Addition' | 'Inventory Audit Adjustment';
  quantity_in: number;
  quantity_out: number;
  balance: number;
  maintenance_id?: string;
  performed_by: string;
  
  // Complete Usage History & Audit Fields
  reference_number?: string;
  equipment_id?: string;
  equipment_name?: string;
  work_order_number?: string;
  unit_of_measure?: string;
  previous_stock?: number;
  remaining_stock?: number;
  requested_by?: string;
  approved_by?: string;
  remarks?: string;
}

// Enterprise Work Order Management
export interface WorkOrderSparePart {
  id: string;
  work_order_id: string;
  spare_part_id: string;
  spare_part_code: string;
  spare_part_name: string;
  quantity_used: number;
  unit_of_measure: string;
  unit_cost: number;
  notes?: string;
}

export interface AdditionalCost {
  id: string;
  work_order_id: string;
  category: 'Labor' | 'Overtime' | 'External Contractor' | 'Transportation' | 'Miscellaneous';
  description: string;
  amount: number;
}

export interface WorkOrder {
  id: string;
  wo_number: string;
  request_date: string;
  equipment_id: string;
  equipment_name: string;
  equipment_code?: string;
  requester_name: string;
  problem_description: string;
  priority: 'Low' | 'Medium' | 'High' | 'Critical';
  assigned_technician_id?: string;
  assigned_technician_name?: string;
  assigned_technician_whatsapp?: string;
  assignment_date?: string;
  assignment_by?: string;
  target_completion_date?: string;
  actual_completion_date?: string;
  status: 'Open' | 'Assigned' | 'In Progress' | 'Waiting Spare Part' | 'Completed' | 'Closed' | 'Cancelled';
  notes?: string;
  cost?: number; // Total Work Order Cost (Spare Part Cost + Additional Costs)
  evidence_photo_url?: string;
  spare_parts_used?: WorkOrderSparePart[];
  additional_costs?: AdditionalCost[];
  spare_part_cost?: number;
  additional_cost_total?: number;
  approved_by?: string;
  previous_stocks_snapshot?: {[spare_part_id: string]: number};
  remaining_stocks_snapshot?: {[spare_part_id: string]: number};
  is_inventory_deducted?: boolean;
  assignment_history?: { date: string; by: string; technicians: string }[];
  comments?: { id: string; date: string; author: string; text: string }[];
  breakdown_category?: string;
  photo_attachment?: string;
  suggested_spare_part?: string;
  suggested_action?: string;
  supervisor_responsible?: string;
  supervisor_responsible_id?: string;
  maintenance_type?: 'Breakdown' | 'Preventive' | 'Corrective' | 'Predictive';
  work_category?: 'Scheduled' | 'Unscheduled';
  cancelled_by?: string;
  cancellation_date?: string;
  cancellation_reason?: string;
}

// Enterprise Preventive Maintenance Scheduler
export interface PMChecklistItem {
  id: string;
  task: string;
  done: boolean;
}

export interface PreventiveMaintenance {
  id: string;
  equipment_id: string;
  equipment_name: string;
  activity_name: string;
  frequency: 'Daily' | 'Weekly' | 'Monthly' | 'Quarterly' | 'Yearly' | 'Operating Hours';
  operating_hours_trigger?: number;
  last_pm_date?: string;
  next_due_date: string;
  assigned_technician_id?: string;
  assigned_technician_name?: string;
  estimated_duration_hours: number;
  status: 'Upcoming' | 'Due Soon' | 'Overdue' | 'Completed';
  checklist: PMChecklistItem[];
  created_at?: string;
  evidence_photo_url?: string;
}

// Enterprise Notification Center
export interface InAppNotification {
  id: string;
  title: string;
  message: string;
  timestamp: string;
  type: 'pm_soon' | 'pm_overdue' | 'low_stock' | 'pending_approval' | 'critical_wo' | 'm_approved' | 'm_rejected' | 'system';
  isRead: boolean;
  referenceNumber?: string;
}

// Enterprise Security Audit Trail
export interface AuditLog {
  id: string;
  timestamp: string;
  username: string;
  activity: 'Login' | 'Logout' | 'Maintenance Creation' | 'Maintenance Updates' | 'Approvals' | 'Work Order Actions' | 'Spare Part Adjustments' | 'User Management Changes' | 'System';
  reference_number: string;
  remarks: string;
}

