import { ReactNode } from 'react';
import { Course, TournamentCategory } from '../types';
import CheckboxField from './CheckboxField';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Select } from './ui/select';

interface TournamentFormProps {
  id: string;
  formData: any;
  courses: Course[];
  onChange: (formData: any) => void;
  onSubmit: (e: React.FormEvent) => void;
}

const PRIZES = [
  { type: 'LONG_DRIVER', label: 'Long Driver' },
  { type: 'BEST_DRIVER', label: 'Best Driver' },
  { type: 'BEST_APPROACH', label: 'Best Approach' },
];

const NEW_CATEGORY = { nombre: '', handicapMin: 0, handicapMax: 54, sexoCategoria: 'X' };

const controlClass = 'h-12 border-pencil-soft bg-white text-base';

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <fieldset className="min-w-0 border-t border-line pt-5 first-of-type:border-t-0 first-of-type:pt-0">
    <legend className="float-left mb-4 w-full text-xl font-extrabold leading-tight">{title}</legend>
    <div className="clear-both grid gap-5 sm:grid-cols-2">{children}</div>
  </fieldset>
);

interface FieldProps {
  id: string;
  label: string;
  hint?: string;
  className?: string;
  children: ReactNode;
}

const Field = ({ id, label, hint, className, children }: FieldProps) => (
  <div className={className}>
    <Label htmlFor={id} className="mb-2 block text-base font-semibold leading-tight">{label}</Label>
    {children}
    {hint && <p id={`${id}-hint`} className="mt-2 text-base leading-snug text-pencil-soft">{hint}</p>}
  </div>
);

const TournamentForm = ({ id, formData, courses, onChange, onSubmit }: TournamentFormProps) => {
  const isFrutales = formData.tipo === 'FRUTALES';
  const selectedCourse = courses.find((c) => c.id === parseInt(formData.courseId));
  const activeTees = (selectedCourse?.tees ?? []).filter((tee) => tee.active);
  const hasTees = (selectedCourse?.tees ?? []).length > 0;

  const update = (changes: Record<string, unknown>) => onChange({ ...formData, ...changes });

  const handleTipoChange = (tipo: string) =>
    update({
      tipo,
      doublePoints: tipo === 'FRUTALES' ? formData.doublePoints : false,
      categories:
        tipo === 'FRUTALES'
          ? []
          : formData.categories.length === 0
            ? [{ ...NEW_CATEGORY, nombre: 'General' }]
            : formData.categories,
    });

  const updateCategory = (index: number, field: keyof TournamentCategory, value: unknown) =>
    update({
      categories: formData.categories.map((category: TournamentCategory, i: number) =>
        i === index ? { ...category, [field]: value } : category
      ),
    });

  const togglePrize = (type: string, checked: boolean) => {
    const current: string[] = formData.prizes || [];
    update({ prizes: checked ? [...current, type] : current.filter((prize) => prize !== type) });
  };

  // Formatea mientras se escribe: punto para miles y coma con hasta dos decimales
  const handleValorInscripcionChange = (value: string) => {
    const cleaned = value.replace(/[^\d,]/g, '');
    if (!cleaned) {
      update({ valorInscripcion: '' });
      return;
    }
    const [integerPart, decimalPart] = cleaned.split(',');
    const formatted = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    update({
      valorInscripcion: decimalPart === undefined ? formatted : `${formatted},${decimalPart.substring(0, 2)}`,
    });
  };

  return (
    <form id={id} onSubmit={onSubmit} className="space-y-7 font-brand text-pencil">
      <Section title="Torneo">
        <Field id="tournament-nombre" label="Nombre del torneo" className="sm:col-span-2">
          <Input
            id="tournament-nombre"
            type="text"
            className={controlClass}
            value={formData.nombre}
            onChange={(e) => update({ nombre: e.target.value })}
            required
          />
        </Field>
        <Field id="tournament-tipo" label="Tipo">
          <Select
            id="tournament-tipo"
            className={controlClass}
            value={formData.tipo}
            onChange={(e) => handleTipoChange(e.target.value)}
            required
          >
            <option value="CLASICO">Clásico</option>
            <option value="FRUTALES">Frutales</option>
          </Select>
          {isFrutales && (
            <CheckboxField
              className="mt-2"
              checked={formData.doublePoints || false}
              onChange={(checked) => update({ doublePoints: checked })}
            >
              Fecha doble (doble puntaje en todos los conceptos)
            </CheckboxField>
          )}
        </Field>
        <Field id="tournament-modalidad" label="Modalidad de puntuación">
          <Select
            id="tournament-modalidad"
            className={controlClass}
            value={formData.modalidad}
            onChange={(e) => update({ modalidad: e.target.value })}
            required
          >
            <option value="MEDAL_PLAY">Medal Play</option>
          </Select>
        </Field>
      </Section>

      <Section title="Campo">
        <Field id="tournament-course" label="Campo de golf">
          <Select
            id="tournament-course"
            className={controlClass}
            value={formData.courseId}
            onChange={(e) => update({ courseId: e.target.value, teeMasculinoId: '', teeFemeninoId: '' })}
            required
          >
            <option value="">Seleccionar un campo</option>
            {courses.map((course) => (
              <option key={course.id} value={course.id}>{course.nombre}</option>
            ))}
          </Select>
        </Field>
        <Field id="tournament-hoyos" label="Hoyos a jugar">
          <Select
            id="tournament-hoyos"
            className={controlClass}
            value={formData.cantidadHoyosJuego}
            onChange={(e) => update({ cantidadHoyosJuego: e.target.value })}
          >
            <option value="">Definir más adelante</option>
            <option value="9">9 hoyos</option>
            <option value="18">18 hoyos</option>
          </Select>
        </Field>
        {hasTees && (
          <>
            <Field id="tournament-tee-m" label="Tee de salida masculino">
              <Select
                id="tournament-tee-m"
                className={controlClass}
                value={formData.teeMasculinoId}
                onChange={(e) => update({ teeMasculinoId: e.target.value })}
              >
                <option value="">Definir más adelante</option>
                {activeTees
                  .filter((tee) => (tee.genero ?? 'M') === 'M')
                  .map((tee) => (
                    <option key={tee.id} value={tee.id}>
                      {tee.nombre} {tee.grupo ? `(${tee.grupo})` : ''}
                    </option>
                  ))}
              </Select>
            </Field>
            <Field id="tournament-tee-f" label="Tee de salida femenino">
              <Select
                id="tournament-tee-f"
                className={controlClass}
                value={formData.teeFemeninoId}
                onChange={(e) => update({ teeFemeninoId: e.target.value })}
              >
                <option value="">Definir más adelante</option>
                {activeTees
                  .filter((tee) => tee.genero === 'F')
                  .map((tee) => (
                    <option key={tee.id} value={tee.id}>
                      {tee.nombre} {tee.grupo ? `(${tee.grupo})` : ''}
                    </option>
                  ))}
              </Select>
            </Field>
          </>
        )}
      </Section>

      <Section title="Fecha y horario">
        <Field id="tournament-fecha" label="Fecha del torneo" className="sm:col-span-2">
          <Input
            id="tournament-fecha"
            type="date"
            className={controlClass}
            value={formData.fechaInicio}
            onChange={(e) => update({ fechaInicio: e.target.value })}
            required
          />
        </Field>
        <Field
          id="tournament-inicio"
          label="Horario de inicio"
          hint="A esta hora el torneo se inicia solo y los jugadores pueden abrir su tarjeta."
        >
          <Input
            id="tournament-inicio"
            type="time"
            className={controlClass}
            value={formData.horarioInicio || ''}
            onChange={(e) => update({ horarioInicio: e.target.value })}
            aria-describedby="tournament-inicio-hint"
            required
          />
        </Field>
        <Field
          id="tournament-cierre"
          label="Horario de cierre (opcional)"
          hint="A esta hora el torneo se finaliza y se calculan los puntos."
        >
          <Input
            id="tournament-cierre"
            type="time"
            className={controlClass}
            value={formData.horarioCierre || ''}
            onChange={(e) => update({ horarioCierre: e.target.value })}
            aria-describedby="tournament-cierre-hint"
          />
        </Field>
      </Section>

      <Section title="Inscripción">
        <Field
          id="tournament-limite"
          label="Máximo de inscriptos (opcional)"
          hint="Dejalo vacío si no hay límite."
        >
          <Input
            id="tournament-limite"
            type="number"
            inputMode="numeric"
            className={controlClass}
            value={formData.limiteInscriptos}
            onChange={(e) => update({ limiteInscriptos: e.target.value })}
            aria-describedby="tournament-limite-hint"
          />
        </Field>
        <Field id="tournament-valor" label="Valor de inscripción (opcional)" hint="Por ejemplo, 1.500,00.">
          <Input
            id="tournament-valor"
            type="text"
            inputMode="decimal"
            className={controlClass}
            value={formData.valorInscripcion}
            onChange={(e) => handleValorInscripcionChange(e.target.value)}
            aria-describedby="tournament-valor-hint"
          />
        </Field>
      </Section>

      {!isFrutales && (
        <Section title="Categorías por HCP Index">
          {formData.categories.map((category: TournamentCategory, index: number) => (
            <div
              key={index}
              role="group"
              aria-label={`Categoría ${category.nombre || index + 1}`}
              className="grid grid-cols-2 gap-4 rounded-md bg-mist p-4 sm:col-span-2 sm:grid-cols-[2fr_1fr_1fr_1.3fr]"
            >
              <Field id={`category-nombre-${index}`} label="Nombre" className="col-span-2 sm:col-span-1">
                <Input
                  id={`category-nombre-${index}`}
                  type="text"
                  className={controlClass}
                  value={category.nombre}
                  onChange={(e) => updateCategory(index, 'nombre', e.target.value)}
                  required
                />
              </Field>
              <Field id={`category-min-${index}`} label="Mínimo">
                <Input
                  id={`category-min-${index}`}
                  type="number"
                  step="0.1"
                  className={controlClass}
                  value={category.handicapMin}
                  onChange={(e) => updateCategory(index, 'handicapMin', parseFloat(e.target.value))}
                  required
                />
              </Field>
              <Field id={`category-max-${index}`} label="Máximo">
                <Input
                  id={`category-max-${index}`}
                  type="number"
                  step="0.1"
                  className={controlClass}
                  value={category.handicapMax}
                  onChange={(e) => updateCategory(index, 'handicapMax', parseFloat(e.target.value))}
                  required
                />
              </Field>
              <Field id={`category-sexo-${index}`} label="Juegan" className="col-span-2 sm:col-span-1">
                <Select
                  id={`category-sexo-${index}`}
                  className={controlClass}
                  value={category.sexoCategoria || 'X'}
                  onChange={(e) => updateCategory(index, 'sexoCategoria', e.target.value)}
                >
                  <option value="X">Mixta</option>
                  <option value="M">Solo M</option>
                  <option value="F">Solo F</option>
                </Select>
              </Field>
              {formData.categories.length > 1 && (
                <Button
                  type="button"
                  variant="ghost"
                  className="col-span-full h-11 justify-self-start px-3 text-base text-red-700 hover:bg-white hover:text-red-800"
                  onClick={() =>
                    update({ categories: formData.categories.filter((_: unknown, i: number) => i !== index) })
                  }
                >
                  Eliminar categoría
                </Button>
              )}
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            className="h-12 border-pencil-soft text-base sm:col-span-2 sm:justify-self-start"
            onClick={() => update({ categories: [...formData.categories, { ...NEW_CATEGORY }] })}
          >
            Agregar categoría
          </Button>
        </Section>
      )}

      <Section title="Premios y control">
        <div role="group" aria-label="Premios">
          {PRIZES.map(({ type, label }) => (
            <CheckboxField
              key={type}
              checked={(formData.prizes || []).includes(type)}
              onChange={(checked) => togglePrize(type, checked)}
            >
              {label}
            </CheckboxField>
          ))}
        </div>
        <CheckboxField
          className="self-start"
          checked={formData.controlCruzado || false}
          onChange={(checked) => update({ controlCruzado: checked })}
        >
          Control cruzado de hoyos obligatorio
        </CheckboxField>
      </Section>
    </form>
  );
};

export default TournamentForm;
