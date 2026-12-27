import * as T from 'three/webgpu';
import { output, mrt, pass, vec4, uv, uniform, screenUV } from '../../src/render/tsl.ts';
import { Upscaler } from '../../src/render/upscale.ts';
// @ts-expect-error The runner supplies this module from the reference checkout.
import { Upscaler as Previous } from 'reference-upscaler';

export async function compare(mode: string): Promise<number> {
  const webgl = mode === 'WebGL2';
  const width = 321, height = 181, renderer = new T.WebGPURenderer({ forceWebGL: webgl });
  renderer.setSize(width, height);
  await renderer.init();
  if (!!(renderer.backend as any).isWebGPUBackend === webgl) throw Error('Unexpected backend');
  // Exercise the compatibility shader generator on the same software device.
  if (mode === 'WebGPU compatibility') (renderer.backend as any).compatibilityMode = true;
  else if (!webgl && (renderer.backend as any).compatibilityMode) throw Error('Core WebGPU unavailable');
  const target = new T.RenderTarget(width, height, { depthBuffer: false });
  renderer.setOutputRenderTarget(target);
  const speed = uniform(0);
  async function sample(AA: typeof Upscaler) {
    const camera = new T.PerspectiveCamera(54, width / height, 0.1, 1000), scene = new T.Scene();
    camera.position.z = 5;
    for (let i = 0; i < 20; i++) {
      const material = new T.MeshBasicNodeMaterial();
      material.colorNode = vec4(uv(), i / 20, 1);
      const box = new T.Mesh(new T.BoxGeometry(), material);
      box.position.set((i % 5 - 2) * 1.45, (Math.floor(i / 5) - 1.5) * 1.3, Math.sin(i));
      box.rotation.set(i, i * 0.3, i * 0.1);
      scene.add(box);
    }
    const scenePass = pass(scene, camera);
    scenePass.setMRT(mrt({ output, velocity: vec4(speed, screenUV.x.mul(0.01), 0, 1) }));
    const aa = new AA(scenePass.getTextureNode('output'), scenePass.getTextureNode('depth'), scenePass.getTextureNode('velocity'), camera);
    const pipe = new T.RenderPipeline(renderer, aa.getTextureNode());
    pipe.outputColorTransform = false;
    const frames: Uint8Array[] = [];
    for (let i = 0; i < 16; i++) {
      scenePass.setResolutionScale([1, 0.67, 0.5, 0.9][i >> 2]);
      camera.position.x = i * 0.02;
      speed.value = [0, 0.002, 0.44, -0.7][i % 4];
      await new Promise(requestAnimationFrame);
      pipe.render();
      const bytes = await renderer.readRenderTargetPixelsAsync(target, 0, 0, width, height) as Uint8Array;
      if (bytes.length !== width * height * 4 || !bytes.some((v, k) => k % 4 < 3 && v > 0)) throw Error('Invalid readback');
      frames.push(bytes.slice());
    }
    pipe.dispose(); aa.dispose(); scenePass.dispose();
    return frames;
  }
  const old = await sample(Previous), now = await sample(Upscaler);
  for (const [i, frame] of old.entries()) {
    const k = frame.findIndex((v, j) => v !== now[i][j]);
    if (k >= 0) throw Error(`Frame ${i}, byte ${k}: ${frame[k]} became ${now[i][k]}`);
  }
  return now.length;
}
