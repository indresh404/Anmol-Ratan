import { redirect } from 'next/navigation';
import { getSuperAdminSession } from '@/lib/super-admin/auth';

export const instant = false;

export default async function SuperAdminIndexPage() {
  const session = await getSuperAdminSession();
  if (!session) {
    redirect('/super-admin/login');
  }
  redirect('/super-admin/dashboard');
}
