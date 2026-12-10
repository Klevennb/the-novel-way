# Transfer books as picture-free JSON with explicitly omitted pictures

Accepted December 9, 2026 for ticket 15. Book schema 8 adds omitted picture
sources. JSON transfer format 1 is new. Database version 4, document version
1, word-count version 1 and backup format 2 are unchanged; backup manifests
now declare schema 8.

**A picture has exactly one source.** A picture block keeps `assetId` when
its file is stored here, or carries `omitted: { name, mediaType, size, width,
height, sha256 }` when a transfer left the file out. Never both, never
neither. The omitted details describe the original file only. They contain
no asset ID, URL or bytes, so nothing can resolve them against pictures
already in a book. Block ID, caption, alt text or decorative flag and width
are unchanged, so picture notes stay attached and caption word counts are
equal. The editor keeps the unused source as a `null` node attribute. The
canonical adapter drops it.

We chose presence of `assetId` or `omitted` over the proposed
`source: { kind }` union because it leaves every stored schema 1–7 picture
valid as-is and needs no content rewrite. Schema 1–7 books normalize to 8 in
memory, and only schema 8 may contain omitted pictures. An older app opening
a schema 8 book falls back to recovery mode instead of editing it.

**Transfers come from the same validated snapshot as full backups.**
`createTransfer` reads `BackupRepository.snapshot()`, replaces every stored
picture source in the active book, its trash and every retained recovery copy
with omitted metadata, and validates the result. The envelope is
`{ format: "the-novel-way-transfer", formatVersion: 1, schemaVersion: 8,
documentVersion: 1, countVersion: 1, exportedAt, mediaPolicy: "omitted",
active, recovery }`. Browser ownership, staging baselines, picture bytes,
derivatives, object URLs and print output are never part of a snapshot. The
stored book and its pictures are only read.

**Admission is complete before staging.** Decoding refuses, with
author-facing `TransferRejectedError` messages:

- files over 128 MiB;
- invalid UTF-8;
- nesting deeper than 32, checked before `JSON.parse`;
- truncated JSON;
- other formats, newer format or schema versions, and older or unknown
  versions;
- unknown fields, invalid books, notes, anchors or activity;
- duplicate recovery IDs;
- any picture that still refers to a stored file.

Nothing in the file is fetched.

**Import reuses staging and the atomic pointer switch.**

- **Empty installation:** stages with `expected: null`. The safety-copy
  transaction then refuses (`ExistingBookError`) if any book, even an
  unreadable one, appeared meanwhile, and activation repeats the empty
  baseline check.
- **Existing book:** "Import JSON" hands the transfer to "Start another book".
  The author must download and choose back a verified full backup, exactly as
  in ADR 0013, and staging requires that verified revision. A JSON transfer
  never satisfies that check: it is not a backup package.
- **Both paths:** imported activity is kept as history and the destination
  uses its next local revision, so no words count as new writing.
- **Failures:** faults during staging roll back. Faults after staging leave
  a reviewable stage and the prior book active.

**Retained copies that return in a transfer keep their local pictures.** A
transfer's retained copy can share its ID with a local one, for example when a
book goes from Chrome to Firefox and back. `transferHistory` drops the
incoming copy when it differs from the local copy only by picture sources,
because the local copy still has its files. Any other difference is staged
and refused at activation as an identity collision. `BackupRepository` gains
`history()` so this check reads no picture bytes.

**Reattachment is explicit.** The editor shows an omitted picture with its
caption and a notice naming the file. This is distinct from the red "file
unavailable" state for a stored picture whose bytes are missing, and from
placeholders. "Reattach picture file…" in the Pictures panel stores a new
asset and replaces only the source, keeping block identity and notes. The
panel reports whether the new file's hash matches the omitted one, but never
reattaches automatically. Print renders an omitted picture's caption alone,
reader projections keep its caption, and placeholders stay editor-only.

**Derived print artifacts.** The production app persists none yet. An
import activates a new dataset and reopens the workspace, so later print
derivation (ticket 17) must key artifacts to the active dataset and revision.

Consequences: re-exporting a book whose pictures were reattached omits them
again, with the new files' metadata. Transfers grow with the number of
retained copies because each copy repeats the book. An import whose retained copy has the
same ID as a substantively different local copy is refused as an identity
collision. Both the current book and the file are preserved, and nothing is
overwritten.
