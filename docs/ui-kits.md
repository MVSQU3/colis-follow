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

- **Commit source** : `bdf596e74a5d3ff38fd32d7edc5433352759bc80` (22/10/2026)
- **Licence** : aucune dans le dépôt. Réutilisation confirmée par l'utilisateur le 12/11/2026 (avant #31).
- **Destination** : `apps/mobile/src`, aux mêmes chemins relatifs que dans `src/` du kit.
- **Dépendances ajoutées** (`npx expo install`) : `expo-router`, `react-native-paper` 5, `@expo/vector-icons`, `@expo-google-fonts/{inter,outfit,space-mono}`, `expo-font`, `expo-splash-screen`, `expo-haptics`, `expo-linking`, `expo-constants`, `react-native-svg`, `react-native-safe-area-context`, `react-native-gesture-handler` 3, `react-native-screens`, `zustand`, `@react-native-async-storage/async-storage`. En développement : `jest`, `jest-expo`, `@testing-library/react-native`, `react-test-renderer` (aligné sur React 19.3.0), `@types/jest`. Tous sont inclus dans Expo Go.

### Fichiers copiés

| Zone | Fichiers | Modifications |
|---|---|---|
| Thème | `theme/{generated/palettes.ts, generated/tokens.ts, buildTheme.ts, colors.ts, fonts.ts, tokens.ts, tone.ts, typography.ts, useKitTheme.ts, KitThemeProvider.tsx, index.ts}`, `store/themeStore.ts` | Police de marque TT Wellingtons retirée (`fonts.ts` : rôle `brand` supprimé ; `typography.ts` : style `brand` supprimé). `swatches.ts` non copié. |
| Socle | `core/{format.ts, snack.tsx}`, `mobile/{KitIconButton.tsx, haptics.ts, useReducedMotion.ts, useSheetGesture.ts, useBackClose.ts, KeyboardSafe.tsx, Decorative.tsx, index.ts}` | `snack` : `copy` (presse-papiers) et `demoAction` retirés, plus d'`expo-clipboard`. `format` : `fcfa` retiré (aucun montant en v1). |
| Formulaires | `components/inputs/{TextField, Choice, Selects, DateTime}.tsx`, `components/fields/BasicFields.tsx`, `components/core/Toggles.tsx` | `BasicFields` : `CopyField` (presse-papiers) et `CurrencyInput` (aucun montant en v1) retirés. |
| Listes | `components/core/{Button, Card, Skeleton, States, Avatars, Badges, Layout}.tsx` | `Button` : commentaire citant une couleur remplacé par le nom du jeton (garde-fou). |
| Retours | `components/feedback/Feedback.tsx`, `components/overlays/{Overlays, Dialogs}.tsx` | `Feedback` : `UploadQueue` (progression simulée sur `DEMO_FILES`) retiré. |
| Index | `components/index.ts` | Réécrit : n'exporte que les fichiers copiés. |

Propres à colis-follow (pas dans le kit) : `app/_layout.tsx` (polices, écran de démarrage, `GestureHandlerRootView`, `SafeAreaProvider`, `KitThemeProvider`, `SnackProvider`, `Stack` sans le shell de démo), `app/index.tsx` (page d'exemple « Accueil » et choix Clair / Sombre / Système), tests `guards.test.ts`, `theme/theme.test.ts`, `store/themeStore.test.ts`, `components/kit.test.tsx`, `__tests__/accueil.test.tsx`, `jest.setup.js` (repris du kit : mock haptique Android ajouté, mock du presse-papiers retiré).

### Non copié

Pages et routes de démonstration (`app/` sauf la racine), catalogue et galeries (`showcase/`), banc d'essai (`harnais/`), données factices (`data/`), shell de démo (`shell/` : `AdaptiveShell`, `NavPanel`, `NavRail`, `PaletteSheet`, `ThemeSettings`, `Page`), boutons en double (`components/buttons/`), `core/IconButtons`, `inputs/{Upload, Slider}`, `fields/{Pickers, Signature, Editors}`, `data/{DataTable, Display, Charts}`, `display/`, `navigation/`, `interaction/`, `map/` (prévu en M4), `media/`, `planning/`, `theme/swatches.ts`, `core/frenchTypography.ts`, scripts de génération du thème et leurs sources JSON, police TT Wellingtons et images du kit. Le choix de la palette (41 couleurs) n'est pas proposé à l'utilisateur : `cyan` par défaut.

### Règles

- Aucune couleur en dur dans `src/` hors de `src/theme/` (hexadécimal, `rgb()`, `hsl()`, commentaires compris) : vérifié par `src/guards.test.ts`, qui contrôle aussi l'absence de démo, de modules non retenus et de montants (`CurrencyInput`, `fcfa`).
- Aucun fichier de test dans `src/app/` : Expo Router traite chaque fichier comme une route et l'embarquerait dans le bundle (garde-fou dans `guards.test.ts`). Les tests d'écrans vont dans `src/__tests__/`.
- `src/theme/generated/` est un fichier généré : ni lint, ni Prettier.
- Code formaté avec le Prettier du projet (largeur 100, le kit est en 120) : comparer au kit avec `git diff --ignore-all-space` ou après formatage.

### Resynchroniser

1. Cloner le kit, comparer `src/<chemin>` du nouveau commit avec `bdf596e` pour les fichiers listés ci-dessus.
2. Reporter les changements utiles en conservant les modifications de la colonne « Modifications ».
3. Mettre à jour le commit source ci-dessus ; `pnpm --filter @colis-follow/mobile test` doit rester vert, et `npx expo export -p android` doit réussir.
