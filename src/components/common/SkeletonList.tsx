import React from 'react';
import Skeleton from './Skeleton';

interface SkeletonListProps {
  /** Number of list items */
  count?: number;
  /** Additional CSS classes */
  className?: string;
  /** Show avatar placeholder */
  showAvatar?: boolean;
  /** Show action button placeholder */
  showActions?: boolean;
}

const SkeletonList: React.FC<SkeletonListProps> = ({
  count = 3,
  className = '',
  showAvatar = true,
  showActions = true,
}) => {
  return (
    <div className={className}>
      {Array.from({ length: count }).map((_, index) => (
        <div
          key={index}
          className="flex items-center gap-3 py-3 border-b border-gray-100 last:border-0"
        >
          {showAvatar && (
            <Skeleton variant="circular" width={40} height={40} />
          )}
          <div className="flex-1 min-w-0">
            <Skeleton width="40%" height={16} className="mb-2" />
            <Skeleton width="60%" height={14} />
          </div>
          {showActions && (
            <div className="flex gap-2">
              <Skeleton variant="rectangular" width={60} height={32} />
              <Skeleton variant="rectangular" width={60} height={32} />
            </div>
          )}
        </div>
      ))}
    </div>
  );
};

export default SkeletonList;