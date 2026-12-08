import { useState, useEffect, FormEvent } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import useAuth from '@/context/AuthContext';
import { Button, Card, Alert, Spinner } from '@/components';
import { CLUB_NAME } from '@/lib/club';
import ClubLogo from '@/components/common/ClubLogo';

// ============================================
// Login Page Component
// ============================================

export default function LoginPage() {
  const { signIn, user, isAdmin, loading: authLoading, error, clearError } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  // Set after a successful sign in, while the profile (and its role) loads
  const [awaitingProfile, setAwaitingProfile] = useState(false);

  // Get redirect destination from location state
  const from = (location.state as { from?: string })?.from || '/';
  const isLoading = authLoading || isSubmitting || awaitingProfile;

  // The profile is loaded asynchronously after signing in. Once it is
  // available, admins go to the admin panel unless they were heading
  // somewhere specific; everyone else returns to where they came from.
  useEffect(() => {
    if (!awaitingProfile) return;

    if (user) {
      const goesToAdmin = isAdmin && from === '/';
      navigate(goesToAdmin ? '/admin' : from, { replace: true });
      return;
    }

    // Fallback if the profile never loads
    const timer = setTimeout(() => navigate(from, { replace: true }), 3000);
    return () => clearTimeout(timer);
  }, [awaitingProfile, user, isAdmin, from, navigate]);

  // Clear errors when input changes
  const handleEmailChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setEmail(e.target.value);
    clearError();
    setLocalError(null);
  };

  const handlePasswordChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setPassword(e.target.value);
    clearError();
    setLocalError(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    
    // Validate inputs
    if (!email.trim()) {
      setLocalError('Por favor ingresa tu correo electrónico.');
      return;
    }
    
    if (!password.trim()) {
      setLocalError('Por favor ingresa tu contraseña.');
      return;
    }

    setIsSubmitting(true);
    setLocalError(null);

    try {
      const { error: signInError } = await signIn(email, password);

      if (signInError) {
        setLocalError(signInError.message);
      } else {
        // The redirect happens in the effect above once the profile is loaded
        setAwaitingProfile(true);
      }
    } catch {
      setLocalError('Error inesperado. Por favor intenta de nuevo.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Show loading state while checking auth
  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <Spinner size="lg" label="Verificando sesión..." />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="mb-3 flex justify-center">
          <ClubLogo className="h-24 w-24" />
        </div>
        <h1 className="text-center text-3xl font-bold text-green-600">
          {CLUB_NAME}
        </h1>
        <h2 className="mt-2 text-center text-xl text-gray-600">
          Sistema de Reservas
        </h2>
      </div>

      {/* Login Form */}
      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <Card className="py-8 px-4 sm:px-10">
          <div className="text-center mb-6">
            <h3 className="text-2xl font-semibold text-gray-900">
              Iniciar Sesión
            </h3>
            <p className="mt-2 text-sm text-gray-600">
              Ingresa tus credenciales para acceder
            </p>
          </div>

          {/* Error Alert */}
          {(error || localError) && (
            <Alert 
              type="error" 
              className="mb-6"
              onDismiss={() => {
                clearError();
                setLocalError(null);
              }}
            >
              {error || localError}
            </Alert>
          )}

          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Email Field */}
            <div>
              <label 
                htmlFor="email" 
                className="block text-sm font-medium text-gray-700"
              >
                Correo Electrónico
              </label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={handleEmailChange}
                className="mt-1 block w-full px-4 py-3 border border-gray-300 rounded-lg 
                         shadow-sm placeholder-gray-400 
                         focus:outline-none focus:ring-2 focus:ring-green-500 
                         focus:border-green-500 transition-colors"
                placeholder="tu@email.com"
                disabled={isLoading}
              />
            </div>

            {/* Password Field */}
            <div>
              <label 
                htmlFor="password" 
                className="block text-sm font-medium text-gray-700"
              >
                Contraseña
              </label>
              <div className="mt-1 relative">
                <input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={handlePasswordChange}
                  className="block w-full px-4 py-3 border border-gray-300 rounded-lg 
                           shadow-sm placeholder-gray-400 
                           focus:outline-none focus:ring-2 focus:ring-green-500 
                           focus:border-green-500 transition-colors pr-12"
                  placeholder="••••••••"
                  disabled={isLoading}
                />
                {/* Show/Hide Password Toggle */}
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center 
                           text-gray-500 hover:text-gray-700"
                  tabIndex={-1}
                >
                  {showPassword ? (
                    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} 
                            d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                    </svg>
                  ) : (
                    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} 
                            d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} 
                            d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                    </svg>
                  )}
                </button>
              </div>
            </div>

            <div className="-mt-3 text-right">
              <Link
                to="/recuperar-contrasena"
                className="text-sm font-medium text-green-600 hover:text-green-700"
              >
                ¿Olvidaste tu contraseña?
              </Link>
            </div>

            {/* Submit Button */}
            <Button
              type="submit"
              fullWidth
              size="lg"
              disabled={isLoading}
              isLoading={isLoading}
            >
              {isLoading ? 'Ingresando...' : 'Iniciar Sesión'}
            </Button>
          </form>

          {/* Register Link */}
          <div className="mt-6">
            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-gray-300" />
              </div>
              <div className="relative flex justify-center text-sm">
                <span className="px-2 bg-white text-gray-500">
                  ¿No tienes cuenta?
                </span>
              </div>
            </div>

            <div className="mt-6">
              <Link
                to="/register"
                className="w-full flex justify-center py-3 px-4 border border-green-600 
                         rounded-lg shadow-sm text-sm font-medium text-green-600 
                         bg-white hover:bg-green-50 focus:outline-none 
                         focus:ring-2 focus:ring-offset-2 focus:ring-green-500 
                         transition-colors"
              >
                Crear Cuenta
              </Link>
            </div>
          </div>
        </Card>

        {/* Back to Home */}
        <div className="mt-6 text-center">
          <Link
            to="/"
            className="text-sm text-gray-600 hover:text-green-600 transition-colors"
          >
            ← Volver al inicio
          </Link>
        </div>
      </div>
    </div>
  );
}