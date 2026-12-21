import { Component, Input, Output, EventEmitter, ChangeDetectionStrategy } from '@angular/core';

@Component({
    selector: 'app-movie',
    standalone: true,
    templateUrl: './movie.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './movie.component.css',
})
export class MovieComponent {
    @Input() title!: string;
    @Input() posterPath!: string;
    /** Note TMDB sur 10 (optionnelle). Masquée si absente ou égale à 0. */
    @Input() rating?: number | null;
    @Output() select = new EventEmitter<void>();

    /** Plusieurs tailles d'affiche : le navigateur choisit la plus légère adaptée à l'écran. */
    get posterSrcset(): string | null {
        if (!this.posterPath) return null;
        const base = 'https://image.tmdb.org/t/p';
        return `${base}/w185${this.posterPath} 185w, ${base}/w342${this.posterPath} 342w, ${base}/w500${this.posterPath} 500w`;
    }

    get ratingLabel(): string | null {
        return this.rating && this.rating > 0 ? this.rating.toFixed(1) : null;
    }
}
