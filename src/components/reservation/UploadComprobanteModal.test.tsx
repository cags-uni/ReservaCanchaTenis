import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import UploadComprobanteModal from './UploadComprobanteModal';
import type { Reservation, ReservationStatus, PaymentStatus } from '@/types';

const mocks = vi.hoisted(() => ({ uploadComprobante: vi.fn() }));

vi.mock('@/lib/supabase', () => ({ supabase: { from: vi.fn(), auth: { getSession: vi.fn() } } }));
vi.mock('@/api/comprobantes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/comprobantes')>()),
  uploadComprobante: mocks.uploadComprobante,
}));

const make = (id: string, overrides: Partial<Reservation> = {}): Reservation => ({
  id,
  court_id: 1,
  user_id: 'user-1',
  date: '2026-06-17',
  start_hour: 8,
  status: 'confirmed' as ReservationStatus,
  payment_status: 'pending' as PaymentStatus,
  price: 40,
  customer_name: 'Juan P\u00e9rez',
  customer_phone: '+51987654321',
  voucher_url: null,
  block_reason: null,
  created_by: null,
  created_at: '2026-06-01T10:00:00Z',
  updated_at: '2026-06-01T10:00:00Z',
  ...overrides,
});

const R1 = make('r1', { court_id: 1, date: '2026-06-17', start_hour: 8, price: 40 });
const R2 = make('r2', { court_id: 2, date: '2026-06-18', start_hour: 18, price: 50 });
const R3 = make('r3', {
  court_id: 1,
  date: '2026-06-19',
  start_hour: 7,
  price: 30,
  payment_status: 'voucher_received' as PaymentStatus,
});

const png = (name = 'yape.png') => new File(['x'], name, { type: 'image/png' });

describe('UploadComprobanteModal', () => {
  const onClose = vi.fn();
  const onUploaded = vi.fn();

  const renderModal = (
    props: Partial<React.ComponentProps<typeof UploadComprobanteModal>> = {}
  ) =>
    render(
      <UploadComprobanteModal
        isOpen
        onClose={onClose}
        userId="user-1"
        reservations={[R1, R2, R3]}
        onUploaded={onUploaded}
        {...props}
      />
    );

  const card = (n: number) => screen.getByRole('region', { name: `Comprobante ${n}` });
  const check = (n: number, text: RegExp) =>
    within(card(n)).getByRole('checkbox', { name: new RegExp(`${text.source}.* en el comprobante ${n}`) });
  const send = (name = 'Enviar comprobante') => screen.getByRole('button', { name });

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.uploadComprobante.mockResolvedValue({ success: true });
    URL.createObjectURL = vi.fn(() => 'blob:preview');
    URL.revokeObjectURL = vi.fn();
  });
  afterEach(cleanup);

  describe('Reservations of a comprobante', () => {
    it('starts with every reservation selected', () => {
      renderModal();
      expect(check(1, /JUN 17/)).toBeChecked();
      expect(check(1, /JUN 18/)).toBeChecked();
      expect(check(1, /JUN 19/)).toBeChecked();
      expect(within(card(1)).getByText(/3 turnos seleccionados/)).toHaveTextContent('S/ 120.00');
    });

    it('starts with only the given reservations when a turn was chosen first', () => {
      renderModal({ initialSelectedIds: ['r2'] });
      expect(check(1, /JUN 17/)).not.toBeChecked();
      expect(check(1, /JUN 18/)).toBeChecked();
      expect(within(card(1)).getByText(/1 turno seleccionado/)).toHaveTextContent('S/ 50.00');
    });

    it('lets the client choose only some reservations and shows their subtotal', async () => {
      const user = userEvent.setup();
      renderModal();
      await user.click(check(1, /JUN 19/));
      await user.click(check(1, /JUN 18/));
      expect(within(card(1)).getByText(/1 turno seleccionado/)).toHaveTextContent('S/ 40.00');
    });

    it('selects and clears all with one checkbox', async () => {
      const user = userEvent.setup();
      renderModal({ initialSelectedIds: ['r1'] });
      const all = within(card(1)).getByRole('checkbox', { name: /^Todas las reservas \(3\)/ });
      expect(all).not.toBeChecked();
      await user.click(all);
      expect(check(1, /JUN 18/)).toBeChecked();
      expect(all).toBeChecked();
      await user.click(all);
      expect(check(1, /JUN 17/)).not.toBeChecked();
    });

    it('warns that a reservation already has a comprobante under review', () => {
      renderModal();
      expect(within(card(1)).getByText(/ya tiene un comprobante en revisi\u00f3n/)).toBeInTheDocument();
    });

    it('hides the "all" checkbox when there is a single reservation', () => {
      renderModal({ reservations: [R1] });
      expect(screen.queryByRole('checkbox', { name: /^Todas las reservas/ })).not.toBeInTheDocument();
    });
  });

  describe('Validation', () => {
    it('asks for the image', async () => {
      const user = userEvent.setup();
      renderModal();
      await user.click(send());
      expect(within(card(1)).getByRole('alert')).toHaveTextContent('Elige la imagen del comprobante.');
      expect(mocks.uploadComprobante).not.toHaveBeenCalled();
    });

    it('asks for at least one reservation', async () => {
      const user = userEvent.setup();
      renderModal({ initialSelectedIds: ['r1'] });
      await user.upload(within(card(1)).getByLabelText('Imagen del comprobante 1'), png());
      await user.click(check(1, /JUN 17/));
      await user.click(send());
      expect(within(card(1)).getByRole('alert')).toHaveTextContent('Elige al menos una reserva');
      expect(mocks.uploadComprobante).not.toHaveBeenCalled();
    });

    it('rejects a file that is not an image', async () => {
      const user = userEvent.setup({ applyAccept: false });
      renderModal();
      await user.upload(
        within(card(1)).getByLabelText('Imagen del comprobante 1'),
        new File(['x'], 'nota.pdf', { type: 'application/pdf' })
      );
      expect(within(card(1)).getByRole('alert')).toHaveTextContent('Usa una imagen JPG, PNG o WebP.');
    });
  });

  describe('Sending', () => {
    it('sends one comprobante for the selected reservations', async () => {
      const user = userEvent.setup();
      renderModal({ initialSelectedIds: ['r1', 'r2'] });
      const file = png();
      await user.upload(within(card(1)).getByLabelText('Imagen del comprobante 1'), file);
      await user.click(send());

      await waitFor(() => expect(onClose).toHaveBeenCalled());
      expect(mocks.uploadComprobante).toHaveBeenCalledTimes(1);
      expect(mocks.uploadComprobante).toHaveBeenCalledWith({
        userId: 'user-1',
        file,
        reservationIds: ['r1', 'r2'],
      });
      expect(onUploaded).toHaveBeenCalledTimes(1);
    });

    it('sends several comprobantes, each one for its own reservations', async () => {
      const user = userEvent.setup();
      renderModal({ initialSelectedIds: ['r1'] });
      const first = png('yape-1.png');
      const second = png('plin-2.png');

      await user.upload(within(card(1)).getByLabelText('Imagen del comprobante 1'), first);
      await user.click(screen.getByRole('button', { name: '+ Agregar otro comprobante' }));
      await user.upload(within(card(2)).getByLabelText('Imagen del comprobante 2'), second);
      await user.click(check(2, /JUN 18/));
      await user.click(check(2, /JUN 19/));

      expect(within(card(2)).getByText(/2 turnos seleccionados/)).toHaveTextContent('S/ 80.00');
      await user.click(send('Enviar 2 comprobantes'));

      await waitFor(() => expect(onClose).toHaveBeenCalled());
      expect(mocks.uploadComprobante.mock.calls.map(([p]) => [p.file.name, p.reservationIds])).toEqual([
        ['yape-1.png', ['r1']],
        ['plin-2.png', ['r2', 'r3']],
      ]);
      expect(onUploaded).toHaveBeenCalledTimes(1);
    });

    it('lets one comprobante cover reservations that another one also covers', async () => {
      const user = userEvent.setup();
      renderModal({ reservations: [R1, R2] });
      await user.upload(within(card(1)).getByLabelText('Imagen del comprobante 1'), png('a.png'));
      await user.click(screen.getByRole('button', { name: '+ Agregar otro comprobante' }));
      await user.upload(within(card(2)).getByLabelText('Imagen del comprobante 2'), png('b.png'));
      await user.click(check(2, /JUN 17/));
      await user.click(send('Enviar 2 comprobantes'));

      await waitFor(() => expect(mocks.uploadComprobante).toHaveBeenCalledTimes(2));
      expect(mocks.uploadComprobante.mock.calls[0][0].reservationIds).toEqual(['r1', 'r2']);
      expect(mocks.uploadComprobante.mock.calls[1][0].reservationIds).toEqual(['r1']);
    });

    it('validates every comprobante before uploading any', async () => {
      const user = userEvent.setup();
      renderModal();
      await user.upload(within(card(1)).getByLabelText('Imagen del comprobante 1'), png());
      await user.click(screen.getByRole('button', { name: '+ Agregar otro comprobante' }));
      await user.click(send('Enviar 2 comprobantes'));

      expect(within(card(2)).getByRole('alert')).toBeInTheDocument();
      expect(mocks.uploadComprobante).not.toHaveBeenCalled();
    });

    it('keeps only the failed comprobantes so they can be retried', async () => {
      mocks.uploadComprobante
        .mockResolvedValueOnce({ success: true })
        .mockResolvedValueOnce({ success: false, error: 'Sin conexi\u00f3n' });
      const user = userEvent.setup();
      renderModal({ reservations: [R1, R2], initialSelectedIds: ['r1'] });

      await user.upload(within(card(1)).getByLabelText('Imagen del comprobante 1'), png('a.png'));
      await user.click(screen.getByRole('button', { name: '+ Agregar otro comprobante' }));
      await user.upload(within(card(2)).getByLabelText('Imagen del comprobante 2'), png('b.png'));
      await user.click(check(2, /JUN 18/));
      await user.click(send('Enviar 2 comprobantes'));

      expect(await screen.findByText('Se guardaron 1 de 2 comprobantes. Revisa los que faltan.')).toBeInTheDocument();
      expect(onUploaded).toHaveBeenCalledTimes(1);
      expect(onClose).not.toHaveBeenCalled();
      // Only the one that failed remains
      expect(screen.getAllByRole('region')).toHaveLength(1);
      expect(screen.getByRole('alert')).toHaveTextContent('Sin conexi\u00f3n');
    });

    it('stays open and shows the error when the only comprobante fails', async () => {
      mocks.uploadComprobante.mockResolvedValue({ success: false, error: 'Sin conexi\u00f3n' });
      const user = userEvent.setup();
      renderModal();
      await user.upload(within(card(1)).getByLabelText('Imagen del comprobante 1'), png());
      await user.click(send());

      expect(await screen.findByText('Sin conexi\u00f3n')).toBeInTheDocument();
      expect(onUploaded).not.toHaveBeenCalled();
      expect(onClose).not.toHaveBeenCalled();
    });
  });

  describe('Several comprobantes', () => {
    it('removes a comprobante, but never the last one', async () => {
      const user = userEvent.setup();
      renderModal();
      expect(screen.queryByRole('button', { name: 'Quitar' })).not.toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: '+ Agregar otro comprobante' }));
      expect(screen.getAllByRole('region')).toHaveLength(2);

      await user.click(within(card(2)).getByRole('button', { name: 'Quitar' }));
      expect(screen.getAllByRole('region')).toHaveLength(1);
      expect(screen.queryByRole('button', { name: 'Quitar' })).not.toBeInTheDocument();
    });

    it('starts the new comprobante without reservations selected', async () => {
      const user = userEvent.setup();
      renderModal();
      await user.click(screen.getByRole('button', { name: '+ Agregar otro comprobante' }));
      expect(within(card(2)).getByText(/0 turnos seleccionados/)).toBeInTheDocument();
    });
  });

  it('closes with the cancel button', async () => {
    const user = userEvent.setup();
    renderModal();
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(onClose).toHaveBeenCalled();
  });
});