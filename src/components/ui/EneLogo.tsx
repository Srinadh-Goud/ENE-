interface EneLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showFullName?: boolean;
}

export function EneLogo({ size = 'md', showFullName = false }: EneLogoProps) {
  const iconDims = size === 'sm' ? 'h-8 w-8' : size === 'lg' ? 'h-11 w-11' : 'h-9 w-9';
  const wordSize = size === 'sm' ? 'text-base' : size === 'lg' ? 'text-xl' : 'text-lg';

  return (
    <div className="inline-flex items-center gap-2.5">
      <svg
        viewBox="0 0 40 40"
        className={`${iconDims} shrink-0`}
        aria-hidden="true"
      >
        <rect width="40" height="40" rx="11" fill="#007D80" />
        <path
          d="M11 14.5C11 12.567 12.567 11 14.5 11H25.5C27.433 11 29 12.567 29 14.5V21.5C29 23.433 27.433 25 25.5 25H18.5L13.5 29V25H14.5C12.567 25 11 23.433 11 21.5V14.5Z"
          fill="#F9F7F3"
        />
        <path
          d="M16 18H24M16 15.2H22M16 20.8H21"
          stroke="#172335"
          strokeWidth="1.9"
          strokeLinecap="round"
        />
      </svg>
      <div className="min-w-0 leading-tight">
        <span className={`font-editorial font-semibold tracking-tight text-[#172335] ${wordSize}`}>
          ENE
        </span>
        {showFullName && (
          <p className="truncate text-[11px] font-medium text-[#657080]">
            Ee Nagaraniki Emaindi
          </p>
        )}
      </div>
    </div>
  );
}
