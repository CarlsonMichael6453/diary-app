import { fontById } from './fonts';
import { getTheme } from './themes';

type TypeSettings = {
  themeId?: string | null;
  fontId?: string | null;
  activeBookId?: string | null;
  books?: readonly { id: string; themeId?: string | null; fontId?: string | null }[];
};

/**
 * The font files the first screen draws with: the open book's theme and the
 * typeface chosen for it. On the web every font is a separate download, so
 * the app waits only for these before showing anything and loads the rest
 * in the background.
 */
export function firstPaintFontNames(settings: TypeSettings): string[] {
  const book = settings.books?.find((item) => item.id === settings.activeBookId);
  const theme = getTheme(book?.themeId ?? settings.themeId);
  const type = fontById(book?.fontId ?? settings.fontId);
  const names = [theme.display, theme.body, theme.script, type?.display, type?.body, type?.script];
  return [...new Set(names.filter((name): name is string => Boolean(name)))];
}

/** The entries of a font map whose names are listed. Names the map lacks are skipped. */
export function pickFonts<T>(fonts: Record<string, T>, names: readonly string[]): Record<string, T> {
  const picked: Record<string, T> = {};
  for (const name of names) {
    if (Object.prototype.hasOwnProperty.call(fonts, name)) picked[name] = fonts[name];
  }
  return picked;
}
