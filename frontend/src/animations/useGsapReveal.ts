import { useEffect, type RefObject } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

export function useGsapReveal(containerRef: RefObject<HTMLElement | null>, deps: unknown[] = []): void {
  useEffect(() => {
    const root = containerRef.current;
    if (!root || typeof window === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const ctx = gsap.context(() => {
      const revealBlocks = gsap.utils.toArray<HTMLElement>("[data-gsap-reveal]");
      revealBlocks.forEach((el) => {
        gsap.fromTo(
          el,
          { opacity: 0, y: 24 },
          {
            opacity: 1,
            y: 0,
            duration: 0.65,
            ease: "power3.out",
            clearProps: "transform",
            scrollTrigger: {
              trigger: el,
              start: "top 88%",
              once: true,
            },
          }
        );
      });

      const pinEl = root.querySelector<HTMLElement>("[data-gsap-pin]");
      if (pinEl && window.innerWidth >= 1024) {
        ScrollTrigger.create({
          trigger: pinEl,
          start: "top 80px",
          end: "+=140",
          pin: false,
          onEnter: () => gsap.to(pinEl, { borderColor: "#334155", duration: 0.3 }),
          onLeaveBack: () => gsap.to(pinEl, { borderColor: "#222732", duration: 0.3 }),
        });
      }
    }, root);

    return () => {
      ctx.revert();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
