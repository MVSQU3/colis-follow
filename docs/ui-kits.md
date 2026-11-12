# Kits UI copiés

Voir l'ADR 0007. Les kits `pinpan-studio` sont des applications de démonstration : on n'en copie que le nécessaire, puis on adapte le code. Ce fichier permet de resynchroniser plus tard.

## Web — `pinpan-studio/ui-kit-react`

- **Commit source** : `a0c21d9e4612ddc1d37a9cdfe0c4753905c2335e` (22/10/2026)
- **Licence** : aucune dans le dépôt. Réutilisation confirmée par l'utilisateur le 12/11/2026 (issue #8).
- **Destination** : `apps/web/src`, aux mêmes chemins relatifs que dans `src/` du kit.
- **Dépendances ajoutées** : `@mui/material` 6, `@emotion/react`, `@emotion/styled`, `react-router` 7, `material-icons`, `@fontsource/{inter,outfit,space-mono}`. En développement : `sass-embedded`, `happy-dom`, `@testing-library/{react,user-event,jest-dom}`.

### Fichiers copiés

| Zone | Fichiers | Modifications |
|---|---|---|
| Thème | `theme/{tokens.ts, angular-design-tokens.json, palettes.generated.json, paletteMeta.ts, palettes.ts, createM3Theme.ts, cssVariables.ts, themeContext.ts, ThemeModeProvider.tsx, toneInk.ts, global.css}`, `types/theme.ts`, `lib/storage.ts`, `hooks/{useThemeMode,useIsMobile}.ts` | Thèmes personnalisés retirés (`customTheme.ts` non copié, plus de `@material/material-color-utilities`). `cssVariables.ts` : nouveau jeton `--tone-on-solid`. |
| Réglages d'apparence | `components/ui/{MaterialIcon,ThemeToggle,ThemePicker,ThemeSettings}.tsx` | `ThemeSettings` : lien vers le studio de thème et pastille « Personnalisé » retirés. |
| Layout | `components/layout/{NavShell.tsx, Sidebar.tsx, Topbar.tsx, nav.ts, RouteFallback.tsx, StandaloneLayout.tsx, shell.css, standalone.css}` | `Topbar` : bouton de palette de commandes (⌘K) retiré. `nav.ts` : uniquement les types. `NavShell` : variante « app » et panneau de droite retirés. `Sidebar` : logo facultatif (texte alternatif vide, la marque est déjà écrite), lien « Accueil » actif seulement sur `/` (`end` sur `/` au lieu de `/pages`). `shell.css` : styles des écrans d'exemple retirés. |
| Formulaires | `components/fields/{PasswordField.tsx, passwordRules.ts, password-field.scss, Tip.tsx}`, `components/forms/{MatSelect.tsx, DateFields.tsx, Calendar.tsx, DatePopup.tsx, dateUtils.ts, MaskedInput.tsx, inputMask.ts}` | `Calendar` : initialisations inutiles retirées (ESLint 10). |
| Listes | `components/data/{DataTable.tsx, dataTableTypes.ts, data-table.scss, DescriptionList.tsx, descriptionTypes.ts, description-list.scss}`, `components/navigation/{Paginator.tsx, paginatorPages.ts, paginator.scss}`, `components/feedback/{EmptyState.tsx, empty-state.scss, Skeleton.tsx, skeleton.scss}`, `components/content/StatusBadge.tsx` | Couleurs en dur remplacées par des jetons. |
| Retours | `components/feedback/{SnackbarProvider.tsx, snackbarContext.ts, useSnackbar.ts, snackbar.scss, Banner.tsx, networkStatus.ts, banner.scss}`, `components/feedback/dialogs/{DialogProvider.tsx, dialogContext.ts, useDialog.ts, ConfirmDialog.tsx, dialogs.scss}` | Couleurs en dur remplacées par des jetons : `ConfirmDialog` (icônes `--error-color`, `--tone-warning-icon`, `--tone-info-text`), bannières « hors ligne » et « promo » sur les fonds fixes `--tone-*-solid` (le kit mettait du blanc sur des rôles M3, illisible en sombre). |
| Styles globaux | `styles/{_kit-panels.scss, _mat-select.scss, _mat-datepicker.scss}` | Valeurs de repli en dur retirées ; ombres → `--mat-sys-level*`. |
| Styles globaux (extraits) | `styles/_kit-base.scss` (nouveau) | Extraits de `_kit-components.scss` (menus, `.kit-field`) et de `_legacy.scss` (`.form-field`, `.field-box`, `.field-hint`, `.field-error`, `.m3-badge`), plus `.kit-outline-field` (repris de `account-dialogs.scss`). `styles/index.scss` réécrit. |
| Tests | `theme/ThemeModeProvider.test.tsx`, `theme/toneInk.test.ts`, `components/navigation/paginatorPages.test.ts`, `test/setup.ts`, `test/renderApp.tsx` | Imports explicites de vitest ; mock chart.js retiré ; `renderApp` réécrit sur les routes de colis-follow. |

Propres à colis-follow (pas dans le kit) : `app/{App.tsx, AppLayout.tsx, routes.tsx, navigation.ts}`, `pages/AccueilPage.tsx`, `pages/Colis*.tsx`, `pages/colis/`, `api/colis.ts`, `main.tsx`, `components/kit.test.tsx`, `app/App.test.tsx`, `guards.test.ts`.

### Non copié

Pages de catalogue et d'exemple (`features/`), données factices (`data/static/`), palette de commandes et raccourcis (`components/interaction/`), cartes Leaflet (`components/map/`, prévues en M4), médias, planification, `SearchableSelect`, `CrudDialog`/`AccountDialogs`, `_legacy.scss`/`_kit-components.scss` complets, `_mat-data.scss`, `_ng-responsive.scss`, police TT Wellingtons, logos et images du kit.

### Règles

- Aucune couleur en dur hors de `src/theme/` : vérifié par `src/guards.test.ts`.
- Code formaté avec le Prettier du projet (largeur 100) : comparer au kit avec `git diff --ignore-all-space` ou après formatage.

### Resynchroniser

1. Cloner le kit, comparer `src/<chemin>` du nouveau commit avec `a0c21d9` pour les fichiers listés ci-dessus.
2. Reporter les changements utiles en conservant les modifications de la colonne « Modifications ».
3. Mettre à jour le commit source ci-dessus ; `pnpm --filter @colis-follow/web test` doit rester vert.

## Mobile — `pinpan-studio/ui-kit-react-native`

À intégrer au début de M2 (ADR 0007).
