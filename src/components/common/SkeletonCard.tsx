import React from 'react';
import Skeleton from './Skeleton';

interface SkeletonCardProps {
  /** Additional CSS classes */
  className?: string;
}

const SkeletonCard: React.FC<SkeletonCardProps> = ({ className = '' }) => {
  return (
    <div
      className={`bg-white rounded-xl shadow-sm border border-gray-100 p-4 ${className}`}
    >
      {/* Header with avatar */}
      <div className="flex items-center gap-3 mb-4">
        <Skeleton variant="circular" width={40} height={40} />
        <div className="flex-1">
          <Skeleton width="60%" height={16} className="mb-2" />
          <Skeleton width="40%" height={12} />
        </div>
      </div>

      {/* Content lines */}
      <div className="space-y-2 mb-4">
        <Skeleton variant="text" lines={2} height={14} />
      </div>

      {/* Date/Time row */}
      <div className="flex items-center gap-4 mb-4">
        <Skeleton variant="text" width="30%" height={12} />
        <Skeleton variant="text" width="20%" height={12} />
      </div>

      {/* Court info */}
      <Skeleton variant="rectangular" width="50%" height={32} />
    </div>
  );
};

export default SkeletonCard;