import { AfterViewInit, Directive, ElementRef, EventEmitter, HostListener, Input, OnDestroy, Output, inject } from '@angular/core';

const FOCUSABLE_SELECTOR = [
    'a[href]',
    'button:not([disabled])',
    'input:not([disabled]):not([type="hidden"])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    'iframe',
    '[tabindex]:not([tabindex="-1"])',
].join(',');

/**
 * Pile des boîtes de dialogue ouvertes. Seule la dernière (celle du dessus)
 * réagit à Échap et à Tab : par exemple, une saison ouverte au-dessus d'une série.
 */
const openDialogs: DialogA11yDirective[] = [];

/**
 * Rend un panneau accessible comme une boîte de dialogue modale :
 * - role="dialog", aria-modal et aria-label (valeur de l'input `appDialog`) ;
 * - le focus entre dans le dialogue à l'ouverture ;
 * - Tab / Maj+Tab restent à l'intérieur (piège à focus) ;
 * - Échap émet `dialogClose` ;
 * - à la fermeture, le focus retourne sur l'élément qui avait ouvert le dialogue.
 *
 * Usage : <div [appDialog]="titre" (dialogClose)="fermer()">…</div>
 */
@Directive({
    selector: '[appDialog]',
    standalone: true,
    host: {
        role: 'dialog',
        'aria-modal': 'true',
        tabindex: '-1',
        '[attr.aria-label]': 'label || null',
    },
})
export class DialogA11yDirective implements AfterViewInit, OnDestroy {
    @Input({ alias: 'appDialog' }) label = '';
    @Output() dialogClose = new EventEmitter<void>();

    readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    constructor() {
 openDialogs.push(this);
    }

    ngAfterViewInit(): void {
        this.element.focus({ preventScroll: true });
    }

    ngOnDestroy(): void {
        const index = openDialogs.indexOf(this);
        if (index >= 0) openDialogs.splice(index, 1);

        // Ne rend le focus que si aucun autre dialogue ne l'a repris entre-temps.
        const top = openDialogs[openDialogs.length - 1];
        const opener = this.opener;
 if (opener && opener !== document.body && opener.isConnected && (!top || top.element.contains(opener))) {
     opener.focus({ preventScroll: true });
 }
    }

    @HostListener('document:keydown', ['$event'])
    onDocumentKeydown(event: KeyboardEvent): void {
        if (openDialogs[openDialogs.length - 1] !== this || event.defaultPrevented) return;

        if (event.key === 'Escape') {
     event.preventDefault();
     this.dialogClose.emit();
     return;
        }
 if (event.key === 'Tab') {
            this.trapFocus(event);
        }
    }

    private focusableElements(): HTMLElement[] {
        return Array.from(this.element.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))
     .filter(element => element.getClientRects().length > 0);
    }

    private trapFocus(event: KeyboardEvent): void {
        const items = this.focusableElements();
        if (!items.length) {
     event.preventDefault();
     this.element.focus();
     return;
        }

        const first = items[0];
        const last = items[items.length - 1];
 const active = document.activeElement;
 const insideDialog = !!active && this.element.contains(active);

        if (event.shiftKey) {
     if (!insideDialog || active === first || active === this.element) {
         event.preventDefault();
         last.focus();
     }
 } else if (!insideDialog || active === last) {
     event.preventDefault();
     first.focus();
        }
    }
}
