import 'server-only';
import { redirect } from 'next/navigation';
import { requireAdmin } from '@/lib/firebase/auth';
import AdminOrdersClient from './AdminOrdersClient';
export const instant = false;
export default async function AdminOrdersPage() {
  try { await requireAdmin(); }
  catch (error) {
    if (error instanceof Error && error.message === 'UNAUTHENTICATED') redirect('/login?redirect=%2Fadmin%2Forders');
    if (error instanceof Error && error.message === 'FORBIDDEN') redirect('/');
    throw error;
  }
  return <AdminOrdersClient />;
}
