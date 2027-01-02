# Clipboard captures

Each capture is the `text/html` and `text/plain` data a word processor put on
the clipboard, byte for byte (`.gitattributes` keeps their CRLF line endings).
The browser receives the HTML from `StartHTML` to `EndHTML` of the Windows
`HTML Format` data, so the files hold that range.

- `word-365.html`, `word-365.txt`: Word for Microsoft 365 (16.0.20625) on
  Windows 11, December 31, 2026. A document with headings 1, 2 and 4, italic,
  bold and bold italic words, an empty paragraph, a red Garamond underlined
  sentence, bulleted and numbered lists, a Quote-style paragraph and a link,
  copied with Select All. The Windows user folder in Word's temporary-file
  links was replaced with `author`; nothing else was changed.

- `google-docs.html`, `google-docs.txt`: Google Docs on Windows 11, January 1,
  2027. The Word sample above, uploaded to Google Drive and saved as a Google
  Doc, then copied with Select All. Both are the `text/html` and `text/plain`
  the browser's paste event reported, saved unchanged. The
  `docs-internal-guid` is Google's random per-copy ID.

To add a capture, copy from the application, read both clipboard formats
without changing them, and remove only personal details such as user names in
file paths. Record the application version and what the document contained.
