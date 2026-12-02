// 浏览器端 manifold-3d 加载器：把包内 wasm 作为 Vite 资源 URL 注入，
// 避免预打包后 wasm 相对路径找不到的问题。
import ModuleFactory from 'manifold-3d';
import wasmUrl from 'manifold-3d/manifold.wasm?url';
import { computeAnalysis } from './analysis-core.js';

let manifoldPromise = null;

export function getManifold() {
  if (!manifoldPromise) {
    manifoldPromise = ModuleFactory({ locateFile: () => wasmUrl }).then((mod) => {
      mod.setup();
      return mod;
    });
  }
  return manifoldPromise;
}

export async function analyzeDesign(design) {
  const mod = await getManifold();
  return computeAnalysis(design, mod.Manifold);
}
