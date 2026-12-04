import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router';
import { Icon } from './Icon';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
interface Common { variant?: Variant; compact?: boolean; icon?: string; iconOnly?: boolean; block?: boolean; children?: ReactNode }

const cls = ({ variant = 'primary', compact, iconOnly, block }: Common, extra?: string) =>
  ['btn', `btn-${variant}`, compact && 'btn-compact', iconOnly && 'btn-icon', block && 'btn-block', extra].filter(Boolean).join(' ');

export function Button({ variant, compact, icon, iconOnly, block, loading, children, className, disabled, ...rest }: Common & ButtonHTMLAttributes<HTMLButtonElement> & { loading?: boolean }) {
  return (
    <button type="button" className={cls({ variant, compact, iconOnly, block }, className)} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {loading ? <span className="spinner" aria-hidden="true" /> : icon ? <Icon name={icon} size={compact ? 14 : 16} /> : null}
      {iconOnly ? <span className="sr-only">{children}</span> : children}
    </button>
  );
}

export function ButtonLink({ variant, compact, icon, iconOnly, block, children, className, ...rest }: Common & LinkProps) {
  return (
    <Link className={cls({ variant, compact, iconOnly, block }, className)} {...rest}>
      {icon ? <Icon name={icon} size={compact ? 14 : 16} /> : null}
      {iconOnly ? <span className="sr-only">{children}</span> : children}
    </Link>
  );
}
