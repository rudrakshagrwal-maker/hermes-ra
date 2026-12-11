#version 300 es
precision highp float;
in vec2 vTexCoord;
out vec4 fragColor;

uniform vec2 uResolution;
uniform float uTime;
uniform float uSwirl;
uniform float uOrbit;
uniform float uAwake;
uniform float uEnergy;
uniform float uPulse;
uniform vec2 uEcho;
uniform float uRipple;
uniform vec3 uColor1;
uniform vec3 uColor2;
uniform vec3 uColor3;
uniform vec3 uColorDeep;
uniform vec3 uColorCore;

vec3 hash33(vec3 p3) {
  p3 = fract(p3 * vec3(0.1031, 0.11369, 0.13787));
  p3 += dot(p3, p3.yxz + 19.19);
  return -1.0 + 2.0 * fract(vec3(p3.x + p3.y, p3.x + p3.z, p3.y + p3.z) * p3.zyx);
}

float snoise3(vec3 p) {
  const float K1 = 0.333333333;
  const float K2 = 0.166666667;
  vec3 i = floor(p + (p.x + p.y + p.z) * K1);
  vec3 d0 = p - (i - (i.x + i.y + i.z) * K2);
  vec3 e = step(vec3(0.0), d0 - d0.yzx);
  vec3 i1 = e * (1.0 - e.zxy);
  vec3 i2 = 1.0 - e.zxy * (1.0 - e);
  vec3 d1 = d0 - (i1 - K2);
  vec3 d2 = d0 - (i2 - K1);
  vec3 d3 = d0 - 0.5;
  vec4 h = max(0.6 - vec4(dot(d0, d0), dot(d1, d1), dot(d2, d2), dot(d3, d3)), 0.0);
  vec4 n = h * h * h * h * vec4(
    dot(d0, hash33(i)),
    dot(d1, hash33(i + i1)),
    dot(d2, hash33(i + i2)),
    dot(d3, hash33(i + 1.0))
  );
  return dot(vec4(31.316), n);
}

float light1(float intensity, float attenuation, float dist) {
  return intensity / (1.0 + dist * attenuation);
}

float light2(float intensity, float attenuation, float dist) {
  return intensity / (1.0 + dist * dist * attenuation);
}

mat2 rot2(float a) {
  float c = cos(a), s = sin(a);
  return mat2(c, -s, s, c);
}

// Volumetric Apple Siri-style swirling 3D colour lobes filling the interior of the circle
vec3 siriInterior(vec2 uv, float r0) {
  float rad = r0 * 0.965;
  vec2 p = uv / rad;
  float r2 = dot(p, p);
  if (r2 >= 1.12) return vec3(0.0);

  float r = sqrt(r2);
  float insideMask = 1.0 - smoothstep(0.88, 1.03, r);
  float z = sqrt(max(1.0 - min(r2, 1.0), 0.0));
  vec3 sp = vec3(p, z);

  // Subtle fluid curl warp across the sphere
  float t = uTime;
  float warpAmp = 0.24 + 0.14 * uEnergy + 0.06 * uPulse;
  vec3 warp = vec3(
    snoise3(sp * 1.45 + vec3(0.0, t * 0.55, -t * 0.35)),
    snoise3(sp * 1.45 + vec3(4.2, -t * 0.48, t * 0.41)),
    snoise3(sp * 1.45 + vec3(-3.1, t * 0.37, t * 0.52))
  ) * warpAmp;
  vec3 q = normalize(sp + warp);

  // Four orbiting 3D volumetric colour plumes/petals that fold and blend with bloom
  float swell = 1.0 + 0.09 * uPulse + 0.06 * uEnergy;

  vec3 a1 = q;
  a1.xy = rot2(uSwirl * 0.95) * a1.xy;
  a1.yz = rot2(t * 0.62 + 0.5) * a1.yz;
  float lobe1 = smoothstep(-0.18, 0.86, a1.x * 0.82 + a1.z * 0.45 + 0.18 * sin(a1.y * 3.4 + t));
  float fold1 = exp(-abs(a1.y + 0.24 * sin(a1.x * 2.8 - t * 1.1)) * (2.6 - 0.5 * uEnergy));

  vec3 a2 = q;
  a2.xy = rot2(-uSwirl * 0.82 + 1.9) * a2.xy;
  a2.xz = rot2(-t * 0.58 + 1.1) * a2.xz;
  float lobe2 = smoothstep(-0.15, 0.84, a2.y * 0.80 + a2.z * 0.48 + 0.20 * cos(a2.x * 3.1 - t * 0.9));
  float fold2 = exp(-abs(a2.x - 0.22 * cos(a2.y * 2.9 + t * 0.95)) * (2.5 - 0.5 * uEnergy));

  vec3 a3 = q;
  a3.xy = rot2(uSwirl * 0.68 + 3.7) * a3.xy;
  a3.yz = rot2(-t * 0.74 - 0.8) * a3.yz;
  float lobe3 = smoothstep(-0.10, 0.88, -a3.x * 0.65 - a3.y * 0.50 + a3.z * 0.52);
  float fold3 = exp(-abs(a3.y * 0.7 - a3.x * 0.7 + 0.18 * sin(t * 1.3)) * 2.9);

  // Center-filling drifting blob cores (2D + 3D gaussian blobs so center stays rich & big)
  vec2 c1 = vec2(cos(t * 0.85), sin(t * 0.72)) * (0.27 + 0.07 * uEnergy);
  vec2 c2 = vec2(cos(-t * 0.78 + 2.1), sin(-t * 0.91 + 2.1)) * (0.29 + 0.06 * uEnergy);
  vec2 c3 = vec2(cos(t * 0.64 + 4.2), sin(-t * 0.68 + 1.4)) * (0.24 + 0.08 * uEnergy);
  vec2 pw = p + warp.xy * 0.55;

  float b1 = exp(-dot(pw - c1, pw - c1) / (0.34 * swell));
  float b2 = exp(-dot(pw - c2, pw - c2) / (0.32 * swell));
  float b3 = exp(-dot(pw - c3, pw - c3) / (0.28 * swell));

  // Combine 3D folded ribbons + soft volumetric blobs
  float w1 = clamp(lobe1 * (0.52 + 0.68 * fold1) * 0.72 + b1 * 0.78, 0.0, 1.35);
  float w2 = clamp(lobe2 * (0.50 + 0.72 * fold2) * 0.72 + b2 * 0.80, 0.0, 1.35);
  float w3 = clamp(lobe3 * (0.46 + 0.70 * fold3) * 0.68 + b3 * 0.74, 0.0, 1.35);

  // Deep translucent sphere base
  vec3 col = uColorDeep * (0.55 + 0.45 * z);

  // Screen/additive style colour blending with dark depth in the valleys
  col += uColor1 * w1 * 0.68;
  col += uColor2 * w2 * 0.70;
  col += uColor3 * w3 * 0.58;

  // Specular caustic ribbons & intersection bloom (Apple Siri signature glow)
  float overlap = (w1 * w2 + w2 * w3 + w1 * w3) * 0.36;
  float ribbonCrest = pow(clamp(fold1 * lobe1 * 0.55 + fold2 * lobe2 * 0.55, 0.0, 1.0), 2.1);
  float centerFill = exp(-r2 * 1.45);
  float bloomStrength = (overlap * 0.85 + ribbonCrest * 0.48) * (0.78 + 0.42 * uEnergy + 0.32 * uPulse);
  col += uColorCore * bloomStrength * (0.55 + 0.45 * centerFill);

  // Keep subtle spherical framing near the outer ring so blobs feel enclosed inside the glass orb
  float sphereVignette = smoothstep(1.02, 0.64, r) * 0.78 + 0.22 * smoothstep(1.03, 0.88, r);
  col *= sphereVignette * (0.96 + 0.26 * uAwake + 0.20 * uPulse);

  // Tone-map softly so colours stay saturated & luminous, never flat clipped white
  col = col / (1.0 + col * 0.28);
  return col * insideMask;
}

void main() {
  vec2 frag = vec2(vTexCoord.x, 1.0 - vTexCoord.y) * uResolution;
  vec2 uv = (frag - uResolution * 0.5) / min(uResolution.x, uResolution.y) * 2.0;
  uv *= 0.97;

  float len = length(uv);
  vec2 dir = len > 0.0001 ? uv / len : vec2(1.0, 0.0);
  float ang = atan(dir.y, dir.x);
  float invLen = len > 0.0 ? 1.0 / len : 0.0;

  // React Bits glowing circle ring
  float n0 = snoise3(vec3(uv * 0.65, uTime * 0.45)) * 0.5 + 0.5;
  float r0 = mix(0.77, 0.83, n0);
  float d0 = distance(uv, (r0 * invLen) * uv);
  float v0 = light1(1.0, 7.2, d0) * smoothstep(r0 * 1.07, r0, len);
  float innerRing = smoothstep(r0 * 0.76, r0 * 0.96, len);
  float ringMask = v0 * innerRing;

  float cl = cos(ang + uSwirl) * 0.5 + 0.5;
  vec2 head = vec2(cos(uOrbit), sin(uOrbit));
  vec2 pos = head * r0;
  float d = distance(uv, pos);
  float lag = atan(head.x * dir.y - head.y * dir.x, dot(dir, head));
  float trail = smoothstep(0.0, 0.35, lag) * exp(-max(lag, 0.0) * 2.6);
  float v1 = (light2(1.45, 5.0, d) + trail * 0.58) * 0.82 * light1(1.0, 44.0, d0);

  float outerBloom = light2(1.0, 115.0, max(len - r0, 0.0)) * smoothstep(0.36, 0.0, len - r0) * step(r0, len);
  float echoD = abs(len - r0 - uEcho.x);
  float echo = light1(1.0, 62.0, echoD) * smoothstep(0.13, 0.0, echoD) * uEcho.y;

  // Done state one-shot ripple
  float ripD = abs(len - (r0 * 0.55 + uRipple * 0.42));
  float rip = uRipple < 0.99 ? exp(-ripD * ripD / 0.0018) * (1.0 - uRipple) * smoothstep(0.0, 0.08, uRipple) * 0.55 : 0.0;

  vec3 colBase = mix(uColor1, uColor2, cl);
  vec3 ringCol = (colBase * ringMask + mix(colBase, uColorCore, 0.42) * v1) * (1.05 + uAwake * 0.75);
  ringCol += colBase * (outerBloom * 0.24 + echo + rip);

  // Volumetric Siri orb interior
  vec3 interior = siriInterior(uv, r0);

  // Dark disc backing inside the circle so it sits cleanly on any panel surface
  float discAlpha = 1.0 - smoothstep(r0 * 1.01, r0 * 1.14, len);
  vec3 finalCol = clamp(interior + ringCol, 0.0, 1.0);
  float lumAlpha = max(max(finalCol.r, finalCol.g), finalCol.b);
  float alpha = clamp(max(discAlpha * 0.96, lumAlpha), 0.0, 1.0);

  fragColor = vec4(finalCol, alpha);
}
