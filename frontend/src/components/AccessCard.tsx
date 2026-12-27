import { ReactNode } from 'react';

interface AccessCardProps {
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
}

/** Pantalla corta para entrar con la matrícula: el torneo sobre verde y el formulario debajo. */
const AccessCard = ({ title, subtitle, children }: AccessCardProps) => (
  <div className="mx-auto w-full max-w-lg overflow-hidden rounded-md border border-line bg-white">
    <div className="bg-fairway px-5 py-5 text-white sm:px-8">
      <h1 className="text-balance break-words text-3xl font-extrabold leading-tight">{title}</h1>
      {subtitle && <p className="mt-1 text-lg leading-snug text-emerald-100">{subtitle}</p>}
    </div>
    <div className="px-5 py-6 sm:px-8">{children}</div>
  </div>
);

export default AccessCard;
