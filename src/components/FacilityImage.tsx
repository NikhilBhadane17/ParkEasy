import React, { useState } from 'react';
import { Building2 } from 'lucide-react';

interface FacilityImageProps {
  src: string;
  alt: string;
  title: string;
  className?: string;
}

export const FacilityImage: React.FC<FacilityImageProps> = ({
  src,
  alt,
  title,
  className = 'w-full h-full object-cover',
}) => {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-surface-muted to-surface-subtle text-on-surface-muted p-4 text-center ${className}`}
      >
        <Building2 className="w-7 h-7 text-primary/70" aria-hidden="true" />
        <span className="text-xs font-medium text-on-surface-muted line-clamp-1">{title}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
