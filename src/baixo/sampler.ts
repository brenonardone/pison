/**
 * Sampler de Jazz Bass (samples reais em /samples/jazzbass/). Implementação completa
 * no marco 6; por enquanto só detecta se há samples instalados.
 */
export async function haSamples(base = import.meta.env.BASE_URL): Promise<boolean> {
  try {
    const r = await fetch(`${base}samples/jazzbass/manifest.json`, { cache: 'no-store' });
    return r.ok && (r.headers.get('content-type') ?? '').includes('json');
  } catch {
    return false;
  }
}
