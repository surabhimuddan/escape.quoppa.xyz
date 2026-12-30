import type { Person } from '../types/level.schema';

/** Big, uneven and leaning: not your writing. */
export function Scrawl({ text }: { text: string }) {
  return (
    <p className="mt-10 text-center text-[44px] leading-[1.25] text-[#23303a] phone:mt-4 phone:text-[34px]" aria-label={text} data-testid="scrawl">
      {text.split(' ').map((w, i) => <span key={i} aria-hidden className="mr-[.35em] inline-block">{[...w].map((c, k) => { const n = (c.charCodeAt(0) * 7 + i * 5 + k * 11) % 9 - 4; return <span key={k} className="inline-block" style={{ transform: `translateY(${n}px) rotate(${n * 2.4}deg) scale(${1 + n * 0.035})` }}>{c}</span>; })}</span>)}
    </p>
  );
}

export function Face({ person, src, size }: { person: Person; src?: string; size: string }) {
  return src ? <img src={src} alt="" className={`${size} shrink-0 rounded-full border-2 border-[#8a4f1c]/50 object-cover sepia-[.35]`} />
    : <span aria-hidden className={`${size} grid shrink-0 place-items-center rounded-full border-2 border-[#8a4f1c]/50 bg-[#cbab72] text-[24px] text-[#3b2110]`}>{person.name.trim()[0]?.toUpperCase()}</span>;
}
