import { TestBed } from '@angular/core/testing';
import { Location } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { AppComponent } from './app.component';

describe('AppComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it(`should have the 'ProjectJangu' title`, () => {
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    expect(app.title).toEqual('ProjectJangu');
  });

  it('should render title', () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('h1')?.textContent).toContain('Movie browser');
  });

  it('should open the burger menu', () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const button = fixture.nativeElement.querySelector('.burger-button') as HTMLButtonElement;

    button.click();
    fixture.detectChanges();

    expect(fixture.componentInstance.isMenuOpen).toBeTrue();
    expect(fixture.nativeElement.querySelector('.burger-menu')?.classList).toContain('open');
  });

  it('should close the burger menu when clicking outside the header', () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.burger-button') as HTMLButtonElement).click();

    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    fixture.detectChanges();

    expect(fixture.componentInstance.isMenuOpen).toBeFalse();
  });

  it('should keep the burger menu open when interacting inside the menu', () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.burger-button') as HTMLButtonElement).click();

    (fixture.nativeElement.querySelector('.burger-menu') as HTMLElement)
      .dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));

    expect(fixture.componentInstance.isMenuOpen).toBeTrue();
  });

  it('should close the burger menu when interacting elsewhere in the header', () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.burger-button') as HTMLButtonElement).click();

    (fixture.nativeElement.querySelector('h1') as HTMLElement)
      .dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));

    expect(fixture.componentInstance.isMenuOpen).toBeFalse();
  });

  it('should close the burger menu on Escape or viewport change', () => {
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    fixture.detectChanges();
    app.isMenuOpen = true;

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(app.isMenuOpen).toBeFalse();

    app.isMenuOpen = true;
    window.dispatchEvent(new Event('resize'));
    expect(app.isMenuOpen).toBeFalse();

    app.isMenuOpen = true;
    window.dispatchEvent(new Event('orientationchange'));
    expect(app.isMenuOpen).toBeFalse();
  });

  it('should place upcoming movies before popular TV shows in the burger menu', () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const titles = Array.from(
      fixture.nativeElement.querySelectorAll('.burger-menu .menu-section-title') as NodeListOf<HTMLElement>,
    ).map(title => title.textContent?.trim());
    const labels = Array.from(
      fixture.nativeElement.querySelectorAll('.burger-menu .menu-item-label') as NodeListOf<HTMLElement>,
    ).map(label => label.textContent?.trim());

    expect(titles).toEqual(['Films', 'Séries', 'Mon espace']);
    expect(labels.indexOf('Bientôt au cinéma')).toBeGreaterThan(-1);
    expect(labels.indexOf('Bientôt au cinéma')).toBeLessThan(labels.indexOf('Nouveaux épisodes'));
  });

  it('should highlight the page shown and keep the catalog entry after leaving favorites', () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const app = fixture.componentInstance;
    const activeLabel = () =>
      (fixture.nativeElement.querySelector('.menu-item.active .menu-item-label') as HTMLElement | null)?.textContent?.trim();

    expect(activeLabel()).toBe("À l'affiche");

    app.selectMenuItem('recent-episodes-tv');
    fixture.detectChanges();
    expect(activeLabel()).toBe('Nouveaux épisodes');
    expect(app.activeMediaType).toBe('tv');

    app.selectMenuItem('favorites');
    fixture.detectChanges();
    expect(activeLabel()).toBe('Mes favoris');
    expect(fixture.nativeElement.querySelectorAll('.burger-menu [aria-current="page"]').length).toBe(1);
    expect(fixture.nativeElement.querySelectorAll('.desktop-nav [aria-current="page"]').length).toBe(1);
  });

  it('should open a desktop dropdown, close it after choosing an entry and highlight its section', () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const nav = fixture.nativeElement.querySelector('.desktop-nav') as HTMLElement;
    const trigger = nav.querySelector('#nav-trigger-tv') as HTMLButtonElement;
    const dropdown = nav.querySelector('#nav-dropdown-tv') as HTMLElement;

    expect(dropdown.hidden).toBeTrue();
    trigger.click();
    fixture.detectChanges();
    expect(dropdown.hidden).toBeFalse();
    expect(trigger.getAttribute('aria-expanded')).toBe('true');

    const entry = Array.from(dropdown.querySelectorAll('button')).find(button =>
      button.textContent?.includes('Épisodes à venir'),
    ) as HTMLButtonElement;
    entry.click();
    fixture.detectChanges();

    expect(dropdown.hidden).toBeTrue();
    expect(fixture.componentInstance.activeMediaType).toBe('tv');
    expect(trigger.classList).toContain('active');
    expect((nav.querySelector('#nav-trigger-movies') as HTMLElement).classList).not.toContain('active');
  });

  it('should close the desktop dropdown on Escape, outside click, and give focus back to its button', () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const app = fixture.componentInstance;
    const trigger = fixture.nativeElement.querySelector('#nav-trigger-movies') as HTMLButtonElement;

    trigger.click();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(app.openNavSection).toBeNull();
    expect(document.activeElement).toBe(trigger);

    trigger.click();
    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    expect(app.openNavSection).toBeNull();
  });

  it('should show the favorites page from the burger menu', () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const menuButtons = Array.from(
      fixture.nativeElement.querySelectorAll('.burger-menu button') as NodeListOf<HTMLButtonElement>,
    );
    const favoritesButton = menuButtons.find(button => button.textContent?.includes('Mes favoris'));

    favoritesButton?.click();
    fixture.detectChanges();

    expect(favoritesButton).toBeDefined();
    expect(fixture.componentInstance.activeView).toBe('favorites');
    expect(fixture.nativeElement.querySelector('app-favorites')).not.toBeNull();
  });

  it('should put the favorites page in the URL and stay on it while a favorite is open', async () => {
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    const router = TestBed.inject(Router);
    fixture.detectChanges();

    app.showFavorites();
    await fixture.whenStable();
    expect(router.url).toContain('view=favorites');
    expect(app.activeView).toBe('favorites');

    // Ouverture d'une fiche depuis les favoris : la page des favoris reste dessous.
    await router.navigate([], { queryParams: { movie: 550 }, queryParamsHandling: 'merge' });
    expect(router.url).toContain('view=favorites');
    expect(app.activeView).toBe('favorites');

    // Retour arrière (ou fermeture de la fiche) : on retombe sur les favoris.
    await router.navigate([], { queryParams: { movie: null }, queryParamsHandling: 'merge' });
    expect(app.activeView).toBe('favorites');
  });

  it('should show the favorites page when the URL asks for it (page reload)', async () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();

    await TestBed.inject(Router).navigate([], { queryParams: { view: 'favorites' } });
    fixture.detectChanges();

    expect(fixture.componentInstance.activeView).toBe('favorites');
    expect(fixture.nativeElement.querySelector('app-favorites')).not.toBeNull();
  });

  it('should remove the favorites page from the URL when leaving it', async () => {
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    const router = TestBed.inject(Router);
    fixture.detectChanges();
    await router.navigate([], { queryParams: { view: 'favorites' } });

    app.selectMediaType('tv');
    await fixture.whenStable();

    expect(app.activeView).toBe('catalog');
    expect(router.url).not.toContain('view=');
  });

  it('should go back to the catalog when showCatalog is called', () => {
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    app.showFavorites();

    app.showCatalog();

    expect(app.activeView).toBe('catalog');
  });

  it('should keep the feedback view open and unlock hidden links for the special feedback', () => {
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    spyOn(localStorage, 'setItem');
    app.showFeedback();

    app.handleFeedbackSubmission(true);

    expect(localStorage.setItem).toHaveBeenCalledWith('projectJanguHiddenLinksUnlocked', 'true');
    expect(app.areHiddenLinksUnlocked).toBeTrue();
    expect(app.activeView).toBe('feedback');
  });

  describe('list shown after a page reload', () => {
    const shownList = (app: AppComponent) => (app as any).movieList.currentView;

    it('should put the chosen list in the URL, except the default one', async () => {
      const fixture = TestBed.createComponent(AppComponent);
      const router = TestBed.inject(Router);
      fixture.detectChanges();

      fixture.componentInstance.selectMenuItem('popular-tv');
      await fixture.whenStable();
      expect(router.url).toContain('list=popular-tv');

      fixture.componentInstance.selectMenuItem('now-playing');
      await fixture.whenStable();
      expect(router.url).not.toContain('list=');
    });

    it('should open the list of the URL directly', async () => {
      TestBed.inject(Location).go('/?list=on-the-air-tv');
      const fixture = TestBed.createComponent(AppComponent);
      fixture.detectChanges();
      TestBed.inject(Router).initialNavigation();
      await fixture.whenStable();

      expect(shownList(fixture.componentInstance)).toBe('on-the-air-tv');
      expect(fixture.componentInstance.activeMediaType).toBe('tv');
      expect(fixture.componentInstance.activeMenuItem).toBe('on-the-air-tv');
    });

    it('should fall back to the default list when the URL is unknown', () => {
      TestBed.inject(Location).go('/?list=toString');
      const fixture = TestBed.createComponent(AppComponent);
      fixture.detectChanges();

      expect(shownList(fixture.componentInstance)).toBe('now-playing');
    });

    it('should follow the URL on browser back', async () => {
      const fixture = TestBed.createComponent(AppComponent);
      const router = TestBed.inject(Router);
      fixture.detectChanges();
      fixture.componentInstance.selectMenuItem('popular-movies');
      await fixture.whenStable();
      expect(shownList(fixture.componentInstance)).toBe('popular');

      await router.navigate([], { queryParams: { list: null }, queryParamsHandling: 'merge' });

      expect(shownList(fixture.componentInstance)).toBe('now-playing');
      expect(fixture.componentInstance.activeMenuItem).toBe('now-playing');
    });
  });

  describe('scroll position', () => {
    let spacer: HTMLElement;
    const scrollTop = () => window.scrollY || document.documentElement.scrollTop || document.body.scrollTop;
    const nextTask = () => new Promise(resolve => setTimeout(resolve, 50));

    async function scrollDown(): Promise<void> {
      // « instant » : le CSS du site anime sinon le défilement, et la position serait lue trop tôt.
      const options: ScrollToOptions = { top: 500, behavior: 'instant' };
      window.scrollTo(options);
      if (!scrollTop()) document.body.scrollTo(options);
      await nextTask();
      expect(scrollTop()).toBe(500);
    }

    beforeEach(() => {
      spacer = document.createElement('div');
      spacer.style.height = '5000px';
      document.body.appendChild(spacer);
    });

    afterEach(() => {
      spacer.remove();
      document.body.classList.remove('no-scroll');
      window.scrollTo({ top: 0, behavior: 'instant' });
      document.body.scrollTo({ top: 0, behavior: 'instant' });
    });

    it('should go to the top when switching from a movie list to a TV list', async () => {
      const fixture = TestBed.createComponent(AppComponent);
      fixture.detectChanges();
      await scrollDown();

      fixture.componentInstance.selectMenuItem('popular-tv');
      fixture.detectChanges();
      await nextTask();

      expect(scrollTop()).toBe(0);
    });

    it('should go to the top when opening the favorites and coming back through the menu', async () => {
      const fixture = TestBed.createComponent(AppComponent);
      fixture.detectChanges();
      await scrollDown();

      fixture.componentInstance.selectMenuItem('favorites');
      fixture.detectChanges();
      await nextTask();
      expect(scrollTop()).toBe(0);

      await scrollDown();
      fixture.componentInstance.selectMenuItem('popular-movies');
      fixture.detectChanges();
      await nextTask();
      expect(scrollTop()).toBe(0);
    });

    it('should keep the position when a detail overlay is closed', async () => {
      const fixture = TestBed.createComponent(AppComponent);
      const router = TestBed.inject(Router);
      fixture.detectChanges();
      await scrollDown();

      await router.navigate([], { queryParams: { movie: 550 }, queryParamsHandling: 'merge' });
      fixture.detectChanges();
      await router.navigate([], { queryParams: { movie: null }, queryParamsHandling: 'merge' });
      fixture.detectChanges();
      await nextTask();

      expect(scrollTop()).toBe(500);
    });
  });
});
