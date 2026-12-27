import { useId } from 'react';
import { Button } from './ui/button';
import { Label } from './ui/label';
import { Select } from './ui/select';
import { cn } from '@/lib/utils';

export interface Tab {
  id: string;
  label: string;
  count?: number;
}

interface TabsProps {
  tabs: Tab[];
  activeTab: string;
  onTabChange: (tabId: string) => void;
  /** Qué se está eligiendo */
  label?: string;
}

const getText = ({ label, count }: Tab) => (count ? `${label}: ${count}` : label);

/** Con dos opciones son botones; con más, en celular pasa a ser un selector. */
const Tabs = ({ tabs, activeTab, onTabChange, label = 'Categoría' }: TabsProps) => {
  const id = useId();
  const useSelect = tabs.length > 2;
  return (
    <div className="mb-5">
      {useSelect && (
        <div className="md:hidden">
          <Label htmlFor={id} className="mb-2 block">{label}</Label>
          <Select id={id} className="font-semibold" value={activeTab} onChange={(e) => onTabChange(e.target.value)}>
            {tabs.map((tab) => (
              <option key={tab.id} value={tab.id}>{getText(tab)}</option>
            ))}
          </Select>
        </div>
      )}
      <div role="group" aria-label={label} className={cn('flex-wrap gap-2', useSelect ? 'hidden md:flex' : 'flex')}>
        {tabs.map((tab) => (
          <Button
            key={tab.id}
            type="button"
            variant={activeTab === tab.id ? 'default' : 'outline'}
            className={cn('h-11 border px-4', activeTab === tab.id && 'border-primary')}
            onClick={() => onTabChange(tab.id)}
            aria-pressed={activeTab === tab.id}
          >
            {getText(tab)}
          </Button>
        ))}
      </div>
    </div>
  );
};

export default Tabs;
