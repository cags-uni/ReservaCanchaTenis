import React, { ReactNode } from 'react';
import Button from './Button';

export type EmptyStateSize = 'sm' | 'md' | 'lg';

interface EmptyStateProps {
  /** Icon to display (defaults to emoji) */
  icon?: ReactNode | string;
  /** Title text */
  title: string;
  /** Description text */
  description?: string;
  /** Action button label */
  actionLabel?: string;
  /** Action button click handler */
  onAction?: () => void;
  /** Action button variant */
  actionVariant?: 'primary' | 'secondary' | 'outline';
  /** Size of the empty state */
  size?: EmptyStateSize;
  /** Additional CSS classes */
  className?: string;
}

const EmptyState: React.FC<EmptyStateProps> = ({
  icon = '📭',
  title,
  description,
  actionLabel,
  onAction,
  actionVariant = 'primary',
  size = 'lg',
  className = '',
}) => {
  const sizeStyles: Record<EmptyStateSize, { icon: string; title: string; description: string }> = {
    sm: {
      icon: 'text-3xl',
      title: 'text-base',
      description: 'text-sm',
    },
    md: {
      icon: 'text-5xl',
      title: 'text-lg',
      description: 'text-base',
    },
    lg: {
      icon: 'text-6xl',
      title: 'text-xl',
      description: 'text-base',
    },
  };

  const isCustomIcon = typeof icon !== 'string';

  return (
    <div
      className={`
        flex flex-col items-center justify-center text-center
        py-8 px-4
        ${className}
      `.trim()}
    >
      {/* Icon */}
      <div className={`
        mb-4
        ${isCustomIcon ? '' : sizeStyles[size].icon}
        ${isCustomIcon ? '' : 'opacity-80'}
      `}>
        {isCustomIcon ? icon : <span aria-hidden="true">{icon}</span>}
      </div>

      {/* Title */}
      <h3 className={`
        font-semibold text-gray-900 mb-2
        ${sizeStyles[size].title}
      `}>
        {title}
      </h3>

      {/* Description */}
      {description && (
        <p className={`
          text-gray-600 mb-6 max-w-md
          ${sizeStyles[size].description}
        `}>
          {description}
        </p>
      )}

      {/* Action Button */}
      {actionLabel && onAction && (
        <Button
          variant={actionVariant}
          onClick={onAction}
          size={size === 'sm' ? 'sm' : 'md'}
        >
          {actionLabel}
        </Button>
      )}
    </div>
  );
};

export default EmptyState;