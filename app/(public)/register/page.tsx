'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/hooks/useAuth';
import { Mail, Lock, Eye, EyeOff, User, Phone, Loader2 } from 'lucide-react';

export default function RegisterPage() {
  const router = useRouter();
  const { register, error: authError, loading: authLoading } = useAuth();

  const [formData, setFormData] = useState({
    displayName: '',
    email: '',
    password: '',
    confirmPassword: '',
    phoneNumber: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (formData.password !== formData.confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    if (formData.password.length < 8) {
      setError('Password must be at least 8 characters');
      return;
    }

    setIsLoading(true);

    try {
      await register(
        formData.email,
        formData.password,
        formData.displayName,
        formData.phoneNumber || undefined
      );
      router.push('/login?registered=true');
      router.refresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Registration failed. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="bg-background flex min-h-[60vh] items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <Link href="/" className="mb-6 inline-block">
            <span className="text-primary text-2xl font-bold">Duggu Arts</span>
          </Link>
          <h1 className="text-foreground font-serif text-3xl font-semibold">Create your account</h1>
          <p className="text-muted-foreground mt-2">
            Join us and start shopping for handmade flowers
          </p>
        </div>

        <div className="bg-card border-border bg-card rounded-3xl border p-6 shadow-[var(--shadow-md)] sm:p-8">
          {(error || authError) && (
            <div className="bg-destructive/10 border-destructive/20 text-destructive mb-4 rounded-lg border p-3 text-sm">
              {error || authError}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="displayName"
                className="text-foreground mb-1 block text-sm font-medium"
              >
                Full Name
              </label>
              <div className="relative">
                <User className="text-muted-foreground absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2" />
                <input
                  id="displayName"
                  name="displayName"
                  type="text"
                  value={formData.displayName}
                  onChange={handleChange}
                  className="border-input bg-background focus:ring-ring w-full rounded-lg border py-2.5 pl-10 pr-4 focus:border-transparent focus:outline-none focus:ring-2"
                  placeholder="John Doe"
                  required
                  disabled={isLoading || authLoading}
                />
              </div>
            </div>

            <div>
              <label htmlFor="email" className="text-foreground mb-1 block text-sm font-medium">
                Email
              </label>
              <div className="relative">
                <Mail className="text-muted-foreground absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2" />
                <input
                  id="email"
                  name="email"
                  type="email"
                  value={formData.email}
                  onChange={handleChange}
                  className="border-input bg-background focus:ring-ring w-full rounded-lg border py-2.5 pl-10 pr-4 focus:border-transparent focus:outline-none focus:ring-2"
                  placeholder="you@example.com"
                  required
                  disabled={isLoading || authLoading}
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="phoneNumber"
                className="text-foreground mb-1 block text-sm font-medium"
              >
                Phone Number (optional)
              </label>
              <div className="relative">
                <Phone className="text-muted-foreground absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2" />
                <input
                  id="phoneNumber"
                  name="phoneNumber"
                  type="tel"
                  value={formData.phoneNumber}
                  onChange={handleChange}
                  className="border-input bg-background focus:ring-ring w-full rounded-lg border py-2.5 pl-10 pr-4 focus:border-transparent focus:outline-none focus:ring-2"
                  placeholder="+91 XXXXX XXXXX"
                  disabled={isLoading || authLoading}
                />
              </div>
            </div>

            <div>
              <label htmlFor="password" className="text-foreground mb-1 block text-sm font-medium">
                Password
              </label>
              <div className="relative">
                <Lock className="text-muted-foreground absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2" />
                <input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  value={formData.password}
                  onChange={handleChange}
                  className="border-input bg-background focus:ring-ring w-full rounded-lg border py-2.5 pl-10 pr-12 focus:border-transparent focus:outline-none focus:ring-2"
                  placeholder="••••••••"
                  required
                  disabled={isLoading || authLoading}
                  minLength={8}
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
                Confirm Password
              </label>
              <div className="relative">
                <Lock className="text-muted-foreground absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2" />
                <input
                  id="confirmPassword"
                  name="confirmPassword"
                  type={showPassword ? 'text' : 'password'}
                  value={formData.confirmPassword}
                  onChange={handleChange}
                  className="border-input bg-background focus:ring-ring w-full rounded-lg border py-2.5 pl-10 pr-4 focus:border-transparent focus:outline-none focus:ring-2"
                  placeholder="••••••••"
                  required
                  disabled={isLoading || authLoading}
                />
              </div>
            </div>

            <div className="flex items-start gap-2">
              <input
                type="checkbox"
                id="terms"
                required
                className="border-input text-primary focus:ring-primary mt-0.5 h-4 w-4 rounded"
              />
              <label htmlFor="terms" className="text-muted-foreground text-sm">
                I agree to the{' '}
                <Link href="/terms" className="text-primary hover:underline">
                  Terms of Service
                </Link>{' '}
                and{' '}
                <Link href="/privacy" className="text-primary hover:underline">
                  Privacy Policy
                </Link>
              </label>
            </div>

            <button
              type="submit"
              disabled={isLoading || authLoading}
              className="bg-primary text-primary-foreground hover:bg-primary/90 focus:ring-ring w-full rounded-lg py-2.5 font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isLoading || authLoading ? (
                <span className="flex items-center justify-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Creating account...
                </span>
              ) : (
                'Create account'
              )}
            </button>
          </form>

          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center">
              <span className="border-border w-full border-t" />
            </div>
            <div className="relative flex justify-center text-sm">
              <span className="bg-card text-muted-foreground px-2">Or continue with</span>
            </div>
          </div>

          <button
            onClick={() => {}}
            disabled
            className="border-input bg-background hover:bg-muted focus:ring-ring flex w-full items-center justify-center gap-2 rounded-lg border py-2.5 font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <svg className="h-5 w-5" viewBox="0 0 24 24">
              <path
                fill="currentColor"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="currentColor"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="currentColor"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
              />
              <path
                fill="currentColor"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              />
            </svg>
            Continue with Google
          </button>
        </div>

        <p className="text-muted-foreground mt-6 text-center text-sm">
          Already have an account?{' '}
          <Link href="/login" className="text-primary font-medium hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
