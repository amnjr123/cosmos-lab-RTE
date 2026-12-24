import { Component } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import {
  RouterOutlet,
  provideRouter,
  withHashLocation,
  withInMemoryScrolling,
} from '@angular/router';
import { WorkbenchComponent } from './app/workbench.component';

@Component({ selector: 'app-root', imports: [RouterOutlet], template: '<router-outlet />' })
class App {}
bootstrapApplication(App, {
  providers: [
    provideRouter(
      [
        { path: '', pathMatch: 'full', redirectTo: 'home' },
        { path: ':mode', component: WorkbenchComponent },
        { path: '**', redirectTo: 'home' },
      ],
      withHashLocation(),
      withInMemoryScrolling({ scrollPositionRestoration: 'top' }),
    ),
  ],
}).catch(console.error);
