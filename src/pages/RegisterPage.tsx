import { useState, FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import useAuth from '@/context/AuthContext';
import { Button, Card, Alert, Spinner } from '@/components';
import PhoneField, { PhoneValue } from '@/components/common/PhoneField';
import { CLUB_NAME } from '@/lib/club';
import ClubLogo from '@/components/common/ClubLogo';
import { DEFAULT_COUNTRY_ISO, validateLocalNumber, buildInternationalPhone } from '@/lib/phone';

// ============================================
// Register Page Component
// ============================================

export default function RegisterPage() {
  const { signUp, loading: authLoading, error, clearError } = useAuth();
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    password: '',
    confirmPassword: '',
  });
  const [phone, setPhone] = useState<PhoneValue>({ iso: DEFAULT_COUNTRY_ISO, number: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const isLoading = authLoading || isSubmitting;

  // Handle input changes
  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    clearError();
    setLocalError(null);
    setSuccessMessage(null);
  };

  const handlePhoneChange = (value: PhoneValue) => {
    setPhone(value);
    clearError();
    setLocalError(null);
    setSuccessMessage(null);
  };

  // Validate form data
  const validateForm = (): string | null => {
    if (!formData.fullName.trim()) {
      return 'Por favor ingresa tu nombre completo.';
    }

    if (formData.fullName.trim().length < 3) {
      return 'El nombre debe tener al menos 3 caracteres.';
    }

    if (!formData.email.trim()) {
      return 'Por favor ingresa tu correo electrónico.';
    }

    // Basic email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(formData.email)) {
      return 'Por favor ingresa un correo electrónico válido.';
    }

    // The WhatsApp number is optional; validate it only when provided
    if (phone.number.trim()) {
      const phoneError = validateLocalNumber(phone.iso, phone.number);
      if (phoneError) return phoneError;
    }

    if (!formData.password.trim()) {
      return 'Por favor ingresa una contraseña.';
    }

    if (formData.password.length < 6) {
      return 'La contraseña debe tener al menos 6 caracteres.';
    }

    if (formData.password !== formData.confirmPassword) {
      return 'Las contraseñas no coinciden.';
    }

    return null;
  };

  // Handle form submission
  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();

    // Validate form
    const validationError = validateForm();
    if (validationError) {
      setLocalError(validationError);
      return;
    }

    setIsSubmitting(true);
    setLocalError(null);

    try {
      const { error: signUpError } = await signUp(
        formData.email,
        formData.password,
        formData.fullName,
        phone.number.trim() ? buildInternationalPhone(phone.iso, phone.number) : ''
      );

      if (signUpError) {
        setLocalError(signUpError.message);
      } else {
        // Check if email confirmation is required
        setSuccessMessage(
          '¡Tu cuenta ha sido creada exitosamente! ' +
          'Por favor verifica tu correo electrónico para activar tu cuenta.'
        );
        
        // Navigate to login after a delay
        setTimeout(() => {
          navigate('/login');
        }, 3000);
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
        <Spinner size="lg" label="Cargando..." />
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

      {/* Registration Form */}
      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <Card className="py-8 px-4 sm:px-10">
          <div className="text-center mb-6">
            <h3 className="text-2xl font-semibold text-gray-900">
              Crear Cuenta
            </h3>
            <p className="mt-2 text-sm text-gray-600">
              Regístrate para hacer reservas
            </p>
          </div>

          {/* Success Alert */}
          {successMessage && (
            <Alert
              type="success"
              className="mb-6"
              onDismiss={() => setSuccessMessage(null)}
            >
              {successMessage}
            </Alert>
          )}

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

          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Full Name Field */}
            <div>
              <label 
                htmlFor="fullName" 
                className="block text-sm font-medium text-gray-700"
              >
                Nombre Completo <span className="text-red-500">*</span>
              </label>
              <input
                id="fullName"
                name="fullName"
                type="text"
                autoComplete="name"
                required
                value={formData.fullName}
                onChange={handleChange}
                className="mt-1 block w-full px-4 py-3 border border-gray-300 rounded-lg 
                         shadow-sm placeholder-gray-400 
                         focus:outline-none focus:ring-2 focus:ring-green-500 
                         focus:border-green-500 transition-colors"
                placeholder="Juan Pérez García"
                disabled={isLoading}
              />
            </div>

            {/* Email Field */}
            <div>
              <label 
                htmlFor="email" 
                className="block text-sm font-medium text-gray-700"
              >
                Correo Electrónico <span className="text-red-500">*</span>
              </label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={formData.email}
                onChange={handleChange}
                className="mt-1 block w-full px-4 py-3 border border-gray-300 rounded-lg 
                         shadow-sm placeholder-gray-400 
                         focus:outline-none focus:ring-2 focus:ring-green-500 
                         focus:border-green-500 transition-colors"
                placeholder="tu@email.com"
                disabled={isLoading}
              />
            </div>

            {/* Phone Field */}
            <div>
              <label 
                htmlFor="phone" 
                className="block text-sm font-medium text-gray-700"
              >
                Número de WhatsApp
              </label>
              <PhoneField
                id="phone"
                variant="plain"
                value={phone}
                onChange={handlePhoneChange}
                disabled={isLoading}
                help="Opcional. Elige tu país e ingresa tu número (ej: 987654321)."
              />
            </div>

            {/* Password Field */}
            <div>
              <label 
                htmlFor="password" 
                className="block text-sm font-medium text-gray-700"
              >
                Contraseña <span className="text-red-500">*</span>
              </label>
              <div className="mt-1 relative">
                <input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  value={formData.password}
                  onChange={handleChange}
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
              <p className="mt-1 text-xs text-gray-500">
                Mínimo 6 caracteres
              </p>
            </div>

            {/* Confirm Password Field */}
            <div>
              <label 
                htmlFor="confirmPassword" 
                className="block text-sm font-medium text-gray-700"
              >
                Confirmar Contraseña <span className="text-red-500">*</span>
              </label>
              <input
                id="confirmPassword"
                name="confirmPassword"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                required
                value={formData.confirmPassword}
                onChange={handleChange}
                className="mt-1 block w-full px-4 py-3 border border-gray-300 rounded-lg 
                         shadow-sm placeholder-gray-400 
                         focus:outline-none focus:ring-2 focus:ring-green-500 
                         focus:border-green-500 transition-colors"
                placeholder="••••••••"
                disabled={isLoading}
              />
            </div>

            {/* Password Match Indicator */}
            {formData.confirmPassword && (
              <div className={`text-sm ${
                formData.password === formData.confirmPassword 
                  ? 'text-green-600' 
                  : 'text-red-600'
              }`}>
                {formData.password === formData.confirmPassword 
                  ? '✓ Las contraseñas coinciden' 
                  : '✗ Las contraseñas no coinciden'}
              </div>
            )}

            {/* Submit Button */}
            <Button
              type="submit"
              fullWidth
              size="lg"
              disabled={isLoading}
              isLoading={isLoading}
            >
              {isLoading ? 'Creando cuenta...' : 'Crear Cuenta'}
            </Button>
          </form>

          {/* Login Link */}
          <div className="mt-6">
            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-gray-300" />
              </div>
              <div className="relative flex justify-center text-sm">
                <span className="px-2 bg-white text-gray-500">
                  ¿Ya tienes cuenta?
                </span>
              </div>
            </div>

            <div className="mt-6">
              <Link
                to="/login"
                className="w-full flex justify-center py-3 px-4 border border-green-600 
                         rounded-lg shadow-sm text-sm font-medium text-green-600 
                         bg-white hover:bg-green-50 focus:outline-none 
                         focus:ring-2 focus:ring-offset-2 focus:ring-green-500 
                         transition-colors"
              >
                Iniciar Sesión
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