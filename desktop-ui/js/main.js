import "../css/themes.css";
import "../css/base.css";
import "../css/layout.css";
import "../css/components.css";
import "../css/screens/home.css";
import "../css/screens/flashcards.css";
import "../css/screens/memory.css";
import "../css/screens/tetris.css";
import "../css/screens/sliding-puzzle.css";
import "../css/screens/dashboard.css";
import "../css/screens/shared-polish.css";
import "../css/screens/arcade-dark.css";
import "../css/performance.css";
import "../css/y2k-tech.css";

import { accessControl } from "./features/accessControl.js";
import { initializeFlashcards } from "./features/flashcards.js";
import { initializeMemory } from "./features/memory.js";
import { initializeNavigation } from "./features/navigation.js";
import { initializeSettings } from "./features/settings.js";
import { initializeSlidingPuzzle } from "./features/slidingPuzzle.js";
import { initializeTetris } from "./features/tetris.js";
import { initializeTheme } from "./features/theme.js";
import { initializeWindowControls } from "./features/windowControls.js";

initializeTheme();
initializeWindowControls();
const flashcards = initializeFlashcards();
const memory = initializeMemory({ flashcards });
const tetris = initializeTetris({ flashcards, memory });
const slidingPuzzle = initializeSlidingPuzzle({ flashcards, memory, tetris });
initializeSettings({ flashcards, accessControl });
initializeNavigation({ flashcards, memory, tetris, slidingPuzzle, accessControl });
accessControl.setOnLock(() => {
  flashcards.stop();
  memory.stop();
  tetris.stop();
  slidingPuzzle.stop();
});

