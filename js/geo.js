/* ===== 几何工具：点在多边形内（射线法）===== */
const Geo = {
  // point=[lon,lat]，ring=[[lon,lat],...]
  pointInRing(point, ring) {
    const x = point[0], y = point[1];
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const xi = ring[i][0], yi = ring[i][1];
      const xj = ring[j][0], yj = ring[j][1];
      const intersect = ((yi > y) !== (yj > y)) &&
        (x < (xj - xi) * (y - yi) / (yj - yi) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  },

  // 支持 GeoJSON 几何（Polygon / MultiPolygon），coords 为 geometry.coordinates
  pointInGeometry(point, type, coords) {
    if (type === 'Polygon') {
      // coords[0] 外环，其余为洞
      if (!this.pointInRing(point, coords[0])) return false;
      for (let h = 1; h < coords.length; h++) {
        if (this.pointInRing(point, coords[h])) return false; // 落在洞里
      }
      return true;
    }
    if (type === 'MultiPolygon') {
      return coords.some(poly => this.pointInGeometry(point, 'Polygon', poly));
    }
    return false;
  }
};

if (typeof module !== 'undefined' && module.exports) module.exports = Geo;
