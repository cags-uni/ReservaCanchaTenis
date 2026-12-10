import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import RegisterPage from '../RegisterPage';
import { CLUB_NAME } from '@/lib/club';

const mocks = vi.hoisted(() => ({ signUp: vi.fn() }));

vi.mock('@/lib/supabase', () => ({ supabase: { from: vi.fn(), auth: { getSession: vi.fn() } } }));
vi.mock('@/context/AuthContext', () => ({
  default: () => ({
    signUp: mocks.signUp,
    loading: false,
    error: null,
    clearError: vi.fn(),
  }),
}));

const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

const fillRequired = () => {
  type(/Nombre Completo/, 'Juan P\u00e9rez');
  type(/Correo Electr\u00f3nico/, 'juan@mail.com');
  type(/^Contrase\u00f1a/, 'secret1');
  type(/Confirmar Contrase\u00f1a/, 'secret1');
};

const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Crear Cuenta' }));

describe('RegisterPage', () => {
  beforeEach(() => {
    mocks.signUp.mockReset();
    mocks.signUp.mockResolvedValue({ error: null });
    render(
      <MemoryRouter>
        <RegisterPage />
      </MemoryRouter>
    );
  });
  afterEach(cleanup);

  it('shows the club name', () => {
    expect(
      screen.getByRole('heading', { level: 1, name: CLUB_NAME })
    ).toBeInTheDocument();
  });

  it('has a country selector set to Peru (+51) by default', () => {
    const select = screen.getByLabelText('C\u00f3digo de pa\u00eds') as HTMLSelectElement;
    expect(select.value).toBe('PE');
    expect(select.selectedOptions[0].textContent).toContain('+51');
  });

  it('saves the phone with the country code', async () => {
    fillRequired();
    type('N\u00famero de WhatsApp', '987654321');
    submit();
    await waitFor(() =>
      expect(mocks.signUp).toHaveBeenCalledWith(
        'juan@mail.com',
        'secret1',
        'Juan P\u00e9rez',
        '+51987654321'
      )
    );
  });

  it('uses the selected country code', async () => {
    fillRequired();
    const select = screen.getByLabelText('C\u00f3digo de pa\u00eds') as HTMLSelectElement;
    const other = Array.from(select.options).find((o) => o.value !== 'PE')!;
    fireEvent.change(select, { target: { value: other.value } });
    type('N\u00famero de WhatsApp', '612345678');
    submit();
    await waitFor(() => expect(mocks.signUp).toHaveBeenCalled());
    const phone = mocks.signUp.mock.calls[0][3] as string;
    expect(phone).toMatch(/^\+\d+612345678$/);
    expect(phone.startsWith('+51')).toBe(false);
  });

  it('allows leaving the phone empty', async () => {
    fillRequired();
    submit();
    await waitFor(() =>
      expect(mocks.signUp).toHaveBeenCalledWith('juan@mail.com', 'secret1', 'Juan P\u00e9rez', '')
    );
  });

  it('rejects an invalid Peruvian number', async () => {
    fillRequired();
    type('N\u00famero de WhatsApp', '12345');
    submit();
    expect(await screen.findAllByText(/9 d\u00edgitos/)).not.toHaveLength(0);
    expect(mocks.signUp).not.toHaveBeenCalled();
  });
});