/** The shader node language without its static types, which reject many valid mixed-type chains. */
import * as TSL from 'three/tsl';
/* eslint-disable @typescript-eslint/no-explicit-any */
const T = TSL as any;
export const { Fn, If, Loop, abs, array, attribute, cameraPosition, cameraViewMatrix, cameraProjectionMatrix, clamp, cos, cross, dFdx, dFdy, dot, exp, float, floor, fract, frontFacing, instanceIndex, int, ivec2, length, lightViewPosition, luminance, mat3, mat4,
  max, min, mix, modelWorldMatrix, mrt, normalize, normalView, context, sharedUniformGroup, safeHalfFloat, OnBeforeRenderPipeline, OnAfterRenderPipeline, normalWorld, normalWorldGeometry, clearcoatRoughness, output, pass, pmremTexture, positionGeometry, positionLocal, positionView, positionWorld, reflect, reflector, renderOutput, rtt, saturate, screenCoordinate, screenUV, select, shadow, sin, smoothstep, sqrt, step,
  texture, textureLoad, uniform, uniformArray, uv, varying, varyingProperty, normalLocal, normalMap, renderGroup, vec2, vec3, vec4, vertexColor, vertexIndex, viewportUV, normalGeometry, fog, equirectUV, time, faceDirection, normalViewGeometry, transformNormalToView, positionViewDirection, viewZToPerspectiveDepth, perspectiveDepthToViewZ, convertToTexture, getViewPosition, projectionDepth, specularColor, specularColorBlended, specularF90, diffuseColor, diffuseContribution, metalness, roughness } = T;
