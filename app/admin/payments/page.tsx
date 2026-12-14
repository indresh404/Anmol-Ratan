'use client';

import { useState } from 'react';
import { AdminTabs } from '@/components/admin/AdminTabs';
import { PaymentVerificationClient } from '../payment-verification/PaymentVerificationClient';
import { OfflinePaymentsClient } from '../offline-payments/OfflinePaymentsClient';
import { FinancialHistoryClient } from '../financial-history/FinancialHistoryClient';

export default function ConsolidatedPaymentsPage() {
  const [tab, setTab] = useState('verify');

  return (
    <div>
      <AdminTabs
        activeTab={tab}
        onChange={setTab}
        tabs={[
          { id: 'verify', label: 'Verify Submissions' },
          { id: 'offline', label: 'Record Cash / Cheque' },
          { id: 'history', label: 'Payment History' },
        ]}
      />
      {tab === 'verify' && <PaymentVerificationClient />}
      {tab === 'offline' && <OfflinePaymentsClient />}
      {tab === 'history' && <FinancialHistoryClient />}
    </div>
  );
}
