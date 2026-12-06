import { cloneElement, useId, type ReactElement, type ReactNode } from 'react';
import { uiText } from '../shared/typography';
export function Field({ label, children }: { label: string; children: ReactNode }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{uiText(label)}</label>
      {cloneElement(children as ReactElement<{ id?: string }>, { id })}
    </div>
  );
}
