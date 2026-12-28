import AccountProfileClient from './AccountProfileClient';

// The customer layout waits for client-side Firebase auth before rendering page
// children, so this protected client page cannot be validated for instant nav.
export const instant = false;

export default function AccountProfilePage() {
  return <AccountProfileClient />;
}
