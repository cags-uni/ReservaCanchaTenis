import { createContext, useContext, useEffect, useState, ReactNode, useCallback } from 'react';
import { Session, User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { UserRole, UserProfile } from '@/types';

// ============================================
// Auth Context Types
// ============================================

interface AuthContextType {
  // User state
  user: UserProfile | null;
  session: Session | null;
  loading: boolean;
  
  // Authentication methods
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signUp: (email: string, password: string, fullName: string, phone?: string) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
  /** Changes the password of the signed-in user, after checking the current one */
  changePassword: (currentPassword: string, newPassword: string) => Promise<{ error: Error | null }>;
  /** Saves the name and WhatsApp number of the signed-in user in their profile */
  updateProfile: (data: { fullName: string; phone: string }) => Promise<{ error: Error | null }>;
  /**
   * Starts the change of e-mail: checks the current password and asks Supabase to send a
   * confirmation link to the new address. The old address keeps working until it is confirmed.
   */
  changeEmail: (newEmail: string, currentPassword: string) => Promise<{ error: Error | null }>;
  /** Sends the "forgot your password" email with a link to choose a new one */
  requestPasswordReset: (email: string) => Promise<{ error: Error | null }>;
  /** True while the user arrived through the link of that email and has not chosen a password yet */
  isPasswordRecovery: boolean;
  /** Sets the new password after the user followed the link of the email */
  updatePassword: (newPassword: string) => Promise<{ error: Error | null }>;
  
  // Role helpers
  isAuthenticated: boolean;
  isAdmin: boolean;
  hasRole: (role: UserRole) => boolean;
  
  // Session management
  refreshSession: () => Promise<void>;
  /** Reloads the profile (e.g. after changing the photo) */
  refreshProfile: () => Promise<void>;
  clearError: () => void;
  
  // Error state
  error: string | null;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

/**
 * Whether the page was opened from the link of a password recovery email. Read when this module
 * loads: the Supabase client removes the tokens from the address bar right after.
 */
const openedFromRecoveryLink = (() => {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(
    `${window.location.hash.replace(/^#/, '')}&${window.location.search.replace(/^\?/, '')}`
  );
  return params.get('type') === 'recovery';
})();

// ============================================
// Auth Provider Component
// ============================================

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(openedFromRecoveryLink);

  // Fetch user profile from database
  const fetchUserProfile = useCallback(async (userId: string): Promise<UserProfile | null> => {
    try {
      const { data, error: profileError } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single();

      if (profileError || !data) {
        console.error('Error fetching user profile:', profileError);
        return null;
      }

      return data as unknown as UserProfile;
    } catch (err) {
      console.error('Exception fetching user profile:', err);
      return null;
    }
  }, []);

  // Initialize auth state
  useEffect(() => {
    let isMounted = true;

    const initializeAuth = async () => {
      try {
        const { data: { session: currentSession } } = await supabase.auth.getSession();
        
        if (isMounted && currentSession?.user) {
          setSession(currentSession);
          const profile = await fetchUserProfile(currentSession.user.id);
          if (isMounted) {
            setUser(profile);
          }
        }
      } catch (err) {
        console.error('Error initializing auth:', err);
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    initializeAuth();

    // Subscribe to auth state changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        if (!isMounted) return;

        if (event === 'SIGNED_IN' && session?.user) {
          setSession(session);
          const profile = await fetchUserProfile(session.user.id);
          setUser(profile);
        } else if (event === 'PASSWORD_RECOVERY' && session?.user) {
          // The user came from the email link: signed in only to choose a new password
          setIsPasswordRecovery(true);
          setSession(session);
          const profile = await fetchUserProfile(session.user.id);
          setUser(profile);
        } else if (event === 'SIGNED_OUT') {
          setUser(null);
          setSession(null);
          setIsPasswordRecovery(false);
        } else if ((event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') && session) {
          setSession(session);
        } else if (event === 'INITIAL_SESSION' && session?.user) {
          setSession(session);
          const profile = await fetchUserProfile(session.user.id);
          setUser(profile);
        }
        
        setLoading(false);
      }
    );

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, [fetchUserProfile]);

  // Sign in method
  const signIn = async (email: string, password: string): Promise<{ error: Error | null }> => {
    setError(null);
    try {
      const { error: authError } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (authError) {
        setError(getAuthErrorMessage(authError.message));
        return { error: new Error(authError.message) };
      }

      return { error: null };
    } catch (err) {
      const errorMessage = 'Error al iniciar sesión. Por favor intenta de nuevo.';
      setError(errorMessage);
      return { error: new Error(errorMessage) };
    }
  };

  // Sign up method
  const signUp = async (
    email: string,
    password: string,
    fullName: string,
    phone?: string
  ): Promise<{ error: Error | null }> => {
    setError(null);
    try {
      const { error: authError, data } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            full_name: fullName,
            phone: phone || '',
          },
        },
      });

      if (authError) {
        setError(getAuthErrorMessage(authError.message));
        return { error: new Error(authError.message) };
      }

      // If user was created successfully but requires confirmation
      if (data.user && !data.session) {
        // Email confirmation required
        return { error: null };
      }

      return { error: null };
    } catch (err) {
      const errorMessage = 'Error al registrar usuario. Por favor intenta de nuevo.';
      setError(errorMessage);
      return { error: new Error(errorMessage) };
    }
  };

  // Change password. The current password is checked first, so an unattended open
  // session is not enough to take over the account.
  const changePassword = async (
    currentPassword: string,
    newPassword: string
  ): Promise<{ error: Error | null }> => {
    const email = session?.user?.email;
    if (!email) {
      return { error: new Error('Inicia sesión para cambiar tu contraseña.') };
    }

    try {
      const { error: verifyError } = await supabase.auth.signInWithPassword({
        email,
        password: currentPassword,
      });
      if (verifyError) {
        const message = verifyError.message.includes('Invalid login credentials')
          ? 'La contraseña actual no es correcta.'
          : getAuthErrorMessage(verifyError.message);
        return { error: new Error(message) };
      }

      const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });
      if (updateError) {
        return { error: new Error(getAuthErrorMessage(updateError.message)) };
      }

      return { error: null };
    } catch {
      return { error: new Error('Error de conexión. Verifica tu conexión a internet.') };
    }
  };

  // "Forgot your password": the email carries a one-use link back to /restablecer-contrasena
  const requestPasswordReset = async (email: string): Promise<{ error: Error | null }> => {
    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/restablecer-contrasena`,
      });
      // Unknown addresses do not fail, so the answer never reveals who has an account
      if (resetError) return { error: new Error(getAuthErrorMessage(resetError.message)) };
      return { error: null };
    } catch {
      return { error: new Error('Error de conexión. Verifica tu conexión a internet.') };
    }
  };

  // Choose the new password after following the link of the email
  const updatePassword = async (newPassword: string): Promise<{ error: Error | null }> => {
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });
      if (updateError) return { error: new Error(getAuthErrorMessage(updateError.message)) };
      setIsPasswordRecovery(false);
      return { error: null };
    } catch {
      return { error: new Error('Error de conexión. Verifica tu conexión a internet.') };
    }
  };

  // Edit personal data. The profile is the one source of the name and the phone.
  const updateProfile = async (data: {
    fullName: string;
    phone: string;
  }): Promise<{ error: Error | null }> => {
    const userId = session?.user?.id;
    if (!userId) {
      return { error: new Error('Inicia sesión para editar tus datos.') };
    }
    try {
      const fullName = data.fullName.trim();
      const phone = data.phone.trim();
      // select() so that a row blocked by the access rules is noticed instead of ignored
      const { data: rows, error: updateError } = await supabase
        .from('profiles')
        .update({ full_name: fullName, phone, updated_at: new Date().toISOString() })
        .eq('id', userId)
        .select('id');
      if (updateError || !rows || rows.length === 0) {
        console.error('Error updating profile:', updateError);
        return { error: new Error('No se pudieron guardar tus datos. Intenta de nuevo.') };
      }
      setUser((prev) => (prev ? { ...prev, full_name: fullName, phone } : prev));
      return { error: null };
    } catch {
      return { error: new Error('Error de conexión. Verifica tu conexión a internet.') };
    }
  };

  // Change e-mail. The current password is checked first, like in changePassword.
  const changeEmail = async (
    newEmail: string,
    currentPassword: string
  ): Promise<{ error: Error | null }> => {
    const currentEmail = session?.user?.email;
    if (!currentEmail) {
      return { error: new Error('Inicia sesión para cambiar tu correo.') };
    }
    try {
      const { error: verifyError } = await supabase.auth.signInWithPassword({
        email: currentEmail,
        password: currentPassword,
      });
      if (verifyError) {
        const message = verifyError.message.includes('Invalid login credentials')
          ? 'La contraseña actual no es correcta.'
          : getAuthErrorMessage(verifyError.message);
        return { error: new Error(message) };
      }
      const { error: updateError } = await supabase.auth.updateUser(
        { email: newEmail.trim() },
        { emailRedirectTo: `${window.location.origin}/` }
      );
      if (updateError) {
        return { error: new Error(getAuthErrorMessage(updateError.message)) };
      }
      return { error: null };
    } catch {
      return { error: new Error('Error de conexión. Verifica tu conexión a internet.') };
    }
  };

  // Sign out method
  const signOut = async () => {
    try {
      await supabase.auth.signOut();
      setUser(null);
      setSession(null);
    } catch (err) {
      console.error('Error signing out:', err);
      // Still clear local state even if remote sign out fails
      setUser(null);
      setSession(null);
    }
  };

  // Refresh session
  const refreshSession = async () => {
    try {
      const { data: { session: newSession } } = await supabase.auth.refreshSession();
      if (newSession) {
        setSession(newSession);
      }
    } catch (err) {
      console.error('Error refreshing session:', err);
    }
  };

  // Reload the profile of the signed-in user
  const refreshProfile = async () => {
    const userId = session?.user?.id;
    if (!userId) return;
    const profile = await fetchUserProfile(userId);
    if (profile) setUser(profile);
  };

  // Clear error state
  const clearError = () => {
    setError(null);
  };

  // Role checking helpers
  const isAuthenticated = !!user && !!session;
  const isAdmin = user?.role === UserRole.ADMINISTRATOR;
  
  const hasRole = (role: UserRole): boolean => {
    return user?.role === role;
  };

  // Value object for context
  const value: AuthContextType = {
    user,
    session,
    loading,
    signIn,
    signUp,
    signOut,
    changePassword,
    updateProfile,
    changeEmail,
    requestPasswordReset,
    isPasswordRecovery,
    updatePassword,
    isAuthenticated,
    isAdmin,
    hasRole,
    refreshSession,
    refreshProfile,
    clearError,
    error,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

// ============================================
// useAuth Hook
// ============================================

export default function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

// ============================================
// Helper Functions
// ============================================

/**
 * Get user-friendly error message for auth errors
 */
function getAuthErrorMessage(errorMessage: string): string {
  // Handle common Supabase auth errors
  if (errorMessage.includes('Invalid login credentials')) {
    return 'Correo electrónico o contraseña incorrectos.';
  }
  if (errorMessage.includes('Email not confirmed')) {
    return 'Por favor confirma tu correo electrónico antes de iniciar sesión.';
  }
  if (errorMessage.includes('User already registered')) {
    return 'Este correo electrónico ya está registrado.';
  }
  if (errorMessage.includes('Password should be at least')) {
    return 'La contraseña debe tener al menos 6 caracteres.';
  }
  if (
    errorMessage.includes('already been registered') ||
    errorMessage.includes('email_exists') ||
    errorMessage.includes('already registered')
  ) {
    return 'Ese correo ya está en uso por otra cuenta.';
  }
  if (errorMessage.includes('New email address should be different')) {
    return 'El nuevo correo debe ser distinto al actual.';
  }
  if (errorMessage.includes('should be different from the old password')) {
    return 'La nueva contraseña debe ser distinta a la actual.';
  }
  if (errorMessage.includes('weak') || errorMessage.includes('easy to guess')) {
    return 'Esa contraseña es demasiado común. Elige una más segura.';
  }
  if (errorMessage.includes('Invalid email')) {
    return 'Por favor ingresa un correo electrónico válido.';
  }
  if (errorMessage.includes('rate limit')) {
    return 'Se enviaron demasiados correos. Espera unos minutos e intenta de nuevo.';
  }
  if (errorMessage.includes('Auth session missing')) {
    return 'El enlace venció o ya se usó. Solicita uno nuevo.';
  }
  if (errorMessage.includes('Too many requests')) {
    return 'Demasiados intentos. Por favor espera antes de intentar de nuevo.';
  }
  if (errorMessage.includes('Network error')) {
    return 'Error de conexión. Verifica tu conexión a internet.';
  }
  
  // Default message for unknown errors
  return 'Error de autenticación. Por favor intenta de nuevo.';
}

// ============================================
// Auth Error Interface for Reference
// ============================================

export interface AuthError {
  message: string;
  status?: number;
  name?: string;
}