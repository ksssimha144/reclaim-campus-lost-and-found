import { useState } from 'react';
import { Package } from 'lucide-react';

interface ItemPhotoProps {
  src?: string;
  alt: string;
  category?: string;
  className?: string;
}

export function ItemPhoto({
  src,
  alt,
  category = 'Campus Item',
  className = 'w-full aspect-[4/3]',
}: ItemPhotoProps) {
  const [failed, setFailed] = useState(false);

  const hasValidSrc =
    Boolean(src) &&
    !failed &&
    (src!.startsWith('/') || src!.startsWith('https://') || src!.startsWith('data:image/'));

  if (!hasValidSrc) {
    return (
      <div
        className={`${className} bg-gradient-to-br from-slate-100 via-slate-50 to-indigo-50/60 flex flex-col items-center justify-center gap-2 text-slate-400 select-none overflow-hidden`}
        role="img"
        aria-label={alt}
      >
        <Package className="w-8 h-8 text-slate-400" strokeWidth={1.6} />
        <span className="text-xs font-medium text-slate-500 px-3 text-center truncate max-w-full">
          {category}
        </span>
      </div>
    );
  }

  return (
    <div className={`${className} bg-slate-100 overflow-hidden`}>
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover"
      />
    </div>
  );
}
