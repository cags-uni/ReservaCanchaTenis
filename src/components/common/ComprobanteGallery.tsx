import React, { useEffect, useState } from 'react';
import Modal from './Modal';
import { getComprobanteUrl, type PaymentComprobante } from '@/api/comprobantes';

interface ThumbProps {
  comprobante: PaymentComprobante;
  index: number;
  onOpen: (url: string) => void;
  className: string;
}

const Thumb: React.FC<ThumbProps> = ({ comprobante, index, onOpen, className }) => {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setUrl(null);
    setFailed(false);
    getComprobanteUrl(comprobante.file_path)
      .then((signed) => {
        if (!active) return;
        if (signed) setUrl(signed);
        else setFailed(true);
      })
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
    };
  }, [comprobante.file_path]);

  const label = `Ver comprobante ${index + 1}`;
  const shared =
    comprobante.reservation_count > 1 ? ` (cubre ${comprobante.reservation_count} reservas)` : '';

  return (
    <button
      type="button"
      disabled={!url}
      onClick={() => url && onOpen(url)}
      aria-label={`${label}${shared}`}
      title={`${label}${shared}`}
      className={`relative flex-none overflow-hidden rounded-lg border border-gray-200 bg-gray-50 hover:ring-2 hover:ring-green-500 disabled:cursor-default disabled:hover:ring-0 ${className}`}
    >
      {url ? (
        <img src={url} alt={`Comprobante ${index + 1}`} className="h-full w-full object-cover" />
      ) : (
        <span className="grid h-full w-full place-items-center px-1 text-center text-[9px] text-gray-400">
          {failed ? 'No disponible' : '...'}
        </span>
      )}
      {comprobante.reservation_count > 1 && (
        <span className="absolute bottom-0 right-0 rounded-tl bg-black/60 px-1 text-[9px] font-bold text-white">
          x{comprobante.reservation_count}
        </span>
      )}
    </button>
  );
};

interface ComprobanteGalleryProps {
  comprobantes: PaymentComprobante[];
  /** Thumbnail size classes */
  thumbClassName?: string;
}

/** Thumbnails of the comprobantes of a reservation; click one to see it full size. */
const ComprobanteGallery: React.FC<ComprobanteGalleryProps> = ({
  comprobantes,
  thumbClassName = 'h-12 w-12',
}) => {
  const [zoomUrl, setZoomUrl] = useState<string | null>(null);

  if (comprobantes.length === 0) {
    return <span className="text-sm text-gray-400">-</span>;
  }

  return (
    <>
      <div className="flex flex-wrap gap-1.5">
        {comprobantes.map((comprobante, index) => (
          <Thumb
            key={comprobante.id}
            comprobante={comprobante}
            index={index}
            onOpen={setZoomUrl}
            className={thumbClassName}
          />
        ))}
      </div>

      <Modal isOpen={!!zoomUrl} onClose={() => setZoomUrl(null)} title="Comprobante de pago" size="lg">
        {zoomUrl && (
          <div className="flex justify-center">
            <img src={zoomUrl} alt="Comprobante de pago" className="max-h-[70vh] max-w-full rounded-lg" />
          </div>
        )}
      </Modal>
    </>
  );
};

export default ComprobanteGallery;