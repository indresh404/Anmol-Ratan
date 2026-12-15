import { redirect } from 'next/navigation';
import { getSuperAdminSession } from '@/lib/super-admin/auth';
import { RoomsClient } from './RoomsClient';

export const instant = false;

export default async function SuperAdminRoomsPage() {
  const session = await getSuperAdminSession();
  if (!session) redirect('/super-admin/login');
  return <RoomsClient />;
}
