import { Component, OnDestroy, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { AppRefreshService } from '../app-refresh.service';

type PullState = 'idle' | 'pulling' | 'ready' | 'refreshing' | 'offline';

/** Distance (en px, après résistance) à atteindre pour déclencher l'actualisation. */
const PULL_THRESHOLD = 70;
const MAX_PULL = 120;
/** Le doigt parcourt plus de distance que l'indicateur : donne une sensation d'élasticité. */
const PULL_RESISTANCE = 0.5;
const OFFLINE_MESSAGE_DURATION_MS = 2500;

/**
 * « Tirer vers le bas pour actualiser », uniquement dans l'application installée (PWA).
 * Le geste n'est pris en compte que lorsque la page est tout en haut, sans fiche ouverte
 * ni menu ouvert, pour ne jamais gêner le défilement normal.
 */
@Component({
    selector: 'app-pull-to-refresh',
    standalone: true,
    templateUrl: './pull-to-refresh.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './pull-to-refresh.component.css',
})
export class PullToRefreshComponent implements OnInit, OnDestroy {
    state: PullState = 'idle';
    pull = 0;

    private listening = false;
    private tracking = false;
    private startY = 0;
    private offlineTimer?: ReturnType<typeof setTimeout>;

    constructor(private appRefresh: AppRefreshService) {}

    get label(): string {
        switch (this.state) {
     case 'ready':
         return 'Relâchez pour actualiser';
     case 'refreshing':
         return 'Actualisation…';
     case 'offline':
  return 'Vous êtes hors ligne';
     default:
  return 'Tirez pour actualiser';
        }
    }

    get progress(): number {
 if (this.state === 'refreshing' || this.state === 'offline') return 1;
        return Math.min(this.pull / PULL_THRESHOLD, 1);
    }

    ngOnInit(): void {
        if (!this.appRefresh.isStandalone()) return;

        this.listening = true;
        document.addEventListener('touchstart', this.onTouchStart, { passive: true });
        // Non passif : on doit pouvoir bloquer le défilement natif pendant le geste.
        document.addEventListener('touchmove', this.onTouchMove, { passive: false });
        document.addEventListener('touchend', this.onTouchEnd, { passive: true });
        document.addEventListener('touchcancel', this.onTouchCancel, { passive: true });
    }

    ngOnDestroy(): void {
        if (this.offlineTimer) clearTimeout(this.offlineTimer);
        if (!this.listening) return;

        document.removeEventListener('touchstart', this.onTouchStart);
        document.removeEventListener('touchmove', this.onTouchMove);
        document.removeEventListener('touchend', this.onTouchEnd);
        document.removeEventListener('touchcancel', this.onTouchCancel);
    }

    private onTouchStart = (event: TouchEvent): void => {
        this.tracking = false;
 if (this.state === 'refreshing' || this.state === 'offline') return;
        if (event.touches.length !== 1 || !this.canStartPull(event.target)) return;

        this.startY = event.touches[0].clientY;
        this.tracking = true;
    };

    private onTouchMove = (event: TouchEvent): void => {
        if (!this.tracking) return;

        const distance = event.touches[0].clientY - this.startY;
        // Doigt qui monte, deuxième doigt, ou page qui a défilé entre-temps : ce n'est pas un « tirer ».
 if (event.touches.length !== 1 || distance <= 0 || this.getScrollTop() > 0) {
     this.cancel();
     return;
        }

        this.pull = Math.min(distance * PULL_RESISTANCE, MAX_PULL);
        this.state = this.pull >= PULL_THRESHOLD ? 'ready' : 'pulling';
        if (event.cancelable) event.preventDefault();
    };

    private onTouchEnd = (): void => {
        if (!this.tracking) return;

        this.tracking = false;
        if (this.state === 'ready') {
     void this.startRefresh();
 } else {
     this.reset();
        }
    };

    private onTouchCancel = (): void => this.cancel();

    private async startRefresh(): Promise<void> {
 this.state = 'refreshing';
 this.pull = PULL_THRESHOLD;

        const result = await this.appRefresh.refresh();
        if (result === 'offline') {
     this.state = 'offline';
     this.offlineTimer = setTimeout(() => this.reset(), OFFLINE_MESSAGE_DURATION_MS);
        }
        // Sinon la page se recharge : l'indicateur reste affiché jusque-là.
    }

    private cancel(): void {
 this.tracking = false;
        this.reset();
    }

    private reset(): void {
        this.state = 'idle';
        this.pull = 0;
    }

    private canStartPull(target: EventTarget | null): boolean {
        if (this.getScrollTop() > 0) return false;
 // Une fiche (film, série, acteur) ou le menu ouvert gère son propre défilement.
 if (document.querySelector('[role="dialog"], .overlay-backdrop')) return false;
 if (!(target instanceof Element)) return false;
 if (target.closest('.burger-menu, input, textarea, select, iframe')) return false;

        // Zone défilante déjà descendue sous le doigt : le geste sert à la remonter.
 for (let element: Element | null = target; element && element !== document.body && element !== document.documentElement; element = element.parentElement) {
     if (element.scrollTop > 0) return false;
        }
        return true;
    }

    private getScrollTop(): number {
        return window.scrollY || document.documentElement.scrollTop || document.body.scrollTop || 0;
    }
}
