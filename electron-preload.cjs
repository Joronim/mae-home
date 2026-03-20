// Preload script for future Node API integrations.
// Example: exposing a secure bridge instead of contextIsolation: false.
// Left empty for now as standard fetch/crypto/file APIs might be sufficient via contextIsolation: false for this app.
window.addEventListener('DOMContentLoaded', () => {
    console.log('Electron Preload loaded successfully.');
});
