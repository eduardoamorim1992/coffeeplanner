import { useEffect, useState, type RefObject } from "react";

/** O elemento está à vista? `threshold`: que parte dele precisa aparecer. Num navegador sem esse recurso, conta como sim. */
export function useInView(ref: RefObject<Element>, { threshold = 0, rootMargin = "0px" } = {}): boolean {
  const [inView, setInView] = useState(typeof IntersectionObserver === "undefined");
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined" || !ref.current) return;
    const io = new IntersectionObserver(
      (list) => {
        const { isIntersecting, intersectionRatio } = list[list.length - 1];
        setInView(isIntersecting && intersectionRatio >= threshold);
      },
      { threshold, rootMargin }
    );
    io.observe(ref.current);
    return () => io.disconnect();
  }, [ref, threshold, rootMargin]);
  return inView;
}
