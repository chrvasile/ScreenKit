/*
 * The web fonts a screen uses, packed so a photograph of the screen can carry them.
 *
 * The Duo's fold animates a photograph of the screen (html-to-image). A photograph is drawn on its
 * own, away from the page, so it can't see the page's web fonts: without them it falls back to the
 * system font and the text visibly changes as the fold starts. Re-reading every font for every
 * photograph is slow, so the fonts are packed once and the result is reused. Only the faces the
 * screen actually uses are packed (by family and by upright/italic), whatever design system is in.
 */

/** Every family name (and whether italic is used) in the screen, as one key. */
const usedFaces = (root: HTMLElement) => {
  const families = new Set<string>();
  let italic = false;
  const visit = (el: Element) => {
    const style = getComputedStyle(el);
    style.fontFamily.split(',').forEach((name) => families.add(name.trim().replace(/["']/g, '')));
    if (style.fontStyle !== 'normal') italic = true;
    Array.from(el.children).forEach(visit);
  };
  visit(root);
  return { families, italic };
};

const readAsDataUrl = async (url: string) => {
  const blob = await (await fetch(url)).blob();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
};

/** Each font file is read once and kept. */
const fileCache = new Map<string, Promise<string>>();
const packFile = (url: string) => {
  let packed = fileCache.get(url);
  if (!packed) {
    packed = readAsDataUrl(url);
    fileCache.set(url, packed);
  }
  return packed;
};

const fontFaceRules = () => {
  const rules: { rule: CSSFontFaceRule; base: string }[] = [];
  Array.from(document.styleSheets).forEach((sheet) => {
    let list: CSSRuleList;
    try {
      list = sheet.cssRules;
    } catch {
      return; // A stylesheet from another site can't be read; its fonts are left out.
    }
    Array.from(list).forEach((rule) => {
      if (rule instanceof CSSFontFaceRule) rules.push({ rule, base: sheet.href ?? document.baseURI });
    });
  });
  return rules;
};

const packCache = new Map<string, Promise<string>>();

/**
 * CSS with the screen's web fonts written into it, for html-to-image's `fontEmbedCSS` option.
 * Resolves to an empty string if there are none (or they can't be read): the photograph then
 * simply uses the fallback fonts, as before.
 */
export const screenFontCSS = (root: HTMLElement): Promise<string> => {
  const { families, italic } = usedFaces(root);
  const key = `${[...families].sort().join('|')}#${italic}`;
  let packed = packCache.get(key);
  if (!packed) {
    packed = Promise.all(
      fontFaceRules()
        .filter(({ rule }) => families.has(rule.style.getPropertyValue('font-family').trim().replace(/["']/g, '')))
        .filter(({ rule }) => italic || (rule.style.getPropertyValue('font-style') || 'normal') === 'normal')
        .map(async ({ rule, base }) => {
          const css = rule.cssText;
          const urls = [...css.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)].map((match) => match[1] ?? '');
          let embedded = css;
          for (const url of urls) {
            if (!url || url.startsWith('data:')) continue;
            const dataUrl = await packFile(new URL(url, base).href);
            embedded = embedded.split(url).join(dataUrl);
          }
          return embedded;
        }),
    )
      .then((rules) => rules.join('\n'))
      .catch(() => {
        packCache.delete(key);
        return '';
      });
    packCache.set(key, packed);
  }
  return packed;
};
