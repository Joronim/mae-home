export class ImageProvider {
    constructor(apiKey) {
        this.apiKey = apiKey;
    }

    /**
     * @param {File} imageFile - L'immagine originale caricata dall'utente
     * @param {string} prompt - Il prompt tecnico in inglese
     * @param {string} modelId - L'ID del modello selezionato
     * @returns {Promise<string>} Base64 data URL dell'immagine generata
     */
    async generate(imageFile, prompt, modelId) {
        throw new Error("Il metodo 'generate()' deve essere implementato dal provider specifico.");
    }
}
