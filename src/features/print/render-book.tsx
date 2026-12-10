import {
  Document,
  Page,
  Text,
  View,
  Image,
  Link,
  pdf,
  StyleSheet,
} from "@react-pdf/renderer";
import type { Block, TextRun } from "../manuscript";
import type { PrintBook } from "./model";
import { fontRuns } from "./fonts";

const styles = StyleSheet.create({
  page: {
    padding: 54,
    fontFamily: "Noto-latin",
    fontSize: 11,
    lineHeight: 1.35,
  },
  title: { fontSize: 24, lineHeight: 1.35, marginBottom: 18 },
  paragraph: { marginBottom: 9 },
  heading: { fontSize: 15, lineHeight: 1.35, marginTop: 12, marginBottom: 9 },
  quote: { marginLeft: 18, marginRight: 18, marginBottom: 9 },
  // Bound the footer within the fixed 6-by-9-inch fixture page.
  // Fixed height avoids long-document layout overflow (#3416).
  footer: {
    position: "absolute",
    top: 600,
    height: 24,
    left: 54,
    right: 54,
    textAlign: "center",
  },
  footerText: { fontSize: 9, lineHeight: 1.1, fontFamily: "Noto-latin" },
  contents: {
    fontSize: 10,
    marginBottom: 9,
    color: "#263a30",
    textDecoration: "none",
  },
  caption: { fontSize: 9, marginTop: 5, marginBottom: 9 },
});

function prose(text: string, marks: TextRun["marks"] = []) {
  return fontRuns(text).map((run, index) => (
    <Text
      key={index}
      style={{
        fontFamily: run.family,
        fontWeight: marks.includes("bold") ? 700 : 400,
        fontStyle: marks.includes("italic") ? "italic" : "normal",
      }}
    >
      {run.text}
    </Text>
  ));
}

function renderBlock(block: Block, book: PrintBook) {
  if ("runs" in block)
    return (
      <Text
        key={block.id}
        id={block.id}
        style={
          block.kind === "heading"
            ? styles.heading
            : block.kind === "quotation"
              ? styles.quote
              : styles.paragraph
        }
        orphans={2}
        widows={2}
        minPresenceAhead={block.kind === "heading" ? 36 : 0}
      >
        {block.runs.length
          ? block.runs.map((run) => prose(run.text, run.marks))
          : "\u00a0"}
      </Text>
    );
  if (block.kind === "picture-placeholder") return null;
  if (block.kind === "scene-break")
    return (
      <Text key={block.id} style={{ textAlign: "center", marginBottom: 9 }}>
        ***
      </Text>
    );
  // A file omitted by a book transfer prints its caption alone; an
  // unexpectedly missing stored file still stops printing.
  if (!("assetId" in block))
    return block.caption ? (
      <Text key={block.id} style={styles.caption}>
        {prose(block.caption)}
      </Text>
    ) : null;
  const asset = book.assets.find((asset) => asset.id === block.assetId);
  if (!asset)
    throw new Error("A required picture is missing; print was stopped.");
  const availableWidth =
    block.width === "small" ? 100 : block.width === "medium" ? 200 : 324;
  const ratio = Math.min(availableWidth / asset.width, 360 / asset.height);
  return (
    <View key={block.id} wrap={false} style={{ alignItems: "center" }}>
      <Image
        src={asset.data}
        style={{ width: asset.width * ratio, height: asset.height * ratio }}
      />
      <Text style={styles.caption}>{prose(block.caption)}</Text>
    </View>
  );
}

const footer = (
  // Recreate text with explicit typography: pagination repeatedly resolves
  // inherited numeric line heights, eventually making dynamic text disappear.
  <View
    fixed
    style={styles.footer}
    render={({ pageNumber }) => (
      <Text style={styles.footerText}>{String(pageNumber)}</Text>
    )}
  />
);

export async function renderBook(
  book: PrintBook,
  starts: Record<string, number>,
): Promise<ArrayBuffer> {
  const document = (
    <Document
      title={book.title}
      author="The Novel Way fixture"
      creationDate={new Date("2026-12-01T00:00:00Z")}
      modificationDate={new Date("2026-12-01T00:00:00Z")}
    >
      {book.titlePage && (
        <Page size={[432, 648]} style={styles.page}>
          <Text style={[styles.title, { marginTop: 120 }]}>
            {prose(book.title)}
          </Text>
        </Page>
      )}
      {book.contents && (
        <Page size={[432, 648]} style={styles.page}>
          <Text style={styles.title}>Contents</Text>
          {book.chapters.map((chapter) => (
            <Link
              key={chapter.id}
              src={`#${chapter.id}`}
              style={styles.contents}
            >
              {prose(`${chapter.title}    ${starts[chapter.id] ?? "?"}`)}
            </Link>
          ))}
          {footer}
        </Page>
      )}
      {book.chapters.map((chapter) => (
        <Page key={chapter.id} size={[432, 648]} style={styles.page}>
          <Text id={chapter.id} style={styles.title}>
            {prose(chapter.title)}
          </Text>
          {chapter.document.blocks.map((block) => renderBlock(block, book))}
          {footer}
        </Page>
      ))}
    </Document>
  );
  const blob = await pdf(document).toBlob();
  return blob.arrayBuffer();
}
