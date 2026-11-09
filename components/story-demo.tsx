'use client';

import { useEffect, useRef } from 'react';

type PolicyStoryInstance = {
  set: (data: Record<string, unknown>) => void;
  play: () => void;
  loop: boolean;
};

declare global {
  interface Window {
    PolicyStory?: new (canvas: HTMLCanvasElement) => PolicyStoryInstance;
  }
}

const ENGINE_SRC = '/story/assets/js/story-engine.js';

/** Live, looping sample of a Policy Story, drawn by the same engine as the Story Maker. */
export function StoryDemo() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let cancelled = false;
    const start = () => {
      const canvas = canvasRef.current;
      if (cancelled || !canvas || !window.PolicyStory) return;
      const story = new window.PolicyStory(canvas);
      story.set({
        cust: 'Ravi Kumar',
        ben: 'Priya',
        goal: 'edu',
        sa: 1000000,
        monthly: 2500,
        years: 15,
        adv: 'Your name here',
        phone: '98xxxxxxxx',
      });
      if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        story.loop = true;
        story.play();
      }
    };
    if (window.PolicyStory) {
      start();
    } else {
      const existing = document.querySelector<HTMLScriptElement>(`script[src="${ENGINE_SRC}"]`);
      const script = existing ?? document.createElement('script');
      script.addEventListener('load', start);
      if (!existing) {
        script.src = ENGINE_SRC;
        document.head.appendChild(script);
      }
    }
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <figure className="m-0">
      <canvas
        ref={canvasRef}
        width={720}
        height={1280}
        aria-hidden="true"
        className="mx-auto block aspect-[9/16] w-full max-w-[300px] rounded-[28px] border-[8px] border-slate-900 bg-[#23306B] shadow-[0_24px_50px_-24px_rgba(20,25,70,0.55)]"
      />
      <figcaption className="sr-only">
        Sample policy story: Ravi Kumar saving for his daughter Priya&apos;s education.
      </figcaption>
    </figure>
  );
}
