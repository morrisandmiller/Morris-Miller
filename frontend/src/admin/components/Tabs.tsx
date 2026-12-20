export interface TabItem<T extends string> {
  value: T;
  label: string;
  count?: number;
}

interface TabsProps<T extends string> {
  items: TabItem<T>[];
  value: T;
  onChange: (value: T) => void;
}

export function Tabs<T extends string>({ items, value, onChange }: TabsProps<T>) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {items.map((item) => {
        const active = item.value === value;
        return (
          <button
            key={item.value}
            type="button"
            onClick={() => onChange(item.value)}
            className={`min-h-[38px] px-3.5 py-1.5 rounded text-xs transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
              active
                ? "bg-ink text-newsprint font-medium"
                : "bg-newsprint border border-ruleLine text-ink hover:border-ink"
            }`}
          >
            <span>{item.label}</span>
            {typeof item.count === "number" && (
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                  active
                    ? "bg-newsprint/20 text-newsprint"
                    : "bg-newsprintDeep text-inkMuted"
                }`}
              >
                {item.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
