import { ImageProvider } from './providerBase.js';

/**
 * Fal.ai Provider — supporta sia Text-to-Image che Edit Image
 *
 * Modelli supportati:
 *   Generate: fal-ai/flux-2-pro, fal-ai/nano-banana-2
 *   Edit:     fal-ai/flux-2-pro/edit, fal-ai/nano-banana-2/edit, fal-ai/bytedance/seedream/v4.5
 *
 * API: https://fal.run/<model-id>
 * Auth: Authorization: Key <FAL_KEY>
 */
export class FalProvider extends ImageProvider {

    /**
     * @param {File} imageFile  - immagine sorgente
     * @param {string} prompt   - prompt testuale
     * @param {string} modelId  - es. "fal-ai/flux-2-pro/edit"
     * @param {object} opts     - { maskFile?, strength? }
     */
    async generate(imageFile, prompt, modelId, opts = {}) {
        if (!this.apiKey) {
            throw new Error("API Key mancante per Fal.ai. Inseriscila nelle impostazioni.");
        }

        // Converti immagine sorgente in data URI
        const imageDataUri = await this._fileToDataUri(imageFile);

        // Costruisci il body della richiesta
        const body = {
            prompt,
            image_urls: [imageDataUri],
            sync_mode: true,          // rispondi inline, non serve polling
            output_format: "png",
            safety_tolerance: 5
        };

        // Maschera inpainting (opzionale)
        if (opts.maskFile) {
            const maskDataUri = await this._fileToDataUri(opts.maskFile);
            body.mask_url = maskDataUri;
        }

        // Stili di Riferimento (opzionale se un modello accetta reference images multiple, es. aggiungendolo in image_urls)
        if (opts.styleImages && opts.styleImages.length > 0) {
            for (const styleFile of opts.styleImages) {
                const styleDataUri = await this._fileToDataUri(styleFile);
                // Alcuni endpoint edit accettano multiple image_urls per reference di stile aggiuntivo
                body.image_urls.push(styleDataUri);
            }
        }

        // Strength (0.0 - 1.0) — solo per modelli edit
        if (opts.strength !== undefined && opts.strength !== null) {
            body.strength = opts.strength;
        }

        // Guidance scale
        if (opts.guidance !== undefined && opts.guidance !== null) {
            body.guidance_scale = opts.guidance;
        }

        // Seed per riproducibilità
        if (opts.seed) {
            body.seed = opts.seed;
        }

        console.log(`[Fal.ai] Chiamata a ${modelId}...`);

        const response = await fetch(`https://fal.run/${modelId}`, {
            method: 'POST',
            headers: {
                'Authorization': `Key ${this.apiKey}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(body)
        });

        if (!response.ok) {
            let errMsg = `HTTP ${response.status}`;
            try {
                const errData = await response.json();
                errMsg = errData.detail || errData.error || errData.message || JSON.stringify(errData);
            } catch (e) { /* fallback al codice HTTP */ }
            throw new Error(`Fal.ai errore: ${errMsg}`);
        }

        const data = await response.json();

        // Fal.ai con sync_mode restituisce le immagini in "images" o "output"
        if (data.images && data.images.length > 0) {
            const img = data.images[0];
            // Può essere un URL o un data URI
            if (img.url) {
                return img.url.startsWith('data:') ? img.url : await this._urlToDataUri(img.url);
            }
        }

        // Formato alternativo (alcuni modelli)
        if (data.output && data.output.images && data.output.images.length > 0) {
            const img = data.output.images[0];
            if (img.url) {
                return img.url.startsWith('data:') ? img.url : await this._urlToDataUri(img.url);
            }
        }

        // Formato data URI diretto
        if (data.image && data.image.url) {
            const url = data.image.url;
            return url.startsWith('data:') ? url : await this._urlToDataUri(url);
        }

        console.error("[Fal.ai] Risposta non riconosciuta:", data);
        throw new Error("Formato risposta Fal.ai non riconosciuto.");
    }

    /** Converte un File in data URI base64 */
    _fileToDataUri(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = reject;
            reader.readAsDataURL(file);
        });
    }

    /** Scarica un URL remoto e lo converte in data URI */
    async _urlToDataUri(url) {
        const resp = await fetch(url);
        const blob = await resp.blob();
        return new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.readAsDataURL(blob);
        });
    }
}
