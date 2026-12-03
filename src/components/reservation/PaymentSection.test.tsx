import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import PaymentSection from './PaymentSection';
import type { PaymentMethod } from './PaymentSection';

// Helper function to create a mock file
function createMockFile(name: string, type: string, size: number): File {
  const file = new File(['mock-content'], name, { type });
  Object.defineProperty(file, 'size', { value: size });
  return file;
}

describe('PaymentSection', () => {
  let onMethodChange: (method: PaymentMethod) => void;
  let onVoucherUpload: (file: File) => Promise<void>;
  let onReferenceChange: (value: string) => void;
  const totalAmount = 150;

  beforeEach(() => {
    onMethodChange = vi.fn();
    onVoucherUpload = vi.fn().mockResolvedValue(undefined);
    onReferenceChange = vi.fn();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  const renderComponent = (props: Partial<Parameters<typeof PaymentSection>[0]> = {}) => {
    return render(
      <PaymentSection
        selectedMethod={props.selectedMethod || 'yape'}
        onMethodChange={onMethodChange}
        onVoucherUpload={onVoucherUpload}
        voucherPreview={props.voucherPreview || null}
        referenceNumber={props.referenceNumber || ''}
        onReferenceChange={onReferenceChange}
        totalAmount={totalAmount}
        {...props}
      />
    );
  };

  // ============================================
  // Test Group 1: Component Rendering
  // ============================================

  describe('Component Rendering', () => {
    it('renders payment method selection section', () => {
      renderComponent();
      expect(screen.getByText('Método de Pago')).toBeInTheDocument();
    });

    it('renders Yape, Plin, and Bank Transfer options', () => {
      renderComponent();
      expect(screen.getByRole('button', { name: 'Yape' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Plin' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Transferencia Bancaria' })).toBeInTheDocument();
    });

    it('renders reference number input section', () => {
      renderComponent();
      expect(screen.getByText('Número de Operación')).toBeInTheDocument();
      expect(screen.getByPlaceholderText('Ej: 00123456')).toBeInTheDocument();
    });

    it('renders voucher upload section', () => {
      renderComponent();
      expect(screen.getByText('Comprobante de Pago')).toBeInTheDocument();
    });

    it('renders total amount display', () => {
      renderComponent();
      expect(screen.getByText('Monto a pagar')).toBeInTheDocument();
      expect(screen.getByText('S/ 150.00')).toBeInTheDocument();
    });
  });

  // ============================================
  // Test Group 2: Payment Method Selection
  // ============================================

  describe('Payment Method Selection', () => {
    it('selects Yape by default', () => {
      renderComponent({ selectedMethod: 'yape' });
      const yapeButton = screen.getByRole('button', { name: 'Yape' });
      expect(yapeButton).toHaveClass('border-green-500');
    });

    it('highlights selected payment method', () => {
      renderComponent({ selectedMethod: 'plin' });
      const plinButton = screen.getByRole('button', { name: 'Plin' });
      expect(plinButton).toHaveClass('border-green-500');
    });

    it('calls onMethodChange when selecting a method', async () => {
      const user = userEvent.setup();
      renderComponent();
      const bankTransferButton = screen.getByRole('button', { name: 'Transferencia Bancaria' });
      await user.click(bankTransferButton);
      expect(onMethodChange).toHaveBeenCalledWith('bank_transfer');
    });

    it('shows Yape payment instructions when Yape is selected', () => {
      renderComponent({ selectedMethod: 'yape' });
      expect(screen.getByText('Monto a pagar')).toBeInTheDocument();
    });

    it('shows Plin payment instructions when Plin is selected', () => {
      renderComponent({ selectedMethod: 'plin' });
      expect(screen.getByText('Monto a pagar')).toBeInTheDocument();
    });

    it('shows bank transfer instructions when selected', () => {
      renderComponent({ selectedMethod: 'bank_transfer' });
      expect(screen.getByText('Banco de Crédito del Perú (BCP)')).toBeInTheDocument();
      expect(screen.getByText('123-45678901-0-12')).toBeInTheDocument();
    });

    it('does not show amount for bank transfer', () => {
      renderComponent({ selectedMethod: 'bank_transfer' });
      expect(screen.queryByText('Monto a pagar')).not.toBeInTheDocument();
    });

    it('displays payment amount in instructions for Yape', () => {
      renderComponent({ selectedMethod: 'yape' });
      expect(screen.getByText('S/ 150.00')).toBeInTheDocument();
    });

    it('displays payment amount in instructions for Plin', () => {
      renderComponent({ selectedMethod: 'plin' });
      expect(screen.getByText('S/ 150.00')).toBeInTheDocument();
    });

    it('displays phone number for Yape', () => {
      renderComponent({ selectedMethod: 'yape' });
      expect(screen.getByText('999-888-777')).toBeInTheDocument();
    });

    it('displays phone number for Plin', () => {
      renderComponent({ selectedMethod: 'plin' });
      expect(screen.getByText('999-888-777')).toBeInTheDocument();
    });
  });

  // ============================================
  // Test Group 3: Voucher Upload
  // ============================================

  describe('Voucher Upload', () => {
    it('shows upload area by default', () => {
      renderComponent();
      expect(screen.getByText(/Click para seleccionar imagen/)).toBeInTheDocument();
    });

    it('accepts valid JPEG file', async () => {
      const user = userEvent.setup();
      const mockFile = createMockFile('voucher.jpg', 'image/jpeg', 1024 * 1024);
      renderComponent();
      const fileInput = document.body.querySelector('input[type="file"]') as HTMLInputElement;
      await user.upload(fileInput, mockFile);
      expect(onVoucherUpload).toHaveBeenCalledWith(mockFile);
    });

    it('accepts valid PNG file', async () => {
      const user = userEvent.setup();
      const mockFile = createMockFile('voucher.png', 'image/png', 1024 * 1024);
      renderComponent();
      const fileInput = document.body.querySelector('input[type="file"]') as HTMLInputElement;
      await user.upload(fileInput, mockFile);
      expect(onVoucherUpload).toHaveBeenCalledWith(mockFile);
    });

    it('accepts WEBP file', async () => {
      const user = userEvent.setup();
      const mockFile = createMockFile('voucher.webp', 'image/webp', 1024 * 1024);
      renderComponent();
      const fileInput = document.body.querySelector('input[type="file"]') as HTMLInputElement;
      await user.upload(fileInput, mockFile);
      expect(onVoucherUpload).toHaveBeenCalledWith(mockFile);
    });

    it('does not call onVoucherUpload for PDF file type', async () => {
      const user = userEvent.setup();
      const mockFile = createMockFile('document.pdf', 'application/pdf', 1024 * 1024);
      renderComponent();
      const fileInput = document.body.querySelector('input[type="file"]') as HTMLInputElement;
      await user.upload(fileInput, mockFile);
      expect(onVoucherUpload).not.toHaveBeenCalled();
    });

    it('accepts file at exactly 5MB limit', async () => {
      const user = userEvent.setup();
      const mockFile = createMockFile('voucher.jpg', 'image/jpeg', 5 * 1024 * 1024);
      renderComponent();
      const fileInput = document.body.querySelector('input[type="file"]') as HTMLInputElement;
      await user.upload(fileInput, mockFile);
      expect(onVoucherUpload).toHaveBeenCalledWith(mockFile);
    });

    it('accepts file smaller than 5MB', async () => {
      const user = userEvent.setup();
      const mockFile = createMockFile('voucher.jpg', 'image/jpeg', 4 * 1024 * 1024);
      renderComponent();
      const fileInput = document.body.querySelector('input[type="file"]') as HTMLInputElement;
      await user.upload(fileInput, mockFile);
      expect(onVoucherUpload).toHaveBeenCalledWith(mockFile);
    });

    it('does not call onVoucherUpload for file larger than 5MB', async () => {
      const user = userEvent.setup();
      const mockFile = createMockFile('voucher.jpg', 'image/jpeg', 6 * 1024 * 1024);
      renderComponent();
      const fileInput = document.body.querySelector('input[type="file"]') as HTMLInputElement;
      await user.upload(fileInput, mockFile);
      expect(onVoucherUpload).not.toHaveBeenCalled();
    });
  });

  // ============================================
  // Test Group 4: Image Preview
  // ============================================

  describe('Image Preview', () => {
    it('displays voucher preview when provided', () => {
      const previewUrl = 'https://example.com/voucher.jpg';
      renderComponent({ voucherPreview: previewUrl });
      const image = screen.getByAltText('Comprobante de pago');
      expect(image).toBeInTheDocument();
      expect(image).toHaveAttribute('src', previewUrl);
    });

    it('hides upload text when preview is shown', () => {
      const previewUrl = 'https://example.com/voucher.jpg';
      renderComponent({ voucherPreview: previewUrl });
      expect(screen.queryByText(/Click para seleccionar/)).not.toBeInTheDocument();
    });

    it('shows remove button when preview is displayed', () => {
      const previewUrl = 'https://example.com/voucher.jpg';
      renderComponent({ voucherPreview: previewUrl });
      expect(screen.getByRole('button', { name: /Eliminar/ })).toBeInTheDocument();
    });
  });

  // ============================================
  // Test Group 5: Remove Voucher
  // ============================================

  describe('Remove Voucher', () => {
    it('calls onReferenceChange when removing voucher', async () => {
      const user = userEvent.setup();
      const previewUrl = 'https://example.com/voucher.jpg';
      renderComponent({ voucherPreview: previewUrl, referenceNumber: '123456' });
      const removeButton = screen.getByRole('button', { name: /Eliminar/ });
      await user.click(removeButton);
      // Component calls onReferenceChange with current reference number value
      expect(onReferenceChange).toHaveBeenCalled();
    });
  });

  // ============================================
  // Test Group 6: Upload Progress
  // ============================================

  describe('Upload Progress', () => {
    it('shows loading spinner during upload', async () => {
      const user = userEvent.setup();
      onVoucherUpload = vi.fn().mockImplementation(() => new Promise(r => setTimeout(r, 100)));
      const mockFile = createMockFile('voucher.jpg', 'image/jpeg', 1024 * 1024);
      renderComponent({ voucherPreview: null });
      const fileInput = document.body.querySelector('input[type="file"]') as HTMLInputElement;
      await user.upload(fileInput, mockFile);
      expect(screen.getByText('Subiendo comprobante...')).toBeInTheDocument();
    });
  });

  // ============================================
  // Test Group 7: Reference Number Input
  // ============================================

  describe('Reference Number Input', () => {
    it('calls onReferenceChange when input changes', async () => {
      const user = userEvent.setup();
      renderComponent();
      const input = screen.getByPlaceholderText('Ej: 00123456');
      await user.type(input, '1');
      expect(onReferenceChange).toHaveBeenCalled();
    });

    it('displays current reference number', () => {
      renderComponent({ referenceNumber: '987654' });
      const input = screen.getByPlaceholderText('Ej: 00123456');
      expect(input).toHaveValue('987654');
    });
  });

  // ============================================
  // Test Group 8: Error Handling
  // ============================================

  describe('Error Handling', () => {
    it('does not call onVoucherUpload for invalid file type', async () => {
      const user = userEvent.setup();
      const mockFile = createMockFile('document.pdf', 'application/pdf', 1024 * 1024);
      renderComponent();
      const fileInput = document.body.querySelector('input[type="file"]') as HTMLInputElement;
      await user.upload(fileInput, mockFile);
      expect(onVoucherUpload).not.toHaveBeenCalled();
    });

    it('does not call onVoucherUpload for oversized file', async () => {
      const user = userEvent.setup();
      const mockFile = createMockFile('voucher.jpg', 'image/jpeg', 6 * 1024 * 1024);
      renderComponent();
      const fileInput = document.body.querySelector('input[type="file"]') as HTMLInputElement;
      await user.upload(fileInput, mockFile);
      expect(onVoucherUpload).not.toHaveBeenCalled();
    });

    it('displays upload failure error when onVoucherUpload rejects', async () => {
      const user = userEvent.setup();
      onVoucherUpload = vi.fn().mockRejectedValue(new Error('Upload failed'));
      const mockFile = createMockFile('voucher.jpg', 'image/jpeg', 1024 * 1024);
      renderComponent();
      const fileInput = document.body.querySelector('input[type="file"]') as HTMLInputElement;
      await user.upload(fileInput, mockFile);
      expect(screen.getByText(/Error al subir el comprobante/)).toBeInTheDocument();
    });
  });

  // ============================================
  // Test Group 9: Voucher Requirement
  // ============================================

  describe('Voucher Requirement', () => {
    it('shows mandatory voucher message when no preview', () => {
      renderComponent({ voucherPreview: null });
      expect(screen.getByText(/Es obligatorio subir el comprobante/)).toBeInTheDocument();
    });

    it('hides mandatory message when voucher is uploaded', () => {
      const previewUrl = 'https://example.com/voucher.jpg';
      renderComponent({ voucherPreview: previewUrl });
      expect(screen.queryByText(/Es obligatorio/)).not.toBeInTheDocument();
    });
  });

  // ============================================
  // Test Group 10: Edge Cases
  // ============================================

  describe('Edge Cases', () => {
    it('handles empty reference number', () => {
      renderComponent({ referenceNumber: '' });
      const input = screen.getByPlaceholderText('Ej: 00123456');
      expect(input).toHaveValue('');
    });

    it('handles zero amount', () => {
      renderComponent({ totalAmount: 0 });
      expect(screen.getByText('S/ 0.00')).toBeInTheDocument();
    });

    it('handles large amount', () => {
      renderComponent({ totalAmount: 10000 });
      expect(screen.getByText('S/ 10000.00')).toBeInTheDocument();
    });

    it('shows decimal amount correctly', () => {
      renderComponent({ totalAmount: 150.50 });
      expect(screen.getByText('S/ 150.50')).toBeInTheDocument();
    });

    it('handles multiple payment method changes', async () => {
      const user = userEvent.setup();
      renderComponent();
      await user.click(screen.getByRole('button', { name: 'Plin' }));
      expect(onMethodChange).toHaveBeenCalledWith('plin');
      await user.click(screen.getByRole('button', { name: 'Transferencia Bancaria' }));
      expect(onMethodChange).toHaveBeenCalledWith('bank_transfer');
      await user.click(screen.getByRole('button', { name: 'Yape' }));
      expect(onMethodChange).toHaveBeenCalledWith('yape');
    });
  });
});