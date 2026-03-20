import { GoogleGenerativeAI } from 'https://esm.run/@google/generative-ai';

let genAI = null;

// Helper per ottenere l'API key
function getApiKey() {
    if (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_GEMINI_API_KEY) {
        return import.meta.env.VITE_GEMINI_API_KEY;
    }
    return ''; // Verrà recuperata dalla UI se mancante qui
}

export function initGemini(keyOverride) {
    const key = keyOverride || getApiKey();
    if (!key) throw new Error("API Key mancante per Google Gemini.");
    genAI = new GoogleGenerativeAI(key);
}

/**
 * Converte un File in Base64 (formato Model Generative Part)
 */
export async function fileToGenerativePart(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => {
            const base64Data = reader.result.split(',')[1];
            resolve({
                inlineData: { data: base64Data, mimeType: file.type }
            });
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });
}

/**
 * LLM #1: Analisi Automatica dell'ambiente visivo in formato JSON strutturato
 */
export async function analyzeEnvironment(imageFile, apiKey) {
    if (!genAI || apiKey) initGemini(apiKey);

    const model = genAI.getGenerativeModel({ 
        model: "gemini-3.1-flash-lite-preview", 
        generationConfig: { responseMimeType: "application/json" } 
    });
    
    const prompt = `Analizza questa immagine architettonica (interno o esterno) e converti tutte le informazioni visive in un formato JSON strutturato e molto dettagliato. Isolati sui singoli elementi architettonici, caratteristiche strutturali e oggetti.
Per ogni elemento chiave, estrai il suo colore preciso (usa nomi descrittivi in ITALIANO) e il suo materiale esatto (es. "pelle opaca", "acciaio spazzolato", "legno di rovere", "cemento a vista", "vetro temperato", "mattoni").

Usa le seguenti chiavi JSON esatte (non tradurre le chiavi!):
- 'design_style' (valore in italiano, es. "Scandinavo Moderno")
- 'setting_type' (interni, esterni, ibrido)
- 'overall_color_palette' (valore in italiano, es. "Toni caldi neutri con accenti scuri")
- 'elements' (un array contenente i seguenti campi: 'name' (in ITALIANO, es. "Tavolo da pranzo"), 'color' (in ITALIANO), 'material' (in ITALIANO), 'position_in_scene' (in ITALIANO, es. "Al centro della stanza")).
Output SOLO in formato JSON valido.`;

    const imagePart = await fileToGenerativePart(imageFile);
    const result = await model.generateContent([prompt, imagePart]);
    return result.response.text();
}

/**
 * LLM #2: Prompt Engineer (riceve anche l'immagine per analizzare la prospettiva e usa il JSON strutturato)
 */
export async function generateOptimizedPrompt(analysisJsonText, envType, userEdits, apiKey, imageFile, styleImageFilesArray) {
    if (!genAI || apiKey) initGemini(apiKey);

    const model = genAI.getGenerativeModel({ model: "gemini-3.1-flash-lite-preview" });

    let prompt = `Sei un esperto prompt engineer per AI generativa image-to-image in ambito architettura e interior design.

GUARDA ATTENTAMENTE L'IMMAGINE DI BASE ALLEGATA. Questa è la foto originale da cui partiremo.
`;

    if (styleImageFilesArray && styleImageFilesArray.length > 0) {
        prompt += `\nINOLTRE TI HO ALLEGATO ${styleImageFilesArray.length === 1 ? 'UNA SECONDA IMMAGINE' : styleImageFilesArray.length + ' IMMAGINI'} DI "STILE DI RIFERIMENTO". L'utente vuole che il risultato finale sia influenzato dallo stile architettornico/fotografico di ${styleImageFilesArray.length === 1 ? 'questa immagine' : 'queste immagini'}.\n`;
    }

    prompt += `\nCONTESTO STRUTTURALE E MATERIALI (ESTRATTO VIA JSON):
${analysisJsonText}

MODIFICHE RICHIESTE DALL'UTENTE:
"${userEdits}"

IL TUO OBIETTIVO:
Crea un prompt IN INGLESE per un modello image-to-image che riceverà questa foto come reference. Il modello deve applicare SOLO le modifiche estetiche richieste mantenendo TUTTO IL RESTO ESATTAMENTE IDENTICO.

STRUTTURA OBBLIGATORIA DEL PROMPT (segui quest'ordine):

BLOCCO 1 — PRESERVAZIONE CAMERA E STRUTTURA (OBBLIGATORIO, SCRIVI QUESTO ESATTAMENTE):
"Using this exact source image as the base, maintain the IDENTICAL camera position, camera angle, field of view, lens focal length, and vanishing points. Do NOT move, rotate, or shift the camera viewpoint in any way. Strictly preserve the exact room layout, wall positions, ceiling shape, floor area, window positions, window sizes, door positions, and all structural elements exactly as they appear in the source photograph. The output image must look like the same photo taken from the same spot with the same camera."

BLOCCO 2 — DESCRIZIONE DEI MATERIALI CHE DEVONO RESTARE:
Utilizza le informazioni strutturate del JSON qui sopra. Descrivi OGNI singolo elemento, colore e materiale che NON è stato menzionato dall'utente per la modifica, imponendo al modello di mantenerli identici ("keep the existing [material] [element] untouched"). Tutto ciò che NON è richiesto nelle modifiche dell'utente *deve* essere rigorosamente preservato.

BLOCCO 3 — MODIFICHE SPECIFICHE DELL'UTENTE:
Descrivi le modifiche richieste dall'utente con terminologia tecnica precisa (es. "change the floor to polished Carrara marble", "replace the chair with a matte black powder-coated steel lounge chair").

BLOCCO 4 — ILLUMINAZIONE E QUALITÀ:
"Maintain the same natural lighting direction and intensity as the source. Photorealistic architectural visualization, hyperrealistic, 8k resolution, professional interior photography."

REGOLE:
- Output SOLO il prompt in inglese puro, niente contesto né convenevoli.
- NON inventare elementi non presenti nella foto.
- NON modificare alcun materiale o colore mappato dal JSON a meno che l'utente non lo abbia esplicitamente chiesto.

Prompt finale:`;

    // Passa anche le immagini se disponibili
    const parts = [prompt];
    if (imageFile) {
        const imagePart = await fileToGenerativePart(imageFile);
        parts.push(imagePart);
    }
    if (styleImageFilesArray && styleImageFilesArray.length > 0) {
        for (const styleFile of styleImageFilesArray) {
            const stylePart = await fileToGenerativePart(styleFile);
            parts.push(stylePart);
        }
    }

    const result = await model.generateContent(parts);
    return cleanPromptOutput(result.response.text());
}

/**
 * LLM #3: Prompt Engineer per RAFFINAMENTO
 * Riceve l'immagine del render precedente e la sua mappatura JSON
 * e genera un prompt che preserva tutto tranne la modifica specifica.
 */
export async function generateRefinementPrompt(analysisJsonText, renderImageFile, userEdits, apiKey, styleImageFilesArray) {
    if (!genAI || apiKey) initGemini(apiKey);

    const model = genAI.getGenerativeModel({ model: "gemini-3.1-flash-lite-preview" });
    const imagePart = await fileToGenerativePart(renderImageFile);

    let prompt = `Sei un esperto prompt engineer specializzato in RAFFINAMENTO di render architettonici. 
Ti viene fornita un'immagine che è un RENDER GIÀ GENERATO di un ambiente e la sua mappa strutturale. L'utente vuole applicare UNA MODIFICA SPECIFICA a questo render, mantenendo TUTTO IL RESTO IDENTICO.

GUARDA ATTENTAMENTE LA PRIMA IMMAGINE ALLEGATA. Questa è l'immagine di partenza che il modello image-to-image riceverà come reference.
`;

    if (styleImageFilesArray && styleImageFilesArray.length > 0) {
         prompt += `\nINOLTRE TI HO ALLEGATO ${styleImageFilesArray.length === 1 ? 'UNA SECONDA IMMAGINE' : styleImageFilesArray.length + ' IMMAGINI'} DI "STILE DI RIFERIMENTO". Adatta il raffinamento seguendo lo stile e la fotografia presenti in ${styleImageFilesArray.length === 1 ? 'questa reference' : 'queste reference'}.\n`;
    }

    prompt += `\nCONTESTO STRUTTURALE E MATERIALI DEL RENDER ATTUALE (ESTRATTO VIA JSON):
${analysisJsonText}

MODIFICA RICHIESTA DALL'UTENTE:
"${userEdits}"

IL TUO COMPITO:
Genera un prompt IN INGLESE per un modello image-to-image che riceverà questa esatta immagine come input. Il prompt DEVE:

1. INIZIARE con un blocco di preservazione aggressivo, tipo: "Keep this exact same rendered image almost entirely unchanged. Preserve identical: all wall colors, all tile patterns, all materials, all textures, floor color and pattern, ceiling style, lighting setup, light color temperature, camera angle, perspective, room proportions, room layout, and overall design aesthetic. Do NOT change the style, do NOT change materials that are not explicitly mentioned below."

2. DESCRIVERE I MATERIALI ESISTENTI:
Utilizza le informazioni strutturate del JSON qui sopra. Descrivi ogni elemento visibile che NON è oggetto della modifica dell'utente imponendo di mantenerlo identico (es: "Keep the existing beige large-format porcelain tiles on walls and floor"). Tutto ciò che NON è menzionato nelle modifiche DEVE restare intatto.

3. Solo ALLA FINE indicare la singola modifica richiesta in modo chirurgico e preciso. Ad esempio: "The ONLY change: remove the sink on the back wall and replace it with a double wall-mounted vanity with two integrated basins on the right wall."

4. Chiudere con: "Everything else must remain pixel-perfect identical to the source image. Photorealistic, architectural interior photography, 8k."

REGOLE RIGIDE:
- Output SOLO il prompt in inglese, niente altro.
- Il 70% del prompt deve essere dedicato a COSA NON CAMBIARE e ai dettagli estratti dal JSON logico.
- Il 30% alla modifica specifica.
- NON aggiungere miglioramenti estetici non richiesti.
- NON cambiare stile, palette colori, o materiali non menzionati dall'utente.

Prompt finale:`;

    const parts = [prompt, imagePart];
    if (styleImageFilesArray && styleImageFilesArray.length > 0) {
        for (const styleFile of styleImageFilesArray) {
            const stylePart = await fileToGenerativePart(styleFile);
            parts.push(stylePart);
        }
    }

    const result = await model.generateContent(parts);
    return cleanPromptOutput(result.response.text());
}

/** Utility per pulire l'output del prompt da markdown artifacts */
function cleanPromptOutput(text) {
    let cleaned = text.trim();
    if (cleaned.startsWith('```')) {
        const lines = cleaned.split('\n');
        cleaned = lines.slice(1, lines.length - 1).join('\n').trim();
    }
    // Rimuovi eventuali virgolette wrapping
    if (cleaned.startsWith('"') && cleaned.endsWith('"')) {
        cleaned = cleaned.slice(1, -1).trim();
    }
    return cleaned;
}
