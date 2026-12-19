"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { motion, useInView, useReducedMotion, type Variants } from "framer-motion";
import { t } from "../../data/strings";
import { SECTION_GAP } from "../../lib/spacing";

const SPRING = { type: "spring", stiffness: 260, damping: 18 } as const;

/** The drawer front: slides toward the viewer when open. */
const front: Variants = {
  closed: { y: 0, scale: 1, boxShadow: "0 2px 0 rgba(0,0,0,0.25)" },
  open: { y: 12, scale: 1.06, boxShadow: "0 10px 18px rgba(0,0,0,0.35)" },
};

/** Things rising out of the drawer, staggered so they tumble out one after another. */
const item = (i: number, x: number, y: number, rotate: number): Variants => ({
  closed: { y: 30, x: 0, rotate: 0, opacity: 0, transition: { ...SPRING, delay: (2 - i) * 0.03 } },
  open: { y, x, rotate, opacity: 1, transition: { ...SPRING, delay: 0.08 + i * 0.07 } },
});

const ITEMS = [item(0, -22, -30, -14), item(1, 2, -40, 6), item(2, 26, -26, 14)];

function Polaroid() {
  return (
    <div className="rounded-[3px] bg-[#FFF6EC] p-[3px] pb-[7px] shadow-md" style={{ width: 28 }}>
      <div className="aspect-square rounded-[1px]" style={{ background: "linear-gradient(135deg, #FC6E20, #E2557A 60%, #2E2B4A)" }}>
        <div className="relative left-[5px] top-[4px] h-[6px] w-[6px] rounded-full bg-[#FFE29A]" />
      </div>
    </div>
  );
}

function Note() {
  return (
    <div className="flex flex-col gap-[3px] rounded-[3px] bg-[#FFE7D0] px-[4px] py-[5px] shadow-md" style={{ width: 30 }}>
      {[100, 80, 92, 55].map((w, i) => (
        <span key={i} className="block h-[2px] rounded-full bg-[#323232]/45" style={{ width: `${w}%` }} />
      ))}
    </div>
  );
}

function Disc() {
  return (
    <div className="flex h-[26px] w-[26px] items-center justify-center rounded-full bg-[#1DB954] shadow-md">
      <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden>
        <path d="M9 17.5a2.5 2.5 0 1 1-2-2.45V5l11-2v11.5a2.5 2.5 0 1 1-2-2.45V7.1L9 8.4v9.1Z" fill="#1B1B1B" />
      </svg>
    </div>
  );
}

/** A small cabinet whose drawer opens, and the drawer's contents peek out. */
function DrawerIllustration({ open, still }: { open: boolean; still: boolean }) {
  return (
    <motion.div
      className="relative h-[100px] w-[132px] shrink-0"
      initial={false}
      animate={open ? "open" : "closed"}
      aria-hidden
    >
      {/* Cabinet body */}
      <div className="absolute inset-x-0 bottom-0 h-[66px] rounded-[10px] bg-[#FFE7D0]/8 ring-1 ring-[#FFE7D0]/15" />
      {/* Inside of the drawer, seen once the front pulls out */}
      <div className="absolute bottom-[10px] left-[10px] right-[10px] h-[42px] rounded-[7px] bg-[#1B1B1B]" />

      {/* Contents: start hidden behind the front, rise out when open */}
      <div className="absolute bottom-[22px] left-1/2 -translate-x-1/2">
        {[<Polaroid key="p" />, <Note key="n" />, <Disc key="d" />].map((el, i) => (
          <motion.div
            key={i}
            className="absolute left-1/2 top-0 -translate-x-1/2 -translate-y-1/2"
            variants={ITEMS[i]}
            transition={still ? { duration: 0 } : undefined}
          >
            {el}
          </motion.div>
        ))}
      </div>

      {/* Drawer front with its handle */}
      <motion.div
        className="absolute bottom-[10px] left-[10px] right-[10px] flex h-[42px] items-center justify-center rounded-[7px] bg-[#FC6E20]"
        variants={front}
        transition={still ? { duration: 0 } : SPRING}
      >
        {/* While closed, a small nudge now and then hints that it opens */}
        <motion.span
          className="block h-[6px] w-[30px] rounded-full bg-[#FFE7D0]"
          animate={still || open ? { x: 0 } : { y: [0, 0, 2, 0, 0] }}
          transition={still || open ? { duration: 0.2 } : { duration: 4, times: [0, 0.8, 0.85, 0.9, 1], repeat: Infinity }}
        />
      </motion.div>
    </motion.div>
  );
}

/** Homepage: a doorway to /drawer. No posts here, just what it is and an invitation in. */
export default function DrawerSection() {
  const still = !!useReducedMotion();
  const ref = useRef<HTMLAnchorElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.8 });
  const [hovered, setHovered] = useState(false);
  const [peeking, setPeeking] = useState(false);

  // Phones can't hover: open the drawer once as it scrolls into view, then close it again.
  useEffect(() => {
    if (!inView || still) return;
    const start = setTimeout(() => setPeeking(true), 250);
    const end = setTimeout(() => setPeeking(false), 1900);
    return () => {
      clearTimeout(start);
      clearTimeout(end);
    };
  }, [inView, still]);

  const open = hovered || peeking;

  return (
    <section className="w-full max-w-[562px]" style={{ marginTop: SECTION_GAP }}>
      <Link
        ref={ref}
        href="/drawer"
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onFocus={() => setHovered(true)}
        onBlur={() => setHovered(false)}
        className="flex w-full items-center justify-between gap-4 overflow-visible rounded-[10px] bg-[#323232] px-5 py-4 max-[480px]:gap-2 max-[480px]:px-4 text-[#FFE7D0] no-underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FC6E20] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FFE7D0]"
      >
        <div className="min-w-0">
          <p
            className="font-outfit font-medium"
            style={{ fontSize: "clamp(26px, 7.5vw, 34px)", letterSpacing: "-0.08em", lineHeight: 1 }}
          >
            {t("drawer.title")}
          </p>
          <p className="font-outfit text-[#FFE7D0]/75" style={{ marginTop: 8, fontSize: 14, lineHeight: 1.4, letterSpacing: "-0.02em" }}>
            {t("drawer.tagline")}
          </p>
          <p className="flex items-center gap-1.5 font-outfit font-medium text-[#FC6E20]" style={{ marginTop: 12, fontSize: 14 }}>
            {t("drawer.open")}
            <motion.span
              aria-hidden
              initial={false}
              animate={{ x: open && !still ? 5 : 0 }}
              transition={SPRING}
            >
              →
            </motion.span>
          </p>
        </div>
        {/* Full size on desktop; scaled down on phones so the text keeps most of the width. */}
        <div className="relative h-[100px] w-[132px] shrink-0 max-[480px]:h-[70px] max-[480px]:w-[92px]">
          <div className="origin-top-left max-[480px]:scale-[0.7]">
            <DrawerIllustration open={open} still={still} />
          </div>
        </div>
      </Link>
    </section>
  );
}
