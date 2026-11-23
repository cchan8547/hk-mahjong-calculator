// 麻雀牌面：按用家提供嘅款式裁切，所有圖片隨網站本地載入。
import type { Tile } from '@/lib/mahjong';
import { tileArt } from './tileArt';

export default function TileFace({ t, w = 36 }: { t: Tile; w?: number }) {
  const h = (w * 4) / 3;

  return (
    <img
      src={tileArt[t]}
      width={w}
      height={h}
      alt=""
      aria-hidden="true"
      draggable={false}
      loading="eager"
      decoding="async"
      className="block select-none rounded-[2px] shadow-sm"
      style={{ width: w, height: h }}
    />
  );
}
