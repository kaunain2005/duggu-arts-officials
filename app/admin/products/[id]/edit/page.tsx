import 'server-only';

import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { requireAdmin } from '@/lib/firebase/auth';
import AdminProductEditClient from './AdminProductEditClient';

export const instant = false;

export default async function AdminProductEditPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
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

  const { id } = await params;
  return <AdminProductEditClient productId={id} />;
}
