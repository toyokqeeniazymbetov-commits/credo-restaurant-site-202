import type { ReactNode } from "react";

interface Props {
  id?: string;
  tone?: "dark" | "light" | "graphite";
  kicker?: string;
  title?: string;
  intro?: string;
  children: ReactNode;
}

export function Section({ id, tone = "dark", kicker, title, intro, children }: Props) {
  const cls = tone === "light" ? "section section-light" : tone === "graphite" ? "section section-graphite" : "section";
  return (
    <section id={id} className={cls}>
      <div className="container-x">
        {title && (
          <header className="section-head">
            {kicker && <p className="kicker">{kicker}</p>}
            <h2 className="h2">{title}</h2>
            {intro && <p className="lead">{intro}</p>}
          </header>
        )}
        {children}
      </div>
    </section>
  );
}
