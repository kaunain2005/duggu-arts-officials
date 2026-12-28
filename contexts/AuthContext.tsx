'use client';

import {
  createContext,
  useContext,
  useEffect,
  useState,
  ReactNode,
  useCallback,
  useRef,
} from 'react';
import { getFirebaseApp, getFirebaseAuth, getInitializationError } from '@/lib/firebase/client';
import {
  onIdTokenChanged,
  User as FirebaseUser,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
  sendEmailVerification,
  GoogleAuthProvider,
  signInWithPopup,
  linkWithPopup,
  linkWithCredential,
  updateProfile,
  updatePassword,
  EmailAuthProvider,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
} from 'firebase/auth';

interface UserProfile {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  phoneNumber: string | null;
  emailVerified: boolean;
  providers: string[];
  isAdmin: boolean;
  role: string;
  permissions: string[];
}

function createFallbackProfile(firebaseUser: FirebaseUser): UserProfile {
  return {
    uid: firebaseUser.uid,
    email: firebaseUser.email,
    displayName: firebaseUser.displayName,
    photoURL: firebaseUser.photoURL,
    phoneNumber: firebaseUser.phoneNumber,
    emailVerified: firebaseUser.emailVerified,
    providers: firebaseUser.providerData.map((p) => p.providerId),
    isAdmin: false,
    role: 'customer',
    permissions: [
      'orders:read:own',
      'orders:create',
      'cart:read',
      'cart:write',
      'wishlist:read',
      'wishlist:write',
      'reviews:create',
      'custom-requests:create',
      'profile:read',
      'profile:write',
      'addresses:read',
      'addresses:write',
    ],
  };
}

interface AuthContextType {
  user: FirebaseUser | null;
  profile: UserProfile | null;
  loading: boolean;
  initializing: boolean;
  error: string | null;
  configError: string | null;
  login: (email: string, password: string) => Promise<void>;
  register: (
    email: string,
    password: string,
    displayName: string,
    phoneNumber?: string
  ) => Promise<void>;
  logout: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  sendVerificationEmail: () => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  linkGoogleAccount: () => Promise<void>;
  updateProfile: (data: { displayName?: string; photoURL?: string }) => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  addPasswordLogin: (newPassword: string) => Promise<void>;
  clearError: () => void;
  refreshProfile: () => Promise<void>;
  waitForSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [initializing, setInitializing] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [configError, setConfigError] = useState<string | null>(null);
  const [firebaseReady, setFirebaseReady] = useState(false);

  // Refs to track current state without causing re-renders
  const currentUidRef = useRef<string | null>(null);
  const isMountedRef = useRef(true);
  const sessionTokenRef = useRef<string | null>(null);
  const sessionReadyRef = useRef(false);
  const sessionPromiseRef = useRef<Promise<boolean> | null>(null);

  const fetchProfile = useCallback(async (uid: string, firebaseUser?: FirebaseUser) => {
    if (!isMountedRef.current) return;

    try {
      const response = await fetch(`/api/auth/profile?uid=${uid}`);
      if (response.ok) {
        const data = await response.json();
        if (data.profile) {
          if (isMountedRef.current) {
            setProfile(data.profile);
          }
          return data.profile;
        } else {
          console.warn('Profile API returned success but no profile data:', data);
        }
      } else {
        console.warn('Profile API returned non-ok status:', response.status);
      }
    } catch (err) {
      console.error('Failed to fetch profile:', err);
    }

    // API failed or returned no profile - use fallback if we have firebaseUser
    if (firebaseUser && isMountedRef.current) {
      setProfile(createFallbackProfile(firebaseUser));
      return createFallbackProfile(firebaseUser);
    }

    return null;
  }, []);

  const createSession = useCallback(async (idToken: string) => {
    if (!isMountedRef.current) return false;

    try {
      const response = await fetch('/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      });

      if (response.ok) {
        sessionReadyRef.current = true;
        console.log('[AuthContext] Session created successfully');
        return true;
      } else {
        console.error('[AuthContext] Session creation failed:', await response.text());
      }
    } catch (err) {
      console.error('Failed to create session:', err);
    }
    return false;
  }, []);

  const ensureSession = useCallback(
    async (firebaseUser: FirebaseUser) => {
      const idToken = await firebaseUser.getIdToken();
      if (sessionReadyRef.current && idToken === sessionTokenRef.current) return true;
      if (sessionPromiseRef.current) return sessionPromiseRef.current;

      sessionTokenRef.current = idToken;
      const sessionPromise = createSession(idToken);
      sessionPromiseRef.current = sessionPromise;
      const created = await sessionPromise;
      if (!created) {
        sessionReadyRef.current = false;
        sessionTokenRef.current = null;
      }
      if (sessionPromiseRef.current === sessionPromise) sessionPromiseRef.current = null;
      return created;
    },
    [createSession]
  );

  // Single Firebase auth listener - registered once on mount
  useEffect(() => {
    // React Strict Mode re-runs effects in development. Restore the mounted
    // flag before registering the listener so its callback isn't ignored.
    isMountedRef.current = true;

    // Check for Firebase initialization errors
    const initError = getInitializationError();
    if (initError) {
      setConfigError(initError.message);
      setLoading(false);
      setInitializing(false);
      return;
    }

    // Validate Firebase config
    if (!getFirebaseApp()) {
      setConfigError('Firebase not initialized. Check your environment variables.');
      setLoading(false);
      setInitializing(false);
      return;
    }

    try {
      const auth = getFirebaseAuth();
      setFirebaseReady(true);

      let isFirstAuthState = true;

      const unsubscribe = onIdTokenChanged(auth, async (firebaseUser) => {
        if (!isMountedRef.current) return;

        console.log(
          '[AuthContext] Auth state changed:',
          firebaseUser?.uid ?? 'null',
          'isFirst:',
          isFirstAuthState
        );

        setUser(firebaseUser);

        // Loading is complete once we know the auth state (user or null)
        if (isFirstAuthState) {
          isFirstAuthState = false;
          setInitializing(false);
        }
        setLoading(false);

        if (firebaseUser) {
          const uid = firebaseUser.uid;

          // Fetch profile only when UID changes (non-blocking)
          if (uid !== currentUidRef.current) {
            currentUidRef.current = uid;
            // Fire and forget - don't block loading state
            fetchProfile(uid, firebaseUser).catch((err) => {
              console.error('Profile fetch failed:', err);
            });
          }

          // Create session with ID token (non-blocking)
          try {
            await ensureSession(firebaseUser);
          } catch (err) {
            console.error('Failed to get ID token:', err);
          }
        } else {
          // User signed out
          if (!isFirstAuthState) {
            console.log('[AuthContext] User signed out, clearing session');
            setProfile(null);
            currentUidRef.current = null;
            sessionTokenRef.current = null;
            sessionReadyRef.current = false;
            sessionPromiseRef.current = null;
            try {
              await fetch('/api/auth/session', { method: 'DELETE' });
            } catch (err) {
              console.error('Failed to clear session:', err);
            }
          } else {
            console.log(
              '[AuthContext] Initial auth state check - user is null, not clearing session'
            );
          }
        }
      });

      return () => {
        isMountedRef.current = false;
        unsubscribe();
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Firebase initialization failed';
      setConfigError(message);
      setLoading(false);
      setInitializing(false);
    }
  }, [fetchProfile, ensureSession]); // Stable dependencies only - no profile, no loading

  const waitForSession = useCallback(async () => {
    const currentUser = getFirebaseAuth().currentUser;
    if (!currentUser) throw new Error('Sign-in did not complete. Please try again.');
    const created = await ensureSession(currentUser);
    if (!created) throw new Error('Could not create your secure session. Please try again.');
  }, [ensureSession]);

  const clearError = () => setError(null);

  const login = async (email: string, password: string) => {
    if (!firebaseReady) {
      throw new Error('Firebase not initialized');
    }
    setError(null);
    try {
      const auth = getFirebaseAuth();
      const credential = await signInWithEmailAndPassword(auth, email, password);
      if (!(await ensureSession(credential.user))) {
        throw new Error('Could not create your secure session. Please try again.');
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Login failed';
      setError(message);
      throw err;
    }
  };

  const register = async (
    email: string,
    password: string,
    displayName: string,
    phoneNumber?: string
  ) => {
    if (!firebaseReady) {
      throw new Error('Firebase not initialized');
    }
    setError(null);
    try {
      const auth = getFirebaseAuth();
      const userCredential = await createUserWithEmailAndPassword(auth, email, password);
      if (userCredential.user) {
        await updateProfile(userCredential.user, { displayName });
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Registration failed';
      setError(message);
      throw err;
    }
  };

  const logout = async () => {
    if (!firebaseReady) {
      throw new Error('Firebase not initialized');
    }
    setError(null);
    try {
      const auth = getFirebaseAuth();
      await signOut(auth);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Logout failed';
      setError(message);
      throw err;
    }
  };

  const resetPassword = async (email: string) => {
    if (!firebaseReady) {
      throw new Error('Firebase not initialized');
    }
    setError(null);
    try {
      const auth = getFirebaseAuth();
      await sendPasswordResetEmail(auth, email);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to send reset email';
      setError(message);
      throw err;
    }
  };

  const sendVerificationEmail = async () => {
    if (!firebaseReady) {
      throw new Error('Firebase not initialized');
    }
    setError(null);
    try {
      const auth = getFirebaseAuth();
      if (auth.currentUser) {
        await sendEmailVerification(auth.currentUser);
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to send verification email';
      setError(message);
      throw err;
    }
  };

  const signInWithGoogle = async () => {
    if (!firebaseReady) {
      throw new Error('Firebase not initialized');
    }
    setError(null);
    try {
      const auth = getFirebaseAuth();
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const credential = await signInWithPopup(auth, provider);
      if (!(await ensureSession(credential.user))) {
        throw new Error('Could not create your secure session. Please try again.');
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Google sign-in failed';
      setError(message);
      throw err;
    }
  };

  const linkGoogleAccount = async () => {
    if (!firebaseReady) {
      throw new Error('Firebase not initialized');
    }
    setError(null);
    try {
      const auth = getFirebaseAuth();
      if (!auth.currentUser) throw new Error('Not authenticated');
      const provider = new GoogleAuthProvider();
      await linkWithPopup(auth.currentUser, provider);
      await fetchProfile(auth.currentUser.uid, auth.currentUser);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to link Google account';
      setError(message);
      throw err;
    }
  };

  const updateProfileData = async (data: { displayName?: string; photoURL?: string }) => {
    if (!firebaseReady) {
      throw new Error('Firebase not initialized');
    }
    setError(null);
    try {
      const auth = getFirebaseAuth();
      if (!auth.currentUser) throw new Error('Not authenticated');
      await updateProfile(auth.currentUser, data);
      await fetchProfile(auth.currentUser.uid, auth.currentUser);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to update profile';
      setError(message);
      throw err;
    }
  };

  const changePassword = async (currentPassword: string, newPassword: string) => {
    if (!firebaseReady) {
      throw new Error('Firebase not initialized');
    }
    setError(null);
    try {
      const auth = getFirebaseAuth();
      if (!auth.currentUser || !auth.currentUser.email) throw new Error('Not authenticated');
      const credential = EmailAuthProvider.credential(auth.currentUser.email, currentPassword);
      await reauthenticateWithCredential(auth.currentUser, credential);
      await updatePassword(auth.currentUser, newPassword);
      const refreshedToken = await auth.currentUser.getIdToken(true);
      const sessionUpdated = await createSession(refreshedToken);
      if (!sessionUpdated)
        throw new Error(
          'Password changed, but your session could not refresh. Please sign in again.'
        );
      sessionTokenRef.current = refreshedToken;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to change password';
      setError(message);
      throw err;
    }
  };

  const addPasswordLogin = async (newPassword: string) => {
    if (!firebaseReady) {
      throw new Error('Firebase not initialized');
    }
    setError(null);
    try {
      const auth = getFirebaseAuth();
      const currentUser = auth.currentUser;
      if (!currentUser?.email)
        throw new Error('Your account needs an email address to add password sign-in.');
      if (currentUser.providerData.some((provider) => provider.providerId === 'password')) {
        throw new Error('This account already has password sign-in. Use the change password form.');
      }
      if (!currentUser.providerData.some((provider) => provider.providerId === 'google.com')) {
        throw new Error(
          'Reauthenticate with a supported sign-in provider before setting a password.'
        );
      }

      await reauthenticateWithPopup(currentUser, new GoogleAuthProvider());
      await linkWithCredential(
        currentUser,
        EmailAuthProvider.credential(currentUser.email, newPassword)
      );
      await currentUser.reload();
      await fetchProfile(currentUser.uid, currentUser);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Could not add password sign-in';
      setError(message);
      throw err;
    }
  };

  const refreshProfile = async () => {
    if (user) {
      await fetchProfile(user.uid, user);
    }
  };

  // Render error UI if Firebase config is missing
  if (configError) {
    return (
      <div className="bg-background flex min-h-screen items-center justify-center px-4 py-12">
        <div className="w-full max-w-md text-center">
          <div className="bg-card border-border rounded-xl border p-6 shadow-sm">
            <div className="text-destructive mx-auto mb-4 h-12 w-12">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="48"
                height="48"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="text-destructive mx-auto"
              >
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="8" x2="12" y2="12" />
                <line x1="12" y1="16" x2="12.01" y2="16" />
              </svg>
            </div>
            <h1 className="text-foreground mb-2 text-2xl font-bold">
              Firebase Configuration Missing
            </h1>
            <p className="text-muted-foreground mb-6 text-sm">{configError}</p>
            <p className="text-muted-foreground text-xs">
              Create a .env.local file with your Firebase credentials. See .env.example for required
              variables.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        loading,
        initializing,
        error,
        configError,
        login,
        register,
        logout,
        resetPassword,
        sendVerificationEmail,
        signInWithGoogle,
        linkGoogleAccount,
        updateProfile: updateProfileData,
        changePassword,
        addPasswordLogin,
        clearError,
        refreshProfile,
        waitForSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
