import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import WhatsAppButton from './WhatsAppButton';

describe('WhatsAppButton', () => {
  it('links to WhatsApp with the country code and the encoded message', () => {
    render(<WhatsAppButton phone="+51987654321" message="Hola mundo" />);

    const link = screen.getByRole('link');
    expect(link).toHaveAttribute('href', 'https://web.whatsapp.com/send?phone=51987654321&text=Hola%20mundo');
  });

  it('adds the Peruvian code to legacy numbers saved without it', () => {
    render(<WhatsAppButton phone="987654321" message="Hola" />);
    expect(screen.getByRole('link')).toHaveAttribute('href', 'https://web.whatsapp.com/send?phone=51987654321&text=Hola');
  });

  it('keeps the code of other countries', () => {
    render(<WhatsAppButton phone="+573001234567" message="Hola" />);
    expect(screen.getByRole('link')).toHaveAttribute('href', 'https://web.whatsapp.com/send?phone=573001234567&text=Hola');
  });

  it('opens in a new tab without leaking the opener', () => {
    render(<WhatsAppButton phone="+51987654321" message="Hola" />);

    const link = screen.getByRole('link');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link.getAttribute('rel')).toContain('noopener');
    expect(link.getAttribute('rel')).toContain('noreferrer');
  });

  it('names the recipient for screen readers', () => {
    render(<WhatsAppButton phone="+51987654321" message="Hola" recipientName="Juan" />);
    expect(screen.getByRole('link', { name: /WhatsApp a Juan/ })).toBeInTheDocument();
  });

  it('shows the default and custom labels', () => {
    const { rerender } = render(<WhatsAppButton phone="+51987654321" message="Hola" />);
    expect(screen.getByText('WhatsApp')).toBeInTheDocument();

    rerender(<WhatsAppButton phone="+51987654321" message="Hola" label="Escribir" />);
    expect(screen.getByText('Escribir')).toBeInTheDocument();
  });

  it('renders nothing when the phone is empty or unusable', () => {
    const { container, rerender } = render(<WhatsAppButton phone="" message="Hola" />);
    expect(container).toBeEmptyDOMElement();

    rerender(<WhatsAppButton phone="123" message="Hola" />);
    expect(container).toBeEmptyDOMElement();
  });
});