export default function Alert({ children, variant = 'info', className = '', ...props }) {
  const styles = {
    info: 'border-sky-200 bg-sky-50 text-sky-900',
    success: 'border-emerald-200 bg-emerald-50 text-emerald-900',
    warning: 'border-amber-200 bg-amber-50 text-amber-900',
    error: 'border-rose-200 bg-rose-50 text-rose-900',
  };
  return (
    <div className={`rounded-lg border px-4 py-3 text-sm ${styles[variant]} ${className}`} {...props}>
      {children}
    </div>
  );
}
