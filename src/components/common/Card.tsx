import React from 'react';

interface CardProps {
  /** Card content */
  children: React.ReactNode;
  /** Additional CSS classes */
  className?: string;
  /** Click handler for clickable cards */
  onClick?: () => void;
  /** Make card clickable */
  clickable?: boolean;
  /** Card header content */
  header?: React.ReactNode;
  /** Card footer content */
  footer?: React.ReactNode;
  /** Padding size */
  padding?: 'none' | 'sm' | 'md' | 'lg';
  /** Shadow intensity */
  shadow?: 'none' | 'sm' | 'md' | 'lg';
}

const Card: React.FC<CardProps> = ({
  children,
  className = '',
  onClick,
  clickable = false,
  header,
  footer,
  padding = 'md',
  shadow = 'md',
}) => {
  const paddingStyles = {
    none: '',
    sm: 'p-3',
    md: 'p-4 sm:p-6',
    lg: 'p-6 sm:p-8',
  };

  const shadowStyles = {
    none: '',
    sm: 'shadow-sm',
    md: 'shadow-md',
    lg: 'shadow-lg',
  };

  const Component = clickable ? 'div' : 'div';

  return (
    <Component
      className={`
        bg-white rounded-xl border border-gray-100
        ${paddingStyles[padding]}
        ${shadowStyles[shadow]}
        ${clickable ? 'cursor-pointer hover:shadow-lg hover:border-gray-200 transition-all duration-200 hover:-translate-y-0.5' : ''}
        ${className}
      `.trim()}
      onClick={clickable ? onClick : undefined}
    >
      {header && (
        <div className="border-b border-gray-100 pb-4 mb-4">
          {header}
        </div>
      )}
      <div className={footer ? 'mb-4' : ''}>
        {children}
      </div>
      {footer && (
        <div className="border-t border-gray-100 pt-4 mt-4">
          {footer}
        </div>
      )}
    </Component>
  );
};

export default Card;