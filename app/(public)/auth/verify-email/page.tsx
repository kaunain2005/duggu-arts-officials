'use client';

import { Suspense, useCallback, useState, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Mail, Loader2, CheckCircle, AlertCircle, RotateCcw } from 'lucide-react';
import { initializeApp, getApps } from 'firebase/app';
import { getAuth, applyActionCode } from 'firebase/auth';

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

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const oobCode = searchParams.get('oobCode');
  const link = searchParams.get('link');

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [codeValid, setCodeValid] = useState(false);
  const [verified, setVerified] = useState(false);

  useEffect(() => {
    const code =
      oobCode || (link ? new URLSearchParams(new URL(link).search).get('oobCode') : null);
    if (!code) {
      setError('Invalid or missing verification code');
      setCodeValid(false);
    } else {
      setCodeValid(true);
    }
  }, [oobCode, link]);

  const handleVerify = useCallback(async () => {
    const code =
      oobCode || (link ? new URLSearchParams(new URL(link).search).get('oobCode') : null);
    if (!code) return;

    setIsLoading(true);
    setError(null);

    try {
      await applyActionCode(auth, code);
      setSuccess(true);
      setVerified(true);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to verify email. The link may have expired or already been used.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [link, oobCode]);

  useEffect(() => {
    if (codeValid && !success && !verified && !isLoading) {
      handleVerify();
    }
  }, [codeValid, success, verified, isLoading, handleVerify]);

  if (!codeValid) {
    return (
      <div className="auth-surface bg-background flex min-h-[60vh] items-center justify-center px-4 py-12">
        <div className="w-full max-w-md text-center">
          <div className="auth-card bg-card border-border rounded-[28px] border p-6 shadow-sm">
            <AlertCircle className="text-destructive mx-auto mb-4 h-12 w-12" />
            <h1 className="text-foreground mb-2 text-2xl font-bold">Invalid verification link</h1>
            <p className="text-muted-foreground mb-6">
              This email verification link is invalid or has expired.
            </p>
            <Link href="/login" className="text-primary font-medium hover:underline">
              Sign in
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-surface bg-background flex min-h-[60vh] items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <Link href="/" className="mb-6 inline-block">
            <span className="text-primary text-2xl font-bold">Duggu Arts</span>
          </Link>
          {success || verified ? (
            <>
              <CheckCircle className="text-accent-foreground mx-auto mb-4 h-12 w-12" />
              <h1 className="text-foreground text-3xl font-bold">Email verified!</h1>
              <p className="text-muted-foreground mt-2">
                Your email has been successfully verified
              </p>
            </>
          ) : isLoading ? (
            <>
              <Loader2 className="text-primary mx-auto mb-4 h-12 w-12 animate-spin" />
              <h1 className="text-foreground text-3xl font-bold">Verifying your email</h1>
              <p className="text-muted-foreground mt-2">Please wait...</p>
            </>
          ) : (
            <>
              <Mail className="text-destructive mx-auto mb-4 h-12 w-12" />
              <h1 className="text-foreground text-3xl font-bold">Verification failed</h1>
              <p className="text-muted-foreground mt-2">Unable to verify your email</p>
            </>
          )}
        </div>

        <div className="auth-card bg-card border-border rounded-[28px] border p-6 shadow-sm">
          {error && !success && !verified && (
            <div className="bg-destructive/10 border-destructive/20 text-destructive mb-4 flex items-center gap-2 rounded-lg border p-3 text-sm">
              <AlertCircle className="h-4 w-4 flex-shrink-0" />
              {error}
            </div>
          )}

          {(success || verified) && (
            <div className="text-center">
              <p className="text-muted-foreground mb-4 text-sm">
                Your email has been successfully verified. You can now sign in to your account.
              </p>
              <Link
                href="/login?verified=true"
                className="bg-primary text-primary-foreground hover:bg-primary/90 focus:ring-ring inline-flex w-full items-center justify-center gap-2 rounded-lg py-2.5 font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2"
              >
                Sign in
              </Link>
            </div>
          )}

          {!success && !verified && !isLoading && (
            <div className="space-y-4">
              <p className="text-muted-foreground text-center">
                The verification link appears to be invalid or expired.
              </p>
              <button
                onClick={handleVerify}
                className="border-input bg-background hover:bg-muted focus:ring-ring flex w-full items-center justify-center gap-2 rounded-lg border py-2.5 font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2"
              >
                <RotateCcw className="h-4 w-4" />
                Try again
              </button>
              <Link
                href="/login"
                className="text-primary mt-4 block text-center font-medium hover:underline"
              >
                Back to sign in
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={
        <div className="bg-background flex min-h-screen items-center justify-center px-4 py-12">
          <Loader2
            className="text-primary h-10 w-10 animate-spin"
            aria-label="Loading verification"
          />
        </div>
      }
    >
      <VerifyEmailContent />
    </Suspense>
  );
}
