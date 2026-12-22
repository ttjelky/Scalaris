import styles from './Settings.module.css';

/** Сегментований перемикач: кілька варіантів, обраний — біла плитка */
export function Segmented({ label, value, options, onChange, disabled }) {
  return (
    <div className={styles.segmented} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          className={`${styles.segment} ${value === o.value ? styles.segmentActive : ''}`}
          onClick={() => onChange(o.value)}
          disabled={disabled}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Рядок: назва й пояснення ліворуч, керування праворуч */
export function Row({ title, hint, children }) {
  return (
    <div className={styles.row}>
      <div className={styles.rowText}>
        <span className={styles.rowTitle}>{title}</span>
        {hint && <span className={styles.rowHint}>{hint}</span>}
      </div>
      <div className={styles.rowControl}>{children}</div>
    </div>
  );
}

export function Switch({ checked, onChange, label, disabled }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={styles.switch}
      onClick={() => onChange(!checked)}
      disabled={disabled}
    />
  );
}

export function Section({ id, title, children }) {
  return (
    <section className={styles.section} aria-labelledby={id}>
      <h2 id={id} className={styles.sectionTitle}>{title}</h2>
      {children}
    </section>
  );
}

/** Поле з підписом і помилкою під ним */
export function Field({ label, error, className = styles.field, ...input }) {
  return (
    <label className={className}>
      <span className={styles.label}>{label}</span>
      <input className={`${styles.input} ${error ? styles.inputError : ''}`} aria-invalid={Boolean(error)} {...input} />
      {error && <span className={styles.fieldError}>{error}</span>}
    </label>
  );
}
