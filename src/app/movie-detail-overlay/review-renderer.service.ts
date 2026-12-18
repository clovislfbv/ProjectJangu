import { Injectable, inject } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { Marked, MarkedExtension } from 'marked';
import DOMPurify from 'dompurify';

/** Partie de l'API KaTeX utilisée ici (KaTeX est chargé à la demande). */
interface Katex {
    renderToString(tex: string, options?: Record<string, unknown>): string;
}

/** Le texte contient peut-être des formules : `$…$`, `$$…$$`, `\(…\)` ou `\[…\]`. */
const MATH_TRIGGER = /\$|\\[([]/;
// `\[spoiler\]` ressemble à une formule en bloc `\[…\]` : on l'exclut pour que le spoiler garde la priorité.
const BLOCK_MATH = /^(?:\$\$\n?([\s\S]+?)\n?\$\$|\\\[(?!\/?spoiler\\?\])([\s\S]+?)\\\])[ \t]*(?:\n|$)/i;
const INLINE_MATH =
    /^(?:\$\$([^\n]+?)\$\$|\$(?!\s)((?:\\.|[^$\\\n])+?)(?<!\s)\$(?!\d)|\\\(([\s\S]+?)\\\))/;
const MAX_CACHE_SIZE = 500;
// Les crochets peuvent être échappés (`\[spoiler\]`), comme dans beaucoup d'avis TMDB.
const SPOILER = /^\\?\[spoiler\\?\]([\s\S]+?)\\?\[\/spoiler\\?\]/i;

/**
 * `[spoiler]texte[/spoiler]` : le texte est masqué tant que l'utilisateur n'a pas cliqué dessus
 * (le clic est géré par le composant, voir `onReviewContentClick`). Le contenu reste du Markdown/LaTeX.
 */
function spoilerExtension(): MarkedExtension {
    return {
        extensions: [
            {
                name: 'spoiler',
                level: 'inline',
                start: (src: string) => src.search(/\\?\[spoiler\\?\]/i),
                tokenizer(src: string) {
                    const match = SPOILER.exec(src);
                    if (!match) return undefined;
                    return {
                        type: 'spoiler',
                        raw: match[0],
                        tokens: this.lexer.inlineTokens(match[1].trim()),
                    };
                },
                renderer(token) {
                    return `<span class="spoiler" role="button" tabindex="0" aria-expanded="false">${this.parser.parseInline(token['tokens'] ?? [])}</span>`;
                },
            },
        ],
    };
}

function escapeHtml(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function mathExtension(katex: Katex): MarkedExtension {
    const render = (tex: string, displayMode: boolean): string =>
        katex.renderToString(tex, {
            displayMode,
            throwOnError: false,
            strict: 'ignore',
            trust: false,
        });

    return {
        extensions: [
            {
                name: 'blockMath',
                level: 'block',
                start: (src: string) => src.search(/\$\$|\\\[/),
                tokenizer(src: string) {
                    const match = BLOCK_MATH.exec(src);
                    if (!match) return undefined;
                    return {
                        type: 'blockMath',
                        raw: match[0],
                        text: (match[1] ?? match[2]).trim(),
                    };
                },
                renderer: (token) => `<div class="math-block">${render(token['text'], true)}</div>`,
            },
            {
                name: 'inlineMath',
                level: 'inline',
                start: (src: string) => src.search(/\$|\\\(/),
                tokenizer(src: string) {
                    const match = INLINE_MATH.exec(src);
                    if (!match) return undefined;
                    const isDisplay = match[1] !== undefined;
                    return {
                        type: 'inlineMath',
                        raw: match[0],
                        text: (match[1] ?? match[2] ?? match[3]).trim(),
                        display: isDisplay,
                    };
                },
                renderer: (token) => render(token['text'], !!token['display']),
            },
        ],
    };
}

/**
 * Transforme le texte d'un avis (Markdown + LaTeX) en HTML sûr, avec des liens cliquables.
 *
 * - Markdown (GFM) via `marked`, les URL nues deviennent des liens ; le HTML brut est affiché tel quel (échappé).
 * - LaTeX via KaTeX, chargé seulement quand un avis contient une formule (le temps du chargement,
 *   la formule reste affichée en texte).
 * - Le résultat est nettoyé par DOMPurify ; les liens s'ouvrent dans un nouvel onglet.
 */
@Injectable({ providedIn: 'root' })
export class ReviewRendererService {
    private readonly sanitizer = inject(DomSanitizer);
    private readonly plainMarked = this.createMarked(null);
    private mathMarked: Marked | null = null;
    private katexLoading: Promise<void> | null = null;
    private readonly cache = new Map<string, SafeHtml>();

    constructor() {
        DOMPurify.addHook('afterSanitizeAttributes', (node: Element) => {
            if (node.tagName === 'A' && node.hasAttribute('href')) {
                node.setAttribute('target', '_blank');
                node.setAttribute('rel', 'noopener noreferrer nofollow ugc');
            }
        });
    }

    render(text: string): SafeHtml {
        const hasMath = MATH_TRIGGER.test(text);
        if (hasMath) this.loadKatex();
        const marked = hasMath && this.mathMarked ? this.mathMarked : this.plainMarked;

        // Le cache évite de recréer un SafeHtml à chaque détection de changements.
        const key = `${marked === this.mathMarked ? 'm' : 'p'}:${text}`;
        const cached = this.cache.get(key);
        if (cached) return cached;

        const html = DOMPurify.sanitize(marked.parse(text, { async: false }) as string, {
            USE_PROFILES: { html: true, svg: true, mathMl: true },
            FORBID_TAGS: ['style', 'img'],
            ADD_ATTR: ['target'],
        });
        const safe = this.sanitizer.bypassSecurityTrustHtml(html);
        if (this.cache.size >= MAX_CACHE_SIZE) this.cache.clear();
        this.cache.set(key, safe);
        return safe;
    }

    private loadKatex(): void {
        if (this.katexLoading) return;
        this.katexLoading = import('katex')
            .then((module) => {
                const katex = ((module as { default?: Katex }).default ?? module) as Katex;
                this.mathMarked = this.createMarked(katex);
            })
            .catch(() => {
                // KaTeX indisponible : les formules restent affichées en texte.
            });
    }

    private createMarked(katex: Katex | null): Marked {
        const marked = new Marked({ gfm: true, breaks: true });
        marked.use({
            renderer: {
                // Pas de HTML brut dans les avis : on l'affiche comme du texte.
                html: ({ text }) => escapeHtml(text),
                // Pas d'image distante : on garde un lien vers l'image.
                image: ({ href, text }) =>
                    `<a href="${escapeHtml(href)}">${escapeHtml(text || href)}</a>`,
            },
        });
        marked.use(spoilerExtension());
        if (katex) marked.use(mathExtension(katex));
        return marked;
    }
}
