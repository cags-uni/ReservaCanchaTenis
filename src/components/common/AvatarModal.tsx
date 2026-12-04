import React, { useEffect, useRef, useState } from 'react';
import Modal from './Modal';
import Avatar from './Avatar';
import useAuth from '@/context/AuthContext';
import { uploadAvatar, removeAvatar, AVATAR_MAX_BYTES } from '@/api/avatar';
import { validateImageFile } from '@/lib/imageUtils';

interface AvatarModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const BTN =
  'inline-flex h-11 items-center justify-center rounded-[13px] border px-4 font-manrope text-xs font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50';
const BTN_SECONDARY = `${BTN} border-[#dce4dc] bg-white text-[#526258] hover:border-[#9eb4a2]`;
const BTN_PRIMARY = `${BTN} border-sp-green bg-sp-green text-white hover:bg-[#18543e]`;

/** Lets the signed-in user choose, replace or remove their profile photo. */
const AvatarModal: React.FC<AvatarModalProps> = ({ isOpen, onClose }) => {
  const { user, refreshProfile } = useAuth();
  const inputRef = useRef<HTMLInputElement>(null);

  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Start clean every time the modal opens
  useEffect(() => {
    if (isOpen) {
      setFile(null);
      setError(null);
      setBusy(false);
    }
  }, [isOpen]);

  // Preview of the chosen file (released when it changes or the modal closes)
  useEffect(() => {
    if (!file) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const handleChoose = (event: React.ChangeEvent<HTMLInputElement>) => {
    const chosen = event.target.files?.[0];
    event.target.value = ''; // allows choosing the same file again
    if (!chosen) return;

    const invalid = validateImageFile(chosen, AVATAR_MAX_BYTES);
    if (invalid) {
      setFile(null);
      setError(invalid);
      return;
    }
    setError(null);
    setFile(chosen);
  };

  const handleSave = async () => {
    if (!user || !file) return;
    setBusy(true);
    setError(null);
    const result = await uploadAvatar(user.id, file);
    if (!result.success) {
      setError(result.error ?? 'No se pudo guardar la foto.');
      setBusy(false);
      return;
    }
    await refreshProfile();
    setBusy(false);
    onClose();
  };

  const handleRemove = async () => {
    if (!user) return;
    setBusy(true);
    setError(null);
    const result = await removeAvatar(user.id);
    if (!result.success) {
      setError(result.error ?? 'No se pudo quitar la foto.');
      setBusy(false);
      return;
    }
    await refreshProfile();
    setBusy(false);
    onClose();
  };

  return (
    <Modal isOpen={isOpen} onClose={busy ? () => {} : onClose} title="Foto de perfil" size="sm">
      <div className="font-dm text-sp-ink">
        <div className="flex flex-col items-center gap-3 text-center">
          <Avatar
            name={user?.full_name}
            src={preview ?? user?.avatar_url}
            className="h-24 w-24 bg-[#e8cbb2] text-3xl font-bold text-[#614b3b]"
          />
          <p className="text-xs text-sp-muted">
            {file
              ? 'As\u00ed se ver\u00e1 tu foto. Se recorta en un c\u00edrculo.'
              : 'Sube una foto JPG, PNG o WebP. Se ajusta sola a un c\u00edrculo.'}
          </p>
        </div>

        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          aria-label="Elegir foto"
          className="sr-only"
          onChange={handleChoose}
          disabled={busy}
        />

        {error && (
          <p role="alert" className="mt-3 text-center text-xs text-red-600">
            {error}
          </p>
        )}

        <div className="mt-5 flex flex-col gap-2.5">
          <button type="button" className={BTN_SECONDARY} disabled={busy} onClick={() => inputRef.current?.click()}>
            {file || user?.avatar_url ? 'Elegir otra foto' : 'Elegir foto'}
          </button>
          <button type="button" className={BTN_PRIMARY} disabled={busy || !file} onClick={handleSave}>
            {busy && file ? 'Guardando...' : 'Guardar foto'}
          </button>
          {user?.avatar_url && !file && (
            <button
              type="button"
              className={`${BTN} border-transparent bg-transparent text-[#a8503e] hover:bg-[#fbefeb]`}
              disabled={busy}
              onClick={handleRemove}
            >
              Quitar foto
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
};

export default AvatarModal;