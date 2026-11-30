
import { motion, useReducedMotion } from 'motion/react';

const TAPE_ITEMS = [
  'Residence Listing',
  'Master Listing',
  'Tracker Sheet',
  'PR Sheet',
  'Google Drive',
  'Admin Instructions',
  'Documents',
  'Workflows',
];

function TapeItems() {
  return (
    <div className="flex shrink-0 items-center gap-7 pr-7">
      {TAPE_ITEMS.map((item) => (
        <div key={item} className="flex items-center gap-7">
          <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-brand-light/55 sm:text-[11px]">
            {item}
          </span>
          <span className="h-1.5 w-1.5 rounded-full bg-brand-emerald/80" />
        </div>
      ))}
    </div>
  );
}

export function Ticker() {
  const reduceMotion = useReducedMotion();

  return (
    <div className="relative my-7 overflow-hidden border-y border-brand-light/10 bg-brand-slate/60 py-3">
      <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-12 bg-gradient-to-r from-brand-dark to-transparent sm:w-20" />
      <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-12 bg-gradient-to-l from-brand-dark to-transparent sm:w-20" />

      <motion.div
        className="flex w-max"
        animate={reduceMotion ? undefined : { x: ['0%', '-50%'] }}
        transition={{
          duration: 36,
          ease: 'linear',
          repeat: Infinity,
        }}
      >
        <TapeItems />
        <div aria-hidden="true">
          <TapeItems />
        </div>
      </motion.div>
    </div>
  );
}
