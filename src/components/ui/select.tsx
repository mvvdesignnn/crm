import { Children, isValidElement, type ReactNode } from 'react';
import { Select } from '@base-ui/react/select';
import { Check, ChevronDown } from 'lucide-react';

type Option = { value: string | number; children: ReactNode; disabled?: boolean };
type Props = {
  id?: string;
  'aria-label'?: string;
  value: string | number;
  disabled?: boolean;
  required?: boolean;
  onChange: (event: { target: { value: string } }) => void;
  children: ReactNode;
};

export function SelectControl({ children, value, onChange, required, disabled, ...props }: Props) {
  const options = Children.toArray(children).flatMap((child) =>
    isValidElement<Option>(child) ? [{
      label: child.props.children,
      value: String(child.props.value),
      disabled: child.props.disabled,
    }] : [],
  );
  return (
    <Select.Root items={options} value={String(value)} required={required} disabled={disabled}
      onValueChange={(next) => onChange({ target: { value: next ?? '' } })}>
      <Select.Trigger {...props} className="select-trigger" aria-required={required || undefined}>
        <Select.Value className="select-value" />
        <Select.Icon className="select-icon"><ChevronDown size={16} /></Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Positioner className="select-positioner" sideOffset={6} alignItemWithTrigger={false}>
          <Select.Popup className="select-popup" data-lenis-prevent>
            <Select.List>
              {options.map((option) => (
                <Select.Item key={option.value} value={option.value} disabled={option.disabled} className="select-option">
                  <Select.ItemText>{option.label}</Select.ItemText>
                  <Select.ItemIndicator><Check size={16} /></Select.ItemIndicator>
                </Select.Item>
              ))}
            </Select.List>
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  );
}
