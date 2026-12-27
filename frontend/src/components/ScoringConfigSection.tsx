import { ReactNode, useState, useEffect, RefObject } from 'react';
import { createPortal } from 'react-dom';
import { ScoringConfig, ScoringPositionPoints } from '../types';
import { tournamentAdminService } from '../services/tournamentAdminService';
import Modal from './Modal';
import CheckboxField from './CheckboxField';
import { X } from 'lucide-react';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Select } from './ui/select';
import { cn } from '@/lib/utils';

interface ScoringConfigSectionProps {
  tournamentAdminId: number;
  /** CLASICO o FRUTALES */
  tipo?: string;
  onSaved?: () => void;
  /** Si se indica, el botón Guardar se renderiza dentro de este nodo (pie del modal). */
  saveSlotRef?: RefObject<HTMLDivElement | null>;
}

const TIE_BREAK_OPTIONS = [
  {
    value: 'NETO_HCP_HOLE',
    label: 'Desempate Frutales',
    tooltip:
      'En caso de empate en el score neto, gana el jugador con menor handicap índice. Si persiste el empate, se compara hoyo por hoyo desde el último jugado hacia atrás (en gross).',
  },
  {
    value: 'GROSS_BACK9',
    label: 'Desempate vuelta gross',
    tooltip:
      'En caso de empate en puntos, se compara el gross acumulado de los hoyos 10 al 18. Si persiste el empate, gana quien haya hecho menos golpes en el hoyo 18; si sigue empatado, en el 17, y así sucesivamente hasta el hoyo 10.',
  },
];

const ConfigGroup = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="space-y-3">
    <h3 className="text-lg font-bold">{title}</h3>
    {children}
  </section>
);

interface NumberRowProps {
  label: string;
  unit: string;
  value: number;
  onChange: (value: string) => void;
  min?: number;
  max?: number;
  help?: string;
}

const NumberRow = ({ label, unit, value, onChange, min, max, help }: NumberRowProps) => (
  <div>
    <label className="flex items-center gap-3">
      <span className="min-w-0 flex-1">{label}</span>
      <Input
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        className="w-20 shrink-0 text-center"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      <span className="w-9 shrink-0 text-pencil-soft">{unit}</span>
    </label>
    {help && <p className="mt-1.5 text-pencil-soft">{help}</p>}
  </div>
);

interface RadioRowProps {
  name: string;
  label: string;
  description?: string;
  checked: boolean;
  onChange: () => void;
}

const RadioRow = ({ name, label, description, checked, onChange }: RadioRowProps) => (
  <label
    className={cn(
      'flex min-h-12 cursor-pointer items-center gap-3 rounded-md border px-3 py-2',
      checked ? 'border-primary bg-mist' : 'border-line'
    )}
  >
    <input type="radio" name={name} checked={checked} onChange={onChange} className="size-6 shrink-0 accent-primary" />
    <span>
      <span className="font-semibold">{label}</span>
      {description && <span className="block text-pencil-soft">{description}</span>}
    </span>
  </label>
);

const ScoringConfigSection = ({ tournamentAdminId, tipo, onSaved, saveSlotRef }: ScoringConfigSectionProps) => {
  const [config, setConfig] = useState<ScoringConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [modalState, setModalState] = useState<{ open: boolean; type: 'success' | 'error'; message: string }>({
    open: false,
    type: 'success',
    message: '',
  });
  const [saveHost, setSaveHost] = useState<HTMLDivElement | null>(null);

  useEffect(() => {
    setSaveHost(saveSlotRef?.current ?? null);
  }, [saveSlotRef]);

  useEffect(() => {
    loadConfig();
  }, [tournamentAdminId]);

  const loadConfig = async () => {
    try {
      setLoading(true);
      const data = await tournamentAdminService.getScoringConfig(tournamentAdminId);
      setConfig(data);
      setError('');
    } catch {
      setError('Error cargando configuración de puntuación');
    } finally {
      setLoading(false);
    }
  };

  const handleFieldChange = (field: keyof ScoringConfig, value: number | string | boolean | null) => {
    if (!config) return;
    setConfig({ ...config, [field]: value });
  };

  const handlePositionChange = (index: number, field: keyof ScoringPositionPoints, value: number) => {
    if (!config) return;
    const updated = config.positionPoints.map((pp, i) =>
      i === index ? { ...pp, [field]: value } : pp
    );
    setConfig({ ...config, positionPoints: updated });
  };

  const handleAddPosition = () => {
    if (!config) return;
    const nextPosition =
      config.positionPoints.length > 0
        ? Math.max(...config.positionPoints.map((pp) => pp.position)) + 1
        : 1;
    setConfig({
      ...config,
      positionPoints: [...config.positionPoints, { position: nextPosition, points: 0 }],
    });
  };

  const handleRemovePosition = (index: number) => {
    if (!config) return;
    setConfig({
      ...config,
      positionPoints: config.positionPoints.filter((_, i) => i !== index),
    });
  };

  const handleSave = async () => {
    if (!config) return;
    try {
      setSaving(true);
      const saved = await tournamentAdminService.saveScoringConfig(tournamentAdminId, {
        birdiePoints: config.birdiePoints,
        eaglePoints: config.eaglePoints,
        acePoints: config.acePoints,
        participationPoints: config.participationPoints,
        remainingPositionsPoints: config.remainingPositionsPoints,
        qualifiedPlayoffPositions: config.qualifiedPlayoffPositions,
        qualifiedPlayoffPositionsScratch: config.qualifiedPlayoffPositionsScratch ?? 0,
        hcpQualifiedMode: config.hcpQualifiedMode ?? 'GLOBAL',
        tieBreakMode: config.tieBreakMode,
        discountUnderPar: config.discountUnderPar ?? false,
        underParDiscountMode: config.discountUnderPar ? (config.underParDiscountMode ?? 'FIRST_PLACE') : null,
        matchPlayHcpPercent: config.matchPlayHcpPercent ?? 100,
        positionPoints: config.positionPoints,
      });
      setConfig(saved);
      if (onSaved) {
        onSaved();
      } else {
        setModalState({ open: true, type: 'success', message: 'Configuración de puntuación guardada correctamente.' });
      }
    } catch {
      setModalState({ open: true, type: 'error', message: 'Error guardando la configuración de puntuación.' });
    } finally {
      setSaving(false);
    }
  };

  const selectedTieBreak = TIE_BREAK_OPTIONS.find((o) => o.value === config?.tieBreakMode);

  const saveButton = (
    <button
      type="button"
      onClick={handleSave}
      disabled={saving || !config}
      className="btn btn-primary"
    >
      {saving ? 'Guardando...' : 'Guardar configuración'}
    </button>
  );

  if (loading) return <p className="py-4 text-lg">Cargando configuración...</p>;
  if (!config) return <p role="alert" className="error-message">{error}</p>;

  return (
    <>
      <div className="grid gap-8 text-base text-pencil lg:grid-cols-2">
        <div className="space-y-7">
          <ConfigGroup title="Puntos por jugada especial">
            {[
              { field: 'birdiePoints' as const, label: 'Birdie' },
              { field: 'eaglePoints' as const, label: 'Eagle' },
              { field: 'acePoints' as const, label: 'Hoyo en uno (Ace)' },
              { field: 'participationPoints' as const, label: 'Participación' },
            ].map(({ field, label }) => (
              <NumberRow
                key={field}
                label={label}
                unit="pts"
                min={0}
                value={config[field] as number}
                onChange={(value) => handleFieldChange(field, parseInt(value) || 0)}
              />
            ))}
          </ConfigGroup>

          {/* Clasificación Sin HCP: solo CLASICO */}
          {tipo === 'CLASICO' && (
            <ConfigGroup title="Clasificación sin HCP">
              <NumberRow
                label="Clasificados al playoff"
                unit="pos."
                min={0}
                value={config.qualifiedPlayoffPositionsScratch ?? 0}
                onChange={(value) => handleFieldChange('qualifiedPlayoffPositionsScratch', parseInt(value) || 0)}
                help={
                  (config.qualifiedPlayoffPositionsScratch ?? 0) === 0
                    ? 'Con valor 0, la clasificación y la tabla sin HCP no se calculan ni se muestran.'
                    : undefined
                }
              />
            </ConfigGroup>
          )}

          <ConfigGroup title="Clasificación con HCP">
            <NumberRow
              label="Clasificados al playoff"
              unit="pos."
              min={1}
              value={config.qualifiedPlayoffPositions}
              onChange={(value) => handleFieldChange('qualifiedPlayoffPositions', parseInt(value) || 1)}
            />
            <NumberRow
              label="Porcentaje de HCP Course (Match Play)"
              unit="%"
              min={0}
              max={100}
              value={config.matchPlayHcpPercent ?? 100}
              onChange={(value) => {
                const parsed = value === '' ? 0 : parseInt(value, 10);
                if (!Number.isFinite(parsed)) return;
                handleFieldChange('matchPlayHcpPercent', Math.min(100, Math.max(0, parsed)));
              }}
              help="Porcentaje del HCP Course con el que se reparten los golpes del Match Play con HCP. Queda fijo en el partido la primera vez que un jugador abre la tarjeta."
            />

            {/* Modo de clasificación: solo para torneos CLASICO */}
            {tipo === 'CLASICO' &&
              [
                {
                  value: 'GLOBAL',
                  label: 'Global',
                  description: `Clasifican los primeros ${config.qualifiedPlayoffPositions} del total con HCP.`,
                },
                {
                  value: 'PER_CATEGORY',
                  label: 'Por categoría',
                  description: `Clasifican los primeros ${config.qualifiedPlayoffPositions} de cada categoría con HCP.`,
                },
              ].map((option) => (
                <RadioRow
                  key={option.value}
                  name="hcpQualifiedMode"
                  label={option.label}
                  description={option.description}
                  checked={config.hcpQualifiedMode === option.value}
                  onChange={() => handleFieldChange('hcpQualifiedMode', option.value)}
                />
              ))}
          </ConfigGroup>

          <ConfigGroup title="Otros">
            <NumberRow
              label="Puestos restantes"
              unit="pts"
              min={0}
              value={config.remainingPositionsPoints}
              onChange={(value) => handleFieldChange('remainingPositionsPoints', parseInt(value) || 0)}
            />
            <div>
              <CheckboxField
                checked={config.discountUnderPar ?? false}
                onChange={(checked) =>
                  setConfig({
                    ...config,
                    discountUnderPar: checked,
                    underParDiscountMode: checked
                      ? (config.underParDiscountMode ?? 'FIRST_PLACE')
                      : config.underParDiscountMode,
                  })
                }
              >
                <span className="font-semibold">Descontar golpes bajo par</span>
              </CheckboxField>
              <p className="text-pencil-soft">
                En la fecha inmediata siguiente se descuentan del HCP Course los golpes bajo par de la fecha
                previa. Por ejemplo, un jugador con HCP Course 5 que hizo -3 juega la siguiente con 2. No se
                arrastra: si no participa en esa fecha, en las posteriores no se le descuenta nada.
              </p>
            </div>
            {config.discountUnderPar &&
              [
                { value: 'FIRST_PLACE', label: 'Primer puesto con bajo par' },
                { value: 'ALL_UNDER_PAR', label: 'Todos los bajo par' },
              ].map((option) => (
                <RadioRow
                  key={option.value}
                  name="underParDiscountMode"
                  label={option.label}
                  checked={(config.underParDiscountMode ?? 'FIRST_PLACE') === option.value}
                  onChange={() => handleFieldChange('underParDiscountMode', option.value)}
                />
              ))}
          </ConfigGroup>

          <ConfigGroup title="Criterio de desempate">
            <Select
              aria-label="Criterio de desempate"
              value={config.tieBreakMode}
              onChange={(e) => handleFieldChange('tieBreakMode', e.target.value)}
            >
              {TIE_BREAK_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>
            {selectedTieBreak && <p className="text-pencil-soft">{selectedTieBreak.tooltip}</p>}
          </ConfigGroup>
        </div>

        <ConfigGroup title="Puntos por posición">
          {config.positionPoints.length > 0 && (
            <table className="w-full max-w-sm text-left">
              <thead>
                <tr className="[&_th]:pb-2 [&_th]:font-semibold">
                  <th scope="col">Puesto</th>
                  <th scope="col">Puntos</th>
                  <th scope="col"><span className="sr-only">Eliminar</span></th>
                </tr>
              </thead>
              <tbody>
                {config.positionPoints
                  .slice()
                  .sort((a, b) => a.position - b.position)
                  .map((pp, index) => (
                    <tr key={index} className="[&_td]:pb-2 [&_td]:pr-3">
                      <td>
                        <Input
                          type="number"
                          inputMode="numeric"
                          min={1}
                          className="text-center"
                          aria-label={`Puesto de la fila ${index + 1}`}
                          value={pp.position}
                          onChange={(e) => handlePositionChange(index, 'position', parseInt(e.target.value) || 1)}
                        />
                      </td>
                      <td>
                        <Input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          className="text-center"
                          aria-label={`Puntos del puesto ${pp.position}`}
                          value={pp.points}
                          onChange={(e) => handlePositionChange(index, 'points', parseInt(e.target.value) || 0)}
                        />
                      </td>
                      <td className="w-px">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="text-red-700 hover:bg-red-50 hover:text-red-800"
                          onClick={() => handleRemovePosition(index)}
                          aria-label={`Eliminar puesto ${pp.position}`}
                        >
                          <X />
                        </Button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          )}
          <Button type="button" variant="outline" onClick={handleAddPosition}>
            Agregar puesto
          </Button>
          <p className="text-pencil-soft">
            {config.positionPoints.length === 0 ? 'No hay puestos configurados. Todos los jugadores' : 'Los puestos que no están en la lista'}{' '}
            reciben <strong className="text-pencil">{config.remainingPositionsPoints} pts</strong> (se cambia en
            &quot;Puestos restantes&quot;).
          </p>
        </ConfigGroup>
      </div>

        {saveHost ? createPortal(saveButton, saveHost) : (
          <div className="mt-6 flex justify-end">
            {saveButton}
          </div>
        )}

      <Modal
        isOpen={modalState.open}
        onClose={() => setModalState((s) => ({ ...s, open: false }))}
        title={modalState.type === 'success' ? 'Configuración guardada' : 'Error'}
        message={modalState.message}
        type={modalState.type}
      />
    </>
  );
};

export default ScoringConfigSection;
