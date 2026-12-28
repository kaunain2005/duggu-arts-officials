'use client';

import { Suspense, useState, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Lock, Eye, EyeOff, Loader2, CheckCircle, AlertCircle } from 'lucide-react';
import { initializeApp, getApps } from 'firebase/app';
import { getAuth, confirmPasswordReset } from 'firebase/auth';

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
};

const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];
const auth = getAuth(app);

function ResetPasswordContent() {
  const searchParams = useSearchParams();
  const oobCode = searchParams.get('oobCode');

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [codeValid, setCodeValid] = useState(false);

  useEffect(() => {
    if (!oobCode) {
      setError('Invalid or missing reset code');
      setCodeValid(false);
    } else {
      setCodeValid(true);
    }
  }, [oobCode]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!oobCode) {
      setError('Reset code is missing');
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    if (password.length < 8) {
      setError('Password must be at least 8 characters');
      return;
    }

    setIsLoading(true);

    try {
      await confirmPasswordReset(auth, oobCode, password);
      setSuccess(true);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Failed to reset password. The link may have expired.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  if (!codeValid && !success) {
    return (
      <div className="bg-background flex min-h-[60vh] items-center justify-center px-4 py-12">
        <div className="w-full max-w-md text-center">
          <div className="bg-card border-border bg-card rounded-3xl border p-6 shadow-[var(--shadow-md)] sm:p-8">
            <AlertCircle className="text-destructive mx-auto mb-4 h-12 w-12" />
            <h1 className="text-foreground mb-2 text-2xl font-bold">Invalid reset link</h1>
            <p className="text-muted-foreground mb-6">
              This password reset link is invalid or has expired.
            </p>
            <Link href="/forgot-password" className="text-primary font-medium hover:underline">
              Request a new reset link
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-background flex min-h-[60vh] items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <Link href="/" className="mb-6 inline-block">
            <span className="text-primary text-2xl font-bold">Duggu Arts</span>
          </Link>
          {success ? (
            <>
              <CheckCircle className="text-accent-foreground mx-auto mb-4 h-12 w-12" />
              <h1 className="text-foreground font-serif text-3xl font-semibold">
                Password reset successful
              </h1>
              <p className="text-muted-foreground mt-2">Your password has been updated</p>
            </>
          ) : (
            <>
              <Lock className="text-primary mx-auto mb-4 h-12 w-12" />
              <h1 className="text-foreground font-serif text-3xl font-semibold">
                Reset your password
              </h1>
              <p className="text-muted-foreground mt-2">Enter your new password below</p>
            </>
          )}
        </div>

        <div className="bg-card border-border bg-card rounded-3xl border p-6 shadow-[var(--shadow-md)] sm:p-8">
          {error && !success && (
            <div className="bg-destructive/10 border-destructive/20 text-destructive mb-4 flex items-center gap-2 rounded-lg border p-3 text-sm">
              <AlertCircle className="h-4 w-4 flex-shrink-0" />
              {error}
            </div>
          )}

          {!success && (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="password"
                  className="text-foreground mb-1 block text-sm font-medium"
                >
                  New Password
                </label>
                <div className="relative">
                  <Lock className="text-muted-foreground absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2" />
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="border-input bg-background focus:ring-ring w-full rounded-lg border py-2.5 pl-10 pr-12 focus:border-transparent focus:outline-none focus:ring-2"
                    placeholder="••••••••"
                    required
                    disabled={isLoading}
                    minLength={8}
                    autoComplete="new-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="text-muted-foreground hover:text-foreground absolute right-3 top-1/2 -translate-y-1/2"
                  >
                    {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="confirmPassword"
                  className="text-foreground mb-1 block text-sm font-medium"
                >
                  Confirm New Password
                </label>
                <div className="relative">
                  <Lock className="text-muted-foreground absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2" />
                  <input
                    id="confirmPassword"
                    type={showPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="border-input bg-background focus:ring-ring w-full rounded-lg border py-2.5 pl-10 pr-4 focus:border-transparent focus:outline-none focus:ring-2"
                    placeholder="••••••••"
                    required
                    disabled={isLoading}
                    autoComplete="new-password"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="bg-primary text-primary-foreground hover:bg-primary/90 focus:ring-ring w-full rounded-lg py-2.5 font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isLoading ? (
                  <span className="flex items-center justify-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Resetting...
                  </span>
                ) : (
                  'Reset password'
                )}
              </button>
            </form>
          )}

          {success && (
            <div className="text-center">
              <p className="text-muted-foreground mb-4 text-sm">
                Your password has been successfully reset.
              </p>
              <Link
                href="/login"
                className="text-primary inline-flex items-center gap-2 font-medium hover:underline"
              >
                Sign in with your new password
              </Link>
            </div>
          )}

          {!success && (
            <div className="mt-6 text-center">
              <Link href="/login" className="text-primary font-medium hover:underline">
                ← Back to sign in
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="bg-background flex min-h-[60vh] items-center justify-center px-4 py-12">
          <Loader2
            className="text-primary h-10 w-10 animate-spin"
            aria-label="Loading password reset"
          />
        </div>
      }
    >
      <ResetPasswordContent />
    </Suspense>
  );
}
