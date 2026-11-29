'use strict';

const fs = require('node:fs');
const { fileURLToPath } = require('node:url');
const Units = require('../../packages/game-data-editor/lib/unit-assets');
const Renderer = require('../../packages/game-data-editor/preview/spine-renderer');
const PNG = require('../../packages/hkd-characters/lib/png-atlas');

function rasterize(pieces, width = 128, height = 128) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const { vertices } of pieces) {
    for (let i = 0; i < vertices.length; i += 2) {
      minX = Math.min(minX, vertices[i]); maxX = Math.max(maxX, vertices[i]);
      minY = Math.min(minY, vertices[i + 1]); maxY = Math.max(maxY, vertices[i + 1]);
    }
  }
  const scale = Math.min((width - 16) / (maxX - minX), (height - 16) / (maxY - minY));
  if (!Number.isFinite(scale) || scale <= 0) throw new Error('No visible model geometry to frame.');
  const centerX = (minX + maxX) / 2, centerY = (minY + maxY) / 2;
  const image = { width, height, rgba: Buffer.alloc(width * height * 4) };
  for (const piece of pieces) {
    const { vertices, triangles, uvs, color, image: texture } = piece;
    const tint = [color.r, color.g, color.b];
    for (let i = 0; i < triangles.length; i += 3) {
      const ids = triangles.slice(i, i + 3);
      const [a, b, c] = Array.from(ids, id => ({
        x: width / 2 + (vertices[id * 2] - centerX) * scale,
        y: height / 2 - (vertices[id * 2 + 1] - centerY) * scale
      }));
      const bx = b.x - a.x, by = b.y - a.y, cx = c.x - a.x, cy = c.y - a.y;
      const det = bx * cy - by * cx;
      if (Math.abs(det) < 1e-8) continue;
      const top = Math.max(0, Math.floor(Math.min(a.y, b.y, c.y)));
      const bottom = Math.min(height, Math.ceil(Math.max(a.y, b.y, c.y)));
      const left = Math.max(0, Math.floor(Math.min(a.x, b.x, c.x)));
      const right = Math.min(width, Math.ceil(Math.max(a.x, b.x, c.x)));
      for (let y = top; y < bottom; y++) for (let x = left; x < right; x++) {
        const px = x + .5 - a.x, py = y + .5 - a.y;
        const v = (px * cy - py * cx) / det, w = (bx * py - by * px) / det, u = 1 - v - w;
        if (u < 0 || v < 0 || w < 0) continue;
        const tx = Math.min(texture.width - 1, Math.max(0, Math.floor(
          (u * uvs[ids[0] * 2] + v * uvs[ids[1] * 2] + w * uvs[ids[2] * 2]) * texture.width)));
        const ty = Math.min(texture.height - 1, Math.max(0, Math.floor(
          (u * uvs[ids[0] * 2 + 1] + v * uvs[ids[1] * 2 + 1] + w * uvs[ids[2] * 2 + 1]) * texture.height)));
        const from = (ty * texture.width + tx) * 4, to = (y * width + x) * 4;
        const alpha = texture.rgba[from + 3] / 255 * color.a;
        if (!alpha) continue;
        const background = image.rgba[to + 3] / 255 * (1 - alpha), opacity = alpha + background;
        for (let channel = 0; channel < 3; channel++) {
          image.rgba[to + channel] = Math.round((texture.rgba[from + channel] * tint[channel] * alpha +
            image.rgba[to + channel] * background) / opacity);
        }
        image.rgba[to + 3] = Math.round(opacity * 255);
      }
    }
  }
  return image;
}

function render(description, read = fs.readFileSync, width = 128, height = 128) {
  const spine = require(Units.enginePath());
  const decoded = new Map();
  const layers = description.layers.map(layer => {
    const atlas = new spine.TextureAtlas(layer.atlas, name => {
      const file = fileURLToPath(layer.pages[name]);
      if (!decoded.has(file)) decoded.set(file, PNG.decode(read(file)));
      return new spine.FakeTexture(decoded.get(file));
    });
    const reader = new spine.SkeletonJson(new spine.AtlasAttachmentLoader(atlas));
    if (layer.importScale !== undefined) reader.scale = layer.importScale;
    const data = reader.readSkeletonData(layer.json), skeleton = new spine.Skeleton(data);
    if (layer.skin && data.findSkin(layer.skin)) skeleton.setSkinByName(layer.skin);
    if (/^#[0-9a-f]{6}$/i.test(layer.tint || '')) {
      const rgb = [1, 3, 5].map(i => parseInt(layer.tint.slice(i, i + 2), 16) / 255);
      skeleton.color.set(...rgb, 1);
    }
    return { description: layer, data, skeleton };
  });
  Renderer.seek(spine, layers, 'idle', 0, false);
  const pieces = [];
  for (const { layer, pieces: geometry } of Renderer.renderPasses(spine, layers)) {
    for (const piece of geometry) {
      if (!piece.triangles.length || piece.color.a <= 0 || /(?:^|\/)(?:__fx|shadow)(?:\/|$)/i.test(piece.slot)) continue;
      const alpha = piece.color.a * (layer.description.opacity ?? 1);
      if (alpha <= 0) continue;
      const vertices = [];
      for (let i = 0; i < piece.vertices.length; i += 2) {
        const { x, y } = Renderer.transformPoint(layer.description, piece.vertices[i], piece.vertices[i + 1]);
        vertices.push(x, y);
      }
      pieces.push({ ...piece, vertices, color: { ...piece.color, a: alpha } });
    }
  }
  return rasterize(pieces, width, height);
}

module.exports = { render, rasterize };
