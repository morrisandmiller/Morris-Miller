import { useEffect } from "react";
import { Hero } from "../components/Hero";
import { Catalog } from "../components/Catalog";
import { CompareSlider } from "../components/CompareSlider";
import { OurStory } from "../components/OurStory";
import { ReviewsSection } from "../components/ReviewsSection";

export function HomePage() {
  useEffect(() => {
    document.title = "MORRIS MILLER — Tailored with precision";
  }, []);

  return (
    <>
      <Hero />
      <Catalog />
      <CompareSlider />
      <OurStory />
      <ReviewsSection />
    </>
  );
}
