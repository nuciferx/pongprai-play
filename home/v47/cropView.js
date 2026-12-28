import { Bucket } from 'quad/mesh.js';
import { CROP, CROP_SIZE } from './config.js';

export function placeCrop(bucket, models, id, stage, at, size = 1, yaw = 0) {
  const key = (CROP[id]?.model ?? id) + '_' + stage;
  bucket.model(models[key], at, (CROP_SIZE[id] ?? 1) * size, yaw);
}

export function cropGeometry(models, id, stage) {
  const bucket = new Bucket();
  placeCrop(bucket, models, id, stage, { x: 0, y: 0, z: 0 });
  return bucket.geometry();
}
