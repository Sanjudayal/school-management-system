export function Input({
  label,
  id,
  error,
  hint,
  trailing,
  className = '',
  ...props
}) {
  const inputId = id || `field-${label?.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  const errorId = `${inputId}-error`;
  return (
    <div className={className}>
      {label && (
        <label htmlFor={inputId} className="mb-2 block text-sm font-semibold text-ink">
          {label}
        </label>
      )}
      <div className="relative">
        <input
          id={inputId}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          className={`min-h-11 w-full rounded-lg border bg-white px-3 py-2 text-sm text-ink outline-none transition placeholder:text-slate-400 focus:ring-2 focus:ring-primary/20 ${trailing ? 'pr-11' : ''} ${error ? 'border-danger focus:border-danger' : 'border-border focus:border-primary'}`}
          {...props}
        />
        {trailing && (
          <span className="absolute inset-y-0 right-3 flex items-center">{trailing}</span>
        )}
      </div>
      {error ? (
        <p id={errorId} className="mt-1.5 text-xs text-danger">{error}</p>
      ) : hint ? (
        <p className="mt-1.5 text-xs text-muted">{hint}</p>
      ) : null}
    </div>
  );
}

export default Input;
