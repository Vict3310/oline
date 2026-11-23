"use client";

import { useEffect, useRef, useState } from "react";
import { FAQS } from "@/lib/content";

export function FaqAccordion() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  const [openHeight, setOpenHeight] = useState(0);
  const panels = useRef<Array<HTMLDivElement | null>>([]);

  useEffect(() => {
    const panel = openIndex === null ? null : panels.current[openIndex];
    setOpenHeight(panel?.scrollHeight ?? 0);

    const onResize = () => {
      const active = openIndex === null ? null : panels.current[openIndex];
      setOpenHeight(active?.scrollHeight ?? 0);
    };

    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [openIndex]);

  return (
    <div>
      {FAQS.map((item, index) => {
        const isOpen = openIndex === index;
        return (
          <div key={item.question} className={`faq-item${isOpen ? " open" : ""}`}>
            <button
              type="button"
              className="faq-q"
              aria-expanded={isOpen}
              aria-controls={`faq-panel-${index}`}
              id={`faq-button-${index}`}
              onClick={() => setOpenIndex(isOpen ? null : index)}
            >
              <span>{item.question}</span>
              <span className="faq-plus cross" aria-hidden="true" />
            </button>
            <div
              className="faq-a"
              id={`faq-panel-${index}`}
              role="region"
              aria-labelledby={`faq-button-${index}`}
              style={{ height: isOpen ? openHeight : 0 }}
            >
              <div
                ref={(node) => {
                  panels.current[index] = node;
                }}
              >
                <p>{item.answer}</p>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
