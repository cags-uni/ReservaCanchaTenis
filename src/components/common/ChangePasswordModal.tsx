import React, { useEffect, useRef, useState } from 'react';
import Modal from './Modal';
import useAuth from '@/context/AuthContext';

interface ChangePasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const MIN_PASSWORD_LENGTH = 6;

const BTN =
  'inline-flex h-11 items-center justify-center rounded-[13px] border px-4 font-manrope text-xs font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50';
const BTN_SECONDARY = `${BTN} border-[#dce4dc] bg-white text-[#526258] hover:border-[#9eb4a2]`;
const BTN_PRIMARY = `${BTN} border-sp-green bg-sp-green text-white hover:bg-[#18543e]`;
const LABEL = 'mb-1.5 block text-xs font-semibold text-[#526258]';
const INPUT =
  'h-11 w-full rounded-[11px] border border-[#dfe6df] bg-white px-3 text-[13px] font-medium text-sp-ink outline-none placeholder:text-[#a6b0a8] focus:border-[#73a386] focus:shadow-[0_0_0_3px_#1f674d12] disabled:opacity-60';

interface FieldErrors {
  current?: string;
  next?: string;
  confirm?: string;
}

/** Lets the signed-in user change their password. */
const ChangePasswordModal: React.FC<ChangePasswordModalProps> = ({ isOpen, onClose }) => {
  const { changePassword } = useAuth();
  const currentRef = useRef<HTMLInputElement>(null);

  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  // Start clean every time the dialog opens
  useEffect(() => {
    if (!isOpen) return;
    setCurrent('');
    setNext('');
    setConfirm('');
    setShow(false);
    setErrors({});
    setFormError(null);
    setBusy(false);
    setDone(false);
    currentRef.current?.focus();
  }, [isOpen]);

  const validate = (): FieldErrors => {
    const found: FieldErrors = {};
    if (!current) found.current = 'Ingresa tu contraseña actual.';
    if (next.length < MIN_PASSWORD_LENGTH) {
      found.next = `La nueva contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`;
    } else if (next === current) {
      found.next = 'La nueva contraseña debe ser distinta a la actual.';
    }
    if (confirm !== next) found.confirm = 'Las contraseñas no coinciden.';
    return found;
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;

    const found = validate();
    setErrors(found);
    setFormError(null);
    if (found.current || found.next || found.confirm) return;

    setBusy(true);
    const { error } = await changePassword(current, next);
    setBusy(false);

    if (error) {
      // A wrong current password belongs to that field; anything else is a general error
      if (error.message === 'La contraseña actual no es correcta.') {
        setErrors({ current: error.message });
      } else {
        setFormError(error.message);
      }
      return;
    }

    setCurrent('');
    setNext('');
    setConfirm('');
    setDone(true);
  };

  const type = show ? 'text' : 'password';

  return (
    <Modal isOpen={isOpen} onClose={busy ? () => {} : onClose} title="Cambiar contraseña" size="sm">
      <div className="font-dm text-sp-ink">
        {done ? (
          <div className="text-center">
            <div
              aria-hidden="true"
              className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-full bg-[#e4f3e6] text-xl text-[#2f6b45]"
            >
              ✓
            </div>
            <p role="status" className="mb-1 font-manrope text-sm font-bold">
              Tu contraseña se actualizó
            </p>
            <p className="mb-5 text-xs text-sp-muted">Úsala la próxima vez que inicies sesión.</p>
            <button type="button" className={`${BTN_PRIMARY} w-full`} onClick={onClose}>
              Listo
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
            <div>
              <label htmlFor="current-password" className={LABEL}>
                Contraseña actual
              </label>
              <input
                ref={currentRef}
                id="current-password"
                type={type}
                autoComplete="current-password"
                value={current}
                disabled={busy}
                aria-invalid={Boolean(errors.current)}
                aria-describedby={errors.current ? 'current-password-error' : undefined}
                onChange={(e) => setCurrent(e.target.value)}
                className={`${INPUT} ${errors.current ? 'border-red-400' : ''}`}
              />
              {errors.current && (
                <p id="current-password-error" role="alert" className="mt-1.5 text-xs text-red-600">
                  {errors.current}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="new-password" className={LABEL}>
                Nueva contraseña
              </label>
              <input
                id="new-password"
                type={type}
                autoComplete="new-password"
                value={next}
                disabled={busy}
                aria-invalid={Boolean(errors.next)}
                aria-describedby={errors.next ? 'new-password-error' : 'new-password-help'}
                onChange={(e) => setNext(e.target.value)}
                className={`${INPUT} ${errors.next ? 'border-red-400' : ''}`}
              />
              {errors.next ? (
                <p id="new-password-error" role="alert" className="mt-1.5 text-xs text-red-600">
                  {errors.next}
                </p>
              ) : (
                <p id="new-password-help" className="mt-1.5 text-[10px] text-[#929d95]">
                  Mínimo {MIN_PASSWORD_LENGTH} caracteres.
                </p>
              )}
            </div>

            <div>
              <label htmlFor="confirm-password" className={LABEL}>
                Confirmar nueva contraseña
              </label>
              <input
                id="confirm-password"
                type={type}
                autoComplete="new-password"
                value={confirm}
                disabled={busy}
                aria-invalid={Boolean(errors.confirm)}
                aria-describedby={errors.confirm ? 'confirm-password-error' : undefined}
                onChange={(e) => setConfirm(e.target.value)}
                className={`${INPUT} ${errors.confirm ? 'border-red-400' : ''}`}
              />
              {errors.confirm && (
                <p id="confirm-password-error" role="alert" className="mt-1.5 text-xs text-red-600">
                  {errors.confirm}
                </p>
              )}
            </div>

            <label className="flex items-center gap-2 text-xs text-[#526258]">
              <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} />
              Mostrar contraseñas
            </label>

            {formError && (
              <p role="alert" className="rounded-lg bg-[#fbefeb] px-3 py-2 text-xs text-[#a8503e]">
                {formError}
              </p>
            )}

            <div className="flex gap-2.5">
              <button type="button" className={`${BTN_SECONDARY} flex-1`} onClick={onClose} disabled={busy}>
                Cancelar
              </button>
              <button type="submit" className={`${BTN_PRIMARY} flex-1`} disabled={busy}>
                {busy ? 'Guardando...' : 'Guardar'}
              </button>
            </div>
          </form>
        )}
      </div>
    </Modal>
  );
};

export default ChangePasswordModal;