import { AfterViewInit, Component, ElementRef, HostListener, OnDestroy, ViewChild } from '@angular/core';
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

    constructor(
        private elementRef: ElementRef<HTMLElement>,
        movixUrl: MovixUrlService,
        webflixUrl: WebflixUrlService,
    ) {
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
        this.activeView = 'catalog';
    }

    showFeedback(): void {
        this.activeView = 'feedback';
        this.closeMenu();
    }

    showFavorites(): void {
 this.activeView = 'favorites';
        this.closeMenu();
    }

    showCatalog(): void {
        this.activeView = 'catalog';
    }

    handleFeedbackSubmission(unlockHiddenLinks: boolean): void {
        if (!unlockHiddenLinks) return;

        localStorage.setItem(ENHANCED_EXPERIENCE_STORAGE_KEY, 'true');
        this.areHiddenLinksUnlocked = true;
    }
}
