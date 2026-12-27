import { Link, Outlet } from 'react-router-dom';
import Brand from './Brand';

/** Marco de las páginas que se abren con un link, sin iniciar sesión. */
const PublicLayout = () => (
  <div className="flex min-h-dvh flex-col bg-slate-50 text-pencil">
    <header className="bg-fairway">
      <div className="mx-auto flex h-14 max-w-[1400px] items-center px-4 sm:px-6">
        <Link
          to="/"
          className="flex min-h-11 items-center rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tee"
        >
          <Brand />
        </Link>
      </div>
    </header>
    <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 sm:px-6">
      <Outlet />
    </main>
  </div>
);

export default PublicLayout;
