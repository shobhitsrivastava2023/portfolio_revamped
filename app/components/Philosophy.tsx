"use client";

import { t } from "../data/strings";
import { SECTION_GAP } from "../lib/spacing";

export default function Philosophy() {
  return (
    <section
      id="philosophy"
      className="flex w-full max-w-[562px] flex-col items-center text-center"
      style={{ marginTop: SECTION_GAP }}
    >
      <h2
        className="font-outfit font-medium text-[#1B1B1B] w-full max-w-[562px] text-center max-[562px]:text-left"
        style={{
          fontSize: "clamp(3rem, 22vw, 120px)",
          letterSpacing: "-0.05em",
        }}
      >
        {t("philosophy.title")}
      </h2>
      <div
        className="flex w-full max-w-[562px] flex-col text-left font-outfit font-medium text-[#1B1B1B]"
        style={{ marginTop: 40, gap: 20, fontSize: "clamp(1rem, 4vw, 22px)", letterSpacing: "-0.04em", lineHeight: 1.5 }}
      >
        <p className="text-[#1B1B1B]/60">{t("philosophy.intro")}</p>
        {/* The belief everything else hangs on, set apart from the rest */}
        <p
          className="border-l-4 border-[#FC6E20] pl-4 text-[#1B1B1B]"
          style={{ fontSize: "clamp(1.5rem, 6.5vw, 36px)", letterSpacing: "-0.06em", lineHeight: 1.15 }}
        >
          {t("philosophy.belief")}
        </p>
        {t("philosophy.body")
          .split("\n\n")
          .map((paragraph) => (
            <p key={paragraph.slice(0, 24)}>{paragraph}</p>
          ))}
      </div>
    </section>
  );
}
