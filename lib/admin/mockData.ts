import {
  AnnouncementItem,
  DiscrepancyRequest,
  ExpenseRecord,
  FinancialTransaction,
  FlatResidentRecord,
  MaintenanceBill,
  OutstandingDueRecord,
  PaymentSubmission,
  WingCode,
} from './types';

export const ADMIN_PROFILE = {
  name: 'Committee Member',
  adminId: 'CMT-1024',
  email: 'committee@anmolratan.society',
  phone: '+91 98204 55123',
  designation: 'Authorized Committee Member',
  status: 'ACTIVE',
  societyName: 'Anmol Ratan Co-op Housing Society Ltd.',
  lastLogin: '14 Dec 2026, 09:42 AM',
};

const SAMPLE_OWNERS = [
  'Suresh Deshmukh',
  'Meera Nair',
  'Amitabh Joshi',
  'Priya Sharma',
  'Vikram Patel',
  'Kavita Iyer',
  'Rohan Malhotra',
  'Anjali Kulkarni',
  'Deepak Verma',
  'Sunita Rao',
  'Nikhil Gupta',
  'Pooja Chatterjee',
];

const SAMPLE_TENANTS = [
  'Arjun Mehta',
  'Sneha Kapoor',
  'Rahul Tiwari',
  'Neha Bansal',
  'Karan Singh',
  'Divya Menon',
];

export const FLATS_DIRECTORY: FlatResidentRecord[] = (() => {
  const wings: WingCode[] = ['A', 'B', 'C'];
  const list: FlatResidentRecord[] = [];
  let idx = 0;

  for (const wing of wings) {
    for (let floor = 1; floor <= 7; floor++) {
      for (let unit = 1; unit <= 4; unit++) {
        const flatNumber = `${wing}-${floor}0${unit}`;
        const ownerName = SAMPLE_OWNERS[idx % SAMPLE_OWNERS.length];
        const bhkType = unit === 1 ? '1 BHK' : unit === 4 ? '3 BHK' : '2 BHK';
        const occupancyStatus =
          idx % 11 === 0
            ? 'VACANT'
            : idx % 4 === 0
            ? 'TENANT_OCCUPIED'
            : 'OWNER_OCCUPIED';

        const twoWheelers = occupancyStatus === 'VACANT' ? 0 : (idx % 2) + 1;
        const fourWheelers = occupancyStatus === 'VACANT' ? 0 : unit >= 3 ? 1 : 0;
        const parkingSlots: string[] = [];
        if (twoWheelers > 0) parkingSlots.push(`TW-${wing}${floor}0${unit}`);
        if (fourWheelers > 0) parkingSlots.push(`FW-${wing}${floor}0${unit}`);

        const base = 150000; // ₹1,500
        const bhkCharge = bhkType === '1 BHK' ? 30000 : bhkType === '2 BHK' ? 50000 : 80000;
        const parkingCharge = twoWheelers * 10000 + fourWheelers * 50000;
        const monthlyMaintenancePaise = base + bhkCharge + parkingCharge;

        const mod = idx % 7;
        const maintenanceStatus: FlatResidentRecord['maintenanceStatus'] =
          mod === 0
            ? 'OVERDUE'
            : mod === 1
            ? 'PARTIALLY_PAID'
            : mod === 2
            ? 'DUE_SOON'
            : 'PAID';

        const outstandingPaise =
          maintenanceStatus === 'PAID'
            ? 0
            : maintenanceStatus === 'PARTIALLY_PAID'
            ? Math.round(monthlyMaintenancePaise / 2)
            : maintenanceStatus === 'OVERDUE'
            ? monthlyMaintenancePaise * 2 + 12500
            : monthlyMaintenancePaise;

        list.push({
          id: `flat-${flatNumber}`,
          wing,
          floor,
          flatNumber,
          bhkType,
          occupancyStatus,
          ownerName,
          ownerPhone: `+91 9820${String(100000 + idx * 713).slice(0, 6)}`,
          ownerEmail: `${ownerName.toLowerCase().replace(/\s+/g, '.')}@example.com`,
          tenantName:
            occupancyStatus === 'TENANT_OCCUPIED'
              ? SAMPLE_TENANTS[idx % SAMPLE_TENANTS.length]
              : undefined,
          tenantPhone:
            occupancyStatus === 'TENANT_OCCUPIED'
              ? `+91 9819${String(200000 + idx * 521).slice(0, 6)}`
              : undefined,
          authorizedOccupants:
            occupancyStatus === 'VACANT'
              ? []
              : occupancyStatus === 'TENANT_OCCUPIED'
              ? [SAMPLE_TENANTS[idx % SAMPLE_TENANTS.length], 'Family Member']
              : [ownerName, 'Spouse'],
          twoWheelers,
          fourWheelers,
          parkingSlots,
          monthlyMaintenancePaise,
          outstandingPaise,
          maintenanceStatus,
        });
        idx++;
      }
    }
  }
  return list;
})();

export const MAINTENANCE_BILLS: MaintenanceBill[] = [
  {
    id: 'bill-1',
    billNumber: 'BILL-2026-12-A101',
    flatId: 'flat-A-101',
    flatNumber: 'A-101',
    wing: 'A',
    residentName: 'Suresh Deshmukh',
    billingMonth: 'December 2026',
    issueDate: '01 Dec 2026',
    dueDate: '15 Dec 2026',
    items: [
      { label: 'Fixed Maintenance', amountPaise: 150000 },
      { label: '1 BHK Charge', amountPaise: 30000 },
      { label: 'Two-Wheeler Parking (1)', amountPaise: 10000 },
    ],
    currentChargePaise: 190000,
    previousDuesPaise: 190000,
    interestPaise: 12500,
    adjustmentsPaise: 0,
    totalPayablePaise: 392500,
    paidPaise: 0,
    status: 'OVERDUE',
  },
  {
    id: 'bill-2',
    billNumber: 'BILL-2026-12-A102',
    flatId: 'flat-A-102',
    flatNumber: 'A-102',
    wing: 'A',
    residentName: 'Meera Nair',
    billingMonth: 'December 2026',
    issueDate: '01 Dec 2026',
    dueDate: '15 Dec 2026',
    items: [
      { label: 'Fixed Maintenance', amountPaise: 150000 },
      { label: '2 BHK Charge', amountPaise: 50000 },
      { label: 'Two-Wheeler Parking (2)', amountPaise: 20000 },
    ],
    currentChargePaise: 220000,
    previousDuesPaise: 0,
    interestPaise: 0,
    adjustmentsPaise: 0,
    totalPayablePaise: 220000,
    paidPaise: 110000,
    status: 'PARTIALLY_PAID',
  },
  {
    id: 'bill-3',
    billNumber: 'BILL-2026-12-A103',
    flatId: 'flat-A-103',
    flatNumber: 'A-103',
    wing: 'A',
    residentName: 'Amitabh Joshi',
    billingMonth: 'December 2026',
    issueDate: '01 Dec 2026',
    dueDate: '15 Dec 2026',
    items: [
      { label: 'Fixed Maintenance', amountPaise: 150000 },
      { label: '2 BHK Charge', amountPaise: 50000 },
      { label: 'Four-Wheeler Parking (1)', amountPaise: 50000 },
    ],
    currentChargePaise: 250000,
    previousDuesPaise: 0,
    interestPaise: 0,
    adjustmentsPaise: 0,
    totalPayablePaise: 250000,
    paidPaise: 0,
    status: 'ISSUED',
  },
  {
    id: 'bill-4',
    billNumber: 'BILL-2026-12-B204',
    flatId: 'flat-B-204',
    flatNumber: 'B-204',
    wing: 'B',
    residentName: 'Priya Sharma',
    billingMonth: 'December 2026',
    issueDate: '01 Dec 2026',
    dueDate: '15 Dec 2026',
    items: [
      { label: 'Fixed Maintenance', amountPaise: 150000 },
      { label: '3 BHK Charge', amountPaise: 80000 },
      { label: 'Four-Wheeler Parking (1)', amountPaise: 50000 },
    ],
    currentChargePaise: 280000,
    previousDuesPaise: 0,
    interestPaise: 0,
    adjustmentsPaise: 0,
    totalPayablePaise: 280000,
    paidPaise: 280000,
    status: 'PAID',
  },
  {
    id: 'bill-5',
    billNumber: 'BILL-2026-12-C302',
    flatId: 'flat-C-302',
    flatNumber: 'C-302',
    wing: 'C',
    residentName: 'Vikram Patel',
    billingMonth: 'December 2026',
    issueDate: '01 Dec 2026',
    dueDate: '15 Dec 2026',
    items: [
      { label: 'Fixed Maintenance', amountPaise: 150000 },
      { label: '2 BHK Charge', amountPaise: 50000 },
      { label: 'Two-Wheeler Parking (1)', amountPaise: 10000 },
    ],
    currentChargePaise: 210000,
    previousDuesPaise: 0,
    interestPaise: 0,
    adjustmentsPaise: -20000,
    totalPayablePaise: 190000,
    paidPaise: 190000,
    status: 'PAID',
  },
  {
    id: 'bill-6',
    billNumber: 'BILL-2026-12-C501',
    flatId: 'flat-C-501',
    flatNumber: 'C-501',
    wing: 'C',
    residentName: 'Kavita Iyer',
    billingMonth: 'December 2026',
    issueDate: '01 Dec 2026',
    dueDate: '15 Dec 2026',
    items: [
      { label: 'Fixed Maintenance', amountPaise: 150000 },
      { label: '1 BHK Charge', amountPaise: 30000 },
    ],
    currentChargePaise: 180000,
    previousDuesPaise: 0,
    interestPaise: 0,
    adjustmentsPaise: 0,
    totalPayablePaise: 180000,
    paidPaise: 0,
    status: 'DRAFT',
  },
];

export const PAYMENT_SUBMISSIONS: PaymentSubmission[] = [
  {
    id: 'sub-1',
    submissionRef: 'SUB-9041',
    flatId: 'flat-A-103',
    flatNumber: 'A-103',
    wing: 'A',
    residentName: 'Amitabh Joshi',
    residentId: 'RES-103',
    billingMonth: 'December 2026',
    billNumber: 'BILL-2026-12-A103',
    amountPaise: 250000,
    method: 'UPI',
    paymentDate: '13 Dec 2026',
    submittedAt: '13 Dec 2026, 04:18 PM',
    transactionRef: 'UPI/434819204512',
    hasProof: true,
    proofLabel: 'gpay_receipt_a103.png',
    status: 'PENDING',
  },
  {
    id: 'sub-2',
    submissionRef: 'SUB-9042',
    flatId: 'flat-A-102',
    flatNumber: 'A-102',
    wing: 'A',
    residentName: 'Meera Nair',
    residentId: 'RES-102',
    billingMonth: 'December 2026',
    billNumber: 'BILL-2026-12-A102',
    amountPaise: 110000,
    method: 'BANK_TRANSFER',
    paymentDate: '12 Dec 2026',
    submittedAt: '12 Dec 2026, 11:05 AM',
    transactionRef: 'NEFT/HDFC9928174',
    hasProof: true,
    proofLabel: 'neft_advice_dec.pdf',
    status: 'PENDING',
  },
  {
    id: 'sub-3',
    submissionRef: 'SUB-9043',
    flatId: 'flat-B-401',
    flatNumber: 'B-401',
    wing: 'B',
    residentName: 'Rohan Malhotra',
    residentId: 'RES-241',
    billingMonth: 'December 2026',
    billNumber: 'BILL-2026-12-B401',
    amountPaise: 230000,
    method: 'CHEQUE',
    paymentDate: '11 Dec 2026',
    submittedAt: '11 Dec 2026, 06:30 PM',
    transactionRef: 'CHQ-558291 (ICICI)',
    hasProof: false,
    status: 'PENDING',
    chequeStatus: 'DEPOSITED',
  },
  {
    id: 'sub-4',
    submissionRef: 'SUB-9038',
    flatId: 'flat-B-204',
    flatNumber: 'B-204',
    wing: 'B',
    residentName: 'Priya Sharma',
    residentId: 'RES-204',
    billingMonth: 'December 2026',
    billNumber: 'BILL-2026-12-B204',
    amountPaise: 280000,
    method: 'UPI',
    paymentDate: '10 Dec 2026',
    submittedAt: '10 Dec 2026, 09:15 AM',
    transactionRef: 'UPI/434510293847',
    hasProof: true,
    proofLabel: 'phonepe_b204.jpg',
    status: 'APPROVED',
    verifiedBy: 'Rajesh Kulkarni',
    verifiedAt: '10 Dec 2026, 02:10 PM',
  },
  {
    id: 'sub-5',
    submissionRef: 'SUB-9035',
    flatId: 'flat-C-104',
    flatNumber: 'C-104',
    wing: 'C',
    residentName: 'Deepak Verma',
    residentId: 'RES-304',
    billingMonth: 'November 2026',
    billNumber: 'BILL-2026-11-C104',
    amountPaise: 280000,
    method: 'UPI',
    paymentDate: '05 Dec 2026',
    submittedAt: '05 Dec 2026, 07:45 PM',
    transactionRef: 'UPI/434001928374',
    hasProof: false,
    status: 'REJECTED',
    verifiedBy: 'Rajesh Kulkarni',
    verifiedAt: '06 Dec 2026, 10:00 AM',
    rejectionReason: 'Transaction reference not found in society bank statement.',
  },
];

export const FINANCIAL_TRANSACTIONS: FinancialTransaction[] = [
  {
    id: 'txn-1',
    receiptNumber: 'RCPT-2026-8812',
    flatNumber: 'B-204',
    wing: 'B',
    residentName: 'Priya Sharma',
    billingMonth: 'December 2026',
    amountPaise: 280000,
    method: 'UPI',
    reference: 'UPI/434510293847',
    date: '10 Dec 2026',
    status: 'APPROVED',
    verifiedBy: 'Rajesh Kulkarni',
  },
  {
    id: 'txn-2',
    receiptNumber: 'RCPT-2026-8811',
    flatNumber: 'C-302',
    wing: 'C',
    residentName: 'Vikram Patel',
    billingMonth: 'December 2026',
    amountPaise: 190000,
    method: 'CASH',
    reference: 'CASH-REG-118',
    date: '09 Dec 2026',
    status: 'APPROVED',
    verifiedBy: 'Rajesh Kulkarni',
    notes: 'Cash received at society office.',
  },
  {
    id: 'txn-3',
    flatNumber: 'A-103',
    wing: 'A',
    residentName: 'Amitabh Joshi',
    billingMonth: 'December 2026',
    amountPaise: 250000,
    method: 'UPI',
    reference: 'UPI/434819204512',
    date: '13 Dec 2026',
    status: 'PENDING',
    verifiedBy: 'Awaiting Verification',
  },
  {
    id: 'txn-4',
    flatNumber: 'C-104',
    wing: 'C',
    residentName: 'Deepak Verma',
    billingMonth: 'November 2026',
    amountPaise: 280000,
    method: 'UPI',
    reference: 'UPI/434001928374',
    date: '05 Dec 2026',
    status: 'REJECTED',
    verifiedBy: 'Rajesh Kulkarni',
    notes: 'UTR mismatch with bank statement.',
  },
  {
    id: 'txn-5',
    receiptNumber: 'RCPT-2026-8790',
    flatNumber: 'A-304',
    wing: 'A',
    residentName: 'Sunita Rao',
    billingMonth: 'November 2026',
    amountPaise: 280000,
    method: 'CHEQUE',
    reference: 'CHQ-441029',
    date: '28 Nov 2026',
    status: 'REVERSED',
    verifiedBy: 'Rajesh Kulkarni',
    notes: 'Cheque returned unpaid; reversal entry recorded.',
  },
];

export const OUTSTANDING_DUES: OutstandingDueRecord[] = [
  {
    flatId: 'flat-A-101',
    flatNumber: 'A-101',
    wing: 'A',
    floor: 1,
    residentName: 'Suresh Deshmukh',
    billingMonth: 'December 2026',
    previousDuesPaise: 190000,
    currentBillPaise: 190000,
    interestPaise: 12500,
    paidPaise: 0,
    totalPayablePaise: 392500,
    daysOverdue: 29,
    status: 'OVERDUE',
  },
  {
    flatId: 'flat-A-102',
    flatNumber: 'A-102',
    wing: 'A',
    floor: 1,
    residentName: 'Meera Nair',
    billingMonth: 'December 2026',
    previousDuesPaise: 0,
    currentBillPaise: 220000,
    interestPaise: 0,
    paidPaise: 110000,
    totalPayablePaise: 110000,
    daysOverdue: 0,
    status: 'PARTIALLY_PAID',
  },
  {
    flatId: 'flat-A-103',
    flatNumber: 'A-103',
    wing: 'A',
    floor: 1,
    residentName: 'Amitabh Joshi',
    billingMonth: 'December 2026',
    previousDuesPaise: 0,
    currentBillPaise: 250000,
    interestPaise: 0,
    paidPaise: 0,
    totalPayablePaise: 250000,
    daysOverdue: 0,
    status: 'DUE_SOON',
  },
  {
    flatId: 'flat-B-301',
    flatNumber: 'B-301',
    wing: 'B',
    floor: 3,
    residentName: 'Nikhil Gupta',
    billingMonth: 'December 2026',
    previousDuesPaise: 380000,
    currentBillPaise: 190000,
    interestPaise: 28000,
    paidPaise: 0,
    totalPayablePaise: 598000,
    daysOverdue: 45,
    status: 'OVERDUE',
  },
  {
    flatId: 'flat-B-204',
    flatNumber: 'B-204',
    wing: 'B',
    floor: 2,
    residentName: 'Priya Sharma',
    billingMonth: 'December 2026',
    previousDuesPaise: 0,
    currentBillPaise: 280000,
    interestPaise: 0,
    paidPaise: 280000,
    totalPayablePaise: 0,
    daysOverdue: 0,
    status: 'FULLY_PAID',
  },
];

export const EXPENSE_RECORDS: ExpenseRecord[] = [
  {
    id: 'exp-1',
    expenseCode: 'EXP-2026-041',
    category: 'Electricity',
    vendor: 'MSEDCL Common Meter',
    description: 'Common area, lift, and water pump electricity bill for Nov 2026',
    amountPaise: 2480000,
    expenseDate: '05 Dec 2026',
    paymentMethod: 'BANK_TRANSFER',
    hasDocument: true,
    status: 'APPROVED',
    createdBy: 'Rajesh Kulkarni',
  },
  {
    id: 'exp-2',
    expenseCode: 'EXP-2026-042',
    category: 'Security',
    vendor: 'ShieldGuard Security Services',
    description: 'Monthly security guard agency retainer (3 shifts)',
    amountPaise: 3200000,
    expenseDate: '07 Dec 2026',
    paymentMethod: 'CHEQUE',
    hasDocument: true,
    status: 'APPROVED',
    createdBy: 'Rajesh Kulkarni',
  },
  {
    id: 'exp-3',
    expenseCode: 'EXP-2026-043',
    category: 'Lift Maintenance',
    vendor: 'Kone Elevators India',
    description: 'Quarterly AMC servicing for Wing A & B elevators',
    amountPaise: 1450000,
    expenseDate: '11 Dec 2026',
    paymentMethod: 'BANK_TRANSFER',
    hasDocument: true,
    status: 'PENDING_APPROVAL',
    createdBy: 'Rajesh Kulkarni',
  },
  {
    id: 'exp-4',
    expenseCode: 'EXP-2026-044',
    category: 'Cleaning',
    vendor: 'Swachh Housekeeping Co.',
    description: 'Staircase & lobby cleaning supplies',
    amountPaise: 385000,
    expenseDate: '12 Dec 2026',
    paymentMethod: 'CASH',
    hasDocument: false,
    status: 'APPROVED',
    createdBy: 'Rajesh Kulkarni',
  },
];

export const DISCREPANCY_REQUESTS: DiscrepancyRequest[] = [
  {
    id: 'req-1',
    requestId: 'REQ-408',
    flatNumber: 'A-101',
    wing: 'A',
    residentName: 'Suresh Deshmukh',
    category: 'Incorrect interest calculation',
    submittedDate: '12 Dec 2026',
    relatedRef: 'BILL-2026-12-A101',
    description: 'Interest was charged for 29 days, but I paid ₹1,000 on 20 Nov via cash.',
    status: 'OPEN',
  },
  {
    id: 'req-2',
    requestId: 'REQ-407',
    flatNumber: 'B-202',
    wing: 'B',
    residentName: 'Anjali Kulkarni',
    category: 'Incorrect parking charge',
    submittedDate: '10 Dec 2026',
    relatedRef: 'BILL-2026-12-B202',
    description: 'We sold our second two-wheeler in October; please remove ₹100 parking fee.',
    status: 'UNDER_REVIEW',
    adminResponse: 'Checking vehicle exit register with security desk.',
  },
  {
    id: 'req-3',
    requestId: 'REQ-404',
    flatNumber: 'C-302',
    wing: 'C',
    residentName: 'Vikram Patel',
    category: 'Payment made but not reflected',
    submittedDate: '04 Dec 2026',
    relatedRef: 'RCPT-2026-8811',
    description: 'Cash payment receipt was not showing in my portal.',
    status: 'RESOLVED',
    adminResponse: 'Receipt RCPT-2026-8811 has been linked and verified.',
  },
];

export const ANNOUNCEMENTS: AnnouncementItem[] = [
  {
    id: 'ann-1',
    title: 'December 2026 Maintenance Bills Issued',
    message:
      'Monthly maintenance bills for December 2026 have been issued. Please complete payment on or before 15 Dec 2026 to avoid late interest.',
    publishedDate: '01 Dec 2026',
    scope: 'All Residents',
    status: 'PUBLISHED',
    author: 'Rajesh Kulkarni',
  },
  {
    id: 'ann-2',
    title: 'Wing B Overhead Tank Cleaning',
    message:
      'Water supply in Wing B will be paused between 11:00 AM and 02:00 PM on Sunday, 20 Dec 2026 for scheduled tank cleaning.',
    publishedDate: '10 Dec 2026',
    scope: 'Wing B',
    status: 'PUBLISHED',
    author: 'Rajesh Kulkarni',
  },
  {
    id: 'ann-3',
    title: 'Annual General Body Meeting Notice',
    message:
      'Draft notice for the Q4 financial review and annual maintenance budget discussion.',
    publishedDate: '14 Dec 2026',
    scope: 'Owners Only',
    status: 'DRAFT',
    author: 'Rajesh Kulkarni',
  },
];
