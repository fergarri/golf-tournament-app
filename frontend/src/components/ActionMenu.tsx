import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, MoreVertical } from 'lucide-react';
import { Button } from './ui/button';
import { cn } from '@/lib/utils';

export interface ActionMenuItem {
  label: string;
  onClick: () => void;
  variant?: 'default' | 'primary' | 'secondary' | 'danger';
  icon?: string;
  disabled?: boolean;
}

interface ActionMenuProps {
  items: ActionMenuItem[];
  /** `brand`: botón con texto y opciones más altas, para las pantallas con el estilo Golfero */
  appearance?: 'default' | 'brand';
  /** Texto del botón en `brand` */
  label?: string;
  /** Nombre del elemento sobre el que actúa el menú, para lectores de pantalla */
  subject?: string;
}

const variantClasses: Record<string, string> = {
  default: 'text-slate-700 hover:bg-slate-50',
  primary: 'text-emerald-700 hover:bg-emerald-50',
  secondary: 'text-violet-700 hover:bg-violet-50',
  danger: 'text-red-600 hover:bg-red-50',
};

const brandVariantClasses: Record<string, string> = {
  default: 'text-pencil hover:bg-mist',
  primary: 'text-pencil hover:bg-mist',
  secondary: 'text-pencil hover:bg-mist',
  danger: 'text-red-700 hover:bg-red-50',
};

const VIEWPORT_MARGIN = 8;

const ActionMenu = ({ items, appearance = 'default', label = 'Acciones', subject }: ActionMenuProps) => {
  const isBrand = appearance === 'brand';
  const menuWidth = isBrand ? 224 : 160;
  const itemHeight = isBrand ? 48 : 44;
  const [isOpen, setIsOpen] = useState(false);
  const [position, setPosition] = useState<{ top: number; left: number; openUpward: boolean } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (
        menuRef.current &&
        !menuRef.current.contains(event.target as Node) &&
        triggerRef.current &&
        !triggerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
        setPosition(null);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setIsOpen(false);
      setPosition(null);
      triggerRef.current?.focus();
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen]);

  const handleToggle = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (isOpen) {
      setIsOpen(false);
      setPosition(null);
      return;
    }
    if (triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      const menuHeight = items.length * itemHeight + 10;
      const spaceBelow = window.innerHeight - rect.bottom;
      const openUpward = spaceBelow < menuHeight && rect.top > menuHeight;
      const top = openUpward ? rect.top - menuHeight : rect.bottom + 4;
      const maxTop = window.innerHeight - menuHeight - VIEWPORT_MARGIN;
      setPosition({
        // Si no entra ni arriba ni abajo, se corre para quedar siempre dentro de la pantalla
        top: Math.max(VIEWPORT_MARGIN, Math.min(top, maxTop)),
        left:
          isBrand && rect.left + menuWidth + VIEWPORT_MARGIN <= window.innerWidth
            ? rect.left
            : Math.max(VIEWPORT_MARGIN, rect.right - menuWidth),
        openUpward,
      });
    }
    setIsOpen(true);
  };

  const handleItemClick = (item: ActionMenuItem) => {
    item.onClick();
    setIsOpen(false);
    setPosition(null);
  };

  const dropdownContent = isOpen && position && (
    <div
      ref={menuRef}
      className={cn(
        'fixed z-[10000] max-h-[calc(100dvh-1rem)] overflow-y-auto bg-white shadow-lg border py-1 animate-in fade-in-0 zoom-in-95',
        isBrand ? 'rounded-md border-line font-brand' : 'rounded-lg border-slate-200'
      )}
      style={{ top: `${position.top}px`, left: `${position.left}px`, minWidth: `${menuWidth}px` }}
    >
      {items.map((item, index) => (
        <button
          key={index}
          type="button"
          disabled={item.disabled}
          className={cn(
            'w-full px-4 font-medium text-left flex items-center gap-2.5 transition-colors',
            isBrand ? 'min-h-12 py-2 text-base' : 'py-2.5 text-sm',
            (isBrand ? brandVariantClasses : variantClasses)[item.variant || 'default'],
            item.disabled && 'cursor-not-allowed opacity-50'
          )}
          onClick={(e) => { e.stopPropagation(); handleItemClick(item); }}
        >
          {item.icon && <span className="text-base">{item.icon}</span>}
          <span>{item.label}</span>
        </button>
      ))}
    </div>
  );

  return (
    <>
      {isBrand ? (
        <Button
          ref={triggerRef}
          type="button"
          variant="outline"
          className="h-11 border-pencil-soft px-4 text-base text-pencil hover:bg-mist"
          onClick={handleToggle}
          aria-expanded={isOpen}
          aria-label={subject ? `${label} de ${subject}` : undefined}
        >
          {label}
          <ChevronDown aria-hidden="true" />
        </Button>
      ) : (
        <button
          ref={triggerRef}
          className="w-8 h-8 flex items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-700 transition-colors"
          onClick={handleToggle}
          aria-label="Más acciones"
        >
          <MoreVertical className="h-4 w-4" />
        </button>
      )}
      {dropdownContent && createPortal(dropdownContent, document.body)}
    </>
  );
};

export default ActionMenu;
