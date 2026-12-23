import { AfterViewInit, Directive, ElementRef, EventEmitter, NgZone, OnDestroy, Output, inject } from '@angular/core';
import { AppRefreshService } from './app-refresh.service';

/** Distance (en px) à partir de laquelle relâcher ferme le panneau. */
const CLOSE_DISTANCE = 120;
/** Un geste rapide ferme le panneau sur une distance plus courte. */
const FLICK_MIN_DISTANCE = 50;
const FLICK_MIN_SPEED = 0.6; // px par ms
const ANIMATION_MS = 220;
/** Opacité du fond sombre définie dans overlay.shared.css. */
const BACKDROP_OPACITY = 0.78;

/**
 * « Tirer vers le bas pour fermer » un panneau, uniquement dans l'application installée (PWA).
 * Le geste ne démarre que si le panneau est défilé tout en haut, pour ne pas gêner la lecture.
 *
 * Usage : <div (appSwipeToClose)="fermer()">…</div>, enfant direct de `.overlay-backdrop`.
 */
@Directive({
    selector: '[appSwipeToClose]',
    standalone: true,
})
export class SwipeToCloseDirective implements AfterViewInit, OnDestroy {
    @Output() appSwipeToClose = new EventEmitter<void>();

    private readonly panel = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly zone = inject(NgZone);
    private readonly appRefresh = inject(AppRefreshService);

    private listening = false;
    private tracking = false;
    private dragging = false;
    private closing = false;
    private startX = 0;
    private startY = 0;
    private startTime = 0;
    private distance = 0;
    private timer?: ReturnType<typeof setTimeout>;

    ngAfterViewInit(): void {
 if (!this.appRefresh.isStandalone()) return;

 this.listening = true;
        // Hors zone : inutile de relancer la détection de changements à chaque mouvement du doigt.
 this.zone.runOutsideAngular(() => {
     this.panel.addEventListener('touchstart', this.onTouchStart, { passive: true });
     // Non passif : on doit pouvoir bloquer le défilement natif pendant le geste.
     this.panel.addEventListener('touchmove', this.onTouchMove, { passive: false });
            this.panel.addEventListener('touchend', this.onTouchEnd, { passive: true });
     this.panel.addEventListener('touchcancel', this.onTouchCancel, { passive: true });
        });
    }

    ngOnDestroy(): void {
        clearTimeout(this.timer);
        if (!this.listening) return;

        this.panel.removeEventListener('touchstart', this.onTouchStart);
 this.panel.removeEventListener('touchmove', this.onTouchMove);
        this.panel.removeEventListener('touchend', this.onTouchEnd);
        this.panel.removeEventListener('touchcancel', this.onTouchCancel);
    }

    private onTouchStart = (event: TouchEvent): void => {
 if (this.closing) return;
 if (event.touches.length !== 1 || !this.canStart(event.target)) {
     this.cancel();
     return;
        }

        this.tracking = true;
 this.dragging = false;
        this.distance = 0;
        this.startX = event.touches[0].clientX;
        this.startY = event.touches[0].clientY;
        this.startTime = event.timeStamp;
    };

    private onTouchMove = (event: TouchEvent): void => {
        if (!this.tracking) return;

 const deltaX = event.touches[0].clientX - this.startX;
 const deltaY = event.touches[0].clientY - this.startY;

        if (!this.dragging) {
     if (deltaX === 0 && deltaY === 0) return;
     // Défilement vers le bas de la fiche, rangée horizontale, ou défilement natif déjà lancé.
     // La décision se prend dès le premier mouvement : ensuite, iOS ne permet plus de le bloquer.
     if (deltaY <= Math.abs(deltaX) || !event.cancelable) {
         this.tracking = false;
         return;
     }
     this.dragging = true;
 }

 if (event.cancelable) event.preventDefault();
        this.distance = Math.max(0, deltaY);
        this.render(this.distance, false);
    };

    private onTouchEnd = (event: TouchEvent): void => {
        if (!this.tracking) return;

        const speed = this.distance / Math.max(event.timeStamp - this.startTime, 1);
 const isFlick = this.distance >= FLICK_MIN_DISTANCE && speed >= FLICK_MIN_SPEED;
 if (this.dragging && (this.distance >= CLOSE_DISTANCE || isFlick)) {
     this.animateClose();
 } else {
     this.cancel();
        }
    };

    private onTouchCancel = (): void => {
        if (!this.closing) this.cancel();
    };

    private canStart(target: EventTarget | null): boolean {
 if (!(target instanceof Element) || target.closest('input, textarea, select')) return false;

        // Panneau, ou zone défilante à l'intérieur, déjà descendu : le geste sert à remonter.
        for (let element: Element | null = target; element; element = element.parentElement) {
            if (element.scrollTop > 0) return false;
     if (element === this.panel) break;
        }
        return true;
    }

    /** Le panneau revient à sa place. */
    private cancel(): void {
        const wasDragging = this.dragging;
        this.tracking = false;
 this.dragging = false;
        this.distance = 0;
        if (wasDragging) this.render(0, true);
    }

    private animateClose(): void {
 this.tracking = false;
        this.dragging = false;
 this.closing = true;
        this.render(window.innerHeight, true);

        this.timer = setTimeout(() => {
     this.zone.run(() => this.appSwipeToClose.emit());
     // Si le panneau est réutilisé au lieu d'être détruit, il ne doit pas rester hors écran.
     this.timer = setTimeout(() => {
         this.closing = false;
  this.render(0, false);
     }, ANIMATION_MS * 2);
        }, ANIMATION_MS);
    }

    private render(offset: number, animated: boolean): void {
        const backdrop = this.panel.parentElement;
        // Reste désactivée ensuite : la rétablir rejouerait l'animation d'ouverture.
        this.panel.style.animation = 'none';
        this.panel.style.transition = animated ? `transform ${ANIMATION_MS}ms ease-out` : 'none';
        this.panel.style.transform = offset > 0 ? `translateY(${offset}px)` : '';

        if (!backdrop) return;
 const progress = Math.min(offset / window.innerHeight, 1);
        backdrop.style.transition = animated ? `background-color ${ANIMATION_MS}ms ease-out` : 'none';
        backdrop.style.backgroundColor = offset > 0 ? `rgba(0, 0, 0, ${BACKDROP_OPACITY * (1 - progress)})` : '';
    }
}
