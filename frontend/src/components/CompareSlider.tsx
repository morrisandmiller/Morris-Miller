import {
  useCallback,
  useEffect,
  useRef,
  type KeyboardEvent,
  type PointerEvent
} from "react";
import { MEDIA_URLS } from "../lib/media";

export function CompareSlider() {
  const cmpRef = useRef<HTMLDivElement>(null);
  const rangeRef = useRef<HTMLInputElement>(null);
  const specLeftRef = useRef<HTMLDivElement>(null);
  const specRightRef = useRef<HTMLDivElement>(null);
  const isDraggingRef = useRef(false);
  const valueRef = useRef(50);

  const set = useCallback((rawValue: number) => {
    const v = Math.max(0, Math.min(100, rawValue));
    valueRef.current = v;

    if (cmpRef.current) {
      cmpRef.current.style.setProperty("--p", v + "%");
    }
    if (rangeRef.current) {
      rangeRef.current.value = String(v);
    }

    // Fade out each spec box as the split line covers its side
    if (specLeftRef.current) {
      const leftOpacity = v >= 40 ? 1 : v <= 22 ? 0 : (v - 22) / 18;
      specLeftRef.current.style.opacity = leftOpacity.toFixed(2);
    }
    if (specRightRef.current) {
      const rightOpacity = v <= 60 ? 1 : v >= 78 ? 0 : (78 - v) / 18;
      specRightRef.current.style.opacity = rightOpacity.toFixed(2);
    }
  }, []);

  const move = useCallback(
    (clientX: number) => {
      const c = cmpRef.current;
      if (!c) return;
      const b = c.getBoundingClientRect();
      set(((clientX - b.left) / b.width) * 100);
    },
    [set]
  );

  useEffect(() => {
    set(50);
  }, [set]);

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    isDraggingRef.current = true;
    move(e.clientX);
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current) return;
    move(e.clientX);
  };

  const stopDrag = () => {
    isDraggingRef.current = false;
  };

  const handleKnobKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      set(valueRef.current - 3);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      set(valueRef.current + 3);
    }
  };

  return (
    <section className="compare" aria-label="Shirt Quality Comparison">
      <h2>
        Other shirts.
        <br />
        And ours.
      </h2>

      <div
        ref={cmpRef}
        className="cmp"
        id="cmp"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={stopDrag}
        onPointerCancel={stopDrag}
        onDragStart={(e) => e.preventDefault()}
      >
        {/* Base Layer (Image A: Other shirts) */}
        <img
          className="cmp-a"
          src={MEDIA_URLS.compareOtherShirt}
          alt="Model in an ordinary shirt"
          loading="lazy"
          decoding="async"
          draggable={false}
        />

        {/* Top Revealed Layer (Image B: Our shirt) */}
        <img
          className="cmp-b"
          src={MEDIA_URLS.compareOurShirt}
          alt="Same model in our shirt"
          loading="lazy"
          decoding="async"
          draggable={false}
        />

        {/* Top Corner Tags */}
        <span className="tag tl">Other shirts</span>
        <span className="tag tr">Our shirt</span>

        {/* Bottom-Left Spec Box (Other shirts) */}
        <div ref={specLeftRef} className="cmp-spec cmp-spec-l" id="spec-left">
          <ul>
            <li>
              <strong>Fabric:</strong> Wrinkles easily
            </li>
            <li>
              <strong>Collar:</strong> Soft, loses shape
            </li>
            <li>
              <strong>Stitching:</strong> Loose seams
            </li>
            <li>
              <strong>Fit:</strong> Boxy
            </li>
          </ul>
        </div>

        {/* Bottom-Right Spec Box (Our shirt) */}
        <div ref={specRightRef} className="cmp-spec cmp-spec-r" id="spec-right">
          <ul>
            <li>
              <strong>Fabric:</strong> Wrinkle-resistant cotton
            </li>
            <li>
              <strong>Collar:</strong> Structured button-down
            </li>
            <li>
              <strong>Stitching:</strong> Clean double stitching
            </li>
            <li>
              <strong>Fit:</strong> Tailored
            </li>
          </ul>
        </div>

        {/* Split Line & Drag Handle */}
        <div className="line" id="line">
          <button
            type="button"
            className="knob"
            aria-label="Drag to compare"
            onKeyDown={handleKnobKeyDown}
          >
            ‹ ›
          </button>
        </div>

        {/* Keyboard-Accessible Range Sync */}
        <input
          ref={rangeRef}
          className="sr"
          id="rng"
          type="range"
          min={0}
          max={100}
          defaultValue={50}
          aria-label="Comparison position"
          onChange={(e) => set(Number(e.target.value))}
        />
      </div>

      <p className="cap">Same model, same pose. Only the shirt changes. Drag to see the difference.</p>
    </section>
  );
}
