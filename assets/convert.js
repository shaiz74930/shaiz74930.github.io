/* PixText image format converter - fully client-side, no uploads.
   Page config: <section class="tool" id="converter" data-from="jpg" data-to="png">
   Hub page uses data-from="any" data-to="png" plus #from-format/#to-format selects. */
(function () {
  'use strict';

  var MIME = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
  var EXT = { jpg: 'jpg', png: 'png', webp: 'webp' };
  var LABEL = { jpg: 'JPG', png: 'PNG', webp: 'WebP' };
  var MAX_FILES = 10;
  var MAX_BYTES = 15 * 1024 * 1024;

  function formatSize(bytes) {
    if (!isFinite(bytes) || bytes < 0) return '0 B';
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
  }

  function outputName(name, toFormat) {
    var base = String(name || 'image').replace(/\.[^.]+$/, '');
    if (!base) base = 'image';
    return base + '.' + EXT[toFormat];
  }

  function scaledSize(width, height, targetWidth) {
    if (!targetWidth || targetWidth <= 0 || targetWidth >= width) {
      return { width: width, height: height };
    }
    return { width: Math.round(targetWidth), height: Math.max(1, Math.round(height * targetWidth / width)) };
  }

  // Exposed for automated tests under Node.
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { MIME: MIME, EXT: EXT, formatSize: formatSize, outputName: outputName, scaledSize: scaledSize, MAX_FILES: MAX_FILES, MAX_BYTES: MAX_BYTES };
  }
  if (typeof document === 'undefined') return;

  var root = document.getElementById('converter');
  if (!root) return;

  var dropzone = document.getElementById('dropzone');
  var fileInput = document.getElementById('file-input');
  var previews = document.getElementById('previews');
  var convertBtn = document.getElementById('convert-btn');
  var statusEl = document.getElementById('status');
  var resultsEl = document.getElementById('results');
  var actionsEl = document.getElementById('result-actions');
  var downloadAllBtn = document.getElementById('download-all');
  var clearBtn = document.getElementById('clear-btn');
  var qualityWrap = document.getElementById('quality-wrap');
  var qualityInput = document.getElementById('quality');
  var qualityValue = document.getElementById('quality-value');
  var bgWrap = document.getElementById('bg-wrap');
  var bgInput = document.getElementById('bg-color');
  var resizeInput = document.getElementById('resize-width');
  var fromSelect = document.getElementById('from-format');
  var toSelect = document.getElementById('to-format');

  var files = [];      // {file, url}
  var results = [];    // {blob, url, name}

  function toFormat() {
    return toSelect ? toSelect.value : root.getAttribute('data-to');
  }
  function fromFormat() {
    return fromSelect ? fromSelect.value : root.getAttribute('data-from');
  }

  function setStatus(msg, kind) {
    statusEl.textContent = msg || '';
    statusEl.className = 'status' + (kind ? ' ' + kind : '');
  }

  function syncControls() {
    var to = toFormat();
    if (qualityWrap) qualityWrap.hidden = (to === 'png');
    if (bgWrap) bgWrap.hidden = (to !== 'jpg');
    if (qualityInput && qualityValue) qualityValue.textContent = qualityInput.value + '%';
    convertBtn.textContent = 'Convert to ' + LABEL[to];
    if (fileInput) {
      var from = fromFormat();
      fileInput.accept = (from && from !== 'any') ? MIME[from] + ',image/*' : 'image/*';
    }
  }

  function renderPreviews() {
    previews.innerHTML = '';
    files.forEach(function (item) {
      var fig = document.createElement('figure');
      var img = document.createElement('img');
      img.src = item.url;
      img.alt = 'Preview of ' + item.file.name;
      var cap = document.createElement('figcaption');
      cap.textContent = item.file.name + ' (' + formatSize(item.file.size) + ')';
      cap.title = cap.textContent;
      fig.appendChild(img);
      fig.appendChild(cap);
      previews.appendChild(fig);
    });
    convertBtn.disabled = files.length === 0;
  }

  function addFiles(list) {
    var errors = [];
    var added = 0;
    Array.prototype.forEach.call(list, function (file) {
      if (files.length >= MAX_FILES) {
        errors.push('You can convert up to ' + MAX_FILES + ' images at a time; extra files were skipped.');
        return;
      }
      if (!file.type || file.type.indexOf('image/') !== 0) {
        errors.push('"' + file.name + '" is not an image file and was skipped.');
        return;
      }
      if (file.size > MAX_BYTES) {
        errors.push('"' + file.name + '" is ' + formatSize(file.size) + ' - the limit is 15 MB per image.');
        return;
      }
      files.push({ file: file, url: URL.createObjectURL(file) });
      added++;
    });
    renderPreviews();
    if (errors.length) {
      setStatus(errors.join(' '), 'error');
    } else if (added) {
      setStatus(files.length + (files.length === 1 ? ' image' : ' images') + ' ready. Press Convert to ' + LABEL[toFormat()] + '.', 'ok');
    }
  }

  function loadImage(item) {
    if (window.createImageBitmap) {
      return createImageBitmap(item.file).catch(function () { return loadViaImg(item); });
    }
    return loadViaImg(item);
  }
  function loadViaImg(item) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject(new Error('could not be read as an image')); };
      img.src = item.url;
    });
  }

  function convertOne(item, to) {
    return loadImage(item).then(function (img) {
      var w = img.naturalWidth || img.width;
      var h = img.naturalHeight || img.height;
      if (!w || !h) throw new Error('has no readable dimensions');
      var target = resizeInput ? parseInt(resizeInput.value, 10) : 0;
      var size = scaledSize(w, h, target);
      var canvas = document.createElement('canvas');
      canvas.width = size.width;
      canvas.height = size.height;
      var ctx = canvas.getContext('2d');
      if (to === 'jpg') {
        // JPG has no transparency: flatten onto the chosen background color.
        ctx.fillStyle = (bgInput && bgInput.value) || '#ffffff';
        ctx.fillRect(0, 0, size.width, size.height);
      }
      ctx.drawImage(img, 0, 0, size.width, size.height);
      if (img.close) img.close();
      var quality = qualityInput ? Number(qualityInput.value) / 100 : 0.92;
      return new Promise(function (resolve, reject) {
        canvas.toBlob(function (blob) {
          if (!blob) { reject(new Error('conversion failed in this browser')); return; }
          if (blob.type !== MIME[to]) {
            reject(new Error('your browser cannot save ' + LABEL[to] + ' files - try Chrome, Edge or Firefox'));
            return;
          }
          resolve({ blob: blob, width: size.width, height: size.height });
        }, MIME[to], quality);
      });
    });
  }

  function clearResults() {
    results.forEach(function (r) { URL.revokeObjectURL(r.url); });
    results = [];
    resultsEl.innerHTML = '';
    if (actionsEl) actionsEl.hidden = true;
  }

  function renderResult(item, out, to) {
    var name = outputName(item.file.name, to);
    var url = URL.createObjectURL(out.blob);
    results.push({ blob: out.blob, url: url, name: name });

    var card = document.createElement('div');
    card.className = 'result-card';
    var img = document.createElement('img');
    img.src = url;
    img.alt = 'Converted ' + LABEL[to] + ' preview of ' + item.file.name;
    var title = document.createElement('strong');
    title.textContent = name;
    title.title = name;
    var meta = document.createElement('span');
    var diff = item.file.size ? Math.round((1 - out.blob.size / item.file.size) * 100) : 0;
    meta.textContent = formatSize(item.file.size) + ' -> ' + formatSize(out.blob.size) +
      (diff > 0 ? ' (' + diff + '% smaller)' : diff < 0 ? ' (' + Math.abs(diff) + '% larger)' : '') +
      ' · ' + out.width + '×' + out.height + ' px';
    var link = document.createElement('a');
    link.className = 'btn';
    link.href = url;
    link.download = name;
    link.textContent = 'Download ' + LABEL[to];
    card.appendChild(img);
    card.appendChild(title);
    card.appendChild(meta);
    card.appendChild(link);
    resultsEl.appendChild(card);
  }

  function convertAll() {
    if (!files.length) return;
    var to = toFormat();
    clearResults();
    convertBtn.disabled = true;
    var done = 0, failed = [];
    var chain = Promise.resolve();
    files.forEach(function (item) {
      chain = chain.then(function () {
        setStatus('Converting ' + (done + 1) + ' of ' + files.length + ': ' + item.file.name + ' ...');
        return convertOne(item, to).then(function (out) {
          renderResult(item, out, to);
          done++;
        }).catch(function (err) {
          failed.push('"' + item.file.name + '" ' + err.message + '.');
        });
      });
    });
    chain.then(function () {
      convertBtn.disabled = files.length === 0;
      if (actionsEl) actionsEl.hidden = results.length === 0;
      if (failed.length && done) {
        setStatus(done + ' converted, ' + failed.length + ' failed. ' + failed.join(' '), 'error');
      } else if (failed.length) {
        setStatus('Nothing was converted. ' + failed.join(' '), 'error');
      } else {
        setStatus('Done - ' + done + (done === 1 ? ' image' : ' images') + ' converted to ' + LABEL[to] + '. Download below.', 'ok');
      }
    });
  }

  dropzone.addEventListener('click', function () { fileInput.click(); });
  dropzone.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.click(); }
  });
  ['dragenter', 'dragover'].forEach(function (ev) {
    dropzone.addEventListener(ev, function (e) { e.preventDefault(); dropzone.classList.add('drag'); });
  });
  ['dragleave', 'drop'].forEach(function (ev) {
    dropzone.addEventListener(ev, function (e) { e.preventDefault(); dropzone.classList.remove('drag'); });
  });
  dropzone.addEventListener('drop', function (e) {
    if (e.dataTransfer && e.dataTransfer.files.length) addFiles(e.dataTransfer.files);
  });
  fileInput.addEventListener('change', function () {
    if (fileInput.files.length) addFiles(fileInput.files);
    fileInput.value = '';
  });
  document.addEventListener('paste', function (e) {
    var tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    var items = (e.clipboardData && e.clipboardData.files) || [];
    if (items.length) { e.preventDefault(); addFiles(items); }
  });

  convertBtn.addEventListener('click', convertAll);
  if (qualityInput) qualityInput.addEventListener('input', syncControls);
  if (fromSelect) fromSelect.addEventListener('change', syncControls);
  if (toSelect) toSelect.addEventListener('change', syncControls);

  if (downloadAllBtn) {
    downloadAllBtn.addEventListener('click', function () {
      results.forEach(function (r, i) {
        setTimeout(function () {
          var a = document.createElement('a');
          a.href = r.url;
          a.download = r.name;
          document.body.appendChild(a);
          a.click();
          a.remove();
        }, i * 350);
      });
      setStatus('Downloading ' + results.length + (results.length === 1 ? ' file' : ' files') + ' - allow multiple downloads if your browser asks.', 'ok');
    });
  }

  if (clearBtn) {
    clearBtn.addEventListener('click', function () {
      files.forEach(function (item) { URL.revokeObjectURL(item.url); });
      files = [];
      clearResults();
      renderPreviews();
      setStatus('Cleared. Add new images to convert again.');
    });
  }

  syncControls();
  renderPreviews();
})();
