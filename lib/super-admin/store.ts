import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { AuditLogEntry, SuperAdminDatabase } from './types';

const DATA_DIR = path.join(process.cwd(), '.data');
const DB_PATH = path.join(DATA_DIR, 'super-admin-db.json');

function createSeedDatabase(): SuperAdminDatabase {
  const now = new Date().toISOString();
  return {
    society: {
      id: 'SOC-001',
      societyName: 'Anmol Ratan Co-operative Housing Society Ltd.',
      buildingName: 'Anmol Ratan Residency',
      address: 'Plot 42, Sector 18, Palm Beach Road',
      city: 'Navi Mumbai',
      state: 'Maharashtra',
      pinCode: '400705',
      contactNumber: '+91 22 2789 4500',
      officialEmail: 'office@anmolratan.example.com',
      logoUrl: null,
      financialYear: '2026-2027',
      currency: 'INR',
      billingCycle: 'MONTHLY',
      timezone: 'Asia/Kolkata',
      updatedAt: now,
    },
    buildingHistory: [
      {
        id: 'BH-001',
        summary: 'Initial society profile created for FY 2026-2027 (Demo Data)',
        actor: 'Rajesh Sharma (Super Admin)',
        timestamp: now,
      },
    ],
    wings: [
      { id: 'W-A', name: 'Wing A - Emerald', code: 'A', totalFloors: 7, status: 'ACTIVE', createdAt: now },
      { id: 'W-B', name: 'Wing B - Sapphire', code: 'B', totalFloors: 7, status: 'ACTIVE', createdAt: now },
      { id: 'W-C', name: 'Wing C - Ruby', code: 'C', totalFloors: 7, status: 'ACTIVE', createdAt: now },
    ],
    floors: ['A', 'B', 'C'].flatMap((code) =>
      [1, 2, 3, 4, 5, 6, 7].map((num) => ({
        id: `FL-${code}${num}`,
        wingId: `W-${code}`,
        floorNumber: num,
        label: `${num}${num === 1 ? 'st' : num === 2 ? 'nd' : num === 3 ? 'rd' : 'th'} Floor`,
        status: 'ACTIVE' as const,
      }))
    ),
    flats: ['A', 'B', 'C'].flatMap((code) =>
      [1, 2, 3, 4, 5, 6, 7].flatMap((floorNum) =>
        [1, 2, 3, 4].map((roomIdx) => {
          const flatNumber = `${code}-${floorNum}0${roomIdx}`;
          const bhkList = ['1BHK', '2BHK', '3BHK', '2BHK'] as const;
          const bhkCategory = bhkList[roomIdx - 1];
          const isTenant = roomIdx === 2;
          const isVacant = roomIdx === 4 && floorNum > 5;
          const occupancyStatus = isVacant
            ? ('VACANT' as const)
            : isTenant
              ? ('TENANT_OCCUPIED' as const)
              : ('OWNER_OCCUPIED' as const);
          return {
            id: `F-${code}${floorNum}0${roomIdx}`,
            wingId: `W-${code}`,
            floorId: `FL-${code}${floorNum}`,
            flatNumber,
            bhkCategory,
            occupancyStatus,
            ownerName: isVacant ? null : `Member ${flatNumber}`,
            tenantName: isTenant ? `Tenant ${flatNumber}` : null,
            authorizedOccupants: [],
            twoWheelerParking: 1,
            fourWheelerParking: bhkCategory === '3BHK' ? 1 : 0,
            monthlyMaintenancePaise: bhkCategory === '1BHK' ? 200000 : bhkCategory === '2BHK' ? 280000 : 350000,
            yearlyPayments: Array.from({ length: 12 }, (_, m) => m < 6),
            status: 'ACTIVE' as const,
            history: [{ date: '2026-04-01', event: `Registered ${flatNumber}`, actor: 'Super Admin' }],
          };
        })
      )
    ),
    admins: [
      {
        id: 'ADM-001',
        name: 'Sneha Joshi',
        email: 'sneha.joshi@anmolratan.example.com',
        phone: '+91 98201 11223',
        designation: 'Society Treasurer',
        permissions: ['BILLING_MANAGE', 'PAYMENTS_VERIFY', 'REPORTS_VIEW'],
        status: 'ACTIVE',
        createdAt: '2026-04-01T10:00:00Z',
        lastLoginAt: '2026-12-12T14:30:00Z',
      },
      {
        id: 'ADM-002',
        name: 'Manoj Verma',
        email: 'manoj.verma@anmolratan.example.com',
        phone: '+91 98201 44556',
        designation: 'Society Secretary',
        permissions: ['RESIDENTS_MANAGE', 'NOTICES_SEND', 'REPORTS_VIEW'],
        status: 'INACTIVE',
        createdAt: '2026-04-15T09:00:00Z',
        lastLoginAt: null,
      },
    ],
    residents: [
      {
        id: 'RES-001',
        name: 'Vikram Patel',
        email: 'vikram.patel@example.com',
        phone: '+91 98111 22334',
        flatNumber: 'A-101',
        wingCode: 'A',
        relationship: 'OWNER',
        status: 'ACTIVE',
        createdAt: '2026-04-01T10:00:00Z',
      },
      {
        id: 'RES-002',
        name: 'Arjun Nair',
        email: 'arjun.nair@example.com',
        phone: '+91 98222 33445',
        flatNumber: 'A-102',
        wingCode: 'A',
        relationship: 'TENANT',
        status: 'ACTIVE',
        createdAt: '2026-05-10T11:30:00Z',
      },
    ],
    maintenanceRules: [
      {
        id: 'MR-001',
        ruleName: 'Standard Fixed Society Maintenance',
        chargeType: 'FIXED',
        applicableBhk: 'ALL',
        amountPaise: 150000, // ₹1,500.00
        frequency: 'MONTHLY',
        effectiveDate: '2026-04-01',
        applicableWings: 'ALL',
        description: 'Base common area maintenance, security, and lift upkeep.',
        status: 'ACTIVE',
        createdAt: now,
      },
      {
        id: 'MR-002',
        ruleName: '2BHK Sinking & Repair Fund',
        chargeType: 'BHK_BASED',
        applicableBhk: '2BHK',
        amountPaise: 80000, // ₹800.00
        frequency: 'MONTHLY',
        effectiveDate: '2026-04-01',
        applicableWings: 'ALL',
        description: 'BHK-based maintenance component for 2BHK flats.',
        status: 'ACTIVE',
        createdAt: now,
      },
      {
        id: 'MR-003',
        ruleName: 'Four-Wheeler Covered Parking',
        chargeType: 'FOUR_WHEELER_PARKING',
        applicableBhk: 'ALL',
        amountPaise: 50000, // ₹500.00
        frequency: 'MONTHLY',
        effectiveDate: '2026-04-01',
        applicableWings: 'ALL',
        description: 'Monthly charge per four-wheeler parking slot.',
        status: 'ACTIVE',
        createdAt: now,
      },
    ],
    interestRules: [
      {
        id: 'IR-001',
        enabled: true,
        annualRateBps: 1200, // 12.00%
        calculationMethod: 'SIMPLE',
        calculationFrequency: 'DAILY',
        gracePeriodDays: 10,
        interestStartDate: '2026-04-01',
        eligibleBalancePaise: 10000, // ₹100.00 minimum
        maxInterestCapPaise: 500000, // ₹5,000.00 cap
        roundingMethod: 'NEAREST_RUPEE',
        effectiveDate: '2026-04-01',
        status: 'ACTIVE',
        createdAt: now,
      },
    ],
    paymentConfigs: [
      {
        id: 'PC-001',
        version: 1,
        upiId: 'anmolratan.chs@okaxis',
        qrCodeUrl: null,
        beneficiaryName: 'Anmol Ratan CHS Ltd',
        paymentInstructions: 'Include your Wing & Flat Number (e.g., A-101) in the UPI remarks.',
        accountHolder: 'Anmol Ratan Co-operative Housing Society Ltd',
        bankName: 'Axis Bank',
        accountNumberMasked: 'XXXXXX4821',
        ifscCode: 'UTIB0000123',
        branchName: 'Vashi Sector 17, Navi Mumbai',
        effectiveDate: '2026-04-01',
        status: 'ACTIVE',
        submittedBy: 'Rajesh Sharma (Super Admin)',
        approvedBy: 'Sneha Joshi (Treasurer)',
        approvedAt: '2026-04-01T09:00:00Z',
        createdAt: '2026-04-01T08:30:00Z',
      },
    ],
    financialAdjustments: [
      {
        id: 'FA-1001',
        paymentId: 'PAY-2026-0891',
        flatLabel: 'A-101',
        residentName: 'Vikram Patel',
        originalAmountPaise: 280000,
        adjustmentAmountPaise: -30000,
        balanceBeforePaise: 280000,
        balanceAfterPaise: 250000,
        requestType: 'CORRECTION',
        reason: 'Duplicate parking fee billed for November 2026',
        status: 'PENDING',
        requestedBy: 'Sneha Joshi (Treasurer)',
        createdAt: '2026-12-10T11:20:00Z',
        reviewedBy: null,
        reviewedAt: null,
        reviewNote: null,
      },
      {
        id: 'FA-1002',
        paymentId: 'PAY-2026-0844',
        flatLabel: 'A-102',
        residentName: 'Arjun Nair',
        originalAmountPaise: 320000,
        adjustmentAmountPaise: -320000,
        balanceBeforePaise: 0,
        balanceAfterPaise: 320000,
        requestType: 'REVERSAL',
        reason: 'Cheque #441209 bounced due to signature mismatch',
        status: 'PENDING',
        requestedBy: 'Sneha Joshi (Treasurer)',
        createdAt: '2026-12-11T16:05:00Z',
        reviewedBy: null,
        reviewedAt: null,
        reviewNote: null,
      },
    ],
    auditLogs: [
      {
        id: 'LOG-001',
        userId: 'SA-001',
        actor: 'Rajesh Sharma',
        role: 'SUPER_ADMIN',
        action: 'ACTIVATE_PAYMENT_CONFIG',
        module: 'PAYMENT_CONFIGURATION',
        relatedRecordId: 'PC-001',
        previousValue: null,
        newValue: { version: 1, upiId: 'anmolratan.chs@okaxis' },
        reason: 'Initial official society payment configuration activated',
        timestamp: '2026-04-01T09:00:00Z',
        referenceId: 'REF-20260401-01',
      },
    ],
    backupLogs: [
      {
        id: 'BKP-001',
        backupType: 'SCHEDULED',
        destination: 'Society Encrypted NAS (/backups/anmol-ratan)',
        sizeBytes: 14829056,
        checksum: 'sha256:9f86d081884c7d659a2feaa0c55ad015',
        status: 'SUCCESS',
        restoreTested: true,
        createdAt: '2026-12-13T02:00:00Z',
      },
    ],
    securitySettings: {
      mfaRequired: true,
      sessionTimeoutMinutes: 480,
      maxLoginAttempts: 5,
      ipAllowlistEnabled: false,
      backupSchedule: 'DAILY_2AM',
      backupDestination: 'Society Encrypted NAS (/backups/anmol-ratan)',
      retentionDays: 365,
    },
  };
}

export function readDatabase(): SuperAdminDatabase {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_PATH)) {
    const seed = createSeedDatabase();
    fs.writeFileSync(DB_PATH, JSON.stringify(seed, null, 2), 'utf-8');
    return seed;
  }
  const raw = fs.readFileSync(DB_PATH, 'utf-8');
  return JSON.parse(raw) as SuperAdminDatabase;
}

export function writeDatabase(db: SuperAdminDatabase): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf-8');
}

export function appendAuditLog(
  db: SuperAdminDatabase,
  entry: Omit<AuditLogEntry, 'id' | 'timestamp' | 'referenceId'>
): void {
  const log: AuditLogEntry = {
    ...entry,
    id: `LOG-${String(db.auditLogs.length + 1).padStart(4, '0')}`,
    timestamp: new Date().toISOString(),
    referenceId: `REF-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
  };
  db.auditLogs.unshift(log);
}
