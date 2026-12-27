import { useState, FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { ArrowLeft, Eye, EyeOff, Loader2 } from 'lucide-react';
import Brand from '../components/Brand';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Card, CardContent, CardDescription, CardHeader } from '../components/ui/card';

// 16px o más evita que iOS haga zoom al enfocar el campo
const inputClass = 'h-13 border-pencil-soft px-4 text-lg';

const LoginPage = () => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const { login } = useAuth();

  const handleSubmit = async (e?: FormEvent | React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    setError('');
    setIsLoading(true);
    try {
      await login(username, password);
    } catch (err: any) {
      const errorMessage = err.response?.data?.message || err.message || 'Email o contraseña incorrectos';
      setError(errorMessage);
      setIsLoading(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col bg-white font-brand text-pencil sm:bg-mist">
      <header className="bg-fairway">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Brand />
          <Link
            to="/"
            className="inline-flex min-h-11 items-center gap-2 rounded-sm text-base text-white underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tee"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            Volver al inicio
          </Link>
        </div>
      </header>

      <main className="flex flex-1 justify-center sm:items-center sm:p-6">
        <Card className="w-full max-w-md rounded-none border-0 text-pencil shadow-none sm:rounded-md sm:border sm:border-line">
          <CardHeader className="space-y-2 px-4 pb-6 pt-8 sm:px-8">
            <h1 className="text-3xl font-extrabold leading-tight">Ingresá a tu club</h1>
            <CardDescription className="text-lg leading-snug text-pencil-soft">
              Usá tu email o tu matrícula.
            </CardDescription>
          </CardHeader>
          <CardContent className="px-4 pb-8 sm:px-8">
            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="space-y-2">
                <Label htmlFor="username" className="text-base font-semibold">Email o matrícula</Label>
                <Input
                  id="username"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  className={inputClass}
                  required
                  autoFocus
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password" className="text-base font-semibold">Contraseña</Label>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    className={`${inputClass} pr-14`}
                    required
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="absolute right-0.5 top-0.5 size-12 text-pencil-soft [&_svg]:size-5"
                    onClick={() => setShowPassword((visible) => !visible)}
                    aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  >
                    {showPassword ? <EyeOff /> : <Eye />}
                  </Button>
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-md border border-red-300 bg-red-50 px-4 py-3 text-base leading-snug text-red-800"
                >
                  {error}
                </div>
              )}

              <Button type="submit" className="h-14 w-full text-lg font-bold" disabled={isLoading}>
                {isLoading ? (
                  <>
                    <Loader2 className="animate-spin" />
                    Ingresando...
                  </>
                ) : (
                  'Ingresar'
                )}
              </Button>
            </form>
          </CardContent>
        </Card>
      </main>
    </div>
  );
};

export default LoginPage;
