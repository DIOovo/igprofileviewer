import { ChevronDown } from "lucide-react";
import { FAQ_ITEMS } from "@/lib/faq";

const FREE_TIER_QUESTIONS = new Set([
  "Is ScanInsta free?",
  "Can I use this Instagram profile viewer online for free?",
]);

export default function FAQ({ freeTierEnabled = true }: { freeTierEnabled?: boolean } = {}) {
  const items = freeTierEnabled
    ? FAQ_ITEMS
    : FAQ_ITEMS.filter((item) => !FREE_TIER_QUESTIONS.has(item.question));
  return (
    <section id="faq" className="container-page py-14">
      <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
        Frequently asked questions
      </h2>
      <p className="mx-auto mt-3 max-w-xl text-center text-slate-600">
        Everything you need to know about viewing public Instagram profiles
        with ScanInsta.
      </p>

      <div className="mx-auto mt-10 max-w-3xl space-y-3">
        {items.map((item) => (
          <details
            key={item.question}
            className="group rounded-xl border border-slate-200 bg-white shadow-sm"
          >
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-slate-900 sm:text-base">
              <span>{item.question}</span>
              <ChevronDown
                className="h-5 w-5 shrink-0 text-slate-400 transition-transform group-open:rotate-180"
                aria-hidden="true"
              />
            </summary>
            <div className="px-5 pb-5 text-sm leading-relaxed text-slate-600">
              {item.answer}
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}