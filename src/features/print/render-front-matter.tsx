import { chapterDestination } from "./print-destinations";
import { Link, Page, Text } from "@react-pdf/renderer";
import type { PrintManuscript } from "./print-content";
import type { PrintLayout } from "./print-layout";
import type { ChapterStarts } from "./print-passes";
import type { Styles } from "./print-styles";
import { pageTemplate, plain } from "./render-text";

/** Where the book title sits on the title page, as a share of text height. */
const TITLE_PAGE_DROP = 0.25;

/**
 * The title page: page 1, counted like every page, but its numeral is not
 * printed.
 */
function titlePage(title: string, layout: PrintLayout, styles: Styles) {
  const { width, height } = styles.geometry.page;
  return (
    <Page
      key="title-page"
      size={[width, height]}
      style={styles.page}
      layout={pageTemplate(styles, false)}
    >
      <Text
        style={[
          styles.title,
          { marginTop: styles.geometry.text.height * TITLE_PAGE_DROP },
        ]}
      >
        {plain(title, layout)}
      </Text>
    </Page>
  );
}

/**
 * The generated contents: each chapter's title linked to its destination,
 * with its first page in a column of fixed width. Titles wrap beside that
 * column, so the numbers never change the layout, and long contents simply
 * continue onto further pages, numbered like the rest of the book.
 */
function contentsPages(
  manuscript: PrintManuscript,
  starts: ChapterStarts,
  layout: PrintLayout,
  styles: Styles,
) {
  const { width, height } = styles.geometry.page;
  return (
    <Page
      key="contents"
      size={[width, height]}
      style={styles.page}
      layout={pageTemplate(styles)}
    >
      <Text style={styles.title}>{plain("Contents", layout)}</Text>
      {manuscript.chapters.map((chapter) => (
        <Link
          key={chapter.id}
          src={`#${chapterDestination(chapter.id)}`}
          style={styles.contentsEntry}
        >
          <Text style={styles.contentsTitle} orphans={2} widows={2}>
            {plain(chapter.title, layout)}
          </Text>
          <Text style={styles.contentsNumber}>
            {starts[chapter.id] === undefined
              ? " "
              : String(starts[chapter.id])}
          </Text>
        </Link>
      ))}
    </Page>
  );
}

/** The chosen front matter, in book order, before the first chapter. */
export function frontMatterPages(
  manuscript: PrintManuscript,
  starts: ChapterStarts,
  layout: PrintLayout,
  styles: Styles,
) {
  return [
    ...(layout.frontMatter.titlePage
      ? [titlePage(manuscript.title, layout, styles)]
      : []),
    ...(layout.frontMatter.contents
      ? [contentsPages(manuscript, starts, layout, styles)]
      : []),
  ];
}
