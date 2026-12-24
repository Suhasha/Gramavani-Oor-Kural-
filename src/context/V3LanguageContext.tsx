import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  isProtectedUiString,
  translateUiTextToTamil,
  V3_UI_TRANSLATIONS_TA,
} from '../utils/v3UiTranslations';

export type AppLanguage = 'en' | 'ta';

export interface V3LanguageContextValue {
  lang: AppLanguage;
  setLang: (next: AppLanguage) => void;
  toggleLang: () => void;
  t: (en: string, ta: string) => string;
  rescanTranslations: () => void;
}

const STORAGE_KEY = 'gramavani_ui_lang_v3';

const V3LanguageContext = createContext<V3LanguageContextValue>({
  lang: 'en',
  setLang: () => {},
  toggleLang: () => {},
  t: (en) => en,
  rescanTranslations: () => {},
});

/**
 * Tags whose inner text content must NEVER be translated.
 * Note: <option> is intentionally NOT skipped so dropdown options translate cleanly.
 * <input> and <textarea> text/values are never touched; only safe placeholder/title/aria-label
 * attributes are translated separately and cached in WeakMap for exact English restoration.
 */
const SKIP_TEXT_TAGS = new Set([
  'INPUT',
  'TEXTAREA',
  'CODE',
  'PRE',
  'SCRIPT',
  'STYLE',
  'NOSCRIPT',
  'SVG',
]);

const TRANSLATABLE_ATTRS = ['placeholder', 'title', 'aria-label'] as const;
type TranslatableAttr = (typeof TRANSLATABLE_ATTRS)[number];

// WeakMap caches so toggling English -> தமிழ் -> English restores every original label cleanly
const originalTextMap = new WeakMap<Text, string>();
const lastAppliedTextMap = new WeakMap<Text, string>();
const originalAttrMap = new WeakMap<Element, Partial<Record<TranslatableAttr, string>>>();
const lastAppliedAttrMap = new WeakMap<Element, Partial<Record<TranslatableAttr, string>>>();

function shouldSkipTextElement(el: HTMLElement | null): boolean {
  let curr: HTMLElement | null = el;
  while (curr) {
    if (SKIP_TEXT_TAGS.has(curr.tagName)) return true;
    if (
      curr.hasAttribute('data-no-translate') ||
      curr.hasAttribute('contenteditable') ||
      curr.classList.contains('nokia-lcd')
    ) {
      return true;
    }
    curr = curr.parentElement;
  }
  return false;
}

function shouldSkipAttrElement(el: Element): boolean {
  if (el.tagName === 'CODE' || el.tagName === 'PRE' || el.tagName === 'SCRIPT' || el.tagName === 'STYLE') {
    return true;
  }
  if (el.hasAttribute('data-no-translate') || el.closest('[data-no-translate]')) {
    return true;
  }
  return false;
}

function applyTextNodeTranslation(root: HTMLElement, lang: AppLanguage) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  let current = walker.nextNode();
  while (current) {
    nodes.push(current as Text);
    current = walker.nextNode();
  }

  for (const node of nodes) {
    const parent = node.parentElement;
    if (!parent || shouldSkipTextElement(parent)) continue;

    const currentVal = node.nodeValue ?? '';

    if (lang === 'en') {
      const orig = originalTextMap.get(node);
      const lastApplied = lastAppliedTextMap.get(node);
      // Only restore if this node still holds our applied Tamil translation
      // (avoids clobbering fresh English text rendered by React on re-render)
      if (orig !== undefined && currentVal === lastApplied && currentVal !== orig) {
        node.nodeValue = orig;
      }
      lastAppliedTextMap.delete(node);
      continue;
    }

    // lang === 'ta'
    const lastApplied = lastAppliedTextMap.get(node);
    if (lastApplied !== undefined && currentVal === lastApplied) {
      // Already translated by us
      continue;
    }

    if (isProtectedUiString(currentVal)) continue;

    const translated = translateUiTextToTamil(currentVal);
    if (!translated) continue;

    // Cache original English string (or refresh if React updated the underlying English text)
    originalTextMap.set(node, currentVal);

    const leading = currentVal.match(/^\s*/)?.[0] ?? '';
    const trailing = currentVal.match(/\s*$/)?.[0] ?? '';
    const nextValue = `${leading}${translated}${trailing}`;
    if (node.nodeValue !== nextValue) {
      node.nodeValue = nextValue;
    }
    lastAppliedTextMap.set(node, nextValue);
  }
}

function applyAttributeTranslation(root: HTMLElement, lang: AppLanguage) {
  const selector = '[placeholder], [title], [aria-label]';
  const elements = root.querySelectorAll(selector);

  elements.forEach((el) => {
    if (shouldSkipAttrElement(el)) return;

    const origRec = originalAttrMap.get(el) || {};
    const lastRec = lastAppliedAttrMap.get(el) || {};

    for (const attr of TRANSLATABLE_ATTRS) {
      const val = el.getAttribute(attr);
      if (val === null) continue;

      if (lang === 'en') {
        const origVal = origRec[attr];
        if (origVal !== undefined && val === lastRec[attr] && val !== origVal) {
          el.setAttribute(attr, origVal);
        }
        delete lastRec[attr];
        continue;
      }

      // lang === 'ta'
      if (lastRec[attr] !== undefined && val === lastRec[attr]) {
        continue;
      }
      if (isProtectedUiString(val)) continue;

      const translated = translateUiTextToTamil(val);
      if (!translated) continue;

      origRec[attr] = val;
      lastRec[attr] = translated;
      originalAttrMap.set(el, origRec);
      lastAppliedAttrMap.set(el, lastRec);

      if (el.getAttribute(attr) !== translated) {
        el.setAttribute(attr, translated);
      }
    }
  });
}

export function V3LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<AppLanguage>(() => {
    if (typeof window === 'undefined') return 'en';
    const saved = window.localStorage.getItem(STORAGE_KEY);
    return saved === 'ta' ? 'ta' : 'en';
  });

  const isApplyingRef = useRef(false);
  const langRef = useRef<AppLanguage>(lang);
  langRef.current = lang;

  const runTranslationPass = useCallback((targetLang: AppLanguage) => {
    if (typeof document === 'undefined') return;
    const root = document.getElementById('root');
    if (!root) return;
    if (isApplyingRef.current) return;

    isApplyingRef.current = true;
    try {
      applyTextNodeTranslation(root, targetLang);
      applyAttributeTranslation(root, targetLang);
    } finally {
      isApplyingRef.current = false;
    }
  }, []);

  const setLang = useCallback((next: AppLanguage) => {
    setLangState(next);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(STORAGE_KEY, next);
      document.documentElement.lang = next === 'ta' ? 'ta' : 'en';
    }
  }, []);

  const toggleLang = useCallback(() => {
    setLang(lang === 'en' ? 'ta' : 'en');
  }, [lang, setLang]);

  const t = useCallback(
    (en: string, ta: string) => (lang === 'ta' ? ta : en),
    [lang]
  );

  const rescanTranslations = useCallback(() => {
    runTranslationPass(langRef.current);
  }, [runTranslationPass]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.lang = lang === 'ta' ? 'ta' : 'en';

    const root = document.getElementById('root');
    if (!root) return;

    // Immediate pass + post-paint pass for React-driven updates
    runTranslationPass(lang);
    const t1 = window.setTimeout(() => runTranslationPass(lang), 60);
    const t2 = window.setTimeout(() => runTranslationPass(lang), 220);

    if (lang !== 'ta') {
      return () => {
        window.clearTimeout(t1);
        window.clearTimeout(t2);
      };
    }

    let rafId: number | null = null;
    let delayedTimer: number | null = null;

    const scheduleScan = () => {
      if (isApplyingRef.current) return;
      if (rafId === null) {
        rafId = window.requestAnimationFrame(() => {
          rafId = null;
          if (langRef.current === 'ta') {
            runTranslationPass('ta');
          }
        });
      }
      if (delayedTimer !== null) window.clearTimeout(delayedTimer);
      delayedTimer = window.setTimeout(() => {
        delayedTimer = null;
        if (langRef.current === 'ta') {
          runTranslationPass('ta');
        }
      }, 140);
    };

    const observer = new MutationObserver(() => {
      if (isApplyingRef.current) return;
      scheduleScan();
    });

    observer.observe(root, {
      childList: true,
      subtree: true,
      characterData: true,
    });

    // Re-scan whenever tabs switch, dropdowns change, or buttons reveal new panels
    const onUiInteraction = () => scheduleScan();
    root.addEventListener('click', onUiInteraction, { passive: true });
    root.addEventListener('change', onUiInteraction, { passive: true });

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (delayedTimer !== null) window.clearTimeout(delayedTimer);
      observer.disconnect();
      root.removeEventListener('click', onUiInteraction);
      root.removeEventListener('change', onUiInteraction);
    };
  }, [lang, runTranslationPass]);

  const value = useMemo(
    () => ({ lang, setLang, toggleLang, t, rescanTranslations }),
    [lang, setLang, toggleLang, t, rescanTranslations]
  );

  return <V3LanguageContext.Provider value={value}>{children}</V3LanguageContext.Provider>;
}

export function useV3Language(): V3LanguageContextValue {
  return useContext(V3LanguageContext);
}

// Re-export aliases for seamless compatibility with existing consumers
export const LanguageProvider = V3LanguageProvider;
export const useAppLanguage = useV3Language;
export const EXACT_PHRASE_TA = V3_UI_TRANSLATIONS_TA;
