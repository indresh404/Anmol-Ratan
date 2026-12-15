import { redirect } from 'next/navigation';
import { getSuperAdminSession } from '@/lib/super-admin/auth';
import { InvitationsClient } from './InvitationsClient';

export const instant = false;

export default async function SuperAdminInvitationsPage() {
  const session = await getSuperAdminSession();
  if (!session) redirect('/super-admin/login');
  return <InvitationsClient viewerId={session.userId} viewerEmail={session.email} />;
}
