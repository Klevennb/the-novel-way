import {
  FOOTER_SIZE,
  NOTE_LINE_HEIGHT,
  NOTE_RULE,
  printGeometry,
  type PrintLayout,
} from "./print-layout";
import { fontFamilies } from "./fonts";

const HEADING_SCALE = { 1: 1.45, 2: 1.25, 3: 1.1 } as const;
/**
 * Width kept for a contents entry's page number, in ems: room for five
 * digits, so a number never changes where its title wraps.
 */
export const CONTENTS_NUMBER_EMS = 3.5;

// Every text style states its own line height: react-pdf multiplies
// inherited numeric line heights during repeated pagination passes.
export function stylesFor(layout: PrintLayout) {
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
    contentsEntry: {
      flexDirection: "row" as const,
      marginBottom: size * 0.5,
      color: "#263a30",
      textDecoration: "none" as const,
    },
    contentsTitle: { ...body, flexGrow: 1, flexShrink: 1, flexBasis: 0 },
    contentsNumber: {
      ...body,
      width: size * CONTENTS_NUMBER_EMS,
      flexShrink: 0,
      textAlign: "right" as const,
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
    noteRule: {
      width: geometry.text.width * NOTE_RULE.share,
      height: NOTE_RULE.thickness,
      backgroundColor: "#4a4a4a",
      marginTop: geometry.note.separator.above,
      marginBottom: geometry.note.separator.below,
    },
    noteEntry: { flexDirection: "row" as const },
    noteText: {
      ...body,
      fontSize: geometry.note.size,
      lineHeight: NOTE_LINE_HEIGHT,
    },
  };
}
export type Styles = ReturnType<typeof stylesFor>;
