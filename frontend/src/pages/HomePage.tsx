import { lazy, Suspense, useEffect } from "react";
import { Hero } from "../components/Hero";

const Catalog = lazy(() =>
  import("../components/Catalog").then((m) => ({ default: m.Catalog }))
);
const CompareSlider = lazy(() =>
  import("../components/CompareSlider").then((m) => ({ default: m.CompareSlider }))
);
const OurStory = lazy(() =>
  import("../components/OurStory").then((m) => ({ default: m.OurStory }))
);
const ReviewsSection = lazy(() =>
  import("../components/ReviewsSection").then((m) => ({ default: m.ReviewsSection }))
);

export function HomePage() {
  useEffect(() => {
    document.title = "MORRIS MILLER — Tailored with precision";
  }, []);

  return (
    <>
      <Hero />
      <Suspense fallback={<div className="min-h-[320px]" aria-hidden="true" />}>
        <Catalog />
      </Suspense>
      <Suspense fallback={<div className="min-h-[240px]" aria-hidden="true" />}>
        <CompareSlider />
      </Suspense>
      <Suspense fallback={<div className="min-h-[180px]" aria-hidden="true" />}>
        <OurStory />
      </Suspense>
      <Suspense fallback={<div className="min-h-[200px]" aria-hidden="true" />}>
        <ReviewsSection />
      </Suspense>
    </>
  );
}
