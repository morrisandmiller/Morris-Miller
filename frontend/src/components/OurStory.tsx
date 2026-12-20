export function OurStory() {
  return (
    <section id="our-story" className="border-t border-ruleLine bg-newsprint">
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-10 py-14 sm:py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-4">
            <span className="text-[11px] uppercase tracking-[0.2em] text-rust font-semibold">
              OUR STORY &bull; EST. ARCHIVE
            </span>
            <h2 className="font-serif text-3xl sm:text-4xl text-ink leading-tight">
              Formal Enough to Respect- Tough Enough to Ignore.
            </h2>
            <p className="text-sm text-inkMuted leading-relaxed">
              Morris & Miller began with a simple frustration: technical outdoor pants looked out of place in a meeting, while tailored trousers couldn’t survive a weekend ride. By combining structured trouser waistbands with rugged ripstop and twill weaves, we craft one dependable pair of pants you can reach for every morning.
            </p>
            <div className="pt-2 flex flex-wrap gap-6 text-xs text-ink">
              <div>
                <span className="font-semibold block">Small-Batch Dyed</span>
                <span className="text-inkMuted">Enzyme-washed for zero shrinkage</span>
              </div>
              <div>
                <span className="font-semibold block">YKK Brass Hardware</span>
                <span className="text-inkMuted">Reinforced bar-tack stress points</span>
              </div>
              <div>
                <span className="font-semibold block">Easy 7-Day Exchange</span>
                <span className="text-inkMuted">Free doorstep size swap</span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="p-6 sm:p-8 rounded border border-ruleLine bg-newsprintWarm space-y-3">
              <p className="font-serif italic text-xl sm:text-2xl text-ink leading-snug">
                “Tailored for transit, built for the untamed.”
              </p>
              <p className="text-xs uppercase tracking-wider text-inkMuted">
                &mdash; The Nomadic Suite &bull; 2026 Edition
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
