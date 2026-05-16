import React, { useEffect } from "react";

/**
 * Adds the `in-view` class to every element with the `reveal` class
 * when it enters the viewport. Pair with the `.reveal` styles in auth-pro.css.
 */
export function useReveal(deps: React.DependencyList = []) {
  useEffect(() => {
    if (!("IntersectionObserver" in window)) {
      document
        .querySelectorAll(".reveal")
        .forEach((node) => node.classList.add("in-view"));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("in-view");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -40px 0px" },
    );

    const observeRevealNodes = () => {
      document
        .querySelectorAll(".reveal:not(.in-view)")
        .forEach((node) => observer.observe(node));
    };

    observeRevealNodes();

    // Watch for dynamically added .reveal elements
    const mutationObserver = new MutationObserver(() => {
      observeRevealNodes();
    });
    mutationObserver.observe(document.body, {
      childList: true,
      subtree: true,
    });

    return () => {
      observer.disconnect();
      mutationObserver.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
