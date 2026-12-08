import { useEffect, useState, FormEvent } from 'react';
import { Link } from 'react-router-dom';
import useAuth from '@/context/AuthContext';
import { Button, Card, Alert } from '@/components';
import { CLUB_NAME } from '@/lib/club';
import ClubLogo from '@/components/common/ClubLogo';

/** Seconds before the email can be requested again (avoids hitting the email rate limit). */
export const RESEND_SECONDS = 60;

/**
 * "Forgot your password": the user types their email and receives a link to choose a new
 * password. The answer is the same whether or not the email has an account.
 */
export default function ForgotPasswordPage() {
  const { requestPasswordReset } = useAuth();
  const [email, setEmail] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [secondsLeft]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isSubmitting || secondsLeft > 0) return;

    const address = email.trim();
    if (!address) {
      setError('Por favor ingresa tu correo electrónico.');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    const { error: resetError } = await requestPasswordReset(address);
    setIsSubmitting(false);

    if (resetError) {
      setError(resetError.message);
      return;
    }
    setSentTo(address);
    setSecondsLeft(RESEND_SECONDS);
  };

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="mb-3 flex justify-center">
          <ClubLogo className="h-24 w-24" />
        </div>
        <h1 className="text-center text-3xl font-bold text-green-600">{CLUB_NAME}</h1>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <Card className="py-8 px-4 sm:px-10">
          <div className="text-center mb-6">
            <h2 className="text-2xl font-semibold text-gray-900">Recuperar contraseña</h2>
            <p className="mt-2 text-sm text-gray-600">
              Escribe tu correo y te enviaremos un enlace para elegir una nueva contraseña.
            </p>
          </div>

          {error && (
            <Alert type="error" className="mb-6" onDismiss={() => setError(null)}>
              {error}
            </Alert>
          )}

          {sentTo && (
            <Alert type="success" className="mb-6">
              Si <strong>{sentTo}</strong> tiene una cuenta, te enviamos un enlace. Revisa tu bandeja
              de entrada y la carpeta de spam. El enlace vence en un tiempo corto.
            </Alert>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-6">
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-gray-700">
                Correo Electrónico
              </label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setError(null);
                }}
                disabled={isSubmitting}
                className="mt-1 block w-full px-4 py-3 border border-gray-300 rounded-lg
                         shadow-sm placeholder-gray-400
                         focus:outline-none focus:ring-2 focus:ring-green-500
                         focus:border-green-500 transition-colors"
                placeholder="tu@email.com"
              />
            </div>

            <Button
              type="submit"
              fullWidth
              size="lg"
              disabled={isSubmitting || secondsLeft > 0}
              isLoading={isSubmitting}
            >
              {isSubmitting
                ? 'Enviando...'
                : secondsLeft > 0
                ? `Enviar de nuevo en ${secondsLeft} s`
                : sentTo
                ? 'Enviar de nuevo'
                : 'Enviar enlace'}
            </Button>
          </form>
        </Card>

        <div className="mt-6 text-center">
          <Link to="/login" className="text-sm text-gray-600 hover:text-green-600 transition-colors">
            ← Volver a iniciar sesión
          </Link>
        </div>
      </div>
    </div>
  );
}