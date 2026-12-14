'use client';

import { useState } from 'react';
import { AdminTabs } from '@/components/admin/AdminTabs';
import { ExpensesClient } from './ExpensesClient';
import { ReportsClient } from '../reports/ReportsClient';

export default function AdminExpensesPage() {
  const [tab, setTab] = useState('expenses');

  return (
    <div>
      <AdminTabs
        activeTab={tab}
        onChange={setTab}
        tabs={[
          { id: 'expenses', label: 'Society Expenses' },
          { id: 'reports', label: 'Financial Reports' },
        ]}
      />
      {tab === 'expenses' && <ExpensesClient />}
      {tab === 'reports' && <ReportsClient />}
    </div>
  );
}
