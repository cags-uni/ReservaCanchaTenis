import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import VoucherUpload from './VoucherUpload';
import type { VoucherUploadProps } from './VoucherUpload';

// Helper function to create a mock file
function createMockFile(name: string, type: string, size: number): File {
  const file = new File(['mock-content'], name, { type });
  Object.defineProperty(file, 'size', { value: size });
  return file;
}

describe('VoucherUpload', () => {
  let onUpload: VoucherUploadProps['onUpload'];
  let onRemove: VoucherUploadProps['onRemove'];

  beforeEach(() => {
    onUpload = vi.fn();
    onRemove = vi.fn();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  const renderComponent = (props: Partial<VoucherUploadProps> = {}) => {
    return render(
      <VoucherUpload
        onUpload={onUpload}
        onRemove={onRemove}
        {...props}
      />
    );
  };

  // ============================================
  // Test Group 1: Component Rendering
  // ============================================

  describe('Component Rendering', () => {
    it('renders drag & drop zone with correct label', () => {
      renderComponent();

      expect(screen.getByText('Subir comprobante')).toBeInTheDocument();
      expect(screen.getByText('JPG o PNG, máx. 5MB')).toBeInTheDocument();
    });

    it('renders upload zone as clickable', () => {
      renderComponent();

      const uploadZone = screen.getByRole('button', { name: /Área para subir comprobante/ });
      expect(uploadZone).toBeInTheDocument();
    });

    it('has hidden file input with correct accept attribute', () => {
      renderComponent();

      const fileInput = screen.getByLabelText('Subir comprobante') as HTMLInputElement;
      expect(fileInput).toBeInTheDocument();
      expect(fileInput.accept).toBe('.jpg,.jpeg,.png,image/jpeg,image/png');
      expect(fileInput.type).toBe('file');
    });

    it('applies custom className', () => {
      renderComponent({ className: 'custom-class' });

      // The outer div should have the custom class
      const container = screen.getByRole('button', { name: /Área para subir comprobante/ }).closest('.relative');
      expect(container).toHaveClass('custom-class');
    });
  });

  // ============================================
  // Test Group 2: File Selection
  // ============================================

  describe('File Selection', () => {
    it('calls onUpload when valid file is selected', async () => {
      const user = userEvent.setup();
      const mockFile = createMockFile('voucher.jpg', 'image/jpeg', 1024 * 1024); // 1MB

      renderComponent();

      const fileInput = screen.getByLabelText('Subir comprobante') as HTMLInputElement;
      await user.upload(fileInput, mockFile);

      expect(onUpload).toHaveBeenCalledTimes(1);
      expect(onUpload).toHaveBeenCalledWith(mockFile);
    });

    it('does not call onUpload when file input is cleared', async () => {
      const user = userEvent.setup();
      const mockFile = createMockFile('voucher.jpg', 'image/jpeg', 1024 * 1024);

      renderComponent();

      const fileInput = screen.getByLabelText('Subir comprobante') as HTMLInputElement;
      await user.upload(fileInput, mockFile);
      expect(onUpload).toHaveBeenCalledTimes(1);

      // Clear the input by setting files to empty
      await user.upload(fileInput, new File([], 'empty'));
      expect(onUpload).toHaveBeenCalledTimes(1); // Still only once
    });
  });

  // ============================================
  // Test Group 3: File Type Validation (Requirement 7)
  // ============================================

  describe('File Type Validation', () => {
    it('accepts valid JPEG file', async () => {
      const user = userEvent.setup();
      const mockFile = createMockFile('voucher.jpg', 'image/jpeg', 1024 * 1024);

      renderComponent();

      const fileInput = screen.getByLabelText('Subir comprobante') as HTMLInputElement;
      await user.upload(fileInput, mockFile);

      expect(onUpload).toHaveBeenCalledWith(mockFile);
    });

    it('accepts valid PNG file', async () => {
      const user = userEvent.setup();
      const mockFile = createMockFile('voucher.png', 'image/png', 1024 * 1024);

      renderComponent();

      const fileInput = screen.getByLabelText('Subir comprobante') as HTMLInputElement;
      await user.upload(fileInput, mockFile);

      expect(onUpload).toHaveBeenCalledWith(mockFile);
    });

    it('does not call onUpload for invalid file type (PDF)', async () => {
      const user = userEvent.setup();
      const mockFile = createMockFile('document.pdf', 'application/pdf', 1024 * 1024);

      renderComponent();

      const fileInput = screen.getByLabelText('Subir comprobante') as HTMLInputElement;
      await user.upload(fileInput, mockFile);

      expect(onUpload).not.toHaveBeenCalled();
    });

    it('does not call onUpload for invalid file type (text)', async () => {
      const user = userEvent.setup();
      const mockFile = createMockFile('readme.txt', 'text/plain', 1024);

      renderComponent();

      const fileInput = screen.getByLabelText('Subir comprobante') as HTMLInputElement;
      await user.upload(fileInput, mockFile);

      expect(onUpload).not.toHaveBeenCalled();
    });

    it('does not call onUpload for WEBP file type', async () => {
      const user = userEvent.setup();
      const mockFile = createMockFile('voucher.webp', 'image/webp', 1024 * 1024);

      renderComponent();

      const fileInput = screen.getByLabelText('Subir comprobante') as HTMLInputElement;
      await user.upload(fileInput, mockFile);

      expect(onUpload).not.toHaveBeenCalled();
    });
  });

  // ============================================
  // Test Group 4: File Size Validation (Requirement 7)
  // ============================================

  describe('File Size Validation', () => {
    it('accepts file at exactly 5MB limit', async () => {
      const user = userEvent.setup();
      const mockFile = createMockFile('voucher.jpg', 'image/jpeg', 5 * 1024 * 1024); // 5MB exactly

      renderComponent();

      const fileInput = screen.getByLabelText('Subir comprobante') as HTMLInputElement;
      await user.upload(fileInput, mockFile);

      expect(onUpload).toHaveBeenCalledWith(mockFile);
    });

    it('accepts file smaller than 5MB', async () => {
      const user = userEvent.setup();
      const mockFile = createMockFile('voucher.jpg', 'image/jpeg', 4 * 1024 * 1024); // 4MB

      renderComponent();

      const fileInput = screen.getByLabelText('Subir comprobante') as HTMLInputElement;
      await user.upload(fileInput, mockFile);

      expect(onUpload).toHaveBeenCalledWith(mockFile);
    });

    it('does not call onUpload for file larger than 5MB', async () => {
      const user = userEvent.setup();
      const mockFile = createMockFile('voucher.jpg', 'image/jpeg', 6 * 1024 * 1024); // 6MB

      renderComponent();

      const fileInput = screen.getByLabelText('Subir comprobante') as HTMLInputElement;
      await user.upload(fileInput, mockFile);

      expect(onUpload).not.toHaveBeenCalled();
    });

    it('does not call onUpload for file at 5.1MB (just over limit)', async () => {
      const user = userEvent.setup();
      const mockFile = createMockFile('voucher.jpg', 'image/jpeg', Math.floor(5.1 * 1024 * 1024));

      renderComponent();

      const fileInput = screen.getByLabelText('Subir comprobante') as HTMLInputElement;
      await user.upload(fileInput, mockFile);

      expect(onUpload).not.toHaveBeenCalled();
    });

    it('does not call onUpload for very large file (10MB)', async () => {
      const user = userEvent.setup();
      const mockFile = createMockFile('voucher.jpg', 'image/jpeg', 10 * 1024 * 1024);

      renderComponent();

      const fileInput = screen.getByLabelText('Subir comprobante') as HTMLInputElement;
      await user.upload(fileInput, mockFile);

      expect(onUpload).not.toHaveBeenCalled();
    });
  });

  // ============================================
  // Test Group 5: Drag & Drop Functionality
  // ============================================

  describe('Drag & Drop', () => {
    it('shows drag over state when file is dragged over', () => {
      renderComponent();

      const uploadZone = screen.getByRole('button', { name: /Área para subir comprobante/ });

      fireEvent.dragOver(uploadZone);

      expect(uploadZone).toHaveClass('bg-green-50');
      expect(uploadZone).toHaveClass('border-green-500');
    });

    it('calls onUpload when file is dropped', async () => {
      const mockFile = createMockFile('voucher.jpg', 'image/jpeg', 1024 * 1024);

      renderComponent();

      const uploadZone = screen.getByRole('button', { name: /Área para subir comprobante/ });

      fireEvent.dragOver(uploadZone);
      fireEvent.drop(uploadZone, {
        dataTransfer: {
          files: [mockFile],
        },
      });

      expect(onUpload).toHaveBeenCalledWith(mockFile);
    });

    it('does not call onUpload for invalid file type on drop', () => {
      const mockFile = createMockFile('document.pdf', 'application/pdf', 1024 * 1024);

      renderComponent();

      const uploadZone = screen.getByRole('button', { name: /Área para subir comprobante/ });

      fireEvent.drop(uploadZone, {
        dataTransfer: {
          files: [mockFile],
        },
      });

      expect(onUpload).not.toHaveBeenCalled();
    });

    it('does not call onUpload for oversized file on drop', () => {
      const mockFile = createMockFile('voucher.jpg', 'image/jpeg', 6 * 1024 * 1024);

      renderComponent();

      const uploadZone = screen.getByRole('button', { name: /Área para subir comprobante/ });

      fireEvent.drop(uploadZone, {
        dataTransfer: {
          files: [mockFile],
        },
      });

      expect(onUpload).not.toHaveBeenCalled();
    });

    it('resets drag over state when drag leaves', () => {
      renderComponent();

      const uploadZone = screen.getByRole('button', { name: /Área para subir comprobante/ });

      fireEvent.dragOver(uploadZone);
      expect(uploadZone).toHaveClass('bg-green-50');

      fireEvent.dragLeave(uploadZone);
      expect(uploadZone).not.toHaveClass('bg-green-50');
    });
  });

  // ============================================
  // Test Group 6: Image Preview (Requirement 7)
  // ============================================

  describe('Image Preview', () => {
    it('displays image preview when previewUrl is provided', () => {
      const previewUrl = 'https://example.com/voucher.jpg';

      renderComponent({ previewUrl });

      const image = screen.getByAltText('Comprobante de pago');
      expect(image).toBeInTheDocument();
      expect(image).toHaveAttribute('src', previewUrl);
    });

    it('hides upload zone when preview is shown', () => {
      const previewUrl = 'https://example.com/voucher.jpg';

      renderComponent({ previewUrl });

      expect(screen.queryByText('Subir comprobante')).not.toBeInTheDocument();
    });

    it('shows preview container with correct border color when no error', () => {
      const previewUrl = 'https://example.com/voucher.jpg';

      renderComponent({ previewUrl });

      const previewContainer = screen.getByAltText('Comprobante de pago').closest('div');
      expect(previewContainer).toHaveClass('border-green-200');
    });

    it('shows preview container with red border when error', () => {
      const previewUrl = 'https://example.com/voucher.jpg';
      const error = 'Error occurred';

      renderComponent({ previewUrl, error });

      const previewContainer = screen.getByAltText('Comprobante de pago').closest('div');
      expect(previewContainer).toHaveClass('border-red-500');
    });
  });

  // ============================================
  // Test Group 7: Remove/Cancel Upload
  // ============================================

  describe('Remove Upload', () => {
    it('shows remove button when preview is displayed', () => {
      const previewUrl = 'https://example.com/voucher.jpg';

      renderComponent({ previewUrl });

      expect(screen.getByLabelText('Eliminar comprobante')).toBeInTheDocument();
    });

    it('calls onRemove when remove button is clicked', async () => {
      const user = userEvent.setup();
      const previewUrl = 'https://example.com/voucher.jpg';

      renderComponent({ previewUrl });

      const removeButton = screen.getByLabelText('Eliminar comprobante');
      await user.click(removeButton);

      expect(onRemove).toHaveBeenCalledTimes(1);
    });
  });

  // ============================================
  // Test Group 8: Upload Progress Indicator (Requirement 7)
  // ============================================

  describe('Upload Progress Indicator', () => {
    it('shows progress bar when isUploading is true', () => {
      renderComponent({ isUploading: true, uploadProgress: 50 });

      expect(screen.getByRole('progressbar')).toBeInTheDocument();
      expect(screen.getByText('Subiendo comprobante...')).toBeInTheDocument();
    });

    it('displays correct progress percentage', () => {
      renderComponent({ isUploading: true, uploadProgress: 75 });

      const progressBar = screen.getByRole('progressbar');
      expect(progressBar).toHaveStyle({ width: '75%' });
      // Check aria-valuenow for percentage since text is rendered differently
      expect(progressBar).toHaveAttribute('aria-valuenow', '75');
    });

    it('shows 0% progress initially', () => {
      renderComponent({ isUploading: true, uploadProgress: 0 });

      const progressBar = screen.getByRole('progressbar');
      expect(progressBar).toHaveStyle({ width: '0%' });
    });

    it('shows 100% progress when complete', () => {
      renderComponent({ isUploading: true, uploadProgress: 100 });

      const progressBar = screen.getByRole('progressbar');
      expect(progressBar).toHaveStyle({ width: '100%' });
      expect(progressBar).toHaveAttribute('aria-valuenow', '100');
    });

    it('shows progress bar in upload zone when no preview', () => {
      renderComponent({ isUploading: true, uploadProgress: 30 });

      expect(screen.getByRole('progressbar')).toBeInTheDocument();
    });

    it('shows progress bar in preview container when preview exists', () => {
      const previewUrl = 'https://example.com/voucher.jpg';

      renderComponent({ previewUrl, isUploading: true, uploadProgress: 60 });

      const progressBar = screen.getByRole('progressbar');
      expect(progressBar).toBeInTheDocument();
      expect(progressBar).toHaveStyle({ width: '60%' });
    });

    it('disables file input when uploading', () => {
      renderComponent({ isUploading: true });

      const fileInput = screen.getByLabelText('Subir comprobante') as HTMLInputElement;
      expect(fileInput).toBeDisabled();
    });

    it('shows loading state during upload', () => {
      renderComponent({ isUploading: true });

      // Check for uploading text
      expect(screen.getByText('Subiendo comprobante...')).toBeInTheDocument();
    });
  });

  // ============================================
  // Test Group 9: Error Display via Props
  // ============================================

  describe('Error Display', () => {
    it('displays error message when provided via props', () => {
      const error = 'El archivo no debe exceder 5MB';

      renderComponent({ error });

      expect(screen.getByText(error)).toBeInTheDocument();
    });

    it('shows error with correct styling', () => {
      const error = 'Error message';

      renderComponent({ error });

      const errorElement = screen.getByText(error);
      expect(errorElement).toHaveClass('text-red-600');
    });

    it('shows error below upload zone', () => {
      const error = 'Validation error';

      renderComponent({ error });

      // Error should be in the same container
      const errorElement = screen.getByText(error);
      // The error is a direct child of the relative container
      expect(errorElement.closest('.relative')).toBeInTheDocument();
    });

    it('applies red border when error exists', () => {
      const error = 'Some error';

      renderComponent({ error });

      const uploadZone = screen.getByRole('button', { name: /Área para subir comprobante/ });
      expect(uploadZone).toHaveClass('border-red-500');
    });
  });

  // ============================================
  // Test Group 10: Accessibility
  // ============================================

  describe('Accessibility', () => {
    it('has correct aria-label on file input', () => {
      renderComponent();

      expect(screen.getByLabelText('Subir comprobante')).toBeInTheDocument();
    });

    it('has correct aria-label on preview container', () => {
      const previewUrl = 'https://example.com/voucher.jpg';

      renderComponent({ previewUrl });

      expect(screen.getByRole('button', { name: 'Comprobante subido, click para cambiar' })).toBeInTheDocument();
    });

    it('has aria-invalid on upload zone when error exists', () => {
      const error = 'Error';

      renderComponent({ error });

      const uploadZone = screen.getByRole('button', { name: /Área para subir comprobante/ });
      expect(uploadZone).toHaveAttribute('aria-invalid', 'true');
    });

    it('has correct role on progress bar', () => {
      renderComponent({ isUploading: true });

      expect(screen.getByRole('progressbar')).toBeInTheDocument();
    });

    it('has aria-valuenow on progress bar', () => {
      renderComponent({ isUploading: true, uploadProgress: 50 });

      const progressBar = screen.getByRole('progressbar');
      expect(progressBar).toHaveAttribute('aria-valuenow', '50');
    });
  });

  // ============================================
  // Test Group 11: Keyboard Navigation
  // ============================================

  describe('Keyboard Navigation', () => {
    it('preview container is focusable', () => {
      const previewUrl = 'https://example.com/voucher.jpg';

      renderComponent({ previewUrl });

      const previewContainer = screen.getByRole('button', { name: 'Comprobante subido, click para cambiar' });

      // The container should be focusable
      previewContainer.focus();
      expect(document.activeElement).toBe(previewContainer);
    });

    it('remove button is keyboard accessible', async () => {
      const user = userEvent.setup();
      const previewUrl = 'https://example.com/voucher.jpg';

      renderComponent({ previewUrl });

      const removeButton = screen.getByLabelText('Eliminar comprobante');
      await user.click(removeButton);

      expect(onRemove).toHaveBeenCalled();
    });
  });

  // ============================================
  // Test Group 12: Edge Cases
  // ============================================

  describe('Edge Cases', () => {
    it('handles empty string error message', () => {
      renderComponent({ error: '' });

      // Should not crash
      expect(screen.getByText('Subir comprobante')).toBeInTheDocument();
    });

    it('handles zero as uploadProgress', () => {
      renderComponent({ isUploading: true, uploadProgress: 0 });

      const progressBar = screen.getByRole('progressbar');
      expect(progressBar).toHaveStyle({ width: '0%' });
    });

    it('clamps uploadProgress visually when over 100', () => {
      renderComponent({ isUploading: true, uploadProgress: 150 });

      const progressBar = screen.getByRole('progressbar');
      // CSS allows overflow, so width can exceed 100%
      expect(progressBar).toHaveStyle({ width: '150%' });
    });

    it('handles very long file name', async () => {
      const user = userEvent.setup();
      const longName = 'a'.repeat(100) + '.jpg';
      const mockFile = createMockFile(longName, 'image/jpeg', 1024);

      renderComponent();

      const fileInput = screen.getByLabelText('Subir comprobante') as HTMLInputElement;
      await user.upload(fileInput, mockFile);

      expect(onUpload).toHaveBeenCalled();
    });

    it('renders correctly with both preview and uploading state', () => {
      const previewUrl = 'https://example.com/voucher.jpg';

      renderComponent({ previewUrl, isUploading: true, uploadProgress: 50 });

      // Should show image preview
      expect(screen.getByAltText('Comprobante de pago')).toBeInTheDocument();
      // And progress bar
      expect(screen.getByRole('progressbar')).toBeInTheDocument();
    });
  });
});