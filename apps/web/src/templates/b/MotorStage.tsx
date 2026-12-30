import { cn } from '@prime/design-system';
import { useEffect, useId, useRef, useState } from 'react';
import { useText, type Texts } from '../../lib/i18n';
import { Heading, Picture } from '../../site/ui';
import type { TemplateProps } from '../registry';

/** Where the five numbers sit on the picture, in percent. The picture is the same in both languages. */
const POINTS = [
  { x: 19, y: 41 },
  { x: 33.5, y: 48 },
  { x: 49.5, y: 51 },
  { x: 65, y: 55 },
  { x: 81.8, y: 60 },
] as const;
const FIRST_PART = 2;
const TEXT: Texts<{ parts: string }> = {
  ar: { parts: 'أجزاء المحرك' },
  en: { parts: 'Motor parts' },
};

type Frames = TemplateProps<'b'>['site']['frames'];

/** The smallest version of a frame that is sharp in this width. */
const frameUrl = (frame: Frames[number], width: number) =>
  (frame.sources.find((source) => source.width >= width) ?? frame.sources.at(-1))?.url ?? frame.url;

/** Waits until the browser has nothing better to do. Safari does not have requestIdleCallback. */
function whenIdle(work: () => void): () => void {
  if ('requestIdleCallback' in window) {
    const id = window.requestIdleCallback(work, { timeout: 4000 });
    return () => window.cancelIdleCallback(id);
  }
  const timer = setTimeout(work, 1500);
  return () => clearTimeout(timer);
}

/**
 * The pictures of the motor that opens. They are 1.4 MB, so they come after everything else, and on
 * phones, slow connections or with reduced motion only when someone moves the slider.
 */
function useFrames(frames: Frames) {
  const stage = useRef<HTMLDivElement>(null);
  const image = useRef<HTMLImageElement>(null);
  /** One entry for each step. Undefined until it has arrived. */
  const urls = useRef<(string | undefined)[] | null>(null);
  const touched = useRef(false);
  /** The step that the visitor asked for. */
  const wanted = useRef<number | null>(null);
  const last = Math.max(frames.length - 1, 0);
  const [position, setPosition] = useState(last);

  const load = useRef(async () => {
    if (urls.current) return;
    const width = (stage.current?.clientWidth ?? 0) * Math.min(window.devicePixelRatio, 2);
    const list = frames.map((frame) => frameUrl(frame, width));
    const ready: (string | undefined)[] = list.map(() => undefined);
    urls.current = ready;
    await Promise.all(
      list.map(async (url, step) => {
        const picture = new Image();
        picture.src = url;
        // A missing step only means that the picture before it stays a moment longer
        await picture.decode().then(
          () => {
            ready[step] = url;
            // The visitor may already be waiting for this one
            if (wanted.current === step) show.current(step);
          },
          () => {},
        );
      }),
    );
  });
  const show = useRef((step: number) => {
    const url = urls.current?.[step];
    setPosition(step);
    if (!image.current) return;
    // The last step is the large picture below, so it needs no other
    if (step === last) image.current.style.opacity = '0';
    if (step === last || !url) return;
    image.current.src = url;
    image.current.style.opacity = '1';
  });

  useEffect(() => {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)');
    const calm =
      !frames.length ||
      still.matches ||
      !window.matchMedia('(min-width: 768px)').matches ||
      (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
    if (calm) return;
    let running = 0;
    let stopped = false;
    /** Closes the motor in 0.8 seconds, waits, and opens it in 1.5 seconds. */
    function play(start: number, now: number) {
      if (stopped || touched.current) return;
      // The setting can change while the pictures load or the motor moves
      if (still.matches) return show.current(last);
      const seconds = (now - start) / 1000;
      const open =
        seconds < 0.8 ? 1 - seconds / 0.8 : seconds < 1.3 ? 0 : Math.min(1, (seconds - 1.3) / 1.5);
      show.current(Math.round(open * last));
      if (seconds < 2.9) running = requestAnimationFrame((time) => play(start, time));
    }
    const cancel = whenIdle(() => {
      void load.current().then(() => {
        if (!stopped) running = requestAnimationFrame((time) => play(time, time));
      });
    });
    return () => {
      stopped = true;
      cancel();
      cancelAnimationFrame(running);
    };
  }, [frames.length, last]);

  return {
    stage,
    image,
    position,
    last,
    prepare: () => void load.current(),
    move(step: number) {
      touched.current = true;
      wanted.current = step;
      show.current(step);
      void load.current();
    },
  };
}

function PartButton({
  number,
  name,
  selected,
  onSelect,
  className,
  style,
}: {
  number: number;
  name: string;
  selected: boolean;
  onSelect: () => void;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={`${number}. ${name}`}
      onClick={onSelect}
      style={style}
      className={cn(
        'size-11 rounded-full border-2 border-white text-[17px] font-semibold transition-colors duration-(--duration-base) hover:bg-orange-400 hover:text-navy-900',
        selected ? 'bg-primary text-primary-foreground' : 'bg-navy-900 text-white',
        className,
      )}
    >
      {number}
    </button>
  );
}

export function MotorStage({ site }: TemplateProps<'b'>) {
  const { presentation: text, pictures, frames } = site;
  const labels = useText(TEXT);
  const id = useId();
  const [selected, setSelected] = useState(FIRST_PART);
  const { stage, image, position, last, prepare, move } = useFrames(frames);
  const isOpen = position >= last - 1;
  const part = text.parts[selected];

  const buttons = (extra: (index: number) => Partial<Parameters<typeof PartButton>[0]>) =>
    text.parts.map(({ name }, index) => (
      <PartButton
        key={name}
        number={index + 1}
        name={name}
        selected={index === selected}
        onSelect={() => setSelected(index)}
        {...extra(index)}
      />
    ));

  return (
    <>
      <div className="relative mx-auto max-w-480 md:-mt-10">
        {/* The motor lies the same way in both languages */}
        <div ref={stage} dir="ltr" className="relative aspect-2/1">
          <Picture
            picture={pictures.hero}
            priority
            sizes="(min-width: 1920px) 1920px, 100vw"
            className="absolute inset-0 size-full object-cover"
          />
          <img
            ref={image}
            alt=""
            className="pointer-events-none absolute inset-0 size-full object-cover opacity-0"
          />
          <div className="absolute inset-x-0 top-0 h-[22%] bg-linear-to-b from-(--stage-dark) to-transparent" />
          <div className="absolute inset-y-0 start-0 w-[8%] bg-linear-to-r from-(--stage-dark) to-transparent max-[1920px]:hidden" />
          <div className="absolute inset-y-0 end-0 w-[8%] bg-linear-to-l from-(--stage-dark) to-transparent max-[1920px]:hidden" />
          <div
            role="group"
            aria-label={labels.parts}
            className={cn(
              'transition-opacity duration-(--duration-base) max-md:hidden',
              !isOpen && 'invisible opacity-0',
            )}
          >
            {buttons((index) => ({
              className: 'absolute -translate-1/2',
              style: { left: `${POINTS[index]?.x}%`, top: `${POINTS[index]?.y}%` },
            }))}
          </div>
        </div>
        {last > 0 && (
          <div className="inset-x-0 bottom-0 md:absolute">
            <div className="page-container flex flex-wrap items-center gap-x-5 gap-y-1 pb-5 md:justify-end md:pb-6.5">
              <label htmlFor={id} className="text-[16px] font-semibold">
                {text.dragLabel}
              </label>
              <input
                id={id}
                dir="ltr"
                type="range"
                min={0}
                max={last}
                value={position}
                onPointerDown={prepare}
                onFocus={prepare}
                onChange={(event) => move(Number(event.target.value))}
                className="h-11 flex-[1_1_220px] accent-primary md:max-w-80"
              />
            </div>
          </div>
        )}
      </div>
      <div className="border-t bg-navy-900">
        <div className="page-container py-9">
          <div
            role="group"
            aria-label={labels.parts}
            className="mb-6 flex justify-between gap-2 md:hidden"
          >
            {buttons(() => ({}))}
          </div>
          <div
            aria-live="polite"
            className="grid grid-cols-1 items-start gap-x-12 gap-y-4 md:grid-cols-3"
          >
            <Heading as="h2" size="tile-b" className="leading-[1.2]">
              {part?.name}
            </Heading>
            <p className="text-[18px] leading-[1.6] text-navy-100">{part?.body}</p>
            <p className="text-[18px] leading-[1.6] font-semibold text-primary">{part?.action}</p>
          </div>
        </div>
      </div>
    </>
  );
}
