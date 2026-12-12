import { revealInit } from "./revealInit";
import { RevealEffect } from "./RevealEffect";

/** Server-rendered so the inline script runs on first load, before the JS bundle arrives. */
export function RevealOnScroll() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: `(${revealInit.toString()})()` }} />
      <RevealEffect />
    </>
  );
}
