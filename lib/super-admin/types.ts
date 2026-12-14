export type AccountStatus = 'ACTIVE' | 'INACTIVE' | 'INVITED' | 'SUSPENDED';
export type RelationshipType = 'OWNER' | 'TENANT' | 'AUTHORIZED_OCCUPANT';
export type OccupancyStatus = 'OWNER_OCCUPIED' | 'TENANT_OCCUPIED' | 'VACANT' | 'UNDER_MAINTENANCE';
export type BhkCategory = '1BHK' | '2BHK' | '3BHK' | '4BHK' | 'PENTHOUSE' | 'SHOP';

export interface SocietySettings {
  id: string;
  societyName: string;
  buildingName: string;
  address: string;
  city: string;
  state: string;
  pinCode: string;
  contactNumber: string;
  officialEmail: string;
  logoUrl: string | null;
  financialYear: string;
  currency: string;
  billingCycle: 'MONTHLY' | 'QUARTERLY' | 'HALF_YEARLY' | 'YEARLY';
  timezone: string;
  updatedAt: string;
}

export interface Wing {
  id: string;
  name: string;
  code: string;
  totalFloors: number;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt: string;
}

export interface Floor {
  id: string;
  wingId: string;
  floorNumber: number;
  label: string;
  status: 'ACTIVE' | 'INACTIVE';
}

export interface Flat {
  id: string;
  wingId: string;
  floorId: string;
  flatNumber: string;
  bhkCategory: BhkCategory;
  occupancyStatus: OccupancyStatus;
  ownerName: string | null;
  tenantName: string | null;
  authorizedOccupants: string[];
  twoWheelerParking: number;
  fourWheelerParking: number;
  monthlyMaintenancePaise?: number;
  yearlyPayments?: boolean[];
  status: 'ACTIVE' | 'INACTIVE';
  history: {
    date: string;
    event: string;
    actor: string;
  }[];
}

export interface AdminAccount {
  id: string;
  name: string;
  email: string;
  phone: string;
  designation: string;
  permissions: string[];
  status: AccountStatus;
  createdAt: string;
  lastLoginAt: string | null;
}

export interface ResidentAccount {
  id: string;
  name: string;
  email: string;
  phone: string;
  flatNumber: string;
  wingCode: string;
  relationship: RelationshipType;
  status: AccountStatus;
  createdAt: string;
}

export type ChargeType =
  | 'FIXED'
  | 'BHK_BASED'
  | 'TWO_WHEELER_PARKING'
  | 'FOUR_WHEELER_PARKING'
  | 'ADDITIONAL_RECURRING'
  | 'ONE_TIME'
  | 'DISCOUNT_EXEMPTION';

export interface MaintenanceRule {
  id: string;
  ruleName: string;
  chargeType: ChargeType;
  applicableBhk: string;
  occupancyCategory?: 'ALL' | 'OWNER' | 'NON_OWNER';
  amountPaise: number;
  frequency: 'MONTHLY' | 'QUARTERLY' | 'ONE_TIME';
  effectiveDate: string;
  applicableWings: string;
  description: string;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt: string;
}

export interface InterestRule {
  id: string;
  enabled: boolean;
  annualRateBps: number;
  calculationMethod: 'SIMPLE' | 'DAILY_PRO_RATA' | 'MONTHLY';
  calculationFrequency: 'DAILY' | 'MONTHLY';
  gracePeriodDays: number;
  interestStartDate: string;
  eligibleBalancePaise: number;
  maxInterestCapPaise: number | null;
  roundingMethod: 'NEAREST_RUPEE' | 'ROUND_UP' | 'EXACT_PAISE';
  effectiveDate: string;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt: string;
}

export interface PaymentConfiguration {
  id: string;
  version: number;
  upiId: string;
  qrCodeUrl: string | null;
  beneficiaryName: string;
  paymentInstructions: string;
  accountHolder: string;
  bankName: string;
  accountNumberMasked: string;
  ifscCode: string;
  branchName: string;
  effectiveDate: string;
  status: 'PENDING_APPROVAL' | 'ACTIVE' | 'SUPERSEDED' | 'REJECTED';
  submittedBy: string;
  approvedBy: string | null;
  approvedAt: string | null;
  createdAt: string;
}

export interface FinancialAdjustment {
  id: string;
  paymentId: string;
  flatLabel: string;
  residentName: string;
  originalAmountPaise: number;
  adjustmentAmountPaise: number;
  balanceBeforePaise: number;
  balanceAfterPaise: number;
  requestType: 'CORRECTION' | 'REVERSAL';
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'INFO_REQUESTED';
  requestedBy: string;
  createdAt: string;
  reviewedBy: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
}

export interface AuditLogEntry {
  id: string;
  userId: string;
  actor: string;
  role: string;
  action: string;
  module: string;
  relatedRecordId: string;
  previousValue: unknown;
  newValue: unknown;
  reason: string;
  timestamp: string;
  referenceId: string;
}

export interface BackupLogEntry {
  id: string;
  backupType: 'SCHEDULED' | 'MANUAL';
  destination: string;
  sizeBytes: number;
  checksum: string;
  status: 'SUCCESS' | 'FAILED' | 'IN_PROGRESS';
  restoreTested: boolean;
  createdAt: string;
}

export interface SystemSecuritySettings {
  mfaRequired: boolean;
  sessionTimeoutMinutes: number;
  maxLoginAttempts: number;
  ipAllowlistEnabled: boolean;
  backupSchedule: 'DAILY_2AM' | 'WEEKLY_SUNDAY' | 'MANUAL_ONLY';
  backupDestination: string;
  retentionDays: number;
}

export interface SuperAdminDatabase {
  society: SocietySettings;
  buildingHistory: { id: string; summary: string; actor: string; timestamp: string }[];
  wings: Wing[];
  floors: Floor[];
  flats: Flat[];
  admins: AdminAccount[];
  residents: ResidentAccount[];
  maintenanceRules: MaintenanceRule[];
  interestRules: InterestRule[];
  paymentConfigs: PaymentConfiguration[];
  financialAdjustments: FinancialAdjustment[];
  auditLogs: AuditLogEntry[];
  backupLogs: BackupLogEntry[];
  securitySettings: SystemSecuritySettings;
}
