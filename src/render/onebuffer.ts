import type { N } from './shared.ts';

/**
 * Camera, light, time and the like are the same for everything in a picture, but three.js gives every material a buffer of its own with just those values
 * it happens to use, and fills some forty of them anew for every picture. Materials that name exactly the same values share one buffer. So here every material of
 * the scene names all that any of them has asked for so far, whether it uses them or not: then nearly all of them get by with one buffer, filled once.
 */
const known = new Set<N>();
/** To be known from the start. */
export function sharedByAll(n: N): N { known.add(n); return n; }
type Builder = { shaderStage: string | null; setShaderStage(s: string | null): void; build(...a: unknown[]): unknown; addNode(n: N): void; getUniformFromNode(n: N, type: string, stage: string, name: string | null): unknown; uniformGroups?: Record<string, { uniforms: { nodeUniform: { node: N } }[] }> };
/** For every new shader of the scene, before it is put together. Small pictures of the post chain and shadow maps have few values and keep their own. */
export function nameAll(b: Builder, camera: { isPerspectiveCamera?: boolean } | undefined): void {
  if (!camera?.isPerspectiveCamera) return; const own = b.build; b.build = function (this: Builder, ...a: unknown[]) {
    const was = this.shaderStage; for (const stage of ['vertex', 'fragment']) { this.setShaderStage(stage); for (const n of known) { this.addNode(n); /* or nobody would bring its value up to date */ this.getUniformFromNode(n, n.getInputType(this) as string, stage, n.name || null); } } this.setShaderStage(was);
    const r = own.apply(this, a); for (const u of this.uniformGroups?.render?.uniforms ?? []) known.add(u.nodeUniform.node); return r;
  };
}
