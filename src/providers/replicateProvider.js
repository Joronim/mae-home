import { ImageProvider } from './providerBase.js';

export class ReplicateProvider extends ImageProvider {
    async generate(imageFile, prompt, modelId) {
        // Implementazione futura Replicate via REST
        throw new Error("Provider Replicate non ancora implementato (Fase 2).");
    }
}
