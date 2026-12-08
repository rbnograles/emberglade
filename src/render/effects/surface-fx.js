// Shader touches shared by the near and the far land.
//
// - Aerial haze: the air between the eye and a far hill tints and greys it a little before the fog
//   swallows it, so distance reads as depth instead of a flat wash (patched into three's fog, so every
//   fogged material has it).
// - Water glance: water seen at a low angle mirrors the sky at the horizon; looked straight down at,
//   it stays clear (WATER_GLANCE, for any shader with a world position vPlace and a fog).
// - The far land's material: rock on its steep sides, snow on high cold peaks, crowns of trees over
//   woods, and the sky's glance on its seas, all drawn per pixel so the coarse mesh reads as country.
import * as THREE from 'three';

const FOG_MIX = 'gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );';
let hazed = false;

// Once, before any material compiles.
export function installAerialHaze() {
  if (hazed) return;
  hazed = true;
  const src = THREE.ShaderChunk.fog_fragment;
  if (!src.includes(FOG_MIX)) return; // a three that writes its fog differently: leave it be
  THREE.ShaderChunk.fog_fragment = src.replace(FOG_MIX, `
    // the air itself: from a third of the way to the haze, colours grey and lean to the sky's
    float airAmount = smoothstep( fogNear * 0.35, fogFar, vFogDepth ) * 0.4;
    float airLum = dot( gl_FragColor.rgb, vec3( 0.299, 0.587, 0.114 ) );
    gl_FragColor.rgb = mix( gl_FragColor.rgb, mix( vec3( airLum ), fogColor, 0.45 ), airAmount );
    ${FOG_MIX}`);
}

// GLSL, after <color_fragment>: needs vPlace (world position) and `float glanceMask` (0..1, where it applies).
export const WATER_GLANCE = `
  #ifdef USE_FOG
  {
    float up = normalize( cameraPosition - vPlace ).y;
    float glance = up > 0.0 ? pow( 1.0 - up, 4.0 ) * glanceMask : 0.0;
    diffuseColor.rgb = mix( diffuseColor.rgb, fogColor * 1.04, glance * 0.55 );
    diffuseColor.a = mix( diffuseColor.a, 0.96, glance );
  }
  #endif`;

// The same world-space waves cross every mesh seam. Fade small ripples before they flicker.
export const WATER_WAVES = /* glsl */ `
  float waterWaves(vec2 at, float time, float footprint) {
    float swell = sin(dot(at, vec2(0.21, 0.31)) - time * 0.95);
    float crossSwell = sin(dot(at, vec2(-0.39, 0.16)) - time * 0.72 + swell * 0.8);
    float ripples = sin(at.x * 2.4 + at.y * 1.6 + time * 1.6 + crossSwell)
                  * sin(at.y * 2.7 - at.x * 0.7 - time * 1.2);
    float fine = 1.0 - smoothstep(0.15, 0.65, footprint);
    float broad = 1.0 - smoothstep(1.5, 5.0, footprint);
    return 1.0 + (0.075 * swell + 0.055 * crossSwell) * broad + 0.11 * ripples * fine;
  }`;

export function glancingWater(mat, waterTime) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = waterTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPlace;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 waterPosition = vec4(transformed, 1.0);
        #ifdef USE_BATCHING
          waterPosition = batchingMatrix * waterPosition;
        #endif
        vPlace = (modelMatrix * waterPosition).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vPlace;
        uniform float uTime;
        ${WATER_WAVES}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb *= waterWaves(vPlace.xz, uTime, length(fwidth(vPlace.xz)));
        float glanceMask = 1.0;
        ${WATER_GLANCE}`);
  };
  return mat;
}

// Heights where snow starts to lie on cold high ground, and is thick (see the land's heights by biome:
// mountains reach about 38 at their 90th percentile and 56 at most).
const SNOW_FROM = 33, SNOW_FULL = 41;

// The far land's material. Its geometry carries `farInfo` (tree cover 0..1, water 0/1, cold 0/1) and
// `treeCol` (the colour of the crowns there), see farland.js.
export function farMaterial(waterTime, waterOpacity) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.waterOpacity = waterOpacity;
    shader.uniforms.uTime = waterTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec3 farInfo;
        attribute vec3 treeCol;
        varying vec3 vFarInfo;
        varying vec3 vTreeCol;
        varying vec3 vPlace;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vFarInfo = farInfo;
        vTreeCol = treeCol;
        vPlace = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vFarInfo;
        varying vec3 vTreeCol;
        varying vec3 vPlace;
        uniform float uTime;
        uniform float waterOpacity;
        ${WATER_WAVES}
        float farGrain(vec2 q) { return fract(sin(dot(q, vec2(12.9898, 78.233))) * 43758.5453); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          float wet = vFarInfo.y, dry = 1.0 - smoothstep(0.3, 0.7, wet);
          vec3 faceN = normalize(cross(dFdx(vPlace), dFdy(vPlace)));
          float slope = 1.0 - abs(faceN.y);
          float dist = length(cameraPosition - vPlace);
          // bare rock on the steep sides, in bands
          float band = farGrain(vec2(floor(vPlace.y / 3.0), 11.0));
          vec3 rock = mix(vec3(0.46, 0.43, 0.40), vec3(0.58, 0.55, 0.50), band);
          diffuseColor.rgb = mix(diffuseColor.rgb, rock, smoothstep(0.32, 0.62, slope) * dry);
          // snow on high cold ground, ragged at its lower edge, sliding off the steepest faces
          float ragged = (farGrain(floor(vPlace.xz / 6.0)) - 0.5) * 5.0;
          float snow = smoothstep(${SNOW_FROM}.0, ${SNOW_FULL}.0, vPlace.y + ragged) * vFarInfo.z * (1.0 - smoothstep(0.6, 0.85, slope));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.95, 0.98), snow * dry);
          // crowns of trees over woods: blotches a couple of tiles across close up, their average colour
          // further off where single crowns would only flicker
          vec2 cell = floor(vPlace.xz / 2.5);
          float crown = step(farGrain(cell), vFarInfo.x) * (0.78 + 0.3 * farGrain(cell + 17.0));
          float fine = 1.0 - smoothstep(220.0, 420.0, dist);
          float cover = mix(vFarInfo.x * 0.85, crown, fine) * dry * (1.0 - snow * 0.6) * (1.0 - smoothstep(0.5, 0.75, slope));
          diffuseColor.rgb = mix(diffuseColor.rgb, vTreeCol * mix(0.9, 1.0, fine), clamp(cover, 0.0, 1.0));
          // a fine grain so the open ground is not one flat sheet
          diffuseColor.rgb *= 0.94 + 0.1 * farGrain(floor(vPlace.xz / 3.0) + 3.0) * fine + 0.05 * (1.0 - fine);
          float footprint = length(fwidth(vPlace.xz));
          if (wet > 0.0) diffuseColor.rgb *= mix(1.0, waterWaves(vPlace.xz, uTime, footprint), wet);
          float glanceMask = wet;
          diffuseColor.a = mix(1.0, waterOpacity, wet);
          ${WATER_GLANCE}
        }`);
  };
  return mat;
}
