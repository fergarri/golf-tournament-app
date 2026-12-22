interface IconProps {
  className?: string;
}

export const PaidAccountIcon = ({ className }: IconProps) => (
  <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
    <circle cx="24" cy="24" r="22" fill="#16a34a" />
    <path
      d="M14 30.5c1.8 2.4 5.2 4 9.2 4 5.4 0 9.3-2.7 9.3-6.6 0-3.2-2.3-5-7.2-6.1l-2.4-.5c-2.3-.5-3.3-1.2-3.3-2.5 0-1.5 1.6-2.5 3.9-2.5 2.1 0 3.8.8 4.8 2.2"
      fill="none"
      stroke="#fff"
      strokeWidth="2.2"
      strokeLinecap="round"
    />
    <path d="M24 12.5v3.2M24 32.4v3.1" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" />
    <path
      d="M11 33.5c2.6-1.2 4.4-1.4 6.4-.4 1.3.7 2.2 1.8 3.6 1.8h7.2c1.5 0 2.6-1 2.6-2.3 0-1.2-1-2.2-2.4-2.2h-5.2"
      fill="#dcfce7"
      stroke="#166534"
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
  </svg>
);

export const DebtAccountIcon = ({ className }: IconProps) => (
  <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
    <circle cx="24" cy="24" r="22" fill="#dc2626" />
    <path
      d="M14 30.5c1.8 2.4 5.2 4 9.2 4 5.4 0 9.3-2.7 9.3-6.6 0-3.2-2.3-5-7.2-6.1l-2.4-.5c-2.3-.5-3.3-1.2-3.3-2.5 0-1.5 1.6-2.5 3.9-2.5 2.1 0 3.8.8 4.8 2.2"
      fill="none"
      stroke="#fff"
      strokeWidth="2.2"
      strokeLinecap="round"
    />
    <path d="M24 12.5v3.2M24 32.4v3.1" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" />
    <path
      d="M11 33.5c2.6-1.2 4.4-1.4 6.4-.4 1.3.7 2.2 1.8 3.6 1.8h7.2c1.5 0 2.6-1 2.6-2.3 0-1.2-1-2.2-2.4-2.2h-5.2"
      fill="#fee2e2"
      stroke="#991b1b"
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
  </svg>
);
