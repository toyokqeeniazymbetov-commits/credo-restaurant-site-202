"use client";

import { useEffect, useRef } from "react";
import { animate, stagger } from "animejs";

/** Единственная «сценическая» анимация страницы: слова заголовка появляются по очереди (Anime.js). */
export function HeroTitle({ text }: { text: string }) {
  const ref = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const words = ref.current?.querySelectorAll<HTMLElement>(".hero-word");
    if (!words?.length) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      words.forEach((w) => (w.style.opacity = "1"));
      return;
    }
    const anim = animate(words, {
      opacity: [0, 1],
      translateY: [28, 0],
      delay: stagger(110, { start: 150 }),
      duration: 900,
      ease: "outExpo",
    });
    return () => { anim.pause(); words.forEach((w) => (w.style.opacity = "1")); };
  }, [text]);

  return (
    <h1 ref={ref} className="max-w-3xl text-balance text-3xl font-bold leading-tight tracking-tight sm:text-5xl">
      {text.split(/\s+/).map((w, i) => (
        <span key={i} className="hero-word mr-[0.28em]">{w}</span>
      ))}
      <noscript><style>{`.hero-word{opacity:1!important}`}</style></noscript>
    </h1>
  );
}
