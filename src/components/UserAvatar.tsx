import React, { useState, useEffect } from 'react';
import { User } from 'lucide-react';

interface UserAvatarProps {
  src?: string;
  alt?: string;
  className?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
}

export const UserAvatar: React.FC<UserAvatarProps> = ({
  src,
  alt = 'Avatar',
  className = '',
  size = 'md',
}) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const sizeClasses = {
    xs: 'w-5 h-5 text-[10px]',
    sm: 'w-7 h-7 text-xs',
    md: 'w-10 h-10 text-sm',
    lg: 'w-14 h-14 text-base',
    xl: 'w-20 h-20 text-xl',
  }[size];

  const iconSizes = {
    xs: 'w-3 h-3',
    sm: 'w-3.5 h-3.5',
    md: 'w-5 h-5',
    lg: 'w-7 h-7',
    xl: 'w-9 h-9',
  }[size];

  const cleanSrc = (src || '').trim();
  const initial = (alt || 'U').trim().charAt(0).toUpperCase();

  return (
    <div className={`relative inline-flex items-center justify-center shrink-0 ${className}`}>
      {cleanSrc && !failed ? (
        <img
          src={cleanSrc}
          alt={alt}
          referrerPolicy="no-referrer"
          className={`${sizeClasses} rounded-full object-cover shrink-0 border border-slate-200 bg-slate-100`}
          onError={() => setFailed(true)}
        />
      ) : (
        <div
          aria-label={alt}
          className={`${sizeClasses} rounded-full shrink-0 border border-blue-200 bg-blue-600 text-white font-display font-bold flex items-center justify-center select-none`}
        >
          {initial && initial !== 'A' ? initial : <User className={iconSizes} />}
        </div>
      )}
    </div>
  );
};
