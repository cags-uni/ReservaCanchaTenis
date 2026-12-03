import React from 'react';

export type SkeletonVariant = 'text' | 'circular' | 'rectangular';

interface SkeletonProps {
  /** CSS class name */
  className?: string;
  /** Skeleton variant */
  variant?: SkeletonVariant;
  /** Custom width */
  width?: string | number;
  /** Custom height */
  height?: string | number;
  /** Number of lines for text variant */
  lines?: number;
}

const Skeleton: React.FC<SkeletonProps> = ({
  className = '',
  variant = 'text',
  width,
  height,
  lines = 1,
}) => {
  const variantClasses: Record<SkeletonVariant, string> = {
    text: 'rounded',
    circular: 'rounded-full',
    rectangular: 'rounded-md',
  };

  const baseStyles = 'animate-pulse bg-gray-200';

  if (variant === 'text' && lines > 1) {
    return (
      <div className={className}>
        {Array.from({ length: lines }).map((_, index) => (
          <div
            key={index}
            className={`${baseStyles} ${variantClasses[variant]}`}
            style={{
              width: index === lines - 1 ? '60%' : '100%',
              height: height || '1rem',
              marginBottom: index < lines - 1 ? '0.5rem' : 0,
            }}
          />
        ))}
      </div>
    );
  }

  return (
    <div
      className={`${baseStyles} ${variantClasses[variant]} ${className}`}
      style={{
        width,
        height: height || (variant === 'text' ? '1rem' : undefined),
      }}
    />
  );
};

export default Skeleton;