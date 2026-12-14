'use client';

import { useState } from 'react';
import { AdminTabs } from '@/components/admin/AdminTabs';
import { BillingClient } from './BillingClient';
import { OutstandingDuesClient } from '../outstanding-dues/OutstandingDuesClient';

export default function AdminBillingPage() {
  const [tab, setTab] = useState('bills');

  return (
    <div>
      <AdminTabs
        activeTab={tab}
        onChange={setTab}
        tabs={[
          { id: 'bills', label: 'Monthly Bills' },
          { id: 'dues', label: 'Unpaid & Overdue Dues' },
        ]}
      />
      {tab === 'bills' && <BillingClient />}
      {tab === 'dues' && <OutstandingDuesClient />}
    </div>
  );
}
