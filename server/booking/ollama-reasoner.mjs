import { RuleReasoner } from 'utopy/mind';

let busy = false;

export async function interpretText(text) {
    if (busy) return null;
    busy = true;

    try {
        const response = await fetch(
            'http://127.0.0.1:11434/api/generate',
            {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                signal: AbortSignal.timeout(15000),
                body: JSON.stringify({
                    model: 'qwen3.5:4b',
                    system: 'UTOPY conecta capacidades humanas mediante Datos Vivos, Identidad Viva y nodos interoperables. Identifica la necesidad del usuario. No inventes capacidades ni autorices acciones. Devuelve JSON con el campo intent.',
                    prompt: String(text).slice(0, 600),
                    think: false,
                    stream: false,
                    format: 'json',
                    options: {
                        temperature: 0.1,
                        num_predict: 80,
                        num_ctx: 4096
                    }
                })
            }
        );

        if (!response.ok) return null;

        const data = await response.json();
        const result = JSON.parse(data.response);

        if (typeof result.intent !== 'string') return null;

        return {
            intent: result.intent.slice(0, 120)
        };

    } catch {
        return null;
    } finally {
        busy = false;
    }
}

export class OllamaReasoner extends RuleReasoner {
    id = 'utopy.ollama-local.v1';
    execution = 'local';

    async interpret(envelope, context) {
        const base = await super.interpret(envelope, context);

        const scopes = envelope.scopes;

        if (!Array.isArray(scopes) ||
            !scopes.includes('public') ||
            scopes.some(scope => scope !== 'public') ||
            envelope.restrictions ||
            !base.text) return base;

        const result = await interpretText(base.text);

        if (!result) return base;

        return {
            ...base,
            intent: result.intent,
            confidence: Math.min(base.confidence || 0.5, 0.5)
        };
    }
}
