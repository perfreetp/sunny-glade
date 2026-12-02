/**
 * 素材库:人形比例尺 + 家具轮廓
 * 全部按真实尺寸(米)定义,绘制使用 Paper.js 原生 Path/Group
 */
import { HUMAN_HEIGHT, HUMAN_WIDTH } from './constants.js';

export const REFERENCE_LIBRARY = [
  {
    type: 'human',
    name: '人形比例尺 1.75m',
    w: HUMAN_WIDTH,
    h: HUMAN_HEIGHT,
    floorOnly: true,
    desc: '固定身高 1.75 m,仅可水平移动'
  },
  { type: 'sofa3', name: '三人沙发', w: 2.4, h: 0.85, floorOnly: false, desc: '2400 × 850' },
  { type: 'sofa2', name: '双人沙发', w: 1.8, h: 0.8, floorOnly: false, desc: '1800 × 800' },
  { type: 'bed', name: '双人床(床头)', w: 1.8, h: 1.1, floorOnly: false, desc: '1800 宽,床头高 1100' },
  { type: 'nightstand', name: '床头柜', w: 0.5, h: 0.55, floorOnly: false, desc: '500 × 550' },
  { type: 'lamp', name: '床头灯', w: 0.35, h: 0.45, bottom: 0.55, floorOnly: false, desc: '置于床头柜,顶高约 1.0 m' },
  { type: 'floorLamp', name: '落地灯', w: 0.4, h: 1.6, floorOnly: false, desc: '400 × 1600' },
  { type: 'chair', name: '单椅', w: 0.55, h: 0.85, floorOnly: false, desc: '550 × 850' },
  { type: 'coffeeTable', name: '茶几', w: 1.2, h: 0.4, floorOnly: false, desc: '1200 × 400' },
  { type: 'cabinet', name: '边柜', w: 1.6, h: 0.85, floorOnly: false, desc: '1600 × 850' }
];

export function getLibraryItem(type) {
  return REFERENCE_LIBRARY.find((i) => i.type === type);
}
