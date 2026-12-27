import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import Brand from '../components/Brand';
import SampleScorecard from '../components/SampleScorecard';
import { Button } from '../components/ui/button';

const NAV = [
  { href: '#campo', label: 'Campo' },
  { href: '#torneos', label: 'Torneos' },
  { href: '#tarjetas', label: 'Tarjetas' },
  { href: '#resultados', label: 'Resultados' },
];

const STAGES = [
  {
    title: 'Prepará el club',
    text: 'El campo y la gente, al día antes de cada fecha.',
    modules: [
      {
        id: 'campo',
        title: 'Campo de golf',
        text: 'Hoyos, par, hándicap de hoyo y distancias por salida. Course Rating y Slope se importan desde el Reporte de Tarjeta de la AAG.',
      },
      {
        id: 'jugadores',
        title: 'Jugadores',
        text: 'Alta por matrícula y actualización del HCP Index con la planilla de la AAG. Ves altas, cambios de índice y matrículas que no se pudieron procesar.',
      },
      {
        id: 'usuarios',
        title: 'Usuarios',
        text: 'Cuentas del club con permisos separados para juegos, usuarios y administración.',
      },
    ],
  },
  {
    title: 'Armá el torneo',
    text: 'Una sola fecha, una serie de etapas o partidos mano a mano.',
    modules: [
      {
        id: 'torneos',
        title: 'Torneo de un día',
        text: 'Categorías por hándicap, puntajes a medida, desempates y la tabla del día, lista para publicar.',
      },
      {
        id: 'etapas',
        title: 'Torneo por etapas',
        text: 'Un período con fechas. Cada etapa tiene su tabla y, al cierre, la clasificación general del torneo.',
      },
      {
        id: 'match',
        title: 'Match play',
        text: 'Llaves clasificatorias, tarjetas armadas para esa modalidad y el resultado del partido a medida que se cargan los hoyos.',
      },
    ],
  },
  {
    title: 'Jugá y publicá',
    text: 'Del hoyo 1 a la tabla final, sin pasar tarjetas a mano.',
    modules: [
      {
        id: 'tarjetas',
        title: 'Tarjetas en vivo',
        text: 'Los jugadores cargan la tarjeta online mientras juegan. El marcador controla la del compañero: si no coinciden, el hoyo queda marcado.',
      },
      {
        id: 'resultados',
        title: 'Resultados públicos',
        text: 'Tablas del torneo, de cada etapa y de la clasificación, para compartir sin entrar al sistema. También la hoja de salidas.',
      },
    ],
  },
];

const focusOnGreen =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tee focus-visible:ring-offset-2 focus-visible:ring-offset-fairway';

const HomePage = () => {
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const previous = document.title;
    document.title = 'Golfero — El sistema para administrar tu campo de golf';
    return () => {
      document.title = previous;
    };
  }, []);

  const closeMenu = () => setMenuOpen(false);

  return (
    <div id="inicio" className="min-h-dvh bg-white font-brand text-pencil">
      <header className="sticky top-0 z-40 bg-fairway text-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <a href="#inicio" className={`flex min-h-11 shrink-0 items-center rounded-sm ${focusOnGreen}`}>
            <Brand />
          </a>

          <nav aria-label="Secciones" className="hidden items-center gap-2 md:flex">
            {NAV.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className={`rounded-sm px-3 py-2 text-base underline-offset-4 hover:underline ${focusOnGreen}`}
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-1">
            <Button
              asChild
              variant="ghost"
              className={`h-11 border border-white/50 px-4 text-base text-white hover:bg-white hover:text-fairway ${focusOnGreen}`}
            >
              <Link to="/login">Ingresar</Link>
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className={`-mr-2 size-11 text-white hover:bg-white/10 hover:text-white md:hidden [&_svg]:size-6 ${focusOnGreen}`}
              onClick={() => setMenuOpen((open) => !open)}
              aria-label={menuOpen ? 'Cerrar menú' : 'Abrir menú'}
              aria-expanded={menuOpen}
              aria-controls="menu-inicio"
            >
              {menuOpen ? <X /> : <Menu />}
            </Button>
          </div>
        </div>

        {menuOpen && (
          <nav
            id="menu-inicio"
            aria-label="Secciones"
            className="absolute inset-x-0 top-full border-t border-white/20 bg-fairway px-4 py-2 md:hidden"
          >
            {NAV.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={closeMenu}
                className={`flex min-h-12 items-center rounded-sm text-lg ${focusOnGreen}`}
              >
                {item.label}
              </a>
            ))}
          </nav>
        )}
      </header>

      <main>
        <section className="bg-fairway text-white">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 pb-12 pt-8 sm:px-6 sm:pt-14 lg:grid-cols-[5fr_6fr] lg:items-center lg:gap-14 lg:pb-20">
            <div>
              <h1 className="text-balance text-4xl font-extrabold leading-[1.08] sm:text-5xl">
                El sistema para administrar tu campo de golf
              </h1>
              <p className="mt-5 max-w-xl text-lg leading-relaxed text-mist">
                Cargá el campo, los jugadores y el hándicap, seguí las tarjetas en vivo y publicá
                los resultados. Pensado para clubes argentinos.
              </p>
              <Button
                asChild
                className={`mt-7 h-14 w-full bg-tee px-8 text-lg font-bold text-pencil hover:bg-white sm:w-auto ${focusOnGreen}`}
              >
                <Link to="/login">Ingresar</Link>
              </Button>
            </div>
            <SampleScorecard />
          </div>
        </section>

        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          {STAGES.map((stage) => (
            <section
              key={stage.title}
              className="grid gap-6 border-b border-line py-12 last:border-b-0 md:grid-cols-[2fr_3fr] md:gap-12 md:py-16"
            >
              <div>
                <h2 className="text-3xl font-extrabold leading-tight">{stage.title}</h2>
                <p className="mt-2 max-w-sm text-lg leading-relaxed text-pencil-soft">{stage.text}</p>
              </div>
              <div className="space-y-8">
                {stage.modules.map((module) => (
                  <article key={module.id} id={module.id} className="scroll-mt-24">
                    <h3 className="text-xl font-bold">{module.title}</h3>
                    <p className="mt-1.5 max-w-prose text-[1.0625rem] leading-relaxed text-pencil-soft">
                      {module.text}
                    </p>
                  </article>
                ))}
              </div>
            </section>
          ))}
        </div>

        <section className="bg-mist">
          <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-12 sm:px-6 md:flex-row md:items-center md:justify-between">
            <h2 className="max-w-lg text-balance text-2xl font-extrabold leading-tight sm:text-3xl">
              Dejá todo listo para la próxima fecha
            </h2>
            <Button asChild className="h-14 w-full px-8 text-lg font-bold md:w-auto">
              <Link to="/login">Ingresar</Link>
            </Button>
          </div>
        </section>
      </main>

      <footer className="bg-fairway">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-8 text-base text-mist sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <Brand />
          <span>Campos, torneos y jugadores.</span>
        </div>
      </footer>
    </div>
  );
};

export default HomePage;
