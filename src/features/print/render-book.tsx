import {
  Document,
  Page,
  Text,
  View,
  Image,
  Link,
  pdf,
} from "@react-pdf/renderer";
import type { ReactNode } from "react";
import type { PrintBlock, PrintChapter } from "./print-content";
import type { PrintInput, PrintPicture } from "./print-input";
import {
  FOOTER_SIZE,
  pictureSize,
  printGeometry,
  type PrintLayout,
} from "./print-layout";
import { fontRuns, fontFamilies } from "./fonts";

/** Fixed dates keep identical inputs producing identical bytes. */
const PRINT_EPOCH = new Date("2026-01-01T00:00:00Z");
const HEADING_SCALE = { 1: 1.45, 2: 1.25, 3: 1.1 } as const;

// Every text style states its own line height: react-pdf multiplies
// inherited numeric line heights during repeated pagination passes.
function stylesFor(layout: PrintLayout) {
  const geometry = printGeometry(layout);
  const size = layout.fontSize;
  const body = {
    fontFamily: fontFamilies(layout.font)[0],
    fontSize: size,
    lineHeight: layout.lineHeight,
  };
  const spacing = layout.paragraphSpacing * size;
  return {
    geometry,
    page: {
      ...body,
      paddingTop: geometry.margin.vertical,
      paddingBottom: geometry.margin.vertical,
      paddingLeft: geometry.margin.horizontal,
      paddingRight: geometry.margin.horizontal,
    },
    title: {
      ...body,
      fontSize: size * 2,
      lineHeight: 1.25,
      marginBottom: size * 2,
    },
    paragraph: { ...body, marginBottom: spacing },
    quotation: {
      ...body,
      marginLeft: size * 1.5,
      marginRight: size * 1.5,
      marginTop: size * 0.5,
      marginBottom: Math.max(spacing, size * 0.5),
    },
    heading: (level: 1 | 2 | 3) => ({
      ...body,
      fontSize: size * HEADING_SCALE[level],
      lineHeight: 1.3,
      marginTop: size,
      marginBottom: size * 0.5,
    }),
    sceneBreak: {
      ...body,
      textAlign: "center" as const,
      marginTop: size * 0.5,
      marginBottom: size * 0.5,
    },
    caption: {
      ...body,
      fontSize: geometry.captionSize,
      textAlign: "center" as const,
      marginTop: 4,
      marginBottom: size,
    },
    contents: {
      ...body,
      marginBottom: size * 0.5,
      color: "#263a30",
      textDecoration: "none" as const,
    },
    footer: {
      position: "absolute" as const,
      top: geometry.footer.top,
      height: geometry.footer.height,
      left: geometry.margin.horizontal,
      right: geometry.margin.horizontal,
      textAlign: "center" as const,
    },
    footerText: { ...body, fontSize: FOOTER_SIZE, lineHeight: 1.1 },
  };
}
type Styles = ReturnType<typeof stylesFor>;

interface RenderContext {
  layout: PrintLayout;
  styles: Styles;
  sources: ReadonlyMap<string, { src: string; picture: PrintPicture }>;
}

type Marks = readonly ("bold" | "italic")[];
/**
 * Text split into bundled-font runs. react-pdf reads a paragraph's first-line
 * indent from its first run, and does not inherit it, so `indent` is set on
 * that run.
 */
function prose(
  runs: readonly { text: string; marks?: Marks }[],
  layout: PrintLayout,
  indent = 0,
) {
  const pieces = runs.flatMap((run) =>
    fontRuns(run.text, layout.font).map((piece) => ({
      ...piece,
      marks: run.marks ?? [],
    })),
  );
  return pieces.map((piece, index) => (
    <Text
      key={index}
      style={{
        fontFamily: piece.family,
        fontWeight: piece.marks.includes("bold") ? 700 : 400,
        fontStyle: piece.marks.includes("italic") ? "italic" : "normal",
        ...(index === 0 && indent ? { textIndent: indent } : {}),
      }}
    >
      {piece.text}
    </Text>
  ));
}
const plain = (text: string, layout: PrintLayout) => prose([{ text }], layout);

function renderPicture(
  block: Extract<PrintBlock, { kind: "picture" }>,
  context: RenderContext,
) {
  const source = context.sources.get(block.assetId);
  if (!source)
    throw new Error("A required picture is missing, so no PDF was made.");
  const size = pictureSize(context.layout, block.width, source.picture);
  const captionLine =
    context.styles.geometry.captionSize * context.layout.lineHeight;
  return [
    <View
      key={block.id}
      id={block.id}
      wrap={false}
      minPresenceAhead={block.caption ? captionLine * 2 : 0}
      style={{ alignItems: "center", marginTop: context.layout.fontSize * 0.5 }}
    >
      <Image src={source.src} style={size} />
    </View>,
    block.caption ? (
      <Text
        key={`${block.id}-caption`}
        style={context.styles.caption}
        orphans={2}
        widows={2}
      >
        {plain(block.caption, context.layout)}
      </Text>
    ) : (
      <View
        key={`${block.id}-space`}
        style={{ height: context.layout.fontSize }}
      />
    ),
  ];
}

function renderBlock(
  block: PrintBlock,
  previous: PrintBlock | undefined,
  context: RenderContext,
): ReactNode {
  const { styles, layout } = context;
  switch (block.kind) {
    case "paragraph":
    case "quotation":
    case "heading": {
      // Conventionally only a paragraph following another is indented.
      const indented =
        block.kind === "paragraph" && previous?.kind === "paragraph";
      const style =
        block.kind === "heading"
          ? styles.heading(block.level)
          : block.kind === "quotation"
            ? styles.quotation
            : styles.paragraph;
      return (
        <Text
          key={block.id}
          id={block.id}
          style={style}
          orphans={2}
          widows={2}
          minPresenceAhead={block.kind === "heading" ? layout.fontSize * 3 : 0}
        >
          {block.runs.some((run) => run.text)
            ? prose(
                block.runs,
                layout,
                indented ? layout.indent * layout.fontSize : 0,
              )
            : " "}
        </Text>
      );
    }
    case "scene-break":
      return (
        <Text key={block.id} id={block.id} style={styles.sceneBreak}>
          {"*   *   *"}
        </Text>
      );
    case "caption":
      return (
        <Text key={block.id} id={block.id} style={styles.caption}>
          {plain(block.caption, layout)}
        </Text>
      );
    case "picture":
      return renderPicture(block, context);
  }
}

const footer = (styles: Styles) => (
  // Recreate text with explicit typography on every pass; dynamic text that
  // inherits its line height eventually disappears (see ADR 0002).
  <View
    fixed
    style={styles.footer}
    render={({ pageNumber }) => (
      <Text style={styles.footerText}>{String(pageNumber)}</Text>
    )}
  />
);

function chapterPage(chapter: PrintChapter, context: RenderContext) {
  const { styles, layout } = context;
  const { width, height } = styles.geometry.page;
  return (
    <Page key={chapter.id} size={[width, height]} style={styles.page}>
      <Text id={chapter.id} style={styles.title}>
        {plain(chapter.title, layout)}
      </Text>
      {chapter.blocks.map((block, index) =>
        renderBlock(block, chapter.blocks[index - 1], context),
      )}
      {footer(styles)}
    </Page>
  );
}

function base64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk)
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  return btoa(binary);
}

export async function renderBook(
  input: PrintInput,
  starts: Record<string, number>,
): Promise<ArrayBuffer> {
  const { manuscript, layout, frontMatter } = input;
  const styles = stylesFor(layout);
  const context: RenderContext = {
    layout,
    styles,
    sources: new Map(
      input.pictures.map((picture) => [
        picture.id,
        {
          src: `data:${picture.mediaType};base64,${base64(picture.bytes)}`,
          picture,
        },
      ]),
    ),
  };
  const size: [number, number] = [
    styles.geometry.page.width,
    styles.geometry.page.height,
  ];
  const document = (
    <Document
      title={manuscript.title}
      creator="The Novel Way"
      producer="The Novel Way"
      creationDate={PRINT_EPOCH}
      modificationDate={PRINT_EPOCH}
    >
      {frontMatter.titlePage && (
        <Page size={size} style={styles.page}>
          <Text
            style={[
              styles.title,
              { marginTop: styles.geometry.text.height / 4 },
            ]}
          >
            {plain(manuscript.title, layout)}
          </Text>
        </Page>
      )}
      {frontMatter.contents && (
        <Page size={size} style={styles.page}>
          <Text style={styles.title}>{plain("Contents", layout)}</Text>
          {manuscript.chapters.map((chapter) => (
            <Link
              key={chapter.id}
              src={`#${chapter.id}`}
              style={styles.contents}
            >
              {plain(
                `${chapter.title}    ${starts[chapter.id] ?? "?"}`,
                layout,
              )}
            </Link>
          ))}
          {footer(styles)}
        </Page>
      )}
      {manuscript.chapters.map((chapter) => chapterPage(chapter, context))}
    </Document>
  );
  const blob = await pdf(document).toBlob();
  return blob.arrayBuffer();
}
