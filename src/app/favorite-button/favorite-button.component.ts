import { Component, Input, ChangeDetectionStrategy } from '@angular/core';
import { FavoriteType, FavoritesService } from '../favorites.service';

@Component({
    selector: 'app-favorite-button',
    standalone: true,
    templateUrl: './favorite-button.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrls: ['./favorite-button.component.css'],
})
export class FavoriteButtonComponent {
    @Input({ required: true }) entityType!: FavoriteType;
    @Input({ required: true }) entityId!: number;
    @Input({ required: true }) title!: string;
    /** Chemin TMDB de l'affiche ou de la photo, gardé pour la page des favoris. */
    @Input() imagePath: string | null | undefined = null;

    constructor(private favorites: FavoritesService) {}

    get isFavorite(): boolean {
        return this.favorites.isFavorite(this.entityType, this.entityId);
    }

    toggle(): void {
 this.favorites.toggle({
     type: this.entityType,
     id: this.entityId,
     title: this.title,
     imagePath: this.imagePath ?? null,
        });
    }
}
