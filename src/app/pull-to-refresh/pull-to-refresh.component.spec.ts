import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AppRefreshService, RefreshResult } from '../app-refresh.service';
import { PullToRefreshComponent } from './pull-to-refresh.component';

describe('PullToRefreshComponent', () => {
    let fixture: ComponentFixture<PullToRefreshComponent>;
    let refresh: jasmine.Spy<() => Promise<RefreshResult>>;

    /** Simule un événement tactile à la hauteur `y` de l'écran. */
    function touch(type: 'touchstart' | 'touchmove' | 'touchend', y: number, target: EventTarget = document.body): TouchEvent {
        const point = new Touch({ identifier: 1, target: target as Element, clientX: 20, clientY: y });
        const event = new TouchEvent(type, {
     touches: type === 'touchend' ? [] : [point],
     changedTouches: [point],
     bubbles: true,
     cancelable: true,
 });
        target.dispatchEvent(event);
        return event;
    }

    /** Doigt posé à 10 px et déplacé jusqu'à `endY` (la distance est divisée par 2 par la résistance). */
    function pullTo(endY: number): TouchEvent {
        touch('touchstart', 10);
 return touch('touchmove', endY);
    }

    async function setup(standalone: boolean): Promise<void> {
        refresh = jasmine.createSpy('refresh').and.resolveTo('reloading');
        await TestBed.configureTestingModule({
            imports: [PullToRefreshComponent],
     providers: [{ provide: AppRefreshService, useValue: { isStandalone: () => standalone, refresh } }],
        }).compileComponents();

        fixture = TestBed.createComponent(PullToRefreshComponent);
 fixture.detectChanges();
    }

    const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';

    it('does nothing in a normal browser tab', async () => {
 await setup(false);

        pullTo(200);
        touch('touchend', 200);
        fixture.detectChanges();

        expect(refresh).not.toHaveBeenCalled();
        expect(fixture.nativeElement.querySelector('.ptr')).toBeNull();
    });

    it('invites the user to pull, then to release past the threshold', async () => {
        await setup(true);

 pullTo(60);
 fixture.detectChanges();
        expect(text()).toContain('Tirez pour actualiser');

        touch('touchmove', 200);
        fixture.detectChanges();
        expect(text()).toContain('Relâchez pour actualiser');
    });

    it('blocks the native scroll while pulling', async () => {
 await setup(true);

        expect(pullTo(100).defaultPrevented).toBeTrue();
    });

    it('refreshes the app when the pull is released past the threshold', async () => {
        await setup(true);

 pullTo(200);
        touch('touchend', 200);
 fixture.detectChanges();

 expect(refresh).toHaveBeenCalledTimes(1);
        expect(text()).toContain('Actualisation');
    });

    it('cancels a short pull without refreshing', async () => {
        await setup(true);

 pullTo(60);
 touch('touchend', 60);
        fixture.detectChanges();

        expect(refresh).not.toHaveBeenCalled();
        expect(fixture.nativeElement.querySelector('.ptr')).toBeNull();
    });

    it('ignores a finger moving up', async () => {
 await setup(true);

        touch('touchstart', 300);
        const move = touch('touchmove', 200);
 touch('touchend', 200);

 expect(move.defaultPrevented).toBeFalse();
        expect(refresh).not.toHaveBeenCalled();
    });

    it('is disabled when the page is not at the top', async () => {
 await setup(true);
 spyOnProperty(window, 'scrollY', 'get').and.returnValue(120);

        pullTo(250);
        touch('touchend', 250);

        expect(refresh).not.toHaveBeenCalled();
    });

    it('is disabled while a detail overlay is open', async () => {
        await setup(true);
        const overlay = document.createElement('div');
        overlay.className = 'overlay-backdrop';
        document.body.appendChild(overlay);

        try {
     pullTo(250);
     touch('touchend', 250);
     expect(refresh).not.toHaveBeenCalled();
        } finally {
            overlay.remove();
        }
    });

    it('tells the user when the device is offline', async () => {
        await setup(true);
        refresh.and.resolveTo('offline');

        pullTo(200);
 touch('touchend', 200);
        await fixture.whenStable();
 fixture.detectChanges();

 expect(text()).toContain('Vous êtes hors ligne');
    });

    it('stops listening once destroyed', async () => {
 await setup(true);
 fixture.destroy();

        pullTo(200);
        touch('touchend', 200);

        expect(refresh).not.toHaveBeenCalled();
    });
});
