import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import PaymentInstructions from './PaymentInstructions';
import type { PaymentInfo } from '@/hooks/usePaymentInfo';

const FULL: PaymentInfo = {
  yapeNumber: '987654321',
  plinNumber: '911222333',
  yapeQrUrl: 'https://example.com/qr.png',
  bankName: 'Banco de la Naci\u00f3n',
  bankAccount: '123-4567890',
  bankCci: '002-123-456789',
  whatsappNumber: '51999888777',
};
const EMPTY: PaymentInfo = {
  yapeNumber: '',
  plinNumber: '',
  yapeQrUrl: '',
  bankName: '',
  bankAccount: '',
  bankCci: '',
  whatsappNumber: '',
};

const renderIt = (props: Partial<React.ComponentProps<typeof PaymentInstructions>> = {}) =>
  render(<PaymentInstructions amount={120} count={2} info={FULL} {...props} />);

describe('PaymentInstructions', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('shows the amount to pay and how many reservations it covers', () => {
    renderIt();
    expect(screen.getByRole('region', { name: 'C\u00f3mo pagar' })).toHaveTextContent(/S\/\s*120\.00/);
    expect(screen.getByRole('region')).toHaveTextContent('(2 reservas)');
  });

  it('does not repeat the count for a single reservation', () => {
    renderIt({ amount: 60, count: 1 });
    expect(screen.getByRole('region')).not.toHaveTextContent('reservas)');
  });

  it('shows Yape with its number and its QR code', () => {
    renderIt();
    expect(screen.getByText('987 654 321')).toBeInTheDocument();
    expect(screen.getByAltText('C\u00f3digo QR de Yape')).toHaveAttribute('src', 'https://example.com/qr.png');
  });

  it('shows Plin', () => {
    renderIt();
    expect(screen.getByText('Plin')).toBeInTheDocument();
    expect(screen.getByText('911 222 333')).toBeInTheDocument();
  });

  it('shows the bank transfer data with the name of the bank', () => {
    renderIt();
    expect(screen.getByText(/Transferencia bancaria \u00b7 Banco de la Naci\u00f3n/)).toBeInTheDocument();
    expect(screen.getByText('123-4567890')).toBeInTheDocument();
    expect(screen.getByText('002-123-456789')).toBeInTheDocument();
  });

  it('shows only what the club filled in', () => {
    renderIt({ info: { ...EMPTY, plinNumber: '911222333' } });
    expect(screen.getByText('Plin')).toBeInTheDocument();
    expect(screen.queryByText('Yape')).not.toBeInTheDocument();
    expect(screen.queryByText(/Transferencia bancaria/)).not.toBeInTheDocument();
    expect(screen.queryByAltText('C\u00f3digo QR de Yape')).not.toBeInTheDocument();
  });

  it('shows the QR even when there is no Yape number', () => {
    renderIt({ info: { ...EMPTY, yapeQrUrl: 'https://example.com/qr.png' } });
    expect(screen.getByAltText('C\u00f3digo QR de Yape')).toBeInTheDocument();
  });

  it('says so when the club has not published its accounts, and offers to write', () => {
    renderIt({ info: { ...EMPTY, whatsappNumber: '51999888777' } });
    expect(screen.getByText(/a\u00fan no public\u00f3 sus cuentas de pago/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Consultar al club por WhatsApp' })).toHaveAttribute(
      'href',
      expect.stringContaining('https://web.whatsapp.com/send?phone=51999888777&text=')
    );
  });

  it('links to the WhatsApp of the club when there are accounts too', () => {
    renderIt();
    const link = screen.getByRole('link', { name: 'Consultar al club por WhatsApp' });
    expect(link).toHaveAttribute('target', '_blank');
    expect(link.getAttribute('rel')).toContain('noopener');
  });

  it('has no WhatsApp link without a valid club number', () => {
    renderIt({ info: { ...FULL, whatsappNumber: '' } });
    expect(screen.queryByRole('link', { name: /WhatsApp/ })).not.toBeInTheDocument();
  });

  it('says that the accounts are loading', () => {
    renderIt({ info: null, loading: true });
    expect(screen.getByRole('status')).toHaveTextContent('Cargando las cuentas de pago');
    expect(screen.queryByText('Yape')).not.toBeInTheDocument();
  });

  it('says when the accounts could not be loaded', () => {
    renderIt({ info: null, failed: true });
    expect(screen.getByRole('alert')).toHaveTextContent('No pudimos cargar las cuentas de pago');
  });

  describe('Copy', () => {
    it('copies a number and says it was copied', async () => {
      const writeText = vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
      renderIt();

      fireEvent.click(screen.getByRole('button', { name: 'Copiar n\u00famero de Yape' }));
      await waitFor(() => expect(writeText).toHaveBeenCalledWith('987654321'));
      expect(await screen.findByText('Copiado')).toBeInTheDocument();
    });

    it('copies the account and the CCI as they are written', async () => {
      const writeText = vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
      renderIt();

      fireEvent.click(screen.getByRole('button', { name: 'Copiar n\u00famero de cuenta' }));
      fireEvent.click(screen.getByRole('button', { name: 'Copiar CCI' }));
      await waitFor(() => expect(writeText).toHaveBeenCalledTimes(2));
      expect(writeText).toHaveBeenNthCalledWith(1, '123-4567890');
      expect(writeText).toHaveBeenNthCalledWith(2, '002-123-456789');
    });

    it('does nothing wrong when the browser cannot copy', async () => {
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
        configurable: true,
      });
      renderIt();

      fireEvent.click(screen.getByRole('button', { name: 'Copiar n\u00famero de Yape' }));
      await waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalled());
      expect(screen.queryByText('Copiado')).not.toBeInTheDocument();
      // The number stays on screen to copy by hand
      expect(screen.getByText('987 654 321')).toBeInTheDocument();
    });
  });
});