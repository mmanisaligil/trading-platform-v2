// The engine version shown in the UI comes from package.json, the one source
// of truth (audit L-01: v0.8 carried seven different version strings).
import pkg from '../../package.json';
export const ENGINE_VERSION = pkg.version;
