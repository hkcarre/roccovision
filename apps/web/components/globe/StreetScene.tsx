'use client';

import { useEffect, useRef, useState } from 'react';
import type { Map as MapLibreMap } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { BADALONA_PUBLIC, altitudeToZoom, sampleDescent } from '@roccovision/geospatial';
import { streetDescentAt, MAP_START_T } from '@/lib/descent';

const STYLE_URL =
  process.env.NEXT_PUBLIC_MAP_STYLE_URL ?? 'https://tiles.openfreemap.org/styles/liberty';

/**
 * Camera altitude in metres -> map zoom, clamped to the useful range.
 *
 * Floor of 13.2: the globe hands over at ~365 km, which maps to zoom 8.6 - a
 * view of most of Catalonia. OSM building footprints only appear from zoom 13,
 * and the buildings are the shot; a wider view is a near-black field with a
 * few faint roads, and it streams a huge tile set for a moment that the
 * luminance dissolve covers anyway.
 *
 * This lives in one function because it did not used to. The initial camera
 * and the per-frame update computed zoom separately, the initial one skipped
 * the clamp, and the scene opened on a regional map for a second and a half
 * before snapping to city scale.
 */
function zoomFor(altitudeM: number): number {
  return Math.min(Math.max(altitudeToZoom(Math.max(altitudeM, 180)), 13.2), 17.6);
}

/**
 * Street-level approach to Badalona, rendered from OpenStreetMap vector tiles.
 *
 * The globe hands over here. The map is dark-graded at runtime so it matches
 * the orbital look, and building footprints are extruded to give the final
 * descent real parallax.
 *
 * Everything degrades: if the tile service is unreachable the component
 * reports failure and the parent shows a designed static fallback instead of
 * a broken grey rectangle.
 */
export default function StreetScene({
  progress,
  active,
  reducedMotion = false,
  onStatusChange,
}: {
  /** 0..1 within the neighbourhood scene. */
  progress: number;
  active: boolean;
  reducedMotion?: boolean;
  onStatusChange?: (status: 'loading' | 'ready' | 'failed') => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const progressRef = useRef(progress);
  progressRef.current = progress;

  useEffect(() => {
    onStatusChange?.(status);
  }, [status, onStatusChange]);

  useEffect(() => {
    if (!active || !container.current || mapRef.current) return;

    let cancelled = false;
    let failTimer: number | undefined;

    (async () => {
      // Lazy-loaded: MapLibre never enters the initial bundle.
      const { Map: MapCtor } = await import('maplibre-gl');
      if (cancelled || !container.current) return;

      const start = sampleDescent(MAP_START_T);

      const map = new MapCtor({
        container: container.current,
        style: STYLE_URL,
        center: [BADALONA_PUBLIC.lon, BADALONA_PUBLIC.lat],
        zoom: zoomFor(start.altitude),
        pitch: 55,
        bearing: 40,
        interactive: false,
        attributionControl: { compact: true },
        fadeDuration: 0,
        // Keep the canvas readable for the headless video capture.
        canvasContextAttributes: { preserveDrawingBuffer: true },
      });

      mapRef.current = map;

      // If tiles never arrive, fall back rather than showing a dead map.
      failTimer = window.setTimeout(() => {
        if (!cancelled && status !== 'ready') setStatus('failed');
      }, 12000);

      map.on('error', (e) => {
        // Individual tile errors are normal at the edge of coverage; only a
        // style failure is fatal.
        const message = String((e as { error?: Error }).error?.message ?? '');
        if (message.includes('style') || message.includes('Failed to fetch')) {
          if (!cancelled) setStatus('failed');
        }
      });

      map.on('load', () => {
        if (cancelled) return;
        window.clearTimeout(failTimer);
        applyNightGrade(map);
        addBuildingExtrusions(map);
        setStatus('ready');
      });
    })().catch(() => {
      if (!cancelled) setStatus('failed');
    });

    return () => {
      cancelled = true;
      window.clearTimeout(failTimer);
      mapRef.current?.remove();
      mapRef.current = null;
    };
    // `status` deliberately excluded: this effect owns map creation only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  // Drive the camera from the shared descent path.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || status !== 'ready') return;

    // Map the scene's 0..1 onto the last stretch of the global descent,
    // continuing from exactly where the globe handed over.
    const state = sampleDescent(streetDescentAt(progress));
    const zoom = zoomFor(state.altitude);

    map.jumpTo({
      center: [state.lon, state.lat],
      zoom,
      pitch: reducedMotion ? 0 : Math.min(Math.abs(state.pitch) === 90 ? 0 : 90 - Math.abs(state.pitch) + 16, 54),
      bearing: reducedMotion ? 0 : state.bearing,
    });
  }, [progress, status, reducedMotion]);

  return (
    <div
      aria-hidden="true"
      style={{
        position: 'absolute',
        inset: 0,
        opacity: status === 'ready' ? 1 : 0,
        transition: 'opacity 900ms cubic-bezier(0.16,1,0.3,1)',
      }}
    >
      <div
        ref={container}
        style={{ position: 'absolute', inset: 0 }}
      />
      {/* Cool tint + horizon falloff, so the map sits in the same world as the globe. */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          pointerEvents: 'none',
          background:
            'linear-gradient(180deg, rgba(4,6,12,.6) 0%, rgba(7,11,22,.06) 38%, rgba(4,6,12,.3) 100%)',
          mixBlendMode: 'multiply',
        }}
      />
      <div
        style={{
          position: 'absolute',
          inset: 0,
          pointerEvents: 'none',
          background: 'radial-gradient(ellipse at 50% 58%, rgba(63,210,199,.1), transparent 62%)',
        }}
      />
      {/*
        Target reticle, drawn outside the inverted layer so it keeps its warm
        key colour. The camera converges on the Badalona reference point over
        the course of the scene, so screen centre and the target coincide by
        the end of the descent.
      */}
      <div
        style={{
          position: 'absolute',
          left: '50%',
          top: '54%',
          transform: 'translate(-50%,-50%)',
          width: 72,
          height: 72,
          pointerEvents: 'none',
          borderRadius: '50%',
          border: '4px solid var(--groc)',
          opacity: 0.3 + Math.min(1, progress * 1.6) * 0.7,
        }}
      >
        <div
          style={{
            position: 'absolute',
            left: '50%',
            top: '50%',
            width: 5,
            height: 5,
            marginLeft: -2.5,
            marginTop: -2.5,
            borderRadius: '50%',
            background: 'var(--groc)',
          }}
        />
      </div>
    </div>
  );
}

/**
 * Re-grade the Liberty style towards the project's night palette.
 *
 * Every layer type the style can contain is handled explicitly, including
 * `fill-extrusion`. Missing that one was what left Badalona rendering as a
 * bright daytime map in the middle of a night sequence: the style's own
 * building layer is extruded, not filled, so it sailed straight past a switch
 * that only knew about fills and lines.
 *
 * Roads are kept slightly LIGHTER than the ground so the street grid reads at
 * altitude; buildings sit between the two so the extrusions have form.
 */
function applyNightGrade(map: MapLibreMap) {
  const style = map.getStyle();
  if (!style?.layers) return;

  const GROUND = '#07295a';
  const WATER = '#041d41';
  const GREEN = '#0e4a46';
  const BUILDING = '#0b4f9e';
  const ROAD_MAJOR = '#f2a71b';
  const ROAD_MINOR = '#7f9ec4';

  for (const layer of style.layers) {
    const id = layer.id;
    try {
      switch (layer.type) {
        case 'background':
          map.setPaintProperty(id, 'background-color', GROUND);
          break;

        case 'fill':
          map.setPaintProperty(
            id,
            'fill-color',
            /water|ocean|sea|river|bay|harbou?r/i.test(id)
              ? WATER
              : /park|wood|forest|grass|green|pitch|cemetery|sand|beach/i.test(id)
                ? GREEN
                : /building/i.test(id)
                  ? BUILDING
                  : GROUND,
          );
          map.setPaintProperty(id, 'fill-outline-color', 'rgba(70,90,130,0.22)');
          break;

        case 'fill-extrusion':
          map.setPaintProperty(id, 'fill-extrusion-color', BUILDING);
          map.setPaintProperty(id, 'fill-extrusion-opacity', 0.95);
          break;

        case 'line':
          map.setPaintProperty(
            id,
            'line-color',
            /motorway|trunk|primary|secondary/i.test(id)
              ? ROAD_MAJOR
              : /rail|aeroway|boundary/i.test(id)
                ? '#1b2440'
                : ROAD_MINOR,
          );
          break;

        case 'symbol':
          map.setPaintProperty(id, 'text-color', '#f2ebdc');
          map.setPaintProperty(id, 'text-halo-color', '#07295a');
          map.setPaintProperty(id, 'text-halo-width', 1.5);
          map.setPaintProperty(id, 'icon-opacity', 0);
          // Shop and amenity pins are noise at this scale and would date the
          // shot; street names are kept because they ground the location.
          if (/poi|shop|amenity|housenumber/i.test(id)) {
            map.setLayoutProperty(id, 'visibility', 'none');
          }
          break;

        default:
          break;
      }
    } catch {
      // A layer can legitimately lack a property; skip it and keep going.
    }
  }
}

/** Extrude OSM building footprints so the final approach has real parallax. */
function addBuildingExtrusions(map: MapLibreMap) {
  if (map.getLayer('rv-buildings')) return;
  const sourceId = map.getStyle()?.sources?.openmaptiles ? 'openmaptiles' : undefined;
  if (!sourceId) return;

  try {
    map.addLayer({
      id: 'rv-buildings',
      type: 'fill-extrusion',
      source: sourceId,
      'source-layer': 'building',
      minzoom: 13,
      paint: {
        // Taller blocks catch more "moonlight", which gives the skyline depth
        // on the final approach instead of a flat field of boxes.
        'fill-extrusion-color': [
          'interpolate',
          ['linear'],
          ['coalesce', ['get', 'render_height'], 10],
          0,
          '#0b4f9e',
          40,
          '#2f81d4',
        ],
        'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 8],
        'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
        'fill-extrusion-opacity': 0.92,
      },
    });
  } catch {
    // Building data is optional; the scene still works without it.
  }
}

