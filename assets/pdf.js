"use strict";
/* PDF to Text: embedded text layer first, OCR fallback for scanned pages.
   Everything runs locally in the browser. The PDF is never uploaded. */
(function () {
  var MAX_BYTES = 25 * 1024 * 1024;
  var MAX_PAGES = 50;
  var dropzone = document.getElementById("dropzone");
  if (!dropzone) return;
  var fileInput = document.getElementById("file-input");
  var langSelect = document.getElementById("language");
  var convertBtn = document.getElementById("convert-btn");
  var statusEl = document.getElementById("status");
  var progressWrap = document.getElementById("progress");
  var progressBar = document.getElementById("progress-bar");
  var resultWrap = document.getElementById("result-wrap");
  var result = document.getElementById("result");
  var pdfFile = null;

  function setStatus(msg, kind) {
    statusEl.textContent = msg;
    statusEl.className = "status" + (kind ? " " + kind : "");
  }
  function setProgress(pct) {
    progressWrap.classList.add("show");
    progressBar.style.width = Math.max(0, Math.min(100, pct)) + "%";
  }

  function addFile(list) {
    var f = list && list[0];
    if (!f) return;
    if (f.type !== "application/pdf" && !/\.pdf$/i.test(f.name)) {
      setStatus(f.name + " is not a PDF file. Please choose a .pdf document.", "error"); return;
    }
    if (f.size > MAX_BYTES) { setStatus("This PDF is larger than 25 MB. Please split it and try again.", "error"); return; }
    pdfFile = f;
    convertBtn.disabled = false;
    setStatus(f.name + " is ready. Press Convert to extract its text.", "ok");
  }

  dropzone.addEventListener("click", function () { fileInput.click(); });
  dropzone.addEventListener("keydown", function (e) {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fileInput.click(); }
  });
  ["dragenter", "dragover"].forEach(function (ev) {
    dropzone.addEventListener(ev, function (e) { e.preventDefault(); dropzone.classList.add("drag"); });
  });
  ["dragleave", "drop"].forEach(function (ev) {
    dropzone.addEventListener(ev, function (e) { e.preventDefault(); dropzone.classList.remove("drag"); });
  });
  dropzone.addEventListener("drop", function (e) { addFile(e.dataTransfer.files); });
  fileInput.addEventListener("change", function () { addFile(fileInput.files); fileInput.value = ""; });

  function pageTextLayer(page) {
    return page.getTextContent().then(function (tc) {
      var out = "";
      tc.items.forEach(function (item) {
        out += item.str;
        out += item.hasEOL ? "\n" : " ";
      });
      return out.replace(/[ \t]+\n/g, "\n").trim();
    });
  }

  function pageOcr(page, lang, pageNo, total) {
    var base = page.getViewport({ scale: 1 });
    var viewport = page.getViewport({ scale: Math.min(3, 3000 / Math.max(base.width, base.height)) });
    var canvas = document.createElement("canvas");
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    var ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    return page.render({ canvasContext: ctx, viewport: viewport }).promise.then(function () {
      return new Promise(function (resolve) { canvas.toBlob(resolve, "image/png"); });
    }).then(function (blob) {
      return PixOCR.recognize(blob, lang, function (label, frac) {
        setStatus(label + " - scanned page " + pageNo + " of " + total + " ...");
        setProgress((((pageNo - 1) + frac) / total) * 100);
      });
    });
  }

  convertBtn.addEventListener("click", function () {
    if (!pdfFile) { setStatus("Please add a PDF file first.", "error"); return; }
    if (typeof pdfjsLib === "undefined") {
      setStatus("The PDF engine could not load. Check your internet connection and refresh the page.", "error"); return;
    }
    pdfjsLib.GlobalWorkerOptions.workerSrc =
      "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
    convertBtn.disabled = true;
    resultWrap.hidden = false;
    result.value = "";
    var lang = langSelect.value;
    var ocrPages = 0;

    pdfFile.arrayBuffer().then(function (buf) {
      return pdfjsLib.getDocument({ data: buf }).promise;
    }).then(function (pdf) {
      var total = Math.min(pdf.numPages, MAX_PAGES);
      if (pdf.numPages > MAX_PAGES) {
        setStatus("This PDF has " + pdf.numPages + " pages; converting the first " + MAX_PAGES + ".");
      }
      var chain = Promise.resolve();
      var pages = [];
      var loop = function (n) {
        if (n > total) return Promise.resolve();
        return pdf.getPage(n).then(function (page) {
          setStatus("Reading page " + n + " of " + total + " ...");
          setProgress(((n - 1) / total) * 100);
          return pageTextLayer(page).then(function (text) {
            if (text.replace(/\s/g, "").length >= 20) return text;
            ocrPages++;
            setStatus("Page " + n + " looks scanned, so OCR is reading it. This can take a little longer ...");
            if (typeof PixOCR === "undefined") return text;
            return pageOcr(page, lang, n, total);
          });
        }).then(function (text) {
          pages.push(total > 1 ? "--- Page " + n + " ---\n" + text : text);
          result.value = pages.join("\n\n");
          setProgress((n / total) * 100);
          return loop(n + 1);
        });
      };
      return chain.then(function () { return loop(1); });
    }).then(function () {
      setProgress(100);
      if (result.value.replace(/--- Page \d+ ---/g, "").trim()) {
        setStatus("Done." + (ocrPages ? " " + ocrPages + " scanned page(s) were read with OCR." : "") +
          " Review the text below, edit if needed, then copy or download it.", "ok");
      } else {
        setStatus("No readable text was found in this PDF. It may be password-protected or made of very low-quality scans.", "error");
      }
    }).catch(function (err) {
      var msg = /password/i.test(err.message || "")
        ? "This PDF is password-protected. Remove the password and try again."
        : "Could not read this PDF: " + err.message;
      setStatus(msg, "error");
    }).then(function () { convertBtn.disabled = false; });
  });

  document.getElementById("copy-btn").addEventListener("click", function () {
    if (!result.value.trim()) { setStatus("There is no text to copy yet.", "error"); return; }
    function done() { setStatus("Text copied to your clipboard.", "ok"); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(result.value).then(done, function () { result.select(); document.execCommand("copy"); done(); });
    } else { result.select(); document.execCommand("copy"); done(); }
  });
  document.getElementById("download-txt").addEventListener("click", function () {
    if (!result.value.trim()) { setStatus("There is no text to download yet.", "error"); return; }
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([result.value], { type: "text/plain;charset=utf-8" }));
    a.download = "pdf-extracted-text.txt";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  });
  document.getElementById("clear-btn").addEventListener("click", function () {
    pdfFile = null;
    convertBtn.disabled = true;
    result.value = "";
    resultWrap.hidden = true;
    progressWrap.classList.remove("show");
    progressBar.style.width = "0";
    setStatus("Cleared. Add a new PDF to start again.");
  });
})();
