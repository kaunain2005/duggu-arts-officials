import AccountOrdersClient from './AccountOrdersClient';

// CustomerContent waits for Firebase auth before rendering protected children.
export const instant = false;

export default function AccountOrdersPage() {
  return <AccountOrdersClient />;
}
