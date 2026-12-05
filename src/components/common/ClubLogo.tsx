import React from 'react';
import logo from '@/assets/logo.png';

interface ClubLogoProps {
  /** Size and layout, e.g. "h-10 w-10" */
  className?: string;
}

/** The club's medal. Decorative: the club name always appears next to it. */
const ClubLogo: React.FC<ClubLogoProps> = ({ className = 'h-10 w-10' }) => (
  <img
    src={logo}
    alt=""
    aria-hidden="true"
    draggable={false}
    data-testid="club-logo"
    className={`flex-none select-none object-contain ${className}`}
  />
);

export default ClubLogo;