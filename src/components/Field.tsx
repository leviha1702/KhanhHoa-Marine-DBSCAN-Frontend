import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';

interface FieldProps { label: ReactNode; hint?: ReactNode; error?: string | string[]; required?: boolean; children: (id: string, describedBy: string | undefined, invalid: boolean) => ReactNode; className?: string }

export function Field({ label, hint, error, required, children, className }: FieldProps) {
  const id = useId();
  const err = Array.isArray(error) ? error[0] : error;
  const describedBy = [hint && `${id}-hint`, err && `${id}-err`].filter(Boolean).join(' ') || undefined;
  return (
    <div className={['field', className].filter(Boolean).join(' ')}>
      <label className="field-label" htmlFor={id}>{label}{required && <span className="req" aria-hidden="true"> *</span>}</label>
      {children(id, describedBy, Boolean(err))}
      {hint && <span id={`${id}-hint`} className="field-hint">{hint}</span>}
      {err && <span id={`${id}-err`} className="field-error" role="alert">{err}</span>}
    </div>
  );
}

type Base = { label: ReactNode; hint?: ReactNode; error?: string | string[]; className?: string };

export function TextField({ label, hint, error, className, required, ...rest }: Base & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <Field label={label} hint={hint} error={error} required={required} className={className}>
      {(id, d, inv) => <input id={id} className="input" aria-describedby={d} aria-invalid={inv || undefined} required={required} {...rest} />}
    </Field>
  );
}

export function SelectField({ label, hint, error, className, required, children, ...rest }: Base & SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <Field label={label} hint={hint} error={error} required={required} className={className}>
      {(id, d, inv) => <select id={id} className="select" aria-describedby={d} aria-invalid={inv || undefined} required={required} {...rest}>{children}</select>}
    </Field>
  );
}

export function TextareaField({ label, hint, error, className, required, ...rest }: Base & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <Field label={label} hint={hint} error={error} required={required} className={className}>
      {(id, d, inv) => <textarea id={id} className="textarea" aria-describedby={d} aria-invalid={inv || undefined} required={required} {...rest} />}
    </Field>
  );
}

export function Checkbox({ label, ...rest }: { label: ReactNode } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="check"><input type="checkbox" {...rest} />{label}</label>
  );
}
