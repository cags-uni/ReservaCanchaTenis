import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import ReservationSummary from './ReservationSummary';
import { formatDateToISO } from '@/lib/dateUtils';

describe('ReservationSummary', () => {
  const defaultProps = {
    courtId: 1,
    date: formatDateToISO(new Date(2024, 0, 15)), // January 15, 2024 (Monday)
    startHour: 8,
    pricePerHour: 50,
    duration: 1,
    userName: 'Juan Pérez',
    userPhone: '999999999',
  };

  it('renders court name correctly', () => {
    render(<ReservationSummary {...defaultProps} />);

    expect(screen.getByText('Cancha 1')).toBeInTheDocument();
  });

  it('renders court 2 name correctly', () => {
    render(<ReservationSummary {...defaultProps} courtId={2} />);

    expect(screen.getByText('Cancha 2')).toBeInTheDocument();
  });

  it('displays formatted date correctly', () => {
    render(<ReservationSummary {...defaultProps} />);

    // Date should be formatted as "Lunes 15 de Enero, 2024"
    expect(screen.getByText('Lunes 15 de Enero, 2024')).toBeInTheDocument();
  });

  it('displays time range correctly', () => {
    render(<ReservationSummary {...defaultProps} />);

    expect(screen.getByText('08:00 - 09:00')).toBeInTheDocument();
  });

  it('displays duration correctly for single hour', () => {
    render(<ReservationSummary {...defaultProps} />);

    expect(screen.getByText('1 hora')).toBeInTheDocument();
  });

  it('displays duration correctly for multiple hours', () => {
    render(<ReservationSummary {...defaultProps} duration={2} />);

    expect(screen.getByText('2 horas')).toBeInTheDocument();
  });

  it('displays price per hour correctly', () => {
    render(<ReservationSummary {...defaultProps} />);

    const row = screen.getByText('Precio por hora').parentElement;
    expect(row).toHaveTextContent('S/ 50.00');
  });

  it('displays total price correctly for single hour', () => {
    render(<ReservationSummary {...defaultProps} />);

    const totalElement = screen.getByText('Total');
    expect(totalElement).toBeInTheDocument();

    // Total should be S/ 50.00 (the price per hour shows the same amount in its own row)
    expect(totalElement.parentElement).toHaveTextContent('S/ 50.00');
    expect(screen.getAllByText('S/ 50.00')).toHaveLength(2);
  });

  it('displays total price correctly for multiple hours', () => {
    render(<ReservationSummary {...defaultProps} pricePerHour={50} duration={3} />);

    // Total should be S/ 150.00 (50 * 3)
    const totalPrice = screen.getByText('S/ 150.00');
    expect(totalPrice).toBeInTheDocument();
  });

  it('displays user name correctly', () => {
    render(<ReservationSummary {...defaultProps} />);

    expect(screen.getByText('Nombre')).toBeInTheDocument();
    expect(screen.getByText('Juan Pérez')).toBeInTheDocument();
  });

  it('displays user phone correctly', () => {
    render(<ReservationSummary {...defaultProps} />);

    expect(screen.getByText('Teléfono')).toBeInTheDocument();
    expect(screen.getByText('999999999')).toBeInTheDocument();
  });

  it('applies custom className', () => {
    const { container } = render(
      <ReservationSummary {...defaultProps} className="custom-summary" />
    );

    expect(container.firstElementChild).toHaveClass('custom-summary');
  });

  it('renders with tennis court icon', () => {
    render(<ReservationSummary {...defaultProps} />);

    // Should have an SVG icon (the tennis ball clock icon)
    const icons = document.querySelectorAll('svg');
    expect(icons.length).toBeGreaterThan(0);
  });

  it('renders all expected sections', () => {
    render(<ReservationSummary {...defaultProps} />);

    // Check for section headers
    expect(screen.getByText('Detalle del precio')).toBeInTheDocument();
    expect(screen.getByText('Datos del cliente')).toBeInTheDocument();
  });

  it('handles string date input', () => {
    render(<ReservationSummary {...defaultProps} date="2024-06-20" />);

    // Should render without errors with string date
    expect(screen.getByText(/Jueves|20 de Junio/)).toBeInTheDocument();
  });

  it('handles Date object input', () => {
    render(<ReservationSummary {...defaultProps} date={new Date(2024, 5, 20)} />);

    // A local Date must keep its calendar day (new Date('2024-06-20') would be UTC midnight,
    // i.e. the 19th in Lima)
    expect(screen.getByText('Jueves 20 de Junio, 2024')).toBeInTheDocument();
  });

  it('displays duration multiplier when greater than 1', () => {
    render(<ReservationSummary {...defaultProps} pricePerHour={40} duration={2} />);

    // Should show "× 2" for the duration multiplier
    expect(screen.getByText('× 2')).toBeInTheDocument();
  });

  it('renders with correct tennis green color theme', () => {
    render(<ReservationSummary {...defaultProps} />);

    // The court icon or badge should have tennis green color
    const tennisGreenElement = screen.getByText('Cancha de tenis');
    expect(tennisGreenElement).toHaveClass('text-green-600');
  });
});