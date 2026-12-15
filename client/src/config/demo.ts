import { saveStoredUsers } from '../data/mockData';
import { DEMO_USERS } from '../data/demoData';

// DEMO ONLY (local preview build) - when true, the app runs on fake data with no backend calls.
// Off by default. Only a build with EXPO_PUBLIC_DEMO_MODE=true runs on fake data.
export const DEMO_MODE = typeof __DEV__ !== 'undefined' && __DEV__ && process.env.EXPO_PUBLIC_DEMO_MODE === 'true';
export const DEMO_TOKEN = 'demo-mode-token';

// Seed the in-memory user store with the demo users so chat screens resolve
// recipients and locally sent messages the same way they would with a backend.
if (DEMO_MODE) saveStoredUsers(DEMO_USERS);
