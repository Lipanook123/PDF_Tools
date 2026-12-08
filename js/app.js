/**
 * PDF Cleaner
 *
 * Rebuilds each PDF as a new document containing only its pages. Document-level
 * JavaScript, open actions, outlines and attachments are not carried over, and
 * page-level annotations (/Annots) and additional actions (/AA) are removed.
 *
 * Files are processed one at a time in the browser and are never uploaded.
 */
(() => {
  'use strict';

  const MAX_BYTES = 50 * 1024 * 1024; // per file
  const MAX_FILES = 50;
  const { PDFDocument, PDFName } = window.PDFLib;

  // Page dictionary keys that can carry links, form widgets or scripts.
  const PAGE_KEYS_TO_REMOVE = ['Annots', 'AA'];

  const el = {
    fileInput: document.getElementById('file'),
    drop: document.getElementById('drop'),
    listWrap: document.getElementById('list-wrap'),
    list: document.getElementById('file-list'),
    cleanBtn: document.getElementById('clean'),
    zipBtn: document.getElementById('zip'),
    clearBtn: document.getElementById('clear'),
    status: document.getElementById('status'),
  };

  /**
   * Each item: { id, file, state, message, bytes, url, row }
   * state: 'ready' | 'working' | 'done' | 'error'
   */
  let items = [];
  let nextId = 1;
  let busy = false;

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------

  const formatSize = (bytes) =>
    bytes < 1024 * 1024
      ? Math.max(1, Math.round(bytes / 1024)) + ' KB'
      : (bytes / 1024 / 1024).toFixed(2) + ' MB';
  const isPdf = (file) => file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  const cleanedName = (name) => name.replace(/\.pdf$/i, '') + '_cleaned.pdf';

  function setStatus(message, type = '') {
    el.status.textContent = message;
    el.status.className = type ? `alda-status-msg ${type}` : 'alda-status-msg';
  }

  function releaseUrl(item) {
    if (item.url) {
      URL.revokeObjectURL(item.url);
      item.url = null;
    }
  }

  /** Ensures names inside the zip are unique (e.g. two files called "SDS.pdf"). */
  function uniqueNames(names) {
    const seen = new Map();
    return names.map((name) => {
      const key = name.toLowerCase();
      const count = seen.get(key) || 0;
      seen.set(key, count + 1);
      return count ? name.replace(/(\.pdf)?$/i, ` (${count})$1`) : name;
    });
  }

  // ---------------------------------------------------------------------------
  // Rendering
  // ---------------------------------------------------------------------------

  function renderRow(item) {
    if (!item.row) {
      item.row = document.createElement('li');
      el.list.appendChild(item.row);
    }
    const row = item.row;
    row.className = `file-row ${item.state}`;
    row.replaceChildren();

    const info = document.createElement('div');
    info.className = 'file-info';

    const name = document.createElement('span');
    name.className = 'file-name';
    name.textContent = item.file.name;

    const meta = document.createElement('span');
    meta.className = 'file-meta';
    meta.textContent = item.message || formatSize(item.file.size);

    info.append(name, meta);
    row.appendChild(info);

    if (item.state === 'done') {
      const link = document.createElement('a');
      link.className = 'alda-btn alda-btn-accent alda-btn-sm';
      link.href = item.url;
      link.download = cleanedName(item.file.name);
      link.textContent = 'Download';
      row.appendChild(link);
    } else if (!busy && item.state !== 'working') {
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'alda-btn alda-btn-secondary alda-btn-sm';
      remove.textContent = 'Remove';
      remove.setAttribute('aria-label', `Remove ${item.file.name}`);
      remove.addEventListener('click', () => removeItem(item.id));
      row.appendChild(remove);
    }
  }

  function refreshControls() {
    const pending = items.filter((i) => i.state === 'ready').length;
    const done = items.filter((i) => i.state === 'done').length;

    el.listWrap.hidden = items.length === 0;
    el.cleanBtn.disabled = busy || pending === 0;
    el.cleanBtn.textContent = pending > 1 ? `Clean ${pending} PDFs` : 'Clean PDF';
    el.zipBtn.hidden = done < 2;
    el.zipBtn.disabled = busy;
    el.clearBtn.hidden = items.length === 0;
    el.clearBtn.disabled = busy;
    el.fileInput.disabled = busy;
  }

  function renderAll() {
    items.forEach(renderRow);
    refreshControls();
  }

  // ---------------------------------------------------------------------------
  // File selection
  // ---------------------------------------------------------------------------

  function addFiles(fileList) {
    if (busy) return;
    const rejected = [];
    let skippedForLimit = 0;

    for (const file of fileList) {
      if (items.length >= MAX_FILES) {
        skippedForLimit++;
        continue;
      }
      if (!isPdf(file)) {
        rejected.push(`${file.name} (not a PDF)`);
      } else if (!file.size || file.size > MAX_BYTES) {
        rejected.push(`${file.name} (empty or over 50 MB)`);
      } else {
        items.push({ id: nextId++, file, state: 'ready', message: '', url: null, bytes: null, row: null });
      }
    }

    const notes = [];
    if (rejected.length) notes.push('Skipped: ' + rejected.join(', ') + '.');
    if (skippedForLimit) notes.push(`${skippedForLimit} file(s) not added – maximum is ${MAX_FILES}.`);
    setStatus(notes.join(' '), notes.length ? 'error' : '');
    renderAll();
  }

  function removeItem(id) {
    const item = items.find((i) => i.id === id);
    if (!item) return;
    releaseUrl(item);
    item.row?.remove();
    items = items.filter((i) => i.id !== id);
    refreshControls();
  }

  function clearAll() {
    if (busy) return;
    items.forEach(releaseUrl);
    items = [];
    el.list.replaceChildren();
    setStatus('');
    refreshControls();
  }

  el.fileInput.addEventListener('change', () => {
    addFiles(el.fileInput.files);
    el.fileInput.value = ''; // allow re-selecting the same files
  });

  ['dragenter', 'dragover'].forEach((type) =>
    el.drop.addEventListener(type, (event) => {
      event.preventDefault();
      if (!busy) el.drop.classList.add('drag-over');
    })
  );

  ['dragleave', 'drop'].forEach((type) =>
    el.drop.addEventListener(type, (event) => {
      event.preventDefault();
      el.drop.classList.remove('drag-over');
    })
  );

  el.drop.addEventListener('drop', (event) => addFiles(event.dataTransfer.files));
  el.clearBtn.addEventListener('click', clearAll);

  // ---------------------------------------------------------------------------
  // Cleaning
  // ---------------------------------------------------------------------------

  /**
   * Returns the bytes of a new PDF containing static copies of every page.
   * Interactive page entries are stripped from the source *before* copying so
   * that the objects they reference are never written to the output file.
   */
  async function cleanPdf(inputBytes) {
    const source = await PDFDocument.load(inputBytes, { updateMetadata: false });
    const output = await PDFDocument.create({ updateMetadata: false });

    for (const page of source.getPages()) {
      for (const key of PAGE_KEYS_TO_REMOVE) {
        page.node.delete(PDFName.of(key));
      }
    }

    const pages = await output.copyPages(source, source.getPageIndices());
    pages.forEach((page) => output.addPage(page));

    const bytes = await output.save();
    if (!bytes.length || output.getPageCount() !== source.getPageCount()) {
      throw new Error('Page verification failed');
    }
    return { bytes, pageCount: output.getPageCount() };
  }

  function describeError(err) {
    const message = (err && err.message) || '';
    if (/encrypted/i.test(message)) return 'Failed – password-protected or encrypted';
    if (/parse|header/i.test(message)) return 'Failed – not a valid PDF or file is damaged';
    return 'Failed – ' + (message || 'unsupported file');
  }

  async function cleanAll() {
    const queue = items.filter((i) => i.state === 'ready');
    if (!queue.length || busy) return;

    busy = true;
    renderAll();

    let position = 0;
    for (const item of queue) {
      position++;
      setStatus(`Processing ${position} of ${queue.length}…`);
      item.state = 'working';
      item.message = 'Processing…';
      renderRow(item);

      try {
        const { bytes, pageCount } = await cleanPdf(await item.file.arrayBuffer());
        item.bytes = bytes;
        item.url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
        item.state = 'done';
        item.message = `Cleaned – ${pageCount} page${pageCount === 1 ? '' : 's'}, ${formatSize(bytes.length)}`;
      } catch (err) {
        item.state = 'error';
        item.message = describeError(err);
      }
      renderRow(item);

      // Yield so the page stays responsive between files.
      await new Promise((resolve) => setTimeout(resolve, 0));
    }

    busy = false;
    renderAll();

    const ok = queue.filter((i) => i.state === 'done').length;
    const failed = queue.length - ok;
    if (failed === 0) {
      setStatus(`${ok} PDF${ok === 1 ? '' : 's'} cleaned. Please inspect the results before uploading.`, 'success');
    } else {
      setStatus(`${ok} cleaned, ${failed} failed. See the list above for details.`, ok ? '' : 'error');
    }
  }

  el.cleanBtn.addEventListener('click', cleanAll);

  // ---------------------------------------------------------------------------
  // Download all
  // ---------------------------------------------------------------------------

  el.zipBtn.addEventListener('click', () => {
    const done = items.filter((i) => i.state === 'done');
    if (!done.length) return;

    const names = uniqueNames(done.map((i) => cleanedName(i.file.name)));
    const blob = window.SimpleZip.create(done.map((i, n) => ({ name: names[n], data: i.bytes })));

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'cleaned_pdfs.zip';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  });

  window.addEventListener('pagehide', () => items.forEach(releaseUrl));

  refreshControls();
})();
