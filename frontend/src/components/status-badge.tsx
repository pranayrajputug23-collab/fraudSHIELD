export function StatusBadge({ value }: { value?: string | null }) {
  const key = (value || "NEUTRAL").toUpperCase().replace(/[^A-Z]/g, "-");
  return <span className={`badge badge-${key}`}>{value || "Unknown"}</span>;
}
