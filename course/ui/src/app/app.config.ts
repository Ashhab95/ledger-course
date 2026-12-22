import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideHttpClient, withFetch } from '@angular/common/http';
import { provideRouter, withComponentInputBinding, withInMemoryScrolling, withViewTransitions } from '@angular/router';
import { routes } from './app.routes';
import { ApiService } from './core/api.service';
import { READ_ONLY } from './core/edition';
import { StaticApiService } from './core/static-api.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding(), withInMemoryScrolling({ anchorScrolling: 'disabled', scrollPositionRestoration: 'disabled' }),
      // route changes animate through the View Transitions API (styles.css names the rail, the sidebar and the main column);
      // tool pages (?theme=…) and reduced-motion readers skip the animation entirely
      withViewTransitions({ skipInitialTransition: true, onViewTransitionCreated: ({ transition }) => {
        const d = document.documentElement.dataset;
        if (d['tool'] === '1' || d['motion'] === 'reduce' || matchMedia('(prefers-reduced-motion: reduce)').matches) transition.skipTransition();
      } })),
    provideHttpClient(withFetch()),
    // the read-only edition (static site) has no helper server: its ApiService reads exported JSON and localStorage
    ...(READ_ONLY ? [{ provide: ApiService, useClass: StaticApiService }] : []),
  ],
};
