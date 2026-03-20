import { GoogleProvider } from '../providers/googleProvider.js';
import { FalProvider } from '../providers/falProvider.js';
import { ReplicateProvider } from '../providers/replicateProvider.js';

const providers = {
    google: GoogleProvider,
    fal: FalProvider,
    replicate: ReplicateProvider
};

/**
 * @param {string} providerName
 * @param {string} modelId
 * @param {string} apiKey
 * @param {File} imageFile
 * @param {string} prompt
 * @param {object} opts - opzioni extra per provider (maskFile, strength, guidance, seed)
 */
export async function generateArchitectureRender(providerName, modelId, apiKey, imageFile, prompt, opts = {}) {
    const ProviderClass = providers[providerName];
    if (!ProviderClass) {
        throw new Error(`Provider '${providerName}' non supportato.`);
    }

    const providerInstance = new ProviderClass(apiKey);
    console.log(`Avvio generazione — Provider: ${providerName}, Modello: ${modelId}`);

    return await providerInstance.generate(imageFile, prompt, modelId, opts);
}
