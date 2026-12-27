import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown } from 'lucide-react';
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
  /** Deshabilita el botón que abre el menú */
  disabled?: boolean;
  /** Texto del botón */
  label?: string;
  /** Nombre del elemento sobre el que actúa el menú, para lectores de pantalla */
  subject?: string;
}

const variantClasses: Record<string, string> = {
  default: 'text-pencil hover:bg-mist',
  primary: 'text-pencil hover:bg-mist',
  secondary: 'text-pencil hover:bg-mist',
  danger: 'text-red-700 hover:bg-red-50',
};

const VIEWPORT_MARGIN = 8;
const MENU_WIDTH = 224;
const ITEM_HEIGHT = 48;

const ActionMenu = ({ items, label = 'Acciones', disabled, subject }: ActionMenuProps) => {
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
      const menuHeight = items.length * ITEM_HEIGHT + 10;
      const spaceBelow = window.innerHeight - rect.bottom;
      const openUpward = spaceBelow < menuHeight && rect.top > menuHeight;
      const top = openUpward ? rect.top - menuHeight : rect.bottom + 4;
      const maxTop = window.innerHeight - menuHeight - VIEWPORT_MARGIN;
      setPosition({
        // Si no entra ni arriba ni abajo, se corre para quedar siempre dentro de la pantalla
        top: Math.max(VIEWPORT_MARGIN, Math.min(top, maxTop)),
        left:
          rect.left + MENU_WIDTH + VIEWPORT_MARGIN <= window.innerWidth
            ? rect.left
            : Math.max(VIEWPORT_MARGIN, rect.right - MENU_WIDTH),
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
      className="fixed z-[10000] max-h-[calc(100dvh-1rem)] max-w-[calc(100vw-1rem)] overflow-y-auto rounded-md border border-line bg-white py-1 shadow-lg animate-in fade-in-0 zoom-in-95"
      style={{ top: `${position.top}px`, left: `${position.left}px`, minWidth: `${MENU_WIDTH}px` }}
    >
      {items.map((item, index) => (
        <button
          key={index}
          type="button"
          disabled={item.disabled}
          className={cn(
            'flex min-h-12 w-full items-center gap-2.5 px-4 py-2 text-left text-base font-medium transition-colors',
            variantClasses[item.variant || 'default'],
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
      <Button
        ref={triggerRef}
        type="button"
        variant="outline"
        className="h-11 border-pencil-soft px-4 text-base text-pencil hover:bg-mist"
        disabled={disabled}
        onClick={handleToggle}
        aria-expanded={isOpen}
        aria-label={subject ? `${label} de ${subject}` : undefined}
      >
        {label}
        <ChevronDown aria-hidden="true" />
      </Button>
      {dropdownContent && createPortal(dropdownContent, document.body)}
    </>
  );
};

export default ActionMenu;
