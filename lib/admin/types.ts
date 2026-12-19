export type WingCode = 'A' | 'B' | 'C';

export type OccupancyStatus = 'OWNER_OCCUPIED' | 'TENANT_OCCUPIED' | 'VACANT';

export type BillStatus =
  | 'DRAFT'
  | 'ISSUED'
  | 'PARTIALLY_PAID'
  | 'PAID'
  | 'OVERDUE'
  | 'CANCELLED';

export type PaymentMethod = 'UPI' | 'CASH' | 'CHEQUE' | 'BANK_TRANSFER';

export type PaymentSubmissionStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'REVERSED';

export type ChequeStatus = 'SUBMITTED' | 'RECEIVED' | 'DEPOSITED' | 'CLEARED' | 'BOUNCED';

export type DiscrepancyStatus =
  | 'OPEN'
  | 'UNDER_REVIEW'
  | 'INFO_REQUIRED'
  | 'RESOLVED'
  | 'REJECTED';

export type ExpenseCategory =
  | 'Electricity'
  | 'Water'
  | 'Cleaning'
  | 'Security'
  | 'Repairs & Maintenance'
  | 'Lift Maintenance'
  | 'Gardening'
  | 'Staff Salaries'
  | 'Miscellaneous';

export interface FlatResidentRecord {
  id: string;
  wing: WingCode;
  floor: number;
  flatNumber: string;
  bhkType: '1 BHK' | '2 BHK' | '3 BHK';
  occupancyStatus: OccupancyStatus;
  ownerName: string;
  ownerPhone: string;
  ownerEmail: string;
  tenantName?: string;
  tenantPhone?: string;
  authorizedOccupants: string[];
  twoWheelers: number;
  fourWheelers: number;
  parkingSlots: string[];
  monthlyMaintenancePaise: number;
  outstandingPaise: number;
  maintenanceStatus: 'PAID' | 'DUE_SOON' | 'OVERDUE' | 'PARTIALLY_PAID';
}

export interface BillItem {
  label: string;
  amountPaise: number;
}

export interface MaintenanceBill {
  id: string;
  billNumber: string;
  flatId: string;
  flatNumber: string;
  wing: WingCode;
  residentName: string;
  billingMonth: string; // e.g., "December 2026"
  issueDate: string;
  dueDate: string;
  items: BillItem[];
  currentChargePaise: number;
  previousDuesPaise: number;
  interestPaise: number;
  adjustmentsPaise: number; // negative for credit
  totalPayablePaise: number;
  paidPaise: number;
  status: BillStatus;
}

export interface PaymentSubmission {
  id: string;
  submissionRef: string;
  flatId: string;
  flatNumber: string;
  wing: WingCode;
  residentName: string;
  residentId: string;
  billingMonth: string;
  billNumber: string;
  amountPaise: number;
  method: PaymentMethod;
  paymentDate: string;
  submittedAt: string;
  transactionRef: string;
  hasProof: boolean;
  proofLabel?: string;
  status: PaymentSubmissionStatus;
  chequeStatus?: ChequeStatus;
  verifiedBy?: string;
  verifiedAt?: string;
  rejectionReason?: string;
  notes?: string;
}

export interface FinancialTransaction {
  id: string;
  receiptNumber?: string;
  flatNumber: string;
  wing: WingCode;
  residentName: string;
  billingMonth: string;
  amountPaise: number;
  method: PaymentMethod;
  reference: string;
  date: string;
  status: 'APPROVED' | 'PENDING' | 'REJECTED' | 'REVERSED';
  verifiedBy: string;
  notes?: string;
}

export interface OutstandingDueRecord {
  flatId: string;
  flatNumber: string;
  wing: WingCode;
  floor: number;
  residentName: string;
  billingMonth: string;
  previousDuesPaise: number;
  currentBillPaise: number;
  interestPaise: number;
  paidPaise: number;
  totalPayablePaise: number;
  daysOverdue: number;
  status: 'NOT_YET_DUE' | 'DUE_SOON' | 'OVERDUE' | 'PARTIALLY_PAID' | 'FULLY_PAID';
}

export interface ExpenseRecord {
  id: string;
  expenseCode: string;
  category: ExpenseCategory;
  vendor: string;
  description: string;
  amountPaise: number;
  expenseDate: string;
  paymentMethod: PaymentMethod;
  hasDocument: boolean;
  status: 'APPROVED' | 'PENDING_APPROVAL';
  createdBy: string;
}

export interface ResidentHistoryPayment {
  payment_id: number;
  amount: number;
  payment_method: string;
  status: string;
  payment_date: string | null;
  submitted_at: string;
  verified_at: string | null;
  rejection_reason: string | null;
}

export interface ResidentHistoryBill {
  bill_id: number;
  bill_number: string;
  period_label: string;
  billing_month: number;
  billing_year: number;
  base_amount: number;
  late_fee: number;
  total_amount: number;
  paid_amount: number;
  outstanding: number;
  due_date: string | null;
  status: string;
  payments: ResidentHistoryPayment[];
}

export interface ResidentHistory {
  flat_id: number | null;
  total_bills: number;
  total_paid: number;
  total_outstanding: number;
  overdue_bills: number;
  bills: ResidentHistoryBill[];
}

export interface DiscrepancyRequest {
  id: string;
  requestId: string;
  flatNumber: string;
  wing: WingCode;
  residentId?: string | null;
  residentName: string;
  residentEmail?: string | null;
  residentPhone?: string | null;
  title?: string;
  isBillRecheck?: boolean;
  billNumber?: string | null;
  submittedAt?: string;
  category: string;
  submittedDate: string;
  relatedRef: string;
  description: string;
  status: DiscrepancyStatus;
  adminResponse?: string;
  reviewedAt?: string | null;
  upvotes?: number;
  residentHistory?: ResidentHistory;
}

export interface AnnouncementItem {
  id: string;
  title: string;
  message: string;
  publishedDate: string;
  scope: 'All Residents' | 'Wing A' | 'Wing B' | 'Wing C' | 'Owners Only';
  status: 'PUBLISHED' | 'DRAFT';
  author: string;
}
