import { TestBed } from '@angular/core/testing';
import { SwUpdate } from '@angular/service-worker';
import { AppRefreshService } from './app-refresh.service';

describe('AppRefreshService', () => {
    interface FakeSwUpdate {
        isEnabled: boolean;
        checkForUpdate: jasmine.Spy;
 activateUpdate: jasmine.Spy;
    }

    function createService(swUpdate?: FakeSwUpdate): AppRefreshService {
        TestBed.configureTestingModule({
     providers: swUpdate ? [{ provide: SwUpdate, useValue: swUpdate }] : [],
        });
        const service = TestBed.inject(AppRefreshService);
 spyOn(service, 'reload');
 return service;
    }

    function fakeSwUpdate(hasUpdate: boolean | Error, isEnabled = true): FakeSwUpdate {
        return {
     isEnabled,
     checkForUpdate: hasUpdate instanceof Error
         ? jasmine.createSpy('checkForUpdate').and.rejectWith(hasUpdate)
  : jasmine.createSpy('checkForUpdate').and.resolveTo(hasUpdate),
     activateUpdate: jasmine.createSpy('activateUpdate').and.resolveTo(true),
 };
    }

    it('detects the installed app with the display-mode media query', () => {
        const service = createService();
        spyOn(window, 'matchMedia').and.returnValue({ matches: true } as MediaQueryList);

        expect(service.isStandalone()).toBeTrue();
    });

    it('does not consider a normal browser tab as an installed app', () => {
        const service = createService();
        spyOn(window, 'matchMedia').and.returnValue({ matches: false } as MediaQueryList);

 expect(service.isStandalone()).toBeFalse();
    });

    it('activates a new version before reloading', async () => {
        const sw = fakeSwUpdate(true);
        const service = createService(sw);

 expect(await service.refresh()).toBe('reloading');

        expect(sw.activateUpdate).toHaveBeenCalledTimes(1);
        expect(service.reload).toHaveBeenCalledTimes(1);
    });

    it('reloads without activating anything when the app is up to date', async () => {
 const sw = fakeSwUpdate(false);
        const service = createService(sw);

        await service.refresh();

        expect(sw.activateUpdate).not.toHaveBeenCalled();
 expect(service.reload).toHaveBeenCalledTimes(1);
    });

    it('still reloads when the update check fails', async () => {
        const service = createService(fakeSwUpdate(new Error('network')));

        expect(await service.refresh()).toBe('reloading');

        expect(service.reload).toHaveBeenCalledTimes(1);
    });

    it('does not use the service worker when it is disabled', async () => {
        const sw = fakeSwUpdate(true, false);
 const service = createService(sw);

        await service.refresh();

        expect(sw.checkForUpdate).not.toHaveBeenCalled();
 expect(service.reload).toHaveBeenCalledTimes(1);
    });

    it('does nothing while offline', async () => {
        const sw = fakeSwUpdate(true);
 const service = createService(sw);
        spyOnProperty(navigator, 'onLine', 'get').and.returnValue(false);

        expect(await service.refresh()).toBe('offline');

 expect(sw.checkForUpdate).not.toHaveBeenCalled();
        expect(service.reload).not.toHaveBeenCalled();
    });
});
