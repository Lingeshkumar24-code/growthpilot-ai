"use client";

import { useRouter, usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { TOUR_STEPS } from "@/lib/tour";

const FIND_TIMEOUT_MS = 6000;
const SPEEDS = [0.8, 1, 1.25];

type Speech = {
  speak: (utterance: SpeechSynthesisUtterance) => void;
  cancel: () => void;
  pause: () => void;
  resume: () => void;
};

function getSpeech(): Speech | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  return window.speechSynthesis;
}

/**
 * Guided tour of real controls. It starts only from a button press (so narration never plays unprompted),
 * highlights elements found by data-tour selectors, navigates between pages, and always shows captions.
 */
export function VoiceTour({ onExit }: { onExit: () => void }) {
  const router = useRouter();
  const pathname = usePathname();
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const [rate, setRate] = useState(1);
  const [found, setFound] = useState<boolean | null>(null);
  const [voiceAvailable] = useState(() => getSpeech() !== null);
  const highlighted = useRef<HTMLElement | null>(null);
  const panel = useRef<HTMLElement | null>(null);
  // The element that had focus when the tour started (usually the Guided tour button). Focus returns there on exit.
  const returnFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    panel.current?.focus();
  }, []);

  const step = TOUR_STEPS[index];
  const isLast = index === TOUR_STEPS.length - 1;

  const speakCurrent = useCallback(() => {
    const speech = getSpeech();
    if (!speech || muted) return;
    speech.cancel();
    const utterance = new SpeechSynthesisUtterance(`${step.title}. ${step.caption}`);
    utterance.rate = rate;
    utterance.lang = "en-US";
    speech.speak(utterance);
  }, [muted, rate, step]);

  const stopSpeech = useCallback(() => getSpeech()?.cancel(), []);

  const clearHighlight = useCallback(() => {
    if (highlighted.current) {
      highlighted.current.style.outline = "";
      highlighted.current.removeAttribute("data-tour-highlight");
      highlighted.current = null;
    }
  }, []);

  function exit() {
    stopSpeech();
    clearHighlight();
    returnFocus.current?.focus();
    onExit();
  }

  // Navigate to the step's page, then highlight its element once it exists.
  useEffect(() => {
    if (pathname !== step.route) {
      router.push(step.route);
      return;
    }
    let cancelled = false;
    const started = Date.now();
    setFound(null);

    function attempt() {
      if (cancelled) return;
      const element = document.querySelector<HTMLElement>(step.selector);
      if (element) {
        clearHighlight();
        element.setAttribute("data-tour-highlight", "true");
        element.style.outline = "3px solid var(--accent)";
        element.style.outlineOffset = "4px";
        if (typeof element.scrollIntoView === "function") {
          element.scrollIntoView({ block: "center", behavior: "smooth" });
        }
        highlighted.current = element;
        setFound(true);
        return;
      }
      if (Date.now() - started > FIND_TIMEOUT_MS) {
        setFound(false);
        return;
      }
      window.setTimeout(attempt, 200);
    }
    attempt();
    return () => {
      cancelled = true;
    };
  }, [pathname, step, router, clearHighlight]);

  // Narrate each step after the page is ready. Stop speech on unmount.
  useEffect(() => {
    if (pathname === step.route) {
      speakCurrent();
      setPaused(false);
    }
  }, [index, pathname, speakCurrent, step.route]);

  useEffect(() => () => {
    stopSpeech();
    clearHighlight();
  }, [stopSpeech, clearHighlight]);

  function togglePause() {
    const speech = getSpeech();
    if (!speech) return;
    if (paused) {
      speech.resume();
    } else {
      speech.pause();
    }
    setPaused(!paused);
  }

  function toggleMute() {
    if (!muted) {
      stopSpeech();
      setMuted(true);
    } else {
      setMuted(false);
    }
  }

  return (
    <aside className="tour-panel" aria-label="Guided tour" tabIndex={-1} ref={panel}>
      <div className="row spread">
        <strong>
          Step {index + 1} of {TOUR_STEPS.length}
        </strong>
        <button onClick={exit}>Exit tour</button>
      </div>
      <h2 className="tour-title">{step.title}</h2>
      <p className="tour-caption" aria-live="polite">{step.caption}</p>
      {found === false && (
        <p className="muted">This part of the screen is not available for you right now. Continue with the description.</p>
      )}
      {!voiceAvailable && (
        <p className="muted">Voice is not available in this browser. The captions above contain the same text.</p>
      )}
      <div className="row tour-controls">
        <button onClick={() => setIndex((current) => Math.max(0, current - 1))} disabled={index === 0}>
          Previous
        </button>
        {isLast ? (
          <button className="primary" onClick={exit}>Finish</button>
        ) : (
          <button className="primary" onClick={() => setIndex((current) => current + 1)}>Next</button>
        )}
        <button onClick={() => setIndex(TOUR_STEPS.length - 1)} disabled={isLast}>Skip to end</button>
        <button onClick={speakCurrent} disabled={!voiceAvailable || muted}>Replay narration</button>
        <button onClick={togglePause} disabled={!voiceAvailable || muted}>{paused ? "Resume" : "Pause"}</button>
        <button onClick={toggleMute} disabled={!voiceAvailable}>{muted ? "Unmute" : "Mute"}</button>
        <label className="row" style={{ flexDirection: "row" }}>
          Speed
          <select
            value={rate}
            disabled={!voiceAvailable}
            onChange={(event) => setRate(Number(event.target.value))}
            style={{ width: "auto" }}
          >
            {SPEEDS.map((speed) => (
              <option key={speed} value={speed}>{speed}x</option>
            ))}
          </select>
        </label>
      </div>
    </aside>
  );
}
