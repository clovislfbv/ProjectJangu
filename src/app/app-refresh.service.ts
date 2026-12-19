import { Injectable, inject } from '@angular/core';
import { SwUpdate } from '@angular/service-worker';

export type RefreshResult = 'reloading' | 'offline';

/**
 * Actualisation de l'application installée (PWA) : cherche une nouvelle version du site via le
 * service worker, l'active si elle existe, puis recharge la page.
 * Le localStorage n'est pas touché : les favoris sont conservés.
 */
@Injectable({ providedIn: 'root' })
export class AppRefreshService {
    // Optionnel : le service worker n'est pas fourni dans les tests, ni toujours actif en développement.
    private readonly swUpdate = inject(SwUpdate, { optional: true });

    /** `true` quand le site tourne comme application installée (et non dans un onglet de navigateur). */
    isStandalone(): boolean {
        if (typeof window === 'undefined') return false;
 const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
        return iosStandalone || window.matchMedia?.('(display-mode: standalone)')?.matches === true;
    }

    async refresh(): Promise<RefreshResult> {
        // Hors ligne, recharger la page pourrait afficher une page vide : on ne touche à rien.
        if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'offline';

 try {
            if (this.swUpdate?.isEnabled && (await this.swUpdate.checkForUpdate())) {
         await this.swUpdate.activateUpdate();
     }
        } catch {
     // Vérification impossible (réseau instable, service worker pas encore enregistré) :
     // on recharge quand même pour rafraîchir les données affichées.
        }

        this.reload();
        return 'reloading';
    }

    reload(): void {
        document.location.reload();
    }
}
