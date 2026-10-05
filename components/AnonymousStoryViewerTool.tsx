import { STORY_LOOKUP_NOTICE } from "@/lib/stories/content";

// TODO: replace with verified real public Story example after P0. Until the
// upstream Story endpoint is confirmed this component stays a UI-only
// skeleton: the input renders, but View Stories is disabled and no request
// is ever issued.
export default function AnonymousStoryViewerTool() {
  return (
    <div id="story-search" className="mx-auto max-w-3xl scroll-mt-24">
      <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-lg shadow-slate-200/60 sm:flex sm:gap-3">
        <label htmlFor="story-username" className="sr-only">
          Enter a username
        </label>
        <input
          id="story-username"
          name="username"
          type="text"
          autoComplete="off"
          placeholder="Enter a username"
          className="h-12 w-full rounded-xl border-0 bg-slate-50 px-4 text-base text-slate-900 outline-none ring-indigo-500 placeholder:text-slate-400 focus:ring-2"
        />
        <button
          type="button"
          disabled
          aria-disabled="true"
          className="mt-3 h-12 w-full rounded-xl bg-indigo-600 px-6 font-semibold text-white disabled:cursor-not-allowed disabled:bg-slate-300 sm:mt-0 sm:w-auto sm:min-w-40"
        >
          View Stories
        </button>
      </div>
      <p data-testid="story-lookup-notice" className="mt-3 text-center text-sm text-slate-500">
        {STORY_LOOKUP_NOTICE}
      </p>
    </div>
  );
}
