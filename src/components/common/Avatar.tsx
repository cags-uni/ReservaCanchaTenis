import React, { useEffect, useState } from 'react';
import { getInitials } from '@/lib/initials';

interface AvatarProps {
  name?: string | null;
  /** Photo URL. Without it (or if it fails to load) the initials are shown. */
  src?: string | null;
  /** Size, colors and font of the circle */
  className?: string;
}

/** Circle with the user's photo, or their initials when there is none. */
const Avatar: React.FC<AvatarProps> = ({ name, src, className = '' }) => {
  const [failed, setFailed] = useState(false);

  // A new photo gets another chance
  useEffect(() => {
    setFailed(false);
  }, [src]);

  return (
    <span className={`grid place-items-center overflow-hidden rounded-full ${className}`}>
      {src && !failed ? (
        <img
          src={src}
          alt=""
          className="h-full w-full object-cover"
          onError={() => setFailed(true)}
        />
      ) : (
        getInitials(name)
      )}
    </span>
  );
};

export default Avatar;