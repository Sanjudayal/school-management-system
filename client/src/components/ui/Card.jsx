export default function Card({ children, className = '', ...props }) {
  return (
    <section className={`rounded-xl border border-border bg-white ${className}`} {...props}>
      {children}
    </section>
  );
}
