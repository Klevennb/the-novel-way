import { chapterDestination, blockDestination } from "./print-destinations";
import { Document, Page, Text, View, Image, pdf } from "@react-pdf/renderer";
import type { ReactNode } from "react";
import type { PrintBlock, PrintChapter } from "./print-content";
import type { PrintInput, PrintPicture } from "./print-input";
import { pictureSize, type PrintLayout } from "./print-layout";
import type { ChapterStarts } from "./print-passes";
import { stylesFor, type Styles } from "./print-styles";
import { pageTemplate, plain, prose, type MarkerContext } from "./render-text";
import { frontMatterPages } from "./render-front-matter";
import type { NotePlan } from "./note-plan";
import { noteFoot, type NoteLayout } from "./render-notes";

/** Fixed dates keep identical inputs producing identical bytes. */
const PRINT_EPOCH = new Date("2026-01-01T00:00:00Z");

interface RenderContext {
  layout: PrintLayout;
  styles: Styles;
  sources: ReadonlyMap<string, { src: string; picture: PrintPicture }>;
  plan: NotePlan;
  notes: NoteLayout;
}

interface ChapterContext extends RenderContext {
  chapterId: string;
  markers: MarkerContext;
}

function renderPicture(
  block: Extract<PrintBlock, { kind: "picture" }>,
  context: ChapterContext,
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
      id={blockDestination(context.chapterId, block.id)}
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
  context: ChapterContext,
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
          id={blockDestination(context.chapterId, block.id)}
          style={style}
          orphans={2}
          widows={2}
          minPresenceAhead={block.kind === "heading" ? layout.fontSize * 3 : 0}
        >
          {block.runs.some((run) => "marker" in run || run.text)
            ? prose(
                block.runs,
                layout,
                indented ? layout.indent * layout.fontSize : 0,
                context.markers,
              )
            : " "}
        </Text>
      );
    }
    case "scene-break":
      return (
        <Text
          key={block.id}
          id={blockDestination(context.chapterId, block.id)}
          style={styles.sceneBreak}
        >
          {"*   *   *"}
        </Text>
      );
    case "caption":
      return (
        <Text
          key={block.id}
          id={blockDestination(context.chapterId, block.id)}
          style={styles.caption}
        >
          {plain(block.caption, layout)}
        </Text>
      );
    case "picture":
      return renderPicture(block, context);
  }
}

/**
 * A chapter's pages. Entries continuing past its last line of text get
 * pages of their own, started by a minimal spacer at the chapter's end.
 */
function chapterPage(chapter: PrintChapter, context: RenderContext) {
  const { styles, layout, plan, notes } = context;
  const { width, height } = styles.geometry.page;
  const markers: MarkerContext = {
    chapterId: chapter.id,
    labels: new Map((chapter.notes ?? []).map((note) => [note.id, note.label])),
  };
  const extra = plan.extraPages[chapter.id] ?? 0;
  return (
    <Page
      key={chapter.id}
      size={[width, height]}
      style={styles.page}
      layout={pageTemplate(styles, true, (page) =>
        noteFoot(chapter.id, page, plan, notes, styles, layout),
      )}
    >
      <Text id={chapterDestination(chapter.id)} style={styles.title}>
        {plain(chapter.title, layout)}
      </Text>
      {chapter.blocks.map((block, index) =>
        renderBlock(block, chapter.blocks[index - 1], {
          ...context,
          chapterId: chapter.id,
          markers,
        }),
      )}
      {Array.from({ length: extra }, (_, index) => (
        <View key={`continued-${index}`} break style={{ height: 1 }} />
      ))}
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
  starts: ChapterStarts,
  plan: NotePlan,
  notes: NoteLayout,
): Promise<ArrayBuffer> {
  const { manuscript, layout } = input;
  const styles = stylesFor(layout);
  const context: RenderContext = {
    layout,
    styles,
    plan,
    notes,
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
  const document = (
    <Document
      title={manuscript.title}
      creator="The Novel Way"
      producer="The Novel Way"
      creationDate={PRINT_EPOCH}
      modificationDate={PRINT_EPOCH}
    >
      {frontMatterPages(manuscript, starts, layout, styles)}
      {manuscript.chapters.map((chapter) => chapterPage(chapter, context))}
    </Document>
  );
  const blob = await pdf(document).toBlob();
  return blob.arrayBuffer();
}
