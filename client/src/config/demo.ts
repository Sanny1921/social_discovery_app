// DEMO ONLY (local preview build) - when true, the app runs on fake data with no backend calls.
// Flip to false (or revert the demo commits) to restore real backend behavior.
export const DEMO_MODE = true;
export const DEMO_TOKEN = 'demo-mode-token';

// Seed the in-memory user store with the demo users so chat screens resolve
// recipients and locally sent messages the same way they would with a backend.
import { saveStoredUsers } from '../data/mockData';
import { DEMO_USERS } from '../data/demoData';

saveStoredUsers(DEMO_USERS);
