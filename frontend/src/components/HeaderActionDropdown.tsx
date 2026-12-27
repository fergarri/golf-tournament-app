import ActionMenu from './ActionMenu';

export interface HeaderActionItem {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  variant?: 'default' | 'primary' | 'secondary' | 'danger' | 'success' | 'warning';
}

interface HeaderActionDropdownProps {
  label: string;
  items: HeaderActionItem[];
}

/** Menú del encabezado de una página. */
const HeaderActionDropdown = ({ label, items }: HeaderActionDropdownProps) => {
  if (items.length === 0) return null;
  return (
    <ActionMenu
      label={label}
      items={items.map(({ variant, ...item }) => ({
        ...item,
        variant: variant === 'danger' ? 'danger' : 'default',
      }))}
    />
  );
};

export default HeaderActionDropdown;
