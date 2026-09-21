import { Check } from "lucide-react";

const ITEMS = ["No login needed", "No password", "Nothing to install"];

export default function TrustBar() {
  return (
    <ul className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm text-slate-500">
      {ITEMS.map((item) => (
        <li key={item} className="flex items-center gap-1.5">
          <Check className="h-4 w-4 text-emerald-500" aria-hidden="true" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}