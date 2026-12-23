import { useEffect, useRef, useState, type RefObject, type ReactNode } from 'react';
import {
  BoxGeometry, EdgesGeometry, Group, LineBasicMaterial, LineSegments, Mesh,
  MeshStandardMaterial, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial,
  DirectionalLight, AmbientLight, TextureLoader, WebGLRenderer, MathUtils,
} from 'three';
import { backFace, frontFaces, type GlassMode } from './SpatialStage';

interface SceneProps {
  host: RefObject<HTMLDivElement>;
  mode: GlassMode;
  scrollProgress: number;
  hovered: boolean;
  paused: boolean;
  fallback: ReactNode;
}

// Texture colours are authored in display space. This transparent pass does
// just one texture lookup and a view-dependent reflection, with no post-FX.
const vertexShader = `
  varying vec2 sheet;
  void main() {
    sheet = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }`;
const fragmentShader = `
  uniform sampler2D artwork;
  uniform float angle;
  uniform float density;
  varying vec2 sheet;
  void main() {
    vec4 face = texture2D(artwork, sheet);
    float pos = sheet.x + sheet.y * .47 - angle;
    float softbox = .16 * exp(-pos * pos * 38.) + .025 * exp(-pos * pos * 6.);
    vec3 lit = face.rgb + vec3(.91,.95,1.) * softbox;
    gl_FragColor = vec4(lit, face.a * density);
  }`;

export default function GlassScene(props: SceneProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const controls = useRef(props);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const wake = useRef<() => void>(() => {});
  useEffect(() => {
    controls.current = props;
    wake.current();
  }, [props]);

  useEffect(() => {
    const element = canvas.current;
    const host = props.host.current;
    if (!host || !element) return;
    const context = element.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' });
    if (!context) { setFailed(true); return; }
    const renderer = new WebGLRenderer({ canvas: element, context, alpha: true, antialias: true });
    const scene = new Scene();
    const camera = new OrthographicCamera(-500, 500, 500, -500, 1, 4000);
    camera.position.z = 1800;
    const pile = new Group();
    scene.add(pile);
    let disposed = false;
    let loaded = 0;
    let raf = 0;
    let elapsed = 0;
    let last = 0;
    const loader = new TextureLoader();
    const textures = [backFace, frontFaces.resume, frontFaces.target].map(url =>
      loader.load(url, () => {
        if (!disposed && ++loaded === 3) { setReady(true); schedule(); }
      }, undefined, () => { if (!disposed) setFailed(true); })
    );
    const plane = new PlaneGeometry(480, 648);
    const sheets = Array.from({length: 4}, (_, i) => {
      const material = new ShaderMaterial({
        vertexShader, fragmentShader, transparent: true, depthWrite: false,
        uniforms: {
          artwork: {value: textures[i ? 0 : 1]},
          angle: {value: 0},
          density: {value: i === 0 ? 1 : .82 - i * .08},
        },
      });
      const mesh = new Mesh(plane, material);
      mesh.renderOrder = 10 - i;
      pile.add(mesh);
      return mesh;
    });
    // Separate vertices for the survey marks keep the accents legible on a
    // transparent background, including when the camera is nearly head-on.
    const box = new BoxGeometry(1, 1, 1);
    const edges = new EdgesGeometry(box);
    const gilding = new MeshStandardMaterial({color: 0xffcb6b, metalness: .38, roughness: .3});
    const wire = new LineBasicMaterial({color: 0xffda86, transparent: true, opacity: .82});
    const key = new DirectionalLight(0xfff6da, 3.5);
    key.position.set(2, 5, 3);
    scene.add(key, new AmbientLight(0xffdfa1, 1));
    const markers = [[-337,240,33], [326,-120,45], [283,327,17], [-295,-256,18]].map(([x,y,s],i) => {
      const mesh = i < 2 ? new LineSegments(edges,wire) : new Mesh(box,gilding);
      mesh.position.set(x, y, 290);
      mesh.scale.setScalar(s);
      scene.add(mesh);
      return {mesh, y};
    });
    let px = 0, py = 0;
    let rx = .28, ry = -.52;
    let spacing = 117, scale = 1;
    const pointer = (event: PointerEvent) => {
      if (event.pointerType === 'touch' || controls.current.paused) return;
      px = MathUtils.clamp(event.clientX / window.innerWidth * 2 - 1, -1, 1);
      py = MathUtils.clamp(event.clientY / window.innerHeight * 2 - 1, -1, 1);
    };
    const reset = () => { px = py = 0; };
    function schedule() {
      if (!disposed && !raf && !controls.current.paused && loaded === 3 && !document.hidden) {
        raf = requestAnimationFrame(draw);
      }
    }
    function draw(now: number) {
      raf = 0;
      const {mode, paused, scrollProgress, hovered} = controls.current;
      if (disposed || paused || document.hidden || context?.isContextLost()) return;
      const dt = Math.min(.05, (now - last) / 1000);
      last = now;
      elapsed += dt;
      const exploded = mode === 'exploded';
      const scanning = mode === 'scanning';
      const ring = mode === 'score';
      rx = MathUtils.damp(rx, .28 - py * .115 + scrollProgress * .31, 5, dt);
      ry = MathUtils.damp(ry, (exploded ? -.77 : ring ? -.17 : -.52) + px * .22 + Math.sin(elapsed * .55) * .04, 5, dt);
      scale = MathUtils.damp(scale, (exploded ? .84 : 1) + (hovered ? .016 : 0) - scrollProgress * .09, 6, dt);
      spacing = MathUtils.damp(spacing, exploded ? 236 : scanning ? 141 : ring ? 75 : 117, 5.4, dt);
      pile.rotation.set(rx, ry, .138 + px * .035, 'YXZ');
      pile.position.set(0, 30 + 10 * Math.sin(elapsed * .72) + 55 * scrollProgress, 0);
      pile.scale.setScalar(scale);
      sheets.forEach(({position, material}, i) => {
        position.z = (1.5 - i) * spacing;
        material.uniforms.angle.value = .66 + Math.sin(elapsed * .41 + i * .52) * .6 + px * .36;
        if (!i) material.uniforms.artwork.value = textures[ring ? 2 : 1];
      });
      markers.forEach(({mesh,y},i) => {
        mesh.rotation.set(.44 + elapsed * .08, .65 + elapsed * .16 + i, .21 + i);
        mesh.position.y = y + Math.sin(elapsed * .61 + i) * 15;
      });
      renderer.render(scene,camera);
      schedule();
    }
    const resize = () => {
      const {width, height} = host.getBoundingClientRect();
      if (!width || !height) return;
      const unit = Math.max(855 / width, 1000 / height);
      camera.right = width * unit / 2;
      camera.left = -camera.right;
      camera.top = height * unit / 2;
      camera.bottom = -camera.top;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(1.75, window.devicePixelRatio || 1));
      renderer.setSize(width,height,false);
      schedule();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    window.addEventListener('pointermove', pointer, {passive: true});
    document.documentElement.addEventListener('pointerleave', reset);
    document.addEventListener('visibilitychange', schedule);
    wake.current = schedule;
    resize();
    return () => {
      disposed = true;
      wake.current = () => {};
      cancelAnimationFrame(raf);
      observer.disconnect();
      window.removeEventListener('pointermove',pointer);
      document.documentElement.removeEventListener('pointerleave',reset);
      document.removeEventListener('visibilitychange',schedule);
      for (const sheet of sheets) sheet.material.dispose();
      for (const texture of textures) texture.dispose();
      for (const resource of [plane, box, edges, gilding, wire, renderer]) resource.dispose();
      scene.clear();
    };
  }, [props.host, failed]);

  if (failed) return <>{props.fallback}</>;
  return (
    <>
      {!ready && props.fallback}
      <canvas ref={canvas} className="sp-renderer" style={{opacity: ready ? 1 : 0}} aria-hidden="true"/>
    </>
  );
}
