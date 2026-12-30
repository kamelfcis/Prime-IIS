import { useEffect, useRef } from 'react';

const CENTER = 200;
/** Copper is a material colour of this drawing, not a brand colour. */
const COPPER = '#C46A35';

const spokes = (count: number, from: number, to: number) =>
  Array.from({ length: count }, (_, index) => {
    const angle = (index / count) * 2 * Math.PI;
    const at = (radius: number) =>
      `${(CENTER + radius * Math.cos(angle)).toFixed(1)} ${(CENTER + radius * Math.sin(angle)).toFixed(1)}`;
    return `M${at(from)}L${at(to)}`;
  }).join('');
const FINS = spokes(40, 174, 192);
const WINDINGS = spokes(24, 118, 146);
const BARS = Array.from({ length: 16 }, (_, index) => {
  const angle = (index / 16) * 2 * Math.PI;
  return { x: CENTER + 84 * Math.cos(angle), y: CENTER + 84 * Math.sin(angle) };
});

/** A motor in cross-section. The rotor turns with the frequency, unless less motion is wanted. */
export function MotorDrawing({ frequency, label }: { frequency: number; label: string }) {
  const drawing = useRef<SVGSVGElement>(null);
  const rotor = useRef<SVGGElement>(null);
  const speed = useRef(frequency);
  useEffect(() => {
    speed.current = frequency;
  }, [frequency]);

  useEffect(() => {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)');
    let request = 0;
    let angle = 0;
    let before = 0;
    let visible = true;
    function turn(now: number) {
      const passed = before ? Math.min(now - before, 50) : 0;
      before = now;
      angle = (angle + passed * speed.current * 0.0045) % 360;
      rotor.current?.setAttribute('transform', `rotate(${angle.toFixed(2)} ${CENTER} ${CENTER})`);
      request = requestAnimationFrame(turn);
    }
    function update() {
      cancelAnimationFrame(request);
      before = 0;
      if (visible && !still.matches) request = requestAnimationFrame(turn);
    }
    // No work for the processor while nobody can see it
    const watcher = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? true;
      update();
    });
    if (drawing.current) watcher.observe(drawing.current);
    still.addEventListener('change', update);
    return () => {
      cancelAnimationFrame(request);
      watcher.disconnect();
      still.removeEventListener('change', update);
    };
  }, []);

  return (
    <svg
      ref={drawing}
      viewBox="0 0 400 400"
      role="img"
      aria-label={label}
      className="mx-auto w-full max-w-110"
    >
      <path d={FINS} className="stroke-navy-500" strokeWidth="5" />
      <circle cx="200" cy="200" r="172" className="fill-navy-800 stroke-navy-500" strokeWidth="4" />
      <circle cx="200" cy="200" r="152" className="fill-steel-600" />
      <path d={WINDINGS} stroke={COPPER} strokeWidth="10" />
      <circle cx="200" cy="200" r="108" className="fill-navy-950" />
      <g ref={rotor}>
        <circle cx="200" cy="200" r="100" className="fill-steel-400" />
        {BARS.map(({ x, y }, index) => (
          <circle
            key={index}
            cx={x.toFixed(1)}
            cy={y.toFixed(1)}
            r="6.5"
            // One orange bar makes the turning visible
            className={index === 0 ? 'fill-primary' : 'fill-navy-100'}
          />
        ))}
        <circle
          cx="200"
          cy="200"
          r="34"
          className="fill-steel-200 stroke-steel-500"
          strokeWidth="3"
        />
        <path d="M194 158h12v16h-12z" className="fill-navy-900" />
      </g>
    </svg>
  );
}
