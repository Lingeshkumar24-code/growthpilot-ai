// Instrumented speechSynthesis for browser tests. It records calls; it produces NO audio.
// Results from this fake prove the app calls the speech API correctly. They do not prove anyone can hear narration.
export const FAKE_SPEECH_SCRIPT = () => {
  const log = { spoken: [], cancels: 0, pauses: 0, resumes: 0 };
  window.__speech = log;
  class FakeUtterance {
    constructor(text) {
      this.text = text;
      this.rate = 1;
      this.lang = "";
    }
  }
  window.SpeechSynthesisUtterance = FakeUtterance;
  const fake = {
    speak(utterance) {
      log.spoken.push({ text: utterance.text, rate: utterance.rate });
    },
    cancel() {
      log.cancels += 1;
    },
    pause() {
      log.pauses += 1;
    },
    resume() {
      log.resumes += 1;
    },
    getVoices() {
      return [];
    },
  };
  Object.defineProperty(window, "speechSynthesis", { value: fake, configurable: true });
};

// Reports missing WebGL to the app, so the no-WebGL fallback can be tested in a real browser.
export const NO_WEBGL_SCRIPT = () => {
  HTMLCanvasElement.prototype.getContext = function () {
    return null;
  };
};
