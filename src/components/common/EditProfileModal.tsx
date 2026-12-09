import React, { useRef, useState } from 'react';
import Modal from './Modal';
import PhoneField, { type PhoneValue } from './PhoneField';
import useAuth from '@/context/AuthContext';
import {
  DEFAULT_COUNTRY_ISO,
  buildInternationalPhone,
  splitInternationalPhone,
  validateLocalNumber,
} from '@/lib/phone';

interface EditProfileModalProps {
  onClose: () => void;
}

/** Same minimum as the registration form. */
export const MIN_NAME_LENGTH = 3;
const MAX_NAME_LENGTH = 100;

const BTN =
  'inline-flex h-11 items-center justify-center rounded-[13px] border px-4 font-manrope text-xs font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50';
const BTN_SECONDARY = `${BTN} border-[#dce4dc] bg-white text-[#526258] hover:border-[#9eb4a2]`;
const BTN_PRIMARY = `${BTN} border-sp-green bg-sp-green text-white hover:bg-[#18543e]`;
const LABEL = 'mb-1.5 block text-xs font-semibold text-[#526258]';
const INPUT =
  'h-11 w-full rounded-[11px] border border-[#dfe6df] bg-white px-3 text-[13px] font-medium text-sp-ink outline-none placeholder:text-[#a6b0a8] focus:border-[#73a386] focus:shadow-[0_0_0_3px_#1f674d12] disabled:opacity-60';
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface FieldErrors {
  name?: string;
  phone?: string;
  email?: string;
  password?: string;
}

/**
 * Lets the signed-in user change their name, WhatsApp number and e-mail (the password has its
 * own dialog). Name and phone are saved in the profile. A new e-mail is only applied when the
 * user confirms it from the link Supabase sends, so the current one keeps working until then.
 * Mount it only while it is open: it starts from the saved data each time.
 */
const EditProfileModal: React.FC<EditProfileModalProps> = ({ onClose }) => {
  const { user, session, updateProfile, changeEmail } = useAuth();
  const nameRef = useRef<HTMLInputElement>(null);

  const currentEmail = session?.user?.email ?? '';
  const pendingEmail = session?.user?.new_email ?? '';
  const savedPhone = user?.phone ? splitInternationalPhone(user.phone) : null;
  const savedName = user?.full_name ?? '';

  const [name, setName] = useState(savedName);
  const [phone, setPhone] = useState<PhoneValue>({
    iso: savedPhone?.iso ?? DEFAULT_COUNTRY_ISO,
    number: savedPhone?.number ?? '',
  });
  const [email, setEmail] = useState(currentEmail);
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  // What was saved in this session of the dialog, to tell the user at the end
  const [saved, setSaved] = useState<{ profile: boolean; emailSentTo: string | null } | null>(null);

  const trimmedEmail = email.trim();
  const emailChanged = trimmedEmail.toLowerCase() !== currentEmail.toLowerCase();
  const trimmedName = name.trim();
  const builtPhone = buildInternationalPhone(phone.iso, phone.number);
  const profileChanged = trimmedName !== savedName.trim() || builtPhone !== (user?.phone ?? '');

  const validate = (): FieldErrors => {
    const found: FieldErrors = {};
    if (!trimmedName) found.name = 'Ingresa tu nombre completo.';
    else if (trimmedName.length < MIN_NAME_LENGTH) {
      found.name = `El nombre debe tener al menos ${MIN_NAME_LENGTH} caracteres.`;
    } else if (trimmedName.length > MAX_NAME_LENGTH) {
      found.name = `El nombre no puede pasar de ${MAX_NAME_LENGTH} caracteres.`;
    }
    const phoneError = validateLocalNumber(phone.iso, phone.number);
    if (phoneError) found.phone = phoneError;
    if (!trimmedEmail) found.email = 'Ingresa tu correo electrónico.';
    else if (!EMAIL_PATTERN.test(trimmedEmail)) found.email = 'Ingresa un correo electrónico válido.';
    if (emailChanged && !password) found.password = 'Ingresa tu contraseña actual para cambiar el correo.';
    return found;
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const found = validate();
    setErrors(found);
    setFormError(null);
    setNotice(null);
    if (Object.keys(found).length > 0) return;

    if (!profileChanged && !emailChanged) {
      setNotice('No hiciste ningún cambio.');
      return;
    }

    setBusy(true);
    let profileSaved = false;
    if (profileChanged) {
      const result = await updateProfile({ fullName: trimmedName, phone: builtPhone });
      if (result.error) {
        setBusy(false);
        setFormError(result.error.message);
        return;
      }
      profileSaved = true;
    }

    let emailSentTo: string | null = null;
    if (emailChanged) {
      const result = await changeEmail(trimmedEmail, password);
      if (result.error) {
        setBusy(false);
        // A wrong password belongs to its field; anything else is a general error
        if (result.error.message === 'La contraseña actual no es correcta.') {
          setErrors({ password: result.error.message });
        } else {
          setErrors({ email: result.error.message });
        }
        if (profileSaved) setNotice('Tu nombre y tu teléfono sí se guardaron.');
        return;
      }
      emailSentTo = trimmedEmail;
    }

    setBusy(false);
    setPassword('');
    setSaved({ profile: profileSaved, emailSentTo });
  };

  return (
    <Modal isOpen onClose={busy ? () => {} : onClose} title="Editar perfil" size="sm">
      <div className="font-dm text-sp-ink">
        {saved ? (
          <div className="text-center">
            <div
              aria-hidden="true"
              className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-full bg-[#e4f3e6] text-xl text-[#2f6b45]"
            >
              ✓
            </div>
            <p role="status" className="mb-1 font-manrope text-sm font-bold">
              {saved.profile && !saved.emailSentTo ? 'Tus datos se actualizaron' : 'Cambios guardados'}
            </p>
            {saved.profile && saved.emailSentTo && (
              <p className="mb-2 text-xs text-sp-muted">Tu nombre y tu teléfono ya están actualizados.</p>
            )}
            {saved.emailSentTo && (
              <p className="mb-2 text-xs text-sp-muted">
                Te enviamos un correo a <strong>{saved.emailSentTo}</strong> para confirmar el cambio.
                Hasta que lo confirmes seguirás entrando con <strong>{currentEmail}</strong>.
              </p>
            )}
            <button type="button" className={`${BTN_PRIMARY} mt-3 w-full`} onClick={onClose}>
              Listo
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
            <div>
              <label htmlFor="profile-name" className={LABEL}>
                Nombre completo
              </label>
              <input
                ref={nameRef}
                id="profile-name"
                type="text"
                autoComplete="name"
                value={name}
                disabled={busy}
                aria-invalid={Boolean(errors.name)}
                aria-describedby={errors.name ? 'profile-name-error' : undefined}
                onChange={(e) => setName(e.target.value)}
                className={`${INPUT} ${errors.name ? 'border-red-400' : ''}`}
              />
              {errors.name && (
                <p id="profile-name-error" role="alert" className="mt-1.5 text-xs text-red-600">
                  {errors.name}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="profile-phone" className={LABEL}>
                Número de WhatsApp
              </label>
              <PhoneField
                id="profile-phone"
                value={phone}
                onChange={setPhone}
                error={errors.phone}
                disabled={busy}
              />
            </div>

            <div>
              <label htmlFor="profile-email" className={LABEL}>
                Correo electrónico
              </label>
              <input
                id="profile-email"
                type="email"
                autoComplete="email"
                value={email}
                disabled={busy}
                aria-invalid={Boolean(errors.email)}
                aria-describedby={errors.email ? 'profile-email-error' : 'profile-email-help'}
                onChange={(e) => setEmail(e.target.value)}
                className={`${INPUT} ${errors.email ? 'border-red-400' : ''}`}
              />
              {errors.email ? (
                <p id="profile-email-error" role="alert" className="mt-1.5 text-xs text-red-600">
                  {errors.email}
                </p>
              ) : (
                <p id="profile-email-help" className="mt-1.5 text-[10px] text-[#929d95]">
                  Si lo cambias, te enviaremos un correo para confirmar el nuevo.
                </p>
              )}
              {pendingEmail && (
                <p className="mt-1.5 text-xs text-[#8a6a1f]">
                  Pendiente de confirmar: <strong>{pendingEmail}</strong>
                </p>
              )}
            </div>

            {emailChanged && (
              <div>
                <label htmlFor="profile-password" className={LABEL}>
                  Contraseña actual
                </label>
                <input
                  id="profile-password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  disabled={busy}
                  aria-invalid={Boolean(errors.password)}
                  aria-describedby={errors.password ? 'profile-password-error' : 'profile-password-help'}
                  onChange={(e) => setPassword(e.target.value)}
                  className={`${INPUT} ${errors.password ? 'border-red-400' : ''}`}
                />
                {errors.password ? (
                  <p id="profile-password-error" role="alert" className="mt-1.5 text-xs text-red-600">
                    {errors.password}
                  </p>
                ) : (
                  <p id="profile-password-help" className="mt-1.5 text-[10px] text-[#929d95]">
                    La pedimos para cambiar el correo.
                  </p>
                )}
              </div>
            )}

            {notice && (
              <p role="status" className="rounded-lg bg-[#f1f5f1] px-3 py-2 text-xs text-[#526258]">
                {notice}
              </p>
            )}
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

export default EditProfileModal;