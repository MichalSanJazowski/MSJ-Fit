import { MUSIC_PROVIDER } from '../../config.js';
import { JamendoProvider } from './jamendo.js';
import { RadioBrowserProvider } from './radio-browser.js';

/** Wybór dostawcy w konfiguracji frontendu (MUSIC_PROVIDER w config.js). */
export function createProvider(name = MUSIC_PROVIDER) {
  return name === 'jamendo' ? new JamendoProvider() : new RadioBrowserProvider();
}
