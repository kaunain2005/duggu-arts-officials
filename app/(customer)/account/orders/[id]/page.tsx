import AccountOrderDetailClient from './AccountOrderDetailClient';

// CustomerContent waits for Firebase auth before rendering protected children.
export const instant = false;

export default function AccountOrderDetailPage() {
  return <AccountOrderDetailClient />;
}
