import { ImageProvider } from './providerBase.js';

export class GoogleProvider extends ImageProvider {
    async generate(imageFile, prompt, modelId, opts = {}) {
        if (!this.apiKey) {
            throw new Error("API Key mancante per Google Gemini. Controlla il file .env o le impostazioni.");
        }

        const base64Image = await new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result.split(',')[1]);
            reader.readAsDataURL(imageFile);
        });

        const parts = [
            { text: prompt },
            { inline_data: { mime_type: imageFile.type || 'image/jpeg', data: base64Image } }
        ];

        if (opts.styleImages && opts.styleImages.length > 0) {
            for (const styleFile of opts.styleImages) {
                const base64Style = await new Promise((resolve) => {
                    const reader = new FileReader();
                    reader.onload = () => resolve(reader.result.split(',')[1]);
                    reader.readAsDataURL(styleFile);
                });
                parts.push({ inline_data: { mime_type: styleFile.type || 'image/jpeg', data: base64Style } });
            }
        }

        // Utilizzo del formato generateContent per i modelli immagine Gemini 3
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent?key=${this.apiKey}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                contents: [{
                    role: "user",
                    parts: parts
                }]
            })
        });

        if (!response.ok) {
            const err = await response.json();
            throw new Error(err.error?.message || "Errore nella generazione immagine da Google API");
        }

        const data = await response.json();

        // Estrazione dell'immagine dall'output (Gemini 3 Image Models restituiscono inlineData)
        if (data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts) {
            const parts = data.candidates[0].content.parts;
            const imagePart = parts.find(p => p.inlineData);

            if (imagePart) {
                return `data:${imagePart.inlineData.mimeType};base64,${imagePart.inlineData.data}`;
            } else {
                throw new Error("L'API non ha restituito dati immagine (probabilmente ha restituito testo o è intervenuto un filtro di sicurezza).");
            }
        }

        console.error("Risposta Grezza:", data);
        throw new Error("Formato risposta generatore non riconosciuto.");
    }
}
