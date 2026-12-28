'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Image from 'next/image';
import { Check, KeyRound, LoaderCircle, Mail, Phone, UserRound } from 'lucide-react';
import { updateProfile as saveProfile } from '@/actions/auth';
import { useAuth } from '@/hooks/useAuth';

export default function AccountProfilePage() {
  const { user, profile, refreshProfile, changePassword, addPasswordLogin } = useAuth();
  const [displayName, setDisplayName] = useState(profile?.displayName ?? user?.displayName ?? '');
  const [phoneNumber, setPhoneNumber] = useState(profile?.phoneNumber ?? user?.phoneNumber ?? '');
  const [photoURL, setPhotoURL] = useState(profile?.photoURL || user?.photoURL || '');
  const [photoFailed, setPhotoFailed] = useState(false);
  const [passwordEnabled, setPasswordEnabled] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [profileNotice, setProfileNotice] = useState('');
  const [profileError, setProfileError] = useState('');
  const [passwordNotice, setPasswordNotice] = useState('');
  const [passwordError, setPasswordError] = useState('');

  useEffect(() => {
    setDisplayName(profile?.displayName ?? user?.displayName ?? '');
    setPhoneNumber(profile?.phoneNumber ?? user?.phoneNumber ?? '');
    setPhotoURL(profile?.photoURL || user?.photoURL || '');
    setPhotoFailed(false);
    setPasswordEnabled(
      user?.providerData.some((provider) => provider.providerId === 'password') ?? false
    );
  }, [profile?.displayName, profile?.phoneNumber, profile?.photoURL, user]);

  async function submitProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingProfile(true);
    setProfileNotice('');
    setProfileError('');
    try {
      const formData = new FormData();
      formData.set('displayName', displayName.trim());
      if (phoneNumber.trim()) formData.set('phoneNumber', phoneNumber.trim());
      if (photoURL.trim()) formData.set('photoURL', photoURL.trim());
      const result = await saveProfile(formData);
      if (result.error) throw new Error(result.error);
      await refreshProfile();
      setProfileNotice('Your profile details have been saved.');
    } catch (cause) {
      setProfileError(cause instanceof Error ? cause.message : 'Could not save your profile.');
    } finally {
      setSavingProfile(false);
    }
  }

  async function submitPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setSavingPassword(true);
    setPasswordNotice('');
    setPasswordError('');
    const formData = new FormData(event.currentTarget);
    const currentPassword = String(formData.get('currentPassword') ?? '');
    const newPassword = String(formData.get('newPassword') ?? '');
    const confirmPassword = String(formData.get('confirmPassword') ?? '');

    try {
      if (newPassword.length < 8) throw new Error('Choose a password with at least 8 characters.');
      if (newPassword !== confirmPassword) throw new Error('The new passwords do not match.');
      if (passwordEnabled) {
        if (!currentPassword)
          throw new Error('Enter your current password to confirm this change.');
        await changePassword(currentPassword, newPassword);
        setPasswordNotice('Your password has been changed.');
      } else {
        await addPasswordLogin(newPassword);
        setPasswordEnabled(true);
        setPasswordNotice('Password sign-in is now linked to your account.');
      }
      form.reset();
    } catch (cause) {
      setPasswordError(cause instanceof Error ? cause.message : 'Could not update your password.');
    } finally {
      setSavingPassword(false);
    }
  }

  return (
    <section className="mx-auto max-w-3xl space-y-6">
      <header className="border-border bg-secondary rounded-3xl border p-6 sm:p-8">
        <p className="text-primary text-xs font-bold uppercase tracking-[0.18em]">Your details</p>
        <h1 className="text-foreground mt-2 font-serif text-3xl font-medium">Profile</h1>
        <p className="text-muted-foreground mt-2 text-sm">
          Manage your personal details and sign-in password.
        </p>
      </header>

      <form
        onSubmit={submitProfile}
        className="border-border bg-card space-y-5 rounded-3xl border p-6 shadow-sm sm:p-8"
      >
        <div>
          <h2 className="text-foreground font-serif text-xl">Personal information</h2>
          <p className="text-muted-foreground mt-1 text-sm">
            Your email is managed by your sign-in provider.
          </p>
        </div>
        <div className="border-border bg-background flex items-center gap-3 rounded-2xl border p-3">
          <div className="bg-secondary text-primary flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full font-semibold">
            {photoURL && !photoFailed ? (
              <Image
                key={photoURL}
                src={photoURL}
                alt={`${displayName || 'Your'} profile`}
                width={56}
                height={56}
                unoptimized
                className="h-full w-full object-cover"
                referrerPolicy="no-referrer"
                onError={() => setPhotoFailed(true)}
              />
            ) : (
              (displayName || user?.email || 'U').slice(0, 1).toUpperCase()
            )}
          </div>
          <div className="min-w-0">
            <p className="text-foreground text-sm font-semibold">Profile picture</p>
            <p className="text-muted-foreground text-xs">
              Use your Google profile photo or add a public image URL below.
            </p>
          </div>
        </div>
        {profileNotice && (
          <p
            role="status"
            className="bg-accent text-accent-foreground flex items-center gap-2 rounded-xl p-3 text-sm"
          >
            <Check className="h-4 w-4" />
            {profileNotice}
          </p>
        )}
        {profileError && (
          <p role="alert" className="bg-destructive/10 text-destructive rounded-xl p-3 text-sm">
            {profileError}
          </p>
        )}
        <label className="block">
          <span className="text-foreground mb-1.5 block text-sm font-semibold">Full name</span>
          <span className="relative block">
            <UserRound className="text-muted-foreground absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2" />
            <input
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              required
              maxLength={120}
              autoComplete="name"
              className="border-input bg-background text-foreground focus:border-ring focus:ring-ring/20 h-12 w-full rounded-xl border pl-10 pr-3 text-sm outline-none focus:ring-2"
            />
          </span>
        </label>
        <label className="block">
          <span className="text-foreground mb-1.5 block text-sm font-semibold">Phone number</span>
          <span className="relative block">
            <Phone className="text-muted-foreground absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2" />
            <input
              type="tel"
              value={phoneNumber}
              onChange={(event) => setPhoneNumber(event.target.value)}
              pattern="\+?[1-9][0-9]{7,14}"
              title="Enter a valid number with an optional leading + and country code."
              autoComplete="tel"
              placeholder="+919876543210"
              className="border-input bg-background text-foreground focus:border-ring focus:ring-ring/20 h-12 w-full rounded-xl border pl-10 pr-3 text-sm outline-none focus:ring-2"
            />
          </span>
        </label>
        <label className="block">
          <span className="text-foreground mb-1.5 block text-sm font-semibold">
            Profile picture URL
          </span>
          <input
            type="url"
            value={photoURL}
            onChange={(event) => {
              setPhotoURL(event.target.value);
              setPhotoFailed(false);
            }}
            placeholder="https://example.com/your-photo.jpg"
            autoComplete="url"
            className="border-input bg-background text-foreground focus:border-ring focus:ring-ring/20 h-12 w-full rounded-xl border px-3 text-sm outline-none focus:ring-2"
          />
          <span className="text-muted-foreground mt-1 block text-xs">
            Leave this as your Google photo, or paste a publicly accessible image URL.
          </span>
        </label>
        <div>
          <span className="text-foreground mb-1.5 block text-sm font-semibold">Email address</span>
          <p className="border-border bg-muted text-muted-foreground flex min-h-12 items-center gap-2 rounded-xl border px-3 text-sm">
            <Mail className="h-4 w-4 shrink-0" />
            {profile?.email || user?.email || 'No email on this account'}
          </p>
        </div>
        <button
          type="submit"
          disabled={savingProfile || !displayName.trim()}
          className="bg-primary text-primary-foreground inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold transition hover:brightness-95 disabled:opacity-60"
        >
          {savingProfile && <LoaderCircle className="h-4 w-4 animate-spin" />}
          {savingProfile ? 'Saving…' : 'Save details'}
        </button>
      </form>

      <form
        onSubmit={submitPassword}
        className="border-border bg-card space-y-5 rounded-3xl border p-6 shadow-sm sm:p-8"
      >
        <div className="flex items-start gap-3">
          <span className="bg-secondary text-primary flex h-10 w-10 shrink-0 items-center justify-center rounded-xl">
            <KeyRound className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-foreground font-serif text-xl">
              {passwordEnabled ? 'Change password' : 'Add a password'}
            </h2>
            <p className="text-muted-foreground mt-1 text-sm leading-6">
              {passwordEnabled
                ? 'Confirm your current password before choosing a new one.'
                : 'You signed in with Google. Reconfirm with Google to add password sign-in to this account.'}
            </p>
          </div>
        </div>
        {passwordNotice && (
          <p
            role="status"
            className="bg-accent text-accent-foreground flex items-center gap-2 rounded-xl p-3 text-sm"
          >
            <Check className="h-4 w-4" />
            {passwordNotice}
          </p>
        )}
        {passwordError && (
          <p role="alert" className="bg-destructive/10 text-destructive rounded-xl p-3 text-sm">
            {passwordError}
          </p>
        )}
        {passwordEnabled && (
          <label className="block">
            <span className="text-foreground mb-1.5 block text-sm font-semibold">
              Current password
            </span>
            <input
              type="password"
              name="currentPassword"
              required
              autoComplete="current-password"
              className="border-input bg-background text-foreground focus:border-ring focus:ring-ring/20 h-12 w-full rounded-xl border px-3 text-sm outline-none focus:ring-2"
            />
          </label>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="text-foreground mb-1.5 block text-sm font-semibold">New password</span>
            <input
              type="password"
              name="newPassword"
              required
              minLength={8}
              autoComplete="new-password"
              className="border-input bg-background text-foreground focus:border-ring focus:ring-ring/20 h-12 w-full rounded-xl border px-3 text-sm outline-none focus:ring-2"
            />
          </label>
          <label className="block">
            <span className="text-foreground mb-1.5 block text-sm font-semibold">
              Confirm new password
            </span>
            <input
              type="password"
              name="confirmPassword"
              required
              minLength={8}
              autoComplete="new-password"
              className="border-input bg-background text-foreground focus:border-ring focus:ring-ring/20 h-12 w-full rounded-xl border px-3 text-sm outline-none focus:ring-2"
            />
          </label>
        </div>
        <p className="text-muted-foreground text-xs leading-5">
          Passwords are handled by Firebase Authentication and stored as one-way password hashes.
          They are not saved in your profile or Firestore.
        </p>
        <button
          type="submit"
          disabled={savingPassword}
          className="bg-primary text-primary-foreground inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold transition hover:brightness-95 disabled:opacity-60"
        >
          {savingPassword && <LoaderCircle className="h-4 w-4 animate-spin" />}
          {savingPassword ? 'Updating…' : passwordEnabled ? 'Change password' : 'Set password'}
        </button>
      </form>
    </section>
  );
}
