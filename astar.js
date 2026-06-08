
// Евристична функція
function heuristic(nodeA, nodeB) {
  const dx = nodeA.x - nodeB.x;
  const dy = nodeA.y - nodeB.y;
  const df = nodeA.floor - nodeB.floor;
  // Штраф 150 одиниць за кожен поверх
  return Math.sqrt(dx * dx + dy * dy) + Math.abs(df) * 150.0;
}

/**
 * Знаходить найкоротший шлях між двома вузлами
 @param {Array} nodes
 @param {Array} edges
 @param {string} startId
 @param {string} goalId
 @param {boolean} isBarrierFree 
 @returns {Array|null}
 */
export function findShortestPath(nodes, edges, startId, goalId, isBarrierFree = false) {
  const nodeMap = new Map();
  nodes.forEach(n => nodeMap.set(n.id, n));

  const startNode = nodeMap.get(startId);
  const goalNode = nodeMap.get(goalId);

  if (!startNode || !goalNode) return null;

  // Побудова списку суміжності
  const adjacencyList = new Map();
  nodes.forEach(n => adjacencyList.set(n.id, []));

  edges.forEach(edge => {
    if (isBarrierFree && (edge.edgeType === 'escalator' || edge.edgeType === 'stairs')) {
      return;
    }

    // Ребра є двонаправленими
    if (adjacencyList.has(edge.from) && adjacencyList.has(edge.to)) {
      adjacencyList.get(edge.from).push({ to: edge.to, weight: edge.weight, type: edge.edgeType });
      adjacencyList.get(edge.to).push({ to: edge.from, weight: edge.weight, type: edge.edgeType });
    }
  });

  // Відкрита множина - черга пріоритетів
  const openSet = [{ id: startId, f: heuristic(startNode, goalNode) }];

  // Для кожної вершини зберігаємо найкращого попередника
  const cameFrom = new Map();

  // Вартість найкоротшого шляху від старту до n
  const gScore = new Map();
  nodes.forEach(n => gScore.set(n.id, Infinity));
  gScore.set(startId, 0);

  const fScore = new Map();
  nodes.forEach(n => fScore.set(n.id, Infinity));
  fScore.set(startId, heuristic(startNode, goalNode));

  while (openSet.length > 0) {
    openSet.sort((a, b) => a.f - b.f);
    const current = openSet.shift();

    if (current.id === goalId) {
      // Відтворюємо шлях
      const path = [];
      let temp = current.id;
      while (temp !== undefined) {
        path.unshift(nodeMap.get(temp));
        temp = cameFrom.get(temp);
      }
      return path;
    }

    const neighbors = adjacencyList.get(current.id) || [];
    for (const neighbor of neighbors) {
      const tentativeGScore = gScore.get(current.id) + neighbor.weight;

      if (tentativeGScore < gScore.get(neighbor.to)) {
        // Знайшли кращий шлях до сусіда
        cameFrom.set(neighbor.to, current.id);
        gScore.set(neighbor.to, tentativeGScore);
        
        const neighborNode = nodeMap.get(neighbor.to);
        const fValue = tentativeGScore + heuristic(neighborNode, goalNode);
        fScore.set(neighbor.to, fValue);

        // Якщо сусід ще не у відкритій множині, додаємо його
        if (!openSet.some(item => item.id === neighbor.to)) {
          openSet.push({ id: neighbor.to, f: fValue });
        }
      }
    }
  }

  // Шлях не знайдено
  return null;
}
