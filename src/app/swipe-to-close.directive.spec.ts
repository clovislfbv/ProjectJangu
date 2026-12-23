import { Component } from '@angular/core';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { AppRefreshService } from './app-refresh.service';
import { SwipeToCloseDirective } from './swipe-to-close.directive';

@Component({
    standalone: true,
    imports: [SwipeToCloseDirective],
    template: `
        <div class="backdrop">
     <div class="panel" style="height: 100px; overflow-y: auto" (appSwipeToClose)="closed = closed + 1">
         <div style="height: 1000px">Contenu</div>
     </div>
 </div>
    `,
})
class HostComponent {
    closed = 0;
}

describe('SwipeToCloseDirective', () => {
    let fixture: ComponentFixture<HostComponent>;
    let panel: HTMLElement;

    function touch(type: 'touchstart' | 'touchmove' | 'touchend', x: number, y: number): TouchEvent {
 const point = new Touch({ identifier: 1, target: panel, clientX: x, clientY: y });
 const event = new TouchEvent(type, {
     touches: type === 'touchend' ? [] : [point],
     changedTouches: [point],
     bubbles: true,
     cancelable: true,
        });
        panel.dispatchEvent(event);
 return event;
    }

    /** Geste complet depuis (20, 10) ; renvoie l'événement de mouvement. */
    function swipe(x: number, y: number): TouchEvent {
        touch('touchstart', 20, 10);
 const move = touch('touchmove', x, y);
 touch('touchend', x, y);
        tick(1000);
        return move;
    }

    function setup(standalone: boolean): void {
        TestBed.configureTestingModule({
            imports: [HostComponent],
     providers: [{ provide: AppRefreshService, useValue: { isStandalone: () => standalone } }],
        });
        fixture = TestBed.createComponent(HostComponent);
 fixture.detectChanges();
        panel = fixture.nativeElement.querySelector('.panel');
    }

    it('closes once when pulled down far enough', fakeAsync(() => {
 setup(true);
        expect(swipe(20, 200).defaultPrevented).toBeTrue();
 expect(fixture.componentInstance.closed).toBe(1);
    }));

    it('returns to its place after a short pull', fakeAsync(() => {
 setup(true);
 swipe(20, 40);
        expect(fixture.componentInstance.closed).toBe(0);
 expect(panel.style.transform).toBe('');
    }));

    it('does nothing in a normal browser tab', fakeAsync(() => {
 setup(false);
        expect(swipe(20, 200).defaultPrevented).toBeFalse();
        expect(fixture.componentInstance.closed).toBe(0);
    }));

    it('ignores the gesture when the panel is scrolled down', fakeAsync(() => {
 setup(true);
 panel.scrollTop = 50;
        expect(swipe(20, 200).defaultPrevented).toBeFalse();
        expect(fixture.componentInstance.closed).toBe(0);
    }));

    it('ignores horizontal swipes', fakeAsync(() => {
        setup(true);
        expect(swipe(300, 100).defaultPrevented).toBeFalse();
        expect(fixture.componentInstance.closed).toBe(0);
    }));
});
