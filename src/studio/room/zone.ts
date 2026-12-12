// Light belongs to a room. three.js lights reach everything in a scene, walls or not, so each surface asks where it
// is: behind the curtain only the safelight counts, outside it only the others. True from wherever you look.
import * as THREE from "three";
import { DARK, HALL, wx, wz } from "./plan";

const z = (wz(DARK.y) + 0.055).toFixed(3), x = ((wx(HALL.x + HALL.w) + wx(DARK.x)) / 2).toFixed(3);
const chunk = THREE.ShaderChunk as Record<string, string>;
const put = (name: string, from: string, to: string) => {
  if (!chunk[name].includes(from)) throw new Error(`three.js changed: ${name}`);
  chunk[name] = chunk[name].replace(from, to);
};
if (!chunk.lights_fragment_begin.includes("zoneDark")) {
  put("lights_fragment_begin", "vec3 geometryPosition = - vViewPosition;", `vec3 geometryPosition = - vViewPosition;
vec3 zoneAt = cameraPosition - transpose( mat3( viewMatrix ) ) * vViewPosition;
#ifdef BOTH_SIDES
zoneAt = cameraPosition; // the curtain shows each room its own side
#endif
bool zoneDark = zoneAt.z > ${z} && zoneAt.x > ${x};
#define ZONE( c ) ( ( c.b < 0.0005 ) == zoneDark ? 1.0 : 0.0 ) // the darkroom's lamps are the ones with no blue in them at all`);
  put("lights_fragment_begin", "getPointLightInfo( pointLight, geometryPosition, directLight );", "getPointLightInfo( pointLight, geometryPosition, directLight );\n\t\tdirectLight.color *= ZONE( pointLight.color );");
  put("lights_fragment_begin", "getDirectionalLightInfo( directionalLight, directLight );", "getDirectionalLightInfo( directionalLight, directLight );\n\t\tdirectLight.color *= ZONE( directionalLight.color );");
  put("lights_fragment_begin", "irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal );", "irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal ) * ZONE( hemisphereLights[ i ].skyColor );");
  put("lights_fragment_begin", ") irradiance += getLightProbeGridIrradiance(", ") irradiance += ( zoneDark ? 0.0 : 1.0 ) * getLightProbeGridIrradiance(");
  chunk.lights_fragment_maps += `
#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
	#if NUM_LIGHT_PROBE_GRIDS > 0
		if ( probeGrid >= 0 && ! zoneDark ) iblIrradiance = vec3( 0.0 ); // the probes already carry what comes off the walls
	#endif
	if ( zoneDark ) { iblIrradiance = iblIrradiance.r * vec3( 0.16, 0.008, 0.004 ); radiance = radiance.r * vec3( 0.3, 0.015, 0.008 ); }
#endif
`;
}
/** For a cloth that hangs between the two rooms. */
export const bothSides = <M extends THREE.Material>(m: M) => { m.defines = { ...m.defines, BOTH_SIDES: "" }; return m; };
