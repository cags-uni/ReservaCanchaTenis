import React, { useState, useRef, useCallback } from 'react';
import Card from '../common/Card';
import Button from '../common/Button';

export type PaymentMethod = 'yape' | 'plin' | 'bank_transfer';

interface PaymentSectionProps {
  /** Currently selected payment method */
  selectedMethod: PaymentMethod;
  /** Callback when payment method changes */
  onMethodChange: (method: PaymentMethod) => void;
  /** Callback when voucher file is uploaded */
  onVoucherUpload: (file: File) => Promise<void>;
  /** URL preview of uploaded voucher */
  voucherPreview?: string | null;
  /** Current reference number */
  referenceNumber: string;
  /** Callback when reference number changes */
  onReferenceChange: (value: string) => void;
  /** Total amount to pay */
  totalAmount: number;
  /** Additional CSS classes */
  className?: string;
}

// Payment configuration
interface PaymentConfig {
  name: string;
  icon: React.ReactNode;
  color: string;
  bgColor: string;
  instructions: string[];
  number?: string;
  accountNumber?: string;
  cci?: string;
  bankName?: string;
}

const PAYMENT_CONFIG: Record<PaymentMethod, PaymentConfig> = {
  yape: {
    name: 'Yape',
    icon: (
      <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
      </svg>
    ),
    color: 'text-pink-600',
    bgColor: 'bg-pink-50 border-pink-200',
    instructions: [
      'Abre la app Yape en tu celular',
      'Escanea el código QR o ingresa el número',
      'Ingresa el monto exacto: S/ {{amount}}',
      'Confirma el pago y escribe el número de operación',
    ],
    number: '999-888-777',
  },
  plin: {
    name: 'Plin',
    icon: (
      <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
      </svg>
    ),
    color: 'text-purple-600',
    bgColor: 'bg-purple-50 border-purple-200',
    instructions: [
      'Abre la app de tu banco con Plin',
      'Escanea el código QR o ingresa el número',
      'Ingresa el monto exacto: S/ {{amount}}',
      'Confirma el pago y escribe el número de operación',
    ],
    number: '999-888-777',
  },
  bank_transfer: {
    name: 'Transferencia Bancaria',
    icon: (
      <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
      </svg>
    ),
    color: 'text-blue-600',
    bgColor: 'bg-blue-50 border-blue-200',
    instructions: [
      'Ingresa a tu banco en línea o app',
      'Realiza una transferencia a la cuenta:',
      'Banco: Banco de Crédito del Perú (BCP)',
      'Número de cuenta: 123-45678901-0-12',
      'CCI: 002-123-456789010012-57',
    ],
    accountNumber: '123-45678901-0-12',
    cci: '002-123-456789010012-57',
    bankName: 'Banco de Crédito del Perú (BCP)',
  },
};

const PaymentSection: React.FC<PaymentSectionProps> = ({
  selectedMethod,
  onMethodChange,
  onVoucherUpload,
  voucherPreview,
  referenceNumber,
  onReferenceChange,
  totalAmount,
  className = '',
}) => {
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileSelect = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file type
    const validTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!validTypes.includes(file.type)) {
      setUploadError('El archivo debe ser una imagen (JPG, PNG o WEBP)');
      return;
    }

    // Validate file size (5MB max)
    const maxSize = 5 * 1024 * 1024;
    if (file.size > maxSize) {
      setUploadError('El archivo no debe exceder 5MB');
      return;
    }

    setUploadError(null);
    setIsUploading(true);

    try {
      await onVoucherUpload(file);
    } catch (error) {
      setUploadError('Error al subir el comprobante. Por favor, intenta de nuevo.');
    } finally {
      setIsUploading(false);
      // Reset input
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  }, [onVoucherUpload]);

  const handleRemoveVoucher = () => {
    onReferenceChange(referenceNumber);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const formatAmount = (amount: number): string => {
    return `S/ ${amount.toFixed(2)}`;
  };

  const renderPaymentInstructions = (method: PaymentMethod) => {
    const config = PAYMENT_CONFIG[method];
    const instructions = method === 'bank_transfer'
      ? config.instructions
      : config.instructions.map((inst) => inst.replace('{{amount}}', formatAmount(totalAmount)));

    return (
      <div className="mt-4 space-y-3">
        {method !== 'bank_transfer' && (
          <div className="text-center p-4 bg-gray-50 rounded-lg">
            <p className="text-sm text-gray-600 mb-2">Monto a pagar</p>
            <p className="text-2xl font-bold text-green-700">{formatAmount(totalAmount)}</p>
          </div>
        )}

        {method !== 'bank_transfer' && (
          <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
            <span className="font-medium text-gray-700">{config.name}:</span>
            <span className="font-mono text-gray-900">{config.number}</span>
          </div>
        )}

        {method === 'bank_transfer' && (
          <div className="space-y-2">
            <div className="p-3 bg-gray-50 rounded-lg">
              <p className="text-sm text-gray-600">Banco</p>
              <p className="font-medium text-gray-900">{config.bankName}</p>
            </div>
            <div className="p-3 bg-gray-50 rounded-lg">
              <p className="text-sm text-gray-600">Número de cuenta</p>
              <p className="font-mono text-gray-900">{config.accountNumber}</p>
            </div>
            <div className="p-3 bg-gray-50 rounded-lg">
              <p className="text-sm text-gray-600">CCI</p>
              <p className="font-mono text-gray-900">{config.cci}</p>
            </div>
          </div>
        )}

        <div className="bg-gray-50 rounded-lg p-4">
          <h4 className="font-medium text-gray-800 mb-2">Instrucciones:</h4>
          <ol className="space-y-1 text-sm text-gray-600">
            {instructions.map((instruction, index) => (
              <li key={index} className="flex gap-2">
                <span className="flex-shrink-0 w-5 h-5 flex items-center justify-center bg-gray-200 rounded-full text-xs font-medium">
                  {index + 1}
                </span>
                <span>{instruction}</span>
              </li>
            ))}
          </ol>
        </div>

        {/* QR Code Placeholder */}
        <div className="border-2 border-dashed border-gray-300 rounded-lg p-4 text-center">
          <div className="w-32 h-32 mx-auto bg-gray-100 rounded-lg flex items-center justify-center mb-2">
            <svg className="w-24 h-24 text-gray-400" fill="currentColor" viewBox="0 0 24 24">
              <path d="M4 4h4v4H4V4zm6 0h4v4h-4V4zm6 0h4v4h-4V4zM4 10h4v4H4v-4zm6 0h4v4h-4v-4zm6 0h4v4h-4v-4zM4 16h4v4H4v-4zm6 0h4v4h-4v-4zm6 0h4v4h-4v-4z" />
            </svg>
          </div>
          <p className="text-xs text-gray-500">Código QR {config.name}</p>
        </div>
      </div>
    );
  };

  return (
    <div className={`space-y-6 ${className}`}>
      {/* Payment Method Selection */}
      <Card>
        <h3 className="text-lg font-semibold mb-4">Método de Pago</h3>

        <div className="space-y-3">
          {(Object.keys(PAYMENT_CONFIG) as PaymentMethod[]).map((method) => {
            const config = PAYMENT_CONFIG[method];
            const isSelected = selectedMethod === method;

            return (
              <button
                key={method}
                type="button"
                onClick={() => onMethodChange(method)}
                className={`
                  w-full flex items-center gap-3 p-4 rounded-lg border-2 transition-all duration-200
                  ${isSelected
                    ? `border-green-500 ${config.bgColor}`
                    : 'border-gray-200 hover:border-gray-300 bg-white'
                  }
                `}
              >
                <div className={`flex-shrink-0 ${isSelected ? config.color : 'text-gray-500'}`}>
                  {config.icon}
                </div>
                <span className={`font-medium ${isSelected ? 'text-gray-900' : 'text-gray-700'}`}>
                  {config.name}
                </span>
                <div className="flex-shrink-0 ml-auto">
                  <div
                    className={`
                      w-5 h-5 rounded-full border-2 flex items-center justify-center
                      ${isSelected ? 'border-green-500 bg-green-500' : 'border-gray-300'}
                    `}
                  >
                    {isSelected && (
                      <svg className="w-3 h-3 text-white" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                      </svg>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Payment Instructions for Selected Method */}
        {renderPaymentInstructions(selectedMethod)}
      </Card>

      {/* Reference Number Input */}
      <Card>
        <h3 className="text-lg font-semibold mb-4">Número de Operación</h3>

        <div>
          <label htmlFor="referenceNumber" className="block text-sm font-medium text-gray-700 mb-1">
            Ingresa el número de operación de tu transferencia
          </label>
          <input
            id="referenceNumber"
            type="text"
            value={referenceNumber}
            onChange={(e) => onReferenceChange(e.target.value)}
            placeholder="Ej: 00123456"
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-green-500 transition-colors"
          />
          <p className="mt-1 text-xs text-gray-500">
            Mínimo 6 caracteres. Este número aparece en tu comprovante de pago.
          </p>
        </div>
      </Card>

      {/* Voucher Upload */}
      <Card>
        <h3 className="text-lg font-semibold mb-4">Comprobante de Pago</h3>

        {uploadError && (
          <div className="bg-red-50 text-red-800 p-3 rounded-lg mb-4 text-sm">
            {uploadError}
          </div>
        )}

        <div className="space-y-4">
          <div
            className="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center cursor-pointer hover:border-green-500 transition-colors"
            onClick={() => fileInputRef.current?.click()}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFileSelect}
              className="hidden"
              disabled={isUploading}
            />

            {isUploading ? (
              <div className="flex flex-col items-center gap-2">
                <div className="animate-spin h-8 w-8 border-4 border-green-500 border-t-transparent rounded-full" />
                <p className="text-sm text-gray-600">Subiendo comprobante...</p>
              </div>
            ) : voucherPreview ? (
              <div className="space-y-3">
                <img
                  src={voucherPreview}
                  alt="Comprobante de pago"
                  className="max-h-48 mx-auto rounded-lg object-contain"
                />
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleRemoveVoucher();
                  }}
                >
                  Eliminar comprobante
                </Button>
              </div>
            ) : (
              <div className="text-gray-500">
                <svg className="w-10 h-10 mx-auto mb-2 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
                <p className="mb-1">📎 Click para seleccionar imagen</p>
                <p className="text-xs">JPG, PNG o WEBP. Máximo 5MB</p>
              </div>
            )}
          </div>

          {!voucherPreview && !isUploading && (
            <p className="text-sm text-gray-500 text-center">
              Es obligatorio subir el comprobante de tu pago para confirmar la reserva
            </p>
          )}
        </div>
      </Card>
    </div>
  );
};

export default PaymentSection;