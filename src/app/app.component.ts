import { AfterViewInit, Component, ElementRef, HostListener, NgZone, OnDestroy, ViewChild } from '@angular/core';
import { ActivatedRoute, ParamMap, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { MovieListComponent } from './movie-list/movie-list.component';
import { SearchBarComponent } from './search-bar/search-bar.component';
import { ENHANCED_EXPERIENCE_STORAGE_KEY, hasEnhancedExperienceEnabled } from './user-preferences';
import { FeedbackComponent } from './feedback/feedback.component';
import { FavoritesComponent } from './favorites/favorites.component';
import { PullToRefreshComponent } from './pull-to-refresh/pull-to-refresh.component';
import { MovixUrlService } from './movix-url';
import { WebflixUrlService } from './webflix-url';

@Component({
    selector: 'app-root',
    standalone: true,
    imports: [MovieListComponent, SearchBarComponent, FeedbackComponent, FavoritesComponent, PullToRefreshComponent],
    templateUrl: './app.component.html',
    styleUrls: ['./app.component.css'],
})
export class AppComponent implements AfterViewInit, OnDestroy {
    title = 'ProjectJangu';
    isMenuOpen = false;
    activeMediaType: 'movie' | 'tv' = 'movie';
    areHiddenLinksUnlocked = hasEnhancedExperienceEnabled();
    activeView: 'catalog' | 'feedback' | 'favorites' = 'catalog';

    @ViewChild('appHeader') private appHeader?: ElementRef<HTMLElement>;
    private headerObserver?: ResizeObserver;
    private readonly viewSubscription: Subscription;
    private overlayOpen = false;
    private viewWhenOverlayOpened: 'catalog' | 'feedback' | 'favorites' = 'catalog';
    private scrollBeforeOverlay = 0;
    private readonly scrollPositions: Partial<Record<'catalog' | 'feedback' | 'favorites', number>> = {};

    constructor(
        private elementRef: ElementRef<HTMLElement>,
 private route: ActivatedRoute,
        private router: Router,
 zone: NgZone,
        movixUrl: MovixUrlService,
        webflixUrl: WebflixUrlService,
    ) {
        // La page « Mes favoris » vit dans l'URL (`?view=favorites`), comme les fiches : le bouton
 // retour, la fermeture d'une fiche et l'actualisation de la page (pull to refresh)
        // retombent ainsi toujours sur les favoris.

        // Mémorise la position de défilement hors de la zone Angular : pas de détection de
        // changements à chaque évènement de défilement.
        zone.runOutsideAngular(() => window.addEventListener('scroll', this.rememberScroll, { passive: true }));

        this.viewSubscription = this.route.queryParamMap.subscribe((params) => {
     this.trackOverlay(params);
     if (params.get('view') === 'favorites') {
         this.switchView('favorites');
     } else if (this.activeView === 'favorites') {
  this.switchView('catalog');
     }
        });

        movixUrl.checkOfficialUrl();
        webflixUrl.checkOfficialUrl();
    }

    /**
     * L'en-tête est fixe : sa hauteur change (filtres ouverts, page « avis » sans recherche,
     * encoche en PWA). On la mesure et on la publie dans `--header-height`, que le CSS utilise
     * pour décaler le contenu. Les valeurs en pixels du CSS ne servent plus que de secours.
     */
    ngAfterViewInit(): void {
        const header = this.appHeader?.nativeElement;
        if (!header || typeof ResizeObserver === 'undefined') return;

        const publishHeight = () =>
     this.elementRef.nativeElement.style.setProperty('--header-height', `${Math.ceil(header.getBoundingClientRect().height)}px`);
        publishHeight();
        this.headerObserver = new ResizeObserver(publishHeight);
        // « border-box » : suit aussi les changements de marges intérieures de l'en-tête
 // (changement de breakpoint, rotation), pas seulement ceux de son contenu.
        this.headerObserver.observe(header, { box: 'border-box' });
 // La police du titre peut modifier la hauteur après le premier affichage.
 document.fonts?.ready.then(publishHeight);
    }

    ngOnDestroy(): void {
        this.headerObserver?.disconnect();
        this.viewSubscription.unsubscribe();
        window.removeEventListener('scroll', this.rememberScroll);
    }

    toggleMenu(): void {
        this.isMenuOpen = !this.isMenuOpen;
    }

    closeMenu(): void {
        this.isMenuOpen = false;
    }

    @HostListener('document:pointerdown', ['$event'])
    closeMenuWhenClickingOutside(event: PointerEvent): void {
        if (!this.isMenuOpen) return;
        const target = event.target;
        if (!(target instanceof Node)) return;

        const clickedBurgerButton = this.elementRef.nativeElement.querySelector('.burger-button')?.contains(target);
        const clickedMenu = this.elementRef.nativeElement.querySelector('.burger-menu')?.contains(target);
        if (!clickedBurgerButton && !clickedMenu) this.closeMenu();
    }

    @HostListener('document:keydown.escape')
    closeMenuWithEscape(): void {
        this.closeMenu();
    }

    @HostListener('window:resize')
    @HostListener('window:orientationchange')
    closeMenuWhenViewportChanges(): void {
        this.closeMenu();
    }

    selectMediaType(type: 'movie' | 'tv'): void {
        this.activeMediaType = type;
        this.setView('catalog');
    }

    showFeedback(): void {
        this.setView('feedback');
        this.closeMenu();
    }

    showFavorites(): void {
 this.setView('favorites');
        this.closeMenu();
    }

    showCatalog(): void {
        this.setView('catalog');
    }

    /**
     * Change de page et garde l'URL cohérente : `view=favorites` pour les favoris, rien pour les
     * autres pages. Sans cela, ce paramètre resterait dans l'URL (via `queryParamsHandling: 'merge'`)
     * et ramènerait aux favoris à la prochaine navigation.
     */
    private setView(view: 'catalog' | 'feedback' | 'favorites'): void {
        this.switchView(view);

        const urlView = view === 'favorites' ? 'favorites' : null;
 if (this.route.snapshot.queryParamMap.get('view') === urlView) return;

        // Les fiches ouvertes appartiennent à la page quittée : on les ferme avec elle.
        const queryParams: Record<string, string | null> = { view: urlView };
 if (urlView) Object.assign(queryParams, { movie: null, tv: null, actor: null, season: null });
        void this.router.navigate([], {
     relativeTo: this.route,
     queryParams,
     queryParamsHandling: 'merge',
        });
    }

    private rememberScroll = (): void => {
        // Pendant qu'une fiche est ouverte (ou qu'un saut de page vient de se produire), on garde
        // la dernière position connue de la page du dessous.
        if (this.overlayOpen || document.body.classList.contains('no-scroll') || document.querySelector('[role="dialog"]')) return;
 this.scrollBeforeOverlay = this.getScrollTop();
    };

    /**
     * Les fiches (film, série, acteur) sont ouvertes par l'URL. À leur fermeture (bouton retour du
     * navigateur ou croix), si la page est remontée en haut au lieu de rester où elle était, on
     * rétablit la position d'avant l'ouverture.
     */
    private trackOverlay(params: ParamMap): void {
        const isOpen = ['movie', 'tv', 'actor'].some((key) => params.has(key));
        const wasOpen = this.overlayOpen;
 this.overlayOpen = isOpen;

        if (isOpen && !wasOpen) {
     this.viewWhenOverlayOpened = this.activeView;
        } else if (wasOpen && !isOpen) {
     const target = this.scrollBeforeOverlay;
     const view = this.viewWhenOverlayOpened;
            // Après l'affichage de la page : la fiche est retirée pendant la détection de changements.
            setTimeout(() => {
  if (this.activeView === view && this.getScrollTop() < target - 2) this.setScrollTop(target);
     });
 }
    }

    /**
     * Affiche une autre page en conservant la position de défilement de chacune. Une page masquée
     * (`display: none`) fait retomber le défilement à 0 : sans cela, revenir au catalogue depuis les
     * favoris ou les avis ramenait tout en haut de la liste.
     */
    private switchView(view: 'catalog' | 'feedback' | 'favorites'): void {
 if (this.activeView === view) return;

 this.scrollPositions[this.activeView] = this.getScrollTop();
 this.activeView = view;
        const target = this.scrollPositions[view] ?? 0;
 // On attend que la nouvelle page soit affichée avant de rétablir la position.
        setTimeout(() => this.setScrollTop(target));
    }

    // Selon la mise en page, le défilement porte sur la fenêtre, <html> ou <body> : on gère les trois.
    private getScrollTop(): number {
 return window.scrollY || document.documentElement.scrollTop || document.body.scrollTop || 0;
    }

    private setScrollTop(top: number): void {
        const options = { top, left: 0, behavior: 'instant' } as ScrollToOptions;
        window.scrollTo(options);
        document.documentElement.scrollTo?.(options);
        document.body.scrollTo?.(options);
    }

    handleFeedbackSubmission(unlockHiddenLinks: boolean): void {
        if (!unlockHiddenLinks) return;

        localStorage.setItem(ENHANCED_EXPERIENCE_STORAGE_KEY, 'true');
        this.areHiddenLinksUnlocked = true;
    }
}
