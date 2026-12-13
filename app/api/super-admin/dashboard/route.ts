import { NextResponse } from 'next/server';
import { requireSuperAdminSession } from '@/lib/super-admin/auth';
import { readDatabase } from '@/lib/super-admin/store';

export async function GET() {
  try {
    await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const db = readDatabase();
  const activeAdmins = db.admins.filter((a) => a.status === 'ACTIVE').length;
  const inactiveAccounts =
    db.admins.filter((a) => a.status !== 'ACTIVE').length +
    db.residents.filter((r) => r.status !== 'ACTIVE').length;
  const pendingFinancialRequests = db.financialAdjustments.filter((f) => f.status === 'PENDING').length;

  const occupiedFlats = db.flats.filter((f) => f.occupancyStatus !== 'VACANT').length;
  const activeMaintenanceRules = db.maintenanceRules.filter((r) => r.status === 'ACTIVE').length;
  const activeInterestRule = db.interestRules.find((r) => r.status === 'ACTIVE') || null;
  const activePaymentConfig = db.paymentConfigs.find((p) => p.status === 'ACTIVE') || null;
  const lastBackup = db.backupLogs[0] || null;

  return NextResponse.json({
    isDemoData: true,
    stats: {
      totalWings: db.wings.length,
      totalFloors: db.floors.length,
      totalFlats: db.flats.length,
      occupiedFlats,
      totalResidents: db.residents.length,
      activeAdmins,
      inactiveAccounts,
      pendingFinancialRequests,
      systemAlerts: pendingFinancialRequests > 0 ? 1 : 0,
    },
    society: db.society,
    configStatus: {
      maintenanceRulesCount: activeMaintenanceRules,
      interestEnabled: Boolean(activeInterestRule?.enabled),
      interestRateBps: activeInterestRule?.annualRateBps ?? 0,
      paymentConfigured: Boolean(activePaymentConfig),
      paymentUpiId: activePaymentConfig?.upiId ?? null,
    },
    pendingAdjustments: db.financialAdjustments.filter((f) => f.status === 'PENDING'),
    recentActivities: db.auditLogs.slice(0, 5),
    lastBackup,
    accountDistribution: {
      activeAdmins,
      inactiveAdmins: db.admins.length - activeAdmins,
      activeResidents: db.residents.filter((r) => r.status === 'ACTIVE').length,
      inactiveResidents: db.residents.filter((r) => r.status !== 'ACTIVE').length,
    },
  });
}
