import { Button as ButtonPrimitive } from '@base-ui/react/button';

export function Button({
  className = '', kind = 'primary', ...props
}: ButtonPrimitive.Props & { kind?: 'primary' | 'secondary' | 'plain' }) {
  return <ButtonPrimitive data-slot="button" className={`${kind === 'plain' ? '' : kind} ${className}`.trim()} {...props} />;
}
