import { Link } from "react-router-dom";

interface StatCardProps {
  label: string;
  value: string | number;
  sublabel?: string;
  to?: string;
}

export function StatCard({ label, value, sublabel, to }: StatCardProps) {
  const content = (
    <div className="bg-newsprint border border-ruleLine rounded p-5 h-full flex flex-col justify-between gap-2 hover:border-ink/40 transition-colors">
      <span className="text-[11px] uppercase tracking-[0.16em] text-inkMuted font-medium">
        {label}
      </span>
      <p className="font-serif text-3xl text-ink leading-tight">{value}</p>
      {sublabel && <p className="text-xs text-inkMuted">{sublabel}</p>}
    </div>
  );

  if (to) {
    return <Link to={to}>{content}</Link>;
  }
  return content;
}
