import React, { useState, useEffect, useMemo, useCallback } from 'https://esm.sh/react@18.2.0';
import { findShortestPath } from './astar.js';

const FLOORS = [1, 2, 3];
const VIEW = { w: 600, h: 500 };
const START_NODE = 'entrance';
const CLICKABLE_TYPES = new Set(['poi', 'elevator', 'escalator', 'stairs']);

function routePointsForFloor(path, floor, targetId) {
  if (!path) return '';
  const transit = new Set(['waypoint', 'elevator', 'escalator', 'stairs']);
  return path
    .filter(n => n.floor === floor)
    .filter(n => transit.has(n.type) || n.id === 'entrance' || n.id === targetId)
    .map(n => `${n.x},${n.y}`)
    .join(' ');
}

function hitBox(node) {
  if (node.id.includes('mini')) {
    return { w: 56, h: 40 };
  }
  if (node.type === 'poi' && node.id.startsWith('shop')) {
    return { w: 100, h: 72 };
  }
  if (node.type === 'poi' && node.id === 'entrance') {
    return { w: 90, h: 55 };
  }
  return { w: 58, h: 44 };
}

// Витягує вміст конкретної SVG-групи за її id
function extractSvgGroup(inner, groupId) {
  const open = `<g id="${groupId}">`;
  const start = inner.indexOf(open);
  if (start < 0) return '';

  let depth = 1;
  let i = start + open.length;

  while (i < inner.length && depth > 0) {
    const nextOpen = inner.indexOf('<g', i);
    const nextClose = inner.indexOf('</g>', i);
    if (nextClose < 0) break;

    if (nextOpen !== -1 && nextOpen < nextClose) {
      depth += 1;
      i = nextOpen + 2;
    } else {
      depth -= 1;
      if (depth === 0) {
        return inner.slice(start + open.length, nextClose).trim();
      }
      i = nextClose + 4;
    }
  }

  return '';
}

// Розділяє SVG-карту на базовий шар і шар магазинів
function parseSvgLayers(svgText) {
  const match = svgText.match(/<svg[^>]*>([\s\S]*)<\/svg>/i);
  const inner = match ? match[1].trim() : svgText;
  const base = extractSvgGroup(inner, 'layer-base');
  const shops = extractSvgGroup(inner, 'layer-shops');
  return {
    base: base || inner,
    shops
  };
}

// Головний React-компонент застосунку SmartIndoor
function App() {
  const [graph, setGraph] = useState(null);
  const [locations, setLocations] = useState([]);
  const [floor, setFloor] = useState(1);
  const [mapLayers, setMapLayers] = useState({ base: '', shops: '' });
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(null);
  const [route, setRoute] = useState(null);
  const [barrierFree, setBarrierFree] = useState(false);
  const [routeError, setRouteError] = useState('');
  const [loading, setLoading] = useState(true);

  // Завантаження даних графа та списку локацій
  useEffect(() => {
    Promise.all([
      fetch('./data/navigation_graph.json', { cache: 'no-store' }).then(r => r.json()),
      fetch('./data/locations.json', { cache: 'no-store' }).then(r => r.json())
    ])
      .then(([g, locs]) => {
        setGraph(g);
        setLocations(locs);
      })
      .catch(() => setRouteError('Помилка.'))
      .finally(() => setLoading(false));
  }, []);

  // Завантаження SVG-карти активного поверху
  useEffect(() => {
    fetch(`./maps/floor${floor}.svg`, { cache: 'no-store' })
      .then(r => r.text())
      .then(text => setMapLayers(parseSvgLayers(text)))
      .catch(() => setMapLayers({ base: '', shops: '' }));
  }, [floor]);

  const filteredLocations = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return locations;
    return locations.filter(
      l => l.name.toLowerCase().includes(q) || l.category.toLowerCase().includes(q)
    );
  }, [locations, query]);

  // Побудова маршруту від входу до вибраної локації через A*
  const buildRoute = useCallback((targetNodeId) => {
    if (!graph || !targetNodeId) return;
    setRouteError('');
    const t0 = performance.now();
    const path = findShortestPath(
      graph.nodes,
      graph.edges,
      START_NODE,
      targetNodeId,
      barrierFree
    );
    const ms = (performance.now() - t0).toFixed(1);

    if (!path) {
      setRoute(null);
      setRouteError(
        barrierFree
          ? 'Помилка.'
          : 'Маршрут не знайдено.'
      );
      return;
    }

    setRoute({ path, ms, targetId: targetNodeId });
    const targetFloor = path[path.length - 1].floor;
    if (targetFloor !== floor) setFloor(targetFloor);
  }, [graph, barrierFree]);

  const onSelectLocation = (loc) => {
    setSelected(loc);
    setQuery(loc.name);
    buildRoute(loc.nodeId);
  };

  const onBarrierToggle = () => setBarrierFree(v => !v);

  // Перебудова маршруту після зміни режиму доступності
  useEffect(() => {
    if (selected && graph) buildRoute(selected.nodeId);
  }, [barrierFree, selected?.nodeId, graph]);

  const routeFloors = route
    ? [...new Set(route.path.map(n => n.floor))].sort((a, b) => a - b)
    : [];

  const h = React.createElement;

  if (loading) {
    return h('div', { className: 'app loading' }, 'Завантаження…');
  }

  // Основна розмітка застосунку без JSX
  return h(
    'div',
    { className: 'app' },
    h('header', { className: 'top-bar' },
      h('div', { className: 'brand' },
        h('span', { className: 'brand-icon' }, '📍'),
        h('div', null,
          h('strong', null, 'SmartIndoor'),
          h('span', { className: 'brand-sub' }, 'ТРЦ «Голіаф»')
        )
      ),
      h('div', { className: 'floor-tabs' },
        FLOORS.map(f =>
          h('button', {
            key: f,
            type: 'button',
            className: f === floor ? 'floor-btn active' : 'floor-btn',
            onClick: () => setFloor(f)
          }, `${f}`)
        )
      )
    ),

    h('main', { className: 'map-area' },
      h(MapSvg, {
        graph,
        floor,
        mapLayers,
        selected,
        route,
        onPoiClick: (nodeId) => {
          const loc = locations.find(l => l.nodeId === nodeId);
          if (loc) onSelectLocation(loc);
        }
      }),
      route && h('div', { className: 'route-badge' },
        `A*: ${route.path.length} вузлів · ${route.ms} мс`,
        routeFloors.length > 1 && h('span', { className: 'route-floors' },
          ` · ${routeFloors.join(' → ')} пов.`
        )
      )
    ),

    h('section', { className: 'panel' },
      h('label', { className: 'field-label', htmlFor: 'search' }, 'Пошук магазину'),
      h('input', {
        id: 'search',
        className: 'search-input',
        type: 'search',
        placeholder: 'Назва або категорія…',
        value: query,
        onChange: e => setQuery(e.target.value)
      }),

      filteredLocations.length > 0 && query.trim() && h('ul', { className: 'suggestions' },
        filteredLocations.slice(0, 8).map(loc =>
          h('li', { key: loc.id },
            h('button', {
              type: 'button',
              className: 'suggestion-btn',
              onClick: () => onSelectLocation(loc)
            },
              h('span', null, loc.name),
              h('small', null, `${loc.category} · пов. ${loc.floor}`)
            )
          )
        )
      ),

      h('label', { className: 'toggle-row' },
        h('input', { type: 'checkbox', checked: barrierFree, onChange: onBarrierToggle }),
        h('span', null, 'Безбар\'єрний маршрут')
      ),

      selected && h('div', { className: 'selection-card' },
        h('h3', null, selected.name),
        h('p', null, selected.description),
        h('p', { className: 'meta' }, `${selected.category} · поверх ${selected.floor}`),
        h('button', {
          type: 'button',
          className: 'btn-primary',
          onClick: () => buildRoute(selected.nodeId)
        }, 'Побудувати маршрут')
      ),

      routeError && h('p', { className: 'error-msg', role: 'alert' }, routeError),

      !selected && !routeError && h('p', { className: 'hint' },
        'Старт: вхід (1 поверх). Натисніть магазин на карті або знайдіть у пошуку.'
      )
    )
  );
}

// Компонент SVG-карти одного поверху
function MapSvg({ graph, floor, mapLayers, selected, route, onPoiClick }) {
  const h = React.createElement;

  const clickable = graph.nodes.filter(
    n => n.floor === floor && CLICKABLE_TYPES.has(n.type)
  );

  const routeLine = route && h('g', { className: 'route-layer' },
    h('polyline', {
      className: 'route-line',
      points: routePointsForFloor(route.path, floor, route.targetId)
    })
  );

  // Клікабельні області накладаються поверх SVG, щоб карту можна було натискати
  const highlights = clickable.map(node => {
    const { w, ht } = { w: hitBox(node).w, ht: hitBox(node).h };
    const x = node.x - w / 2;
    const y = node.y - ht / 2;
    const isSelected = selected && selected.nodeId === node.id;
    const isStart = node.id === START_NODE;
    const onRoute = route && route.path.some(p => p.id === node.id);

    return h('g', {
      key: `hit-${node.id}`,
      className: [
        'hit-target',
        isSelected ? 'hit-selected' : '',
        isStart ? 'hit-start' : '',
        onRoute ? 'hit-on-route' : ''
      ].filter(Boolean).join(' '),
      onClick: () => onPoiClick(node.id),
      role: 'button',
      tabIndex: 0,
      'aria-label': node.label || node.id
    },
      h('rect', { x, y, width: w, height: ht, rx: 8, className: 'hit-rect' })
    );
  });

  // Шари SVG розташовані так, щоб маршрут був під підписами магазинів
  return h('svg', {
    className: 'floor-map',
    viewBox: `0 0 ${VIEW.w} ${VIEW.h}`,
    role: 'img',
    'aria-label': `План поверху ${floor}`
  },
    h('g', {
      className: 'map-layer-base',
      dangerouslySetInnerHTML: { __html: mapLayers.base }
    }),
    routeLine,
    h('g', {
      className: 'map-layer-shops',
      dangerouslySetInnerHTML: { __html: mapLayers.shops }
    }),
    h('g', { className: 'hit-layer' }, highlights)
  );
}

export default App;
