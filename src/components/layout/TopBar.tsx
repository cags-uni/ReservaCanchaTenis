import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import useAuth from '@/context/AuthContext';
import { useSocialSettings } from '@/context/SettingsContext';
import { generateWhatsAppLink, isValidWhatsAppNumber } from '@/lib/whatsappUtils';
import { CLUB_NAME } from '@/lib/club';
import { getInitials } from '@/lib/initials';
import Avatar from '@/components/common/Avatar';
import ClubLogo from '@/components/common/ClubLogo';
import AvatarModal from '@/components/common/AvatarModal';
import ChangePasswordModal from '@/components/common/ChangePasswordModal';
import EditProfileModal from '@/components/common/EditProfileModal';

export { getInitials };

/** Screens that bring their own header (admin panel, login, register). */
const HIDDEN_ON = ['/admin', '/login', '/register'];

const HELP_MESSAGE = 'Hola, necesito ayuda con mi reserva.';


const MENU_ITEM =
  'block w-full rounded-lg px-3 py-2 text-left text-[13px] font-medium text-sp-ink hover:bg-sp-mint focus-visible:bg-sp-mint focus-visible:outline-none';

/**
 * Discreet top bar of the client screens: brand, help link and account menu.
 */
const TopBar: React.FC = () => {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user, isAuthenticated, isAdmin, signOut } = useAuth();
  const { whatsappNumber } = useSocialSettings();

  const [open, setOpen] = useState(false);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  // Close when navigating
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  // Close on outside click or Escape (returning focus to the button)
  useEffect(() => {
    if (!open) return;

    const onPointerDown = (event: MouseEvent | TouchEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const hidden = HIDDEN_ON.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
  if (hidden) return null;

  const helpHref = isValidWhatsAppNumber(whatsappNumber ?? '')
    ? generateWhatsAppLink(whatsappNumber, HELP_MESSAGE)
    : null;

  const handleSignOut = async () => {
    setOpen(false);
    await signOut();
    navigate('/');
  };

  return (
    <header className="bg-sp-bg font-dm text-sp-ink">
      <div className="mx-auto max-w-[1120px] px-3.5 pt-[15px] sm:px-[34px] sm:pt-7">
        <div className="flex h-[42px] items-center justify-between sm:h-[58px]">
          <Link
            to="/"
            aria-label={`${CLUB_NAME}, ir al inicio`}
            className="flex min-w-0 items-center gap-2.5 font-manrope text-sm font-extrabold tracking-[-0.4px] sm:gap-[11px] sm:text-xl sm:tracking-[-0.7px]"
          >
            <ClubLogo className="h-[38px] w-[38px] sm:h-[46px] sm:w-[46px]" />
            <span className="truncate">{CLUB_NAME}</span>
          </Link>

          <div className="flex items-center gap-3.5">
            {helpHref && (
              <a
                href={helpHref}
                target="_blank"
                rel="noopener noreferrer"
                className="hidden text-[13px] text-sp-muted hover:text-sp-green sm:inline"
              >
                {'\u00bfNecesitas ayuda?'}
              </a>
            )}

            {isAuthenticated ? (
              <div ref={containerRef} className="relative">
                <button
                  ref={buttonRef}
                  type="button"
                  aria-label={'Men\u00fa de cuenta'}
                  aria-haspopup="true"
                  aria-expanded={open}
                  aria-controls="account-menu"
                  onClick={() => setOpen((value) => !value)}
                  className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sp-green focus-visible:ring-offset-2"
                >
                  <Avatar
                    name={user?.full_name}
                    src={user?.avatar_url}
                    className="h-[34px] w-[34px] bg-[#e8cbb2] text-[13px] font-bold text-[#614b3b] sm:h-[38px] sm:w-[38px]"
                  />
                </button>

                {open && (
                  <div
                    id="account-menu"
                    className="absolute right-0 top-[calc(100%+8px)] z-40 w-60 rounded-[14px] border border-[#edf0eb] bg-white p-2 shadow-[0_12px_32px_#22362418]"
                  >
                    <div className="border-b border-sp-line px-3 pb-2.5 pt-1.5">
                      <p className="truncate font-manrope text-[13px] font-bold">{user?.full_name}</p>
                      <p className="text-[11px] text-sp-muted">
                        {isAdmin ? 'Administrador' : 'Cuenta de cliente'}
                      </p>
                    </div>

                    <nav className="mt-1.5 flex flex-col gap-0.5" aria-label="Cuenta">
                      <Link to="/my-reservations" className={MENU_ITEM}>
                        Mis reservas
                      </Link>
                      <button
                        type="button"
                        className={MENU_ITEM}
                        onClick={() => {
                          setOpen(false);
                          setPhotoOpen(true);
                        }}
                      >
                        {user?.avatar_url ? 'Cambiar foto' : 'Agregar foto'}
                      </button>
                      <button
                        type="button"
                        className={MENU_ITEM}
                        onClick={() => {
                          setOpen(false);
                          setProfileOpen(true);
                        }}
                      >
                        Editar perfil
                      </button>
                      <button
                        type="button"
                        className={MENU_ITEM}
                        onClick={() => {
                          setOpen(false);
                          setPasswordOpen(true);
                        }}
                      >
                        Cambiar contraseña
                      </button>
                      {isAdmin && (
                        <Link to="/admin" className={MENU_ITEM}>
                          {'Panel de administraci\u00f3n'}
                        </Link>
                      )}
                      {helpHref && (
                        <a
                          href={helpHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`${MENU_ITEM} sm:hidden`}
                        >
                          {'\u00bfNecesitas ayuda?'}
                        </a>
                      )}
                      <button type="button" onClick={handleSignOut} className={`${MENU_ITEM} text-[#a8503e]`}>
                        {'Cerrar sesi\u00f3n'}
                      </button>
                    </nav>
                  </div>
                )}
              </div>
            ) : (
              <Link
                to="/login"
                state={{ from: pathname }}
                className="flex-none whitespace-nowrap rounded-full border border-[#dce4dc] bg-white px-3.5 py-[7px] font-manrope text-xs font-bold text-sp-green hover:border-[#9eb4a2]"
              >
                {'Iniciar sesi\u00f3n'}
              </Link>
            )}
          </div>
        </div>
      </div>
      <AvatarModal isOpen={photoOpen} onClose={() => setPhotoOpen(false)} />
      <ChangePasswordModal isOpen={passwordOpen} onClose={() => setPasswordOpen(false)} />
      {profileOpen && <EditProfileModal onClose={() => setProfileOpen(false)} />}
    </header>
  );
};

export default TopBar;