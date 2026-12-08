import { useEffect, useState, FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import useAuth from '@/context/AuthContext';
import { Button, Card, Alert, Spinner } from '@/components';
import { CLUB_NAME } from '@/lib/club';
import ClubLogo from '@/components/common/ClubLogo';
import { MIN_PASSWORD_LENGTH } from '@/components/common/ChangePasswordModal';

/** Milliseconds to wait for the session of the email link before calling the link invalid. */
export const LINK_WAIT_MS = 8000;

/**
 * Where the link of the "forgot your password" email lands. The link signs the user in only
 * to choose a new password; opening this page any other way shows that the link is not valid.
 */
export default function ResetPasswordPage() {
  const { loading, session, isPasswordRecovery, isAdmin, updatePassword } = useAuth();
  const navigate = useNavigate();

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [waited, setWaited] = useState(false);

  const linkReady = isPasswordRecovery && !!session;

  // The session of the link can arrive a moment after the page loads
  useEffect(() => {
    if (linkReady) return;
    const timer = setTimeout(() => setWaited(true), LINK_WAIT_MS);
    return () => clearTimeout(timer);
  }, [linkReady]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`);
      return;
    }
    if (password !== confirm) {
      setError('Las contraseñas no coinciden.');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    const { error: updateError } = await updatePassword(password);
    setIsSubmitting(false);

    if (updateError) {
      setError(updateError.message);
      return;
    }
    setPassword('');
    setConfirm('');
    setDone(true);
  };

  const header = (
    <div className="sm:mx-auto sm:w-full sm:max-w-md">
      <div className="mb-3 flex justify-center">
        <ClubLogo className="h-24 w-24" />
      </div>
      <h1 className="text-center text-3xl font-bold text-green-600">{CLUB_NAME}</h1>
    </div>
  );

  const shell = (children: React.ReactNode) => (
    <div className="min-h-screen bg-gray-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      {header}
      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <Card className="py-8 px-4 sm:px-10">{children}</Card>
      </div>
    </div>
  );

  if (done) {
    return shell(
      <div className="text-center">
        <div
          aria-hidden="true"
          className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-full bg-green-100 text-xl text-green-700"
        >
          ✓
        </div>
        <h2 role="status" className="text-2xl font-semibold text-gray-900">
          Tu contraseña se actualizó
        </h2>
        <p className="mt-2 mb-6 text-sm text-gray-600">Ya iniciaste sesión con tu nueva contraseña.</p>
        <Button fullWidth size="lg" onClick={() => navigate(isAdmin ? '/admin' : '/', { replace: true })}>
          Continuar
        </Button>
      </div>
    );
  }

  if (!linkReady) {
    // Still looking for the session of the link
    if (loading || !waited) {
      return shell(
        <div className="flex justify-center">
          <Spinner size="lg" label="Verificando enlace..." />
        </div>
      );
    }
    return shell(
      <div className="text-center">
        <h2 className="text-2xl font-semibold text-gray-900">Enlace no válido</h2>
        <p className="mt-2 mb-6 text-sm text-gray-600">
          El enlace venció, ya se usó o no es correcto. Solicita uno nuevo para elegir tu contraseña.
        </p>
        <Link
          to="/recuperar-contrasena"
          className="w-full flex justify-center py-3 px-4 border border-green-600 rounded-lg shadow-sm
                   text-sm font-medium text-green-600 bg-white hover:bg-green-50"
        >
          Solicitar un enlace nuevo
        </Link>
      </div>
    );
  }

  const type = showPassword ? 'text' : 'password';
  const inputClass =
    'mt-1 block w-full px-4 py-3 border border-gray-300 rounded-lg shadow-sm placeholder-gray-400 ' +
    'focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-green-500 transition-colors';

  return shell(
    <>
      <div className="text-center mb-6">
        <h2 className="text-2xl font-semibold text-gray-900">Nueva contraseña</h2>
        <p className="mt-2 text-sm text-gray-600">Elige la contraseña con la que vas a iniciar sesión.</p>
      </div>

      {error && (
        <Alert type="error" className="mb-6" onDismiss={() => setError(null)}>
          {error}
        </Alert>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-6">
        <div>
          <label htmlFor="new-password" className="block text-sm font-medium text-gray-700">
            Nueva contraseña
          </label>
          <input
            id="new-password"
            type={type}
            autoComplete="new-password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              setError(null);
            }}
            disabled={isSubmitting}
            className={inputClass}
          />
          <p className="mt-1 text-xs text-gray-500">Mínimo {MIN_PASSWORD_LENGTH} caracteres.</p>
        </div>

        <div>
          <label htmlFor="confirm-password" className="block text-sm font-medium text-gray-700">
            Confirmar nueva contraseña
          </label>
          <input
            id="confirm-password"
            type={type}
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => {
              setConfirm(e.target.value);
              setError(null);
            }}
            disabled={isSubmitting}
            className={inputClass}
          />
        </div>

        <label className="flex items-center gap-2 text-sm text-gray-600">
          <input
            type="checkbox"
            checked={showPassword}
            onChange={(e) => setShowPassword(e.target.checked)}
          />
          Mostrar contraseñas
        </label>

        <Button type="submit" fullWidth size="lg" disabled={isSubmitting} isLoading={isSubmitting}>
          {isSubmitting ? 'Guardando...' : 'Guardar contraseña'}
        </Button>
      </form>
    </>
  );
}