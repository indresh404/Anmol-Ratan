'use client';

import { useState } from 'react';
import { AdminTabs } from '@/components/admin/AdminTabs';
import { DiscrepancyRequestsClient } from '../discrepancy-requests/DiscrepancyRequestsClient';
import { AnnouncementsClient } from '../announcements/AnnouncementsClient';

export default function RequestsAndNoticesPage() {
  const [tab, setTab] = useState('requests');

  return (
    <div>
      <AdminTabs
        activeTab={tab}
        onChange={setTab}
        tabs={[
          { id: 'requests', label: 'Resident Requests' },
          { id: 'notices', label: 'Society Notices' },
        ]}
      />
      {tab === 'requests' && <DiscrepancyRequestsClient />}
      {tab === 'notices' && <AnnouncementsClient />}
    </div>
  );
}
