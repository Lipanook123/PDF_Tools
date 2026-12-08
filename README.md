# PDF Cleaner

A small static web page that rebuilds PDFs as plain, page-only copies. It is
intended for PDFs (for example, safety data sheets) that are rejected by upload
portals with messages such as *"PDF files containing JavaScript are not
allowed"*.

Several files can be cleaned in one batch. Everything runs in the browser, and
files are never uploaded to a server.

## How to use

1. Open the page.
2. Choose one or more PDFs, or drag them onto the drop area. You can add more
   files at any time before cleaning.
3. Remove any files you don't want with **Remove**.
4. Select **Clean PDFs**. Files are processed one at a time, and each row shows
   its progress and result.
5. Download the results:
   - **Download** on a row saves that file as `<original-name>_cleaned.pdf`.
   - **Download all (.zip)** saves every cleaned file in `cleaned_pdfs.zip`
     (shown when two or more files have been cleaned).
6. Open the cleaned files and check every page before uploading them.

Select **Clear list** to start a new batch.

### Limits

| Limit | Value |
| --- | --- |
| Files per batch | 50 |
| Size per file | 50 MB |

Files that are not PDFs, are empty or are too large are skipped, with a note
explaining why. If a file fails to clean, the rest of the batch still
continues.

If two files have the same name, the zip renames the later copies, for example
`SDS_cleaned (1).pdf`.

## What it does

The tool loads each original PDF and creates a new document that contains only
copies of its pages. Before copying, it removes the following from each page:

| Removed | Why |
| --- | --- |
| `/Annots` (annotations) | Links, form fields and comments can carry JavaScript actions. |
| `/AA` (additional actions) | Page open/close actions can run JavaScript. |

Removing these *before* copying matters. If they were removed afterwards, the
objects they referenced, including any scripts, would already have been copied
and would remain in the saved file.

Because the new document is built from the pages alone, document-level items are
not carried over either, including:

- document-level JavaScript and open actions
- bookmarks (outlines)
- form definitions (AcroForm/XFA)
- embedded attachments
- metadata such as title and author

The visible page content (text, images and vector graphics) is preserved.

## Limitations

- Links, form fields, comments, bookmarks, attachments and digital signatures
  will be lost.
- Password-protected or encrypted PDFs cannot be processed.
- Damaged or unusual PDFs may fail to open.
- Very large batches use a lot of memory, because the cleaned files are kept in
  the browser until the page is closed or the list is cleared.
- This is a compatibility tool, not a malware scanner. It does not make an
  untrusted file safe.
- Always check the cleaned files, especially safety-critical information, before
  using or uploading them.

## Project structure

```
pdf-cleaner/
├── index.html            Page markup
├── css/
│   └── styles.css        Styling (light and dark mode)
├── js/
│   ├── app.js            File list, batch processing and cleaning logic
│   └── zip.js            Minimal ZIP writer for "Download all"
├── vendor/
│   └── pdf-lib.min.js    pdf-lib v1.17.1 (MIT licence)
└── README.md
```

There is no build step and no external network dependency. All files are served
as-is.

`zip.js` stores files without compression. PDFs are already compressed
internally, so this keeps the code small with little effect on zip size.

## Hosting on GitHub Pages

1. Create a repository (or a folder in an existing Pages repository) and add the
   files above, keeping the same folder structure.
2. In the repository, go to **Settings → Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**, select the
   branch (for example `main`) and the folder (`/` or `/docs`), then save.
4. After a minute or so the tool will be available at
   `https://<username>.github.io/<repository>/`.

## Running locally

Open `index.html` directly in a modern browser, or serve the folder with any
static web server, for example:

```bash
python -m http.server 8000
```

Then browse to `http://localhost:8000`.

## Third-party software

This project includes [pdf-lib](https://github.com/Hopding/pdf-lib) v1.17.1 by
Andrew Dillon, released under the MIT licence. The bundled build also contains
code from pako (MIT) and a TypeScript helper header (Apache 2.0, © Microsoft
Corporation).
# PDF_Tools
