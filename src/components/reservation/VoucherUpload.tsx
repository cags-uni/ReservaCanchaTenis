import React, { useState, useRef, useCallback } from 'react';

export interface VoucherUploadProps {
  /** Callback when a file is uploaded */
  onUpload: (file: File) => void;
  /** Callback when the uploaded file is removed */
  onRemove: () => void;
  /** URL to show uploaded image preview */
  previewUrl?: string;
  /** Whether upload is in progress */
  isUploading?: boolean;
  /** Upload progress percentage (0-100) */
  uploadProgress?: number;
  /** Error message to display */
  error?: string;
  /** Additional CSS classes */
  className?: string;
}

const VoucherUpload: React.FC<VoucherUploadProps> = ({
  onUpload,
  onRemove,
  previewUrl,
  isUploading = false,
  uploadProgress = 0,
  error,
  className = '',
}) => {
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB
  const ACCEPTED_TYPES = ['image/jpeg', 'image/png'];

  const validateFile = useCallback((file: File): string | null => {
    if (!ACCEPTED_TYPES.includes(file.type)) {
      return 'Solo se permiten archivos JPG y PNG';
    }
    if (file.size > MAX_FILE_SIZE) {
      return 'El archivo no debe exceder 5MB';
    }
    return null;
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);

    const files = e.dataTransfer.files;
    if (files.length > 0) {
      const file = files[0];
      const validationError = validateFile(file);
      if (validationError) {
        return;
      }
      onUpload(file);
    }
  }, [validateFile, onUpload]);

  const handleFileSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      const file = files[0];
      const validationError = validateFile(file);
      if (validationError) {
        return;
      }
      onUpload(file);
    }
  }, [validateFile, onUpload]);

  const handleClick = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      fileInputRef.current?.click();
    }
  }, []);

  const handleRemove = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    onRemove();
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, [onRemove]);

  const getBorderColor = () => {
    if (error) return 'border-red-500';
    if (isDragOver) return 'border-green-500 bg-green-50';
    if (previewUrl) return 'border-green-200';
    return 'border-gray-300 hover:border-green-400';
  };

  return (
    <div className={`relative ${className}`}>
      <input
        ref={fileInputRef}
        type="file"
        accept=".jpg,.jpeg,.png,image/jpeg,image/png"
        onChange={handleFileSelect}
        className="sr-only"
        aria-label="Subir comprobante"
        disabled={isUploading}
      />

      {previewUrl ? (
        <div className="relative">
          <div
            className={`
              relative rounded-lg overflow-hidden border-2 cursor-pointer
              transition-all duration-200
              ${getBorderColor()}
            `}
            onClick={handleClick}
            onKeyDown={handleKeyDown}
            role="button"
            tabIndex={0}
            aria-label="Comprobante subido, click para cambiar"
          >
            <img
              src={previewUrl}
              alt="Comprobante de pago"
              className="w-full h-48 object-cover"
            />

            <button
              type="button"
              onClick={handleRemove}
              className="absolute top-2 right-2 p-1.5 bg-red-500 hover:bg-red-600 text-white rounded-full shadow-lg transition-colors focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2"
              aria-label="Eliminar comprobante"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          {isUploading && (
            <div className="mt-2">
              <div className="flex items-center justify-between text-sm text-gray-600 mb-1">
                <span>Subiendo...</span>
                <span>{Math.round(uploadProgress)}%</span>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-2">
                <div
                  className="bg-green-600 h-2 rounded-full transition-all duration-300"
                  style={{ width: `${uploadProgress}%` }}
                  role="progressbar"
                  aria-valuenow={Math.round(uploadProgress)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                />
              </div>
            </div>
          )}
        </div>
      ) : (
        <div
          className={`
            border-2 border-dashed rounded-lg p-6 text-center
            transition-all duration-200 cursor-pointer
            ${getBorderColor()}
            ${isUploading ? 'pointer-events-none opacity-70' : ''}
            focus:outline-none focus:ring-2 focus:ring-green-500 focus:ring-offset-2
          `}
          onClick={handleClick}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onKeyDown={handleKeyDown}
          role="button"
          tabIndex={0}
          aria-label="Área para subir comprobante, click o arrastrar archivo"
          aria-invalid={!!error}
        >
          <div className="flex flex-col items-center gap-2">
            {isUploading ? (
              <>
                <svg className="w-10 h-10 text-gray-400 animate-bounce" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                </svg>
                <span className="text-sm text-gray-500">Subiendo comprobante...</span>
              </>
            ) : (
              <>
                <svg
                  className={`w-10 h-10 ${isDragOver ? 'text-green-500' : 'text-gray-400'}`}
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={1.5}
                    d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
                  />
                </svg>
                <div className="space-y-1">
                  <p className="text-sm text-gray-700 font-medium">Subir comprobante</p>
                  <p className="text-xs text-gray-500">JPG o PNG, máx. 5MB</p>
                </div>
              </>
            )}
          </div>

          {isUploading && (
            <div className="mt-4">
              <div className="w-full bg-gray-200 rounded-full h-2">
                <div
                  className="bg-green-600 h-2 rounded-full transition-all duration-300"
                  style={{ width: `${uploadProgress}%` }}
                  role="progressbar"
                  aria-valuenow={Math.round(uploadProgress)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                />
              </div>
            </div>
          )}
        </div>
      )}

      {error && (
        <p className="mt-1 text-sm text-red-600" role="alert">
          {error}
        </p>
      )}
    </div>
  );
};

export default VoucherUpload;