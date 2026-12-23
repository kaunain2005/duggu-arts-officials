import 'server-only';

import { redirect } from 'next/navigation';
import { requireAdmin } from '@/lib/firebase/auth';
import AdminProductCreateClient from './AdminProductCreateClient';

export const instant = false;

export default async function AdminProductCreatePage() {
  try {
    await requireAdmin();
  } catch (error) {
    if (error instanceof Error && error.message === 'UNAUTHENTICATED') {
      redirect('/login?redirect=%2Fadmin%2Fproducts%2Fnew');
    }
    if (error instanceof Error && error.message === 'FORBIDDEN') {
      redirect('/');
    }
    throw error;
  }

  return <AdminProductCreateClient />;
}
