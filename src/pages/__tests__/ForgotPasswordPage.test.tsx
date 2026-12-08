import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ForgotPasswordPage, { RESEND_SECONDS } from '../ForgotPasswordPage';

const mocks = vi.hoisted(() => ({ requestPasswordReset: vi.fn() }));

vi.mock('@/lib/supabase', () => ({ supabase: { from: vi.fn(), auth: { getSession: vi.fn() } } }));
vi.mock('@/context/AuthContext', () => ({
  default: () => ({ requestPasswordReset: mocks.requestPasswordReset }),
}));

const renderPage = () =>
  render(
    <MemoryRouter>
      <ForgotPasswordPage />
    </MemoryRouter>
  );

const type = (email: string) =>
  fireEvent.change(screen.getByLabelText('Correo Electr\u00f3nico'), { target: { value: email } });
const send = () => fireEvent.click(screen.getByRole('button', { name: /Enviar/ }));

describe('ForgotPasswordPage', () => {
  beforeEach(() => {
    mocks.requestPasswordReset.mockReset();
    mocks.requestPasswordReset.mockResolvedValue({ error: null });
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('asks for the email and offers to go back to the login', () => {
    renderPage();
    expect(screen.getByRole('heading', { name: 'Recuperar contrase\u00f1a' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Volver a iniciar sesi\u00f3n/ })).toHaveAttribute('href', '/login');
  });

  it('does not send without an email', () => {
    renderPage();
    send();
    expect(screen.getByText('Por favor ingresa tu correo electr\u00f3nico.')).toBeInTheDocument();
    expect(mocks.requestPasswordReset).not.toHaveBeenCalled();
  });

  it('sends the link to the email and confirms without saying whether it has an account', async () => {
    renderPage();
    type('  ana@club.com ');
    send();

    await waitFor(() => expect(mocks.requestPasswordReset).toHaveBeenCalledWith('ana@club.com'));
    const notice = await screen.findByText(/tiene una cuenta, te enviamos un enlace/);
    expect(notice.textContent).toContain('ana@club.com');
  });

  it('shows why it could not send', async () => {
    mocks.requestPasswordReset.mockResolvedValue({ error: new Error('Se enviaron demasiados correos.') });
    renderPage();
    type('ana@club.com');
    send();
    expect(await screen.findByText('Se enviaron demasiados correos.')).toBeInTheDocument();
    expect(screen.queryByText(/te enviamos un enlace/)).not.toBeInTheDocument();
  });

  it('makes the user wait before asking for another email', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    renderPage();
    type('ana@club.com');
    send();
    const button = await screen.findByRole('button', { name: `Enviar de nuevo en ${RESEND_SECONDS} s` });
    expect(button).toBeDisabled();

    // One second at a time: each tick schedules the next one after React re-renders
    for (let i = 0; i < RESEND_SECONDS; i++) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000);
      });
    }
    expect(screen.getByRole('button', { name: 'Enviar de nuevo' })).toBeEnabled();
  });
});