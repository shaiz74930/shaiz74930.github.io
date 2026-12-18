"use strict";
/* Shared OCR helper.
   One reusable Tesseract worker per language, clear stage status
   (including the first-time language-data download), one automatic
   retry with a fallback language-data CDN, and a hard timeout so the
   tool never appears to hang silently. Files never leave the browser. */
(function () {
  var workerPromise = null;
  var workerLang = null;
  var TIMEOUT_MS = 180000;

  var STAGES = {
    "loading tesseract core": ["Loading OCR engine", 0.05],
    "initializing tesseract": ["Starting OCR engine", 0.1],
    "loading language traineddata": ["Downloading language data (first use only, can take a while on slow connections)", 0.25],
    "initializing api": ["Preparing recognition", 0.4],
    "recognizing text": ["Recognizing text", null]
  };

  function withTimeout(promise, ms, label) {
    return Promise.race([
      promise,
      new Promise(function (_, reject) {
        setTimeout(function () {
          reject(new Error(label + " timed out. Check your internet connection and press Convert to try again."));
        }, ms);
      })
    ]);
  }

  function makeWorker(lang, langPath, onStage) {
    var options = {
      workerPath: "https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/worker.min.js",
      corePath: "https://cdn.jsdelivr.net/npm/tesseract.js-core@5",
      logger: function (m) {
        var stage = STAGES[m.status];
        if (stage && onStage) onStage(stage[0], stage[1] === null ? 0.4 + 0.6 * (m.progress || 0) : stage[1]);
      }
    };
    if (langPath) options.langPath = langPath;
    return Tesseract.createWorker(lang, 1, options);
  }

  function getWorker(lang, onStage) {
    if (workerPromise && workerLang === lang) return workerPromise;
    var old = workerPromise;
    workerLang = lang;
    workerPromise = Promise.resolve(old).then(function (w) {
      if (w && w.terminate) return w.terminate().catch(function () {});
    }).catch(function () {}).then(function () {
      return withTimeout(makeWorker(lang, null, onStage), TIMEOUT_MS, "Loading the OCR language");
    }).catch(function (firstErr) {
      /* One retry against the fallback language-data CDN. */
      if (onStage) onStage("Language download failed, retrying from a backup server", 0.15);
      return withTimeout(
        makeWorker(lang, "https://tessdata.projectnaptha.com/4.0.0", onStage),
        TIMEOUT_MS, "Loading the OCR language"
      ).catch(function () { throw firstErr; });
    });
    /* Do not cache a failed worker; next Convert press starts fresh. */
    workerPromise.catch(function () {
      if (workerLang === lang) { workerPromise = null; workerLang = null; }
    });
    return workerPromise;
  }

  /* recognize(blob, lang, onStage(label, fraction0to1)) -> Promise<string> */
  function recognize(blob, lang, onStage) {
    if (typeof Tesseract === "undefined") {
      return Promise.reject(new Error("The OCR engine could not load. Check your internet connection and refresh the page."));
    }
    return getWorker(lang, onStage).then(function (worker) {
      return withTimeout(worker.recognize(blob), TIMEOUT_MS, "Text recognition");
    }).then(function (res) {
      return ((res && res.data && res.data.text) || "").trim();
    });
  }

  window.PixOCR = { recognize: recognize };
})();
