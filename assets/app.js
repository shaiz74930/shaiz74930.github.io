"use strict";
/* Image OCR tool: homepage, JPG to Word, PNG to Text.
   Everything runs locally in the browser. Files are never uploaded. */
(function () {
  var MAX_FILES = 5;
  var MAX_BYTES = 15 * 1024 * 1024;
  var dropzone = document.getElementById("dropzone");
  if (!dropzone) return;
  var fileInput = document.getElementById("file-input");
  var langSelect = document.getElementById("language");
  var convertBtn = document.getElementById("convert-btn");
  var statusEl = document.getElementById("status");
  var progressWrap = document.getElementById("progress");
  var progressBar = document.getElementById("progress-bar");
  var previews = document.getElementById("previews");
  var resultWrap = document.getElementById("result-wrap");
  var result = document.getElementById("result");
  var mode = dropzone.getAttribute("data-mode") || "text";
  var files = [];

  function setStatus(msg, kind) {
    statusEl.textContent = msg;
    statusEl.className = "status" + (kind ? " " + kind : "");
  }
  function setProgress(pct) {
    progressWrap.classList.add("show");
    progressBar.style.width = Math.max(0, Math.min(100, pct)) + "%";
  }

  function addFiles(list) {
    var incoming = Array.prototype.slice.call(list || []);
    var errors = [];
    incoming.forEach(function (f) {
      if (!/^image\//.test(f.type)) { errors.push(f.name + " is not an image file."); return; }
      if (f.size > MAX_BYTES) { errors.push(f.name + " is larger than 15 MB."); return; }
      if (files.length >= MAX_FILES) { errors.push("Only " + MAX_FILES + " images at a time."); return; }
      files.push(f);
    });
    renderPreviews();
    if (errors.length) setStatus(errors.join(" "), "error");
    else if (files.length) setStatus(files.length + " image(s) ready. Choose a language and press Convert.", "ok");
  }

  function renderPreviews() {
    previews.innerHTML = "";
    files.forEach(function (f) {
      var fig = document.createElement("figure");
      var img = document.createElement("img");
      img.alt = "Preview of " + f.name;
      img.src = URL.createObjectURL(f);
      img.onload = function () { URL.revokeObjectURL(img.src); };
      var cap = document.createElement("figcaption");
      cap.textContent = f.name;
      fig.appendChild(img); fig.appendChild(cap);
      previews.appendChild(fig);
    });
    convertBtn.disabled = files.length === 0;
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
  dropzone.addEventListener("drop", function (e) { addFiles(e.dataTransfer.files); });
  fileInput.addEventListener("change", function () { addFiles(fileInput.files); fileInput.value = ""; });
  document.addEventListener("paste", function (e) {
    var t = e.target;
    if (t && (t.tagName === "TEXTAREA" || t.tagName === "INPUT" || t.tagName === "SELECT")) return;
    var items = (e.clipboardData || {}).files;
    if (items && items.length) { addFiles(items); setStatus("Pasted image added. Press Convert to extract the text.", "ok"); }
  });

  /* Draw onto a white background: fixes transparent PNGs and normalizes formats. */
  function prepareImage(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        URL.revokeObjectURL(url);
        var maxDim = Math.max(img.naturalWidth, img.naturalHeight);
        /* Upscale small images (helps small/non-Latin text), cap huge ones. */
        var scale = maxDim < 1400 ? Math.min(2.5, 1800 / maxDim) : Math.min(1, 3000 / maxDim);
        var pad = 24;
        var canvas = document.createElement("canvas");
        canvas.width = Math.round(img.naturalWidth * scale) + pad * 2;
        canvas.height = Math.round(img.naturalHeight * scale) + pad * 2;
        var ctx = canvas.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(img, pad, pad, canvas.width - pad * 2, canvas.height - pad * 2);
        canvas.toBlob(function (blob) { blob ? resolve(blob) : reject(new Error("Could not read " + file.name)); }, "image/png");
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("Could not open " + file.name + ". The file may be damaged or in an unsupported format.")); };
      img.src = url;
    });
  }

  convertBtn.addEventListener("click", function () {
    if (!files.length) { setStatus("Please add at least one image first.", "error"); return; }
    if (typeof PixOCR === "undefined") {
      setStatus("The OCR engine could not load. Check your internet connection and refresh the page.", "error");
      return;
    }
    convertBtn.disabled = true;
    resultWrap.hidden = false;
    result.value = "";
    var lang = langSelect.value;
    var output = [];
    var chain = Promise.resolve();
    files.forEach(function (file, i) {
      chain = chain.then(function () {
        setStatus("Reading image " + (i + 1) + " of " + files.length + ": " + file.name + " ...");
        return prepareImage(file).then(function (blob) {
          return PixOCR.recognize(blob, lang, function (label, frac) {
            setStatus(label + " - image " + (i + 1) + " of " + files.length + " (" + file.name + ") ...");
            setProgress(((i + frac) / files.length) * 100);
          });
        }).then(function (text) {
          output.push(files.length > 1 ? "--- " + file.name + " ---\n" + text : text);
          result.value = output.join("\n\n");
        });
      });
    });
    chain.then(function () {
      setProgress(100);
      if (result.value.trim()) setStatus("Done. Review the text below, edit if needed, then copy or download it.", "ok");
      else setStatus("No readable text was found. Check the selected language matches the image, and try a sharper, straighter, higher-resolution image. Note: Urdu Nastaliq and handwriting are hard for standard OCR; clear printed text works best.", "error");
    }).catch(function (err) {
      setStatus("Something went wrong: " + err.message, "error");
    }).then(function () { convertBtn.disabled = false; });
  });

  document.getElementById("copy-btn").addEventListener("click", function () {
    if (!result.value.trim()) { setStatus("There is no text to copy yet.", "error"); return; }
    function done() { setStatus("Text copied to your clipboard.", "ok"); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(result.value).then(done, function () { result.select(); document.execCommand("copy"); done(); });
    } else { result.select(); document.execCommand("copy"); done(); }
  });

  function download(blob, name) {
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }

  document.getElementById("download-txt").addEventListener("click", function () {
    if (!result.value.trim()) { setStatus("There is no text to download yet.", "error"); return; }
    download(new Blob([result.value], { type: "text/plain;charset=utf-8" }), "extracted-text.txt");
  });

  var docxBtn = document.getElementById("download-docx");
  if (docxBtn) {
    docxBtn.addEventListener("click", function () {
      if (!result.value.trim()) { setStatus("Convert an image first, then download the Word file.", "error"); return; }
      var paragraphs = result.value.split(/\n\s*\n/).filter(function (p) { return p.trim(); });
      if (window.docx && window.docx.Document && window.docx.Packer) {
        try {
          var doc = new window.docx.Document({
            sections: [{
              children: paragraphs.map(function (p) {
                return new window.docx.Paragraph({
                  bidirectional: /^(urd|ara)$/.test(langSelect.value),
                  children: p.split("\n").map(function (line, idx) {
                    return new window.docx.TextRun({ text: line, break: idx > 0 ? 1 : 0 });
                  })
                });
              })
            }]
          });
          window.docx.Packer.toBlob(doc).then(function (blob) {
            download(blob, "converted-document.docx");
            setStatus("Word document downloaded. The text inside is fully editable.", "ok");
          }).catch(function () { downloadDocFallback(paragraphs); });
          return;
        } catch (e) { /* fall through to .doc fallback */ }
      }
      downloadDocFallback(paragraphs);
    });
  }
  function downloadDocFallback(paragraphs) {
    var esc = function (s) { return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); };
    var html = "<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word'><head><meta charset='utf-8'><title>Converted Document</title></head><body>" +
      paragraphs.map(function (p) { return "<p>" + esc(p).replace(/\n/g, "<br>") + "</p>"; }).join("") + "</body></html>";
    download(new Blob(["\ufeff", html], { type: "application/msword" }), "converted-document.doc");
    setStatus("Word document downloaded. The text inside is fully editable.", "ok");
  }

  document.getElementById("clear-btn").addEventListener("click", function () {
    files = [];
    renderPreviews();
    result.value = "";
    resultWrap.hidden = true;
    progressWrap.classList.remove("show");
    progressBar.style.width = "0";
    setStatus("Cleared. Add a new image to start again.");
  });

  if (mode === "word") setStatus("Add a JPG or PNG image, then convert it to an editable Word document.");
})();
