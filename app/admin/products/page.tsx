import 'server-only';

import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { requireAdmin } from '@/lib/firebase/auth';
import AdminProductsClient from './AdminProductsClient';

export const instant = false;

export default async function AdminProductsPage() {
  await connection();
  try {
    await requireAdmin();
  } catch (error) {
    if (error instanceof Error && error.message === 'UNAUTHENTICATED') {
      redirect('/login?redirect=%2Fadmin%2Fproducts');
    }
    if (error instanceof Error && error.message === 'FORBIDDEN') {
      redirect('/');
    }
    throw error;
  }

  return <AdminProductsClient />;
}
