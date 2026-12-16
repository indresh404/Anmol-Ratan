import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { AuditLogEntry, SuperAdminDatabase } from './types';

const DATA_DIR = path.join(process.cwd(), '.data');
const DB_PATH = path.join(DATA_DIR, 'super-admin-db.json');

function createEmptyDatabase(): SuperAdminDatabase {
  return {
    society: {
      id: '',
      societyName: '',
      buildingName: '',
      address: '',
      city: '',
      state: '',
      pinCode: '',
      contactNumber: '',
      officialEmail: '',
      logoUrl: null,
      financialYear: '',
      currency: 'INR',
      billingCycle: 'MONTHLY',
      timezone: 'Asia/Kolkata',
      updatedAt: '',
    },
    buildingHistory: [],
    wings: [],
    floors: [],
    flats: [],
    admins: [],
    residents: [],
    maintenanceRules: [],
    interestRules: [],
    paymentConfigs: [],
    financialAdjustments: [],
    auditLogs: [],
    backupLogs: [],
    securitySettings: {
      mfaRequired: true,
      sessionTimeoutMinutes: 0,
      maxLoginAttempts: 0,
      ipAllowlistEnabled: false,
      backupSchedule: 'MANUAL_ONLY',
      backupDestination: '',
      retentionDays: 0,
    },
  };
}

export function readDatabase(): SuperAdminDatabase {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_PATH)) {
    const empty = createEmptyDatabase();
    fs.writeFileSync(DB_PATH, JSON.stringify(empty, null, 2), 'utf-8');
    return empty;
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
